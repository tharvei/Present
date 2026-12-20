import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  session,
  shell,
  systemPreferences,
} from 'electron'
import {
  getPresentPowerStatus,
  setPresentingActive,
  stopPresentPowerBlocker,
} from './present-power'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { convertKeynoteToPptx, getKeynoteStatus, isKeynotePath } from './keynote-export'
import { convertPptxToPdf, getSofficeStatus } from './libreoffice'
import {
  readLastOpenDirectory,
  rememberOpenDirectoryFromFile,
} from './last-open-dir'
import { readPdfjsResource } from './pdfjs-resources'
import { assertReadablePresentationPath } from './safe-path'
import { MAX_PRESENTATION_BYTES } from '../src/lib/presentation-limits'
import { fetchPublicGoogleSlidesPptx } from './google-slides-fetch'
import { isTrustedIpcSender, isTrustedUiIpcSender } from './ipc-guard'
import { isAllowedRendererNavigation } from './renderer-navigation'
import {
  closeHtmlGuest,
  getHtmlOverlayContents,
  htmlGuestGoTo,
  isActiveHtmlGuestUrl,
  openHtmlGuest,
  ensureHtmlGuestProtocol,
  registerHtmlGuestScheme,
  setHtmlGuestHost,
  setHtmlGuestLayout,
  syncHtmlGuestWindow,
} from './html-guest'

/** Must run before app ready so every renderer is sandboxed. */
app.enableSandbox()
registerHtmlGuestScheme()

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** Present keeps the stage on the current window/display — never move to another screen. */
process.env.DIST_ELECTRON = path.join(__dirname)
process.env.DIST = path.join(__dirname, '../dist')
process.env.VITE_PUBLIC = process.env.VITE_DEV_SERVER_URL
  ? path.join(__dirname, '../public')
  : process.env.DIST

let mainWindow: BrowserWindow | null = null
let rendererReady = false
let pendingOpenPath: string | null = process.env.PRESENT_OPEN?.trim() || null

/** Dev: repo `build/`. Packaged: Electron `resources/` (extraResources / builder). */
function resolveAppIconPath(): string | undefined {
  const names =
    process.platform === 'darwin'
      ? ['icon.icns', 'icon.png']
      : process.platform === 'win32'
        ? ['icon.ico', 'icon.png']
        : ['icon.png', 'icon.ico', 'icon.icns']
  const dirs = [
    process.resourcesPath,
    path.join(__dirname, '../build'),
    path.join(__dirname, '../resources'),
  ]
  for (const dir of dirs) {
    if (!dir) continue
    for (const name of names) {
      const candidate = path.join(dir, name)
      if (existsSync(candidate)) return candidate
    }
  }
  return undefined
}

function applyDockIcon() {
  if (process.platform !== 'darwin' || !app.dock) return
  const names = ['icon.png', 'icon.icns']
  const dirs = [
    process.resourcesPath,
    path.join(__dirname, '../build'),
    path.join(__dirname, '../resources'),
  ]
  for (const dir of dirs) {
    if (!dir) continue
    for (const name of names) {
      const candidate = path.join(dir, name)
      if (!existsSync(candidate)) continue
      const image = nativeImage.createFromPath(candidate)
      if (!image.isEmpty()) {
        app.dock.setIcon(image)
        return
      }
    }
  }
}

function assertTrustedIpc(event: Electron.IpcMainInvokeEvent) {
  const contents = mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null
  if (!isTrustedIpcSender(event.sender, contents, !contents)) {
    throw new Error('Untrusted IPC sender.')
  }
}

function assertTrustedUiIpc(event: Electron.IpcMainInvokeEvent) {
  const contents = mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null
  if (!isTrustedUiIpcSender(event.sender, contents, getHtmlOverlayContents(), !contents)) {
    throw new Error('Untrusted IPC sender.')
  }
}

function isHtmlOverlayUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (process.env.VITE_DEV_SERVER_URL) {
      const dev = new URL(process.env.VITE_DEV_SERVER_URL)
      return parsed.origin === dev.origin && parsed.pathname.endsWith('/html-overlay.html')
    }
    return parsed.protocol === 'file:' && parsed.pathname.endsWith('/html-overlay.html')
  } catch {
    return false
  }
}

async function loadHtmlOverlay(win: BrowserWindow) {
  if (process.env.VITE_DEV_SERVER_URL) {
    const base = process.env.VITE_DEV_SERVER_URL.replace(/\/$/, '')
    await win.loadURL(`${base}/html-overlay.html`)
    return
  }
  await win.loadFile(path.join(process.env.DIST!, 'html-overlay.html'))
}

function hardenWebContents(contents: Electron.WebContents) {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const blockDisallowed = (event: { preventDefault: () => void }, url: string) => {
    if (
      !isAllowedRendererNavigation(url, {
        distDir: process.env.DIST,
        devServerUrl: process.env.VITE_DEV_SERVER_URL,
      })
    ) {
      event.preventDefault()
    }
  }
  contents.on('will-navigate', (event, url) => {
    if (
      isActiveHtmlGuestUrl(url) &&
      (!mainWindow || contents !== mainWindow.webContents)
    ) {
      return
    }
    if (isHtmlOverlayUrl(url)) return
    blockDisallowed(event, url)
  })
  contents.on('will-redirect', (event, url) => {
    if (isHtmlOverlayUrl(url) || isActiveHtmlGuestUrl(url)) return
    blockDisallowed(event, url)
  })
  contents.on('will-frame-navigate', (event) => {
    if (isActiveHtmlGuestUrl(event.url) || isHtmlOverlayUrl(event.url)) return
    blockDisallowed(event, event.url)
  })
  contents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
}

async function sendOpen(filePath: string) {
  let safePath: string
  try {
    safePath = await assertReadablePresentationPath(filePath)
  } catch {
    return
  }
  // Remember folder for the next Open dialog (local files only).
  void rememberOpenDirectoryFromFile(safePath)
  if (!mainWindow || mainWindow.isDestroyed()) {
    pendingOpenPath = safePath
    return
  }
  if (!rendererReady) {
    pendingOpenPath = safePath
    return
  }
  mainWindow.webContents.send('present:file-opened', safePath)
}

function windowChromeOptions(): Electron.BrowserWindowConstructorOptions {
  if (process.platform === 'darwin') {
    return {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 14, y: 14 },
    }
  }
  if (process.platform === 'win32') {
    // Custom titlebar without mac traffic-light inset; native caption via overlay.
    return {
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: '#0c0b0a',
        symbolColor: '#e8e4dc',
        height: 36,
      },
    }
  }
  return { titleBarStyle: 'hidden' }
}

function createWindow() {
  rendererReady = false
  const icon = resolveAppIconPath()
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'Present',
    backgroundColor: '#0c0b0a',
    ...windowChromeOptions(),
    ...(icon ? { icon } : {}),
    // Stay on the display where the window was created / currently lives.
    // Do not set fullscreenable tricks or multi-display presenter mode.
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      navigateOnDragDrop: false,
    },
  })

  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    const tag = ['verbose', 'info', 'warning', 'error'][level] ?? String(level)
    console.log(`[renderer:${tag}] ${message} (${sourceId}:${line})`)
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    mainWindow.loadFile(path.join(process.env.DIST!, 'index.html'))
  }

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('present:fullscreen-changed', true)
    setFullscreenMenuLabel(true)
    // Renderer re-asserts keep-awake (deck ∧ fullscreen) after this event.
    syncHtmlGuestWindow()
  })
  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('present:fullscreen-changed', false)
    setFullscreenMenuLabel(false)
    // Windowed: never hold a display-sleep blocker (do not wait on renderer).
    stopPresentPowerBlocker()
    syncHtmlGuestWindow()
  })
  mainWindow.on('move', () => syncHtmlGuestWindow())
  mainWindow.on('resize', () => syncHtmlGuestWindow())

  mainWindow.on('closed', () => {
    stopPresentPowerBlocker()
    closeHtmlGuest()
    setHtmlGuestHost(null, null)
    mainWindow = null
    rendererReady = false
  })

  setHtmlGuestHost(
    mainWindow,
    (channel, payload) => {
      if (!mainWindow || mainWindow.isDestroyed()) return
      mainWindow.webContents.send(channel, payload)
    },
    loadHtmlOverlay,
  )
}

function setFullscreenMenuLabel(isFullscreen: boolean) {
  const item = Menu.getApplicationMenu()?.getMenuItemById('present-toggle-fullscreen')
  if (item) item.label = isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'
}

function buildMenu() {
  const isMac = process.platform === 'darwin'
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Open…',
          accelerator: 'CmdOrCtrl+O',
          click: () => {
            void openPresentationDialog().then((filePath) => {
              if (filePath) void sendOpen(filePath)
            })
          },
        },
        {
          label: 'Open Link…',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => {
            mainWindow?.webContents.send('present:open-google-slides')
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    // Required for Cmd/Ctrl+C/V/X/A in renderer inputs (e.g. Link / Google Slides URL dialog).
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        ...(isMac ? [{ role: 'pasteAndMatchStyle' as const }] : []),
        { role: 'delete' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Toggle Filmstrip',
          accelerator: 'CmdOrCtrl+\\',
          click: () => {
            mainWindow?.webContents.send('present:toggle-filmstrip')
          },
        },
        {
          id: 'present-toggle-fullscreen',
          label: mainWindow?.isFullScreen() ? 'Exit Full Screen' : 'Enter Full Screen',
          accelerator: 'Ctrl+Cmd+F',
          click: () => {
            // Fullscreen on the *current* display only — never relocate the window.
            if (!mainWindow) return
            mainWindow.setFullScreen(!mainWindow.isFullScreen())
          },
        },
        ...(!app.isPackaged || process.env.PRESENT_DEVTOOLS === '1'
          ? [
              { type: 'separator' as const },
              { role: 'reload' as const },
              { role: 'toggleDevTools' as const },
            ]
          : []),
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'GitHub',
          click: () => {
            void shell.openExternal('https://github.com/tharvei/Present')
          },
        },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function openDialogFilters(): Electron.FileFilter[] {
  // Keynote (.key) is a macOS open path (Keynote.app). Markdown is on every platform.
  // LibreOffice may still convert .key via read-file when soffice exists — not advertised here.
  const filters: Electron.FileFilter[] = [
    {
      name: 'Presentations',
      extensions:
        process.platform === 'darwin'
          ? ['pptx', 'pdf', 'md', 'markdown', 'html', 'htm', 'key']
          : ['pptx', 'pdf', 'md', 'markdown', 'html', 'htm'],
    },
    { name: 'PowerPoint', extensions: ['pptx'] },
    { name: 'PDF', extensions: ['pdf'] },
    { name: 'Markdown', extensions: ['md', 'markdown'] },
    { name: 'HTML', extensions: ['html', 'htm'] },
  ]
  if (process.platform === 'darwin') {
    filters.push({ name: 'Keynote', extensions: ['key'] })
  }
  return filters
}

async function openPresentationDialog(): Promise<string | null> {
  if (!mainWindow) return null
  const lastDir = await readLastOpenDirectory()
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open presentation',
    properties: ['openFile'],
    filters: openDialogFilters(),
    // First launch / missing folder → omit defaultPath (OS default).
    ...(lastDir ? { defaultPath: lastDir } : {}),
  })
  if (result.canceled || result.filePaths.length === 0) return null
  const chosen = result.filePaths[0]
  const safePath = await assertReadablePresentationPath(chosen)
  void rememberOpenDirectoryFromFile(safePath)
  // Return the path only — the titlebar Open handler loads it from the invoke
  // result. Menu / ⌘O callers broadcast via sendOpen after this resolves.
  return safePath
}

app.whenReady().then(() => {
  void ensureHtmlGuestProtocol()
  app.on('web-contents-created', (_event, contents) => {
    // Full navigation allowlist on app windows only — DevTools is type "remote".
    if (contents.getType() === 'window') {
      hardenWebContents(contents)
      return
    }
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-attach-webview', (event) => {
      event.preventDefault()
    })
  })
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    const fromMain = Boolean(mainWindow && !mainWindow.isDestroyed() && wc === mainWindow.webContents)
    const fromOverlay = Boolean(wc && wc === getHtmlOverlayContents())
    callback((fromMain || fromOverlay) && permission === 'media')
  })
  session.defaultSession.setPermissionCheckHandler((wc, permission) => {
    const fromMain = Boolean(
      mainWindow && !mainWindow.isDestroyed() && wc && wc === mainWindow.webContents,
    )
    const fromOverlay = Boolean(wc && wc === getHtmlOverlayContents())
    return (fromMain || fromOverlay) && permission === 'media'
  })

  applyDockIcon()
  buildMenu()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  stopPresentPowerBlocker()
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  stopPresentPowerBlocker()
})

ipcMain.handle('present:renderer-ready', async (event) => {
  assertTrustedIpc(event)
  rendererReady = true
  const queued = pendingOpenPath
  pendingOpenPath = null
  if (!queued) return null
  try {
    // Return the queued path once; the renderer loads it directly (avoid double event).
    return await assertReadablePresentationPath(queued)
  } catch {
    return null
  }
})

ipcMain.handle('present:open-dialog', async (event) => {
  assertTrustedIpc(event)
  return openPresentationDialog()
})

ipcMain.handle('present:open-path', async (event, filePath: string) => {
  assertTrustedIpc(event)
  const safePath = await assertReadablePresentationPath(filePath)
  await sendOpen(safePath)
  return safePath
})

ipcMain.handle('present:read-file', async (event, filePath: string) => {
  assertTrustedIpc(event)
  const safePath = await assertReadablePresentationPath(filePath)
  // Keynote → PPTX via Keynote.app (or LibreOffice fallback); renderer opens as PPTX.
  if (isKeynotePath(safePath)) {
    return convertKeynoteToPptx(safePath)
  }
  const buf = await fs.readFile(safePath)
  // Return a Uint8Array (not a sliced ArrayBuffer view) — clones cleanly over IPC.
  return new Uint8Array(buf)
})

ipcMain.handle('present:keynote-status', async (event) => {
  assertTrustedIpc(event)
  return getKeynoteStatus()
})

ipcMain.handle('present:fetch-google-slides', async (event, rawUrl: string) => {
  assertTrustedIpc(event)
  // v0.3.0: public / anyone-with-link export only (no Google OAuth).
  return fetchPublicGoogleSlidesPptx(rawUrl)
})

ipcMain.handle('present:toggle-fullscreen', (event) => {
  assertTrustedIpc(event)
  if (!mainWindow) return false
  // Explicitly keep window on its current display.
  mainWindow.setFullScreen(!mainWindow.isFullScreen())
  return mainWindow.isFullScreen()
})

ipcMain.handle('present:is-fullscreen', (event) => {
  assertTrustedIpc(event)
  return mainWindow?.isFullScreen() ?? false
})

ipcMain.handle('present:request-camera', async (event) => {
  assertTrustedUiIpc(event)
  if (process.platform === 'darwin') {
    const status = systemPreferences.getMediaAccessStatus('camera')
    if (status === 'granted') return true
    if (status === 'denied' || status === 'restricted') return false
    return systemPreferences.askForMediaAccess('camera')
  }
  return true
})

ipcMain.handle('present:soffice-status', async (event) => {
  assertTrustedIpc(event)
  return getSofficeStatus()
})

ipcMain.handle('present:set-presenting', (event, active: unknown) => {
  assertTrustedIpc(event)
  return setPresentingActive(Boolean(active))
})

ipcMain.handle('present:present-power-status', (event) => {
  assertTrustedIpc(event)
  return getPresentPowerStatus()
})

ipcMain.handle('present:convert-pptx-pdf', async (event, bytes: Uint8Array) => {
  assertTrustedIpc(event)
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    throw new Error('Missing PPTX bytes for LibreOffice conversion.')
  }
  // Hard cap — matches presentation path / Extend parse limit.
  if (bytes.byteLength > MAX_PRESENTATION_BYTES) {
    throw new Error('Presentation is too large to rasterize.')
  }
  return convertPptxToPdf(bytes)
})

ipcMain.handle('present:pdfjs-resource', async (event, kind: unknown, filename: unknown) => {
  assertTrustedIpc(event)
  return readPdfjsResource(kind, filename, process.env.DIST)
})

ipcMain.handle('present:html-guest-open', async (event, filePath: unknown) => {
  assertTrustedIpc(event)
  closeHtmlGuest()
  return openHtmlGuest(filePath)
})

ipcMain.handle('present:html-guest-close', (event) => {
  assertTrustedIpc(event)
  closeHtmlGuest()
})

ipcMain.handle('present:html-guest-goto', async (event, index: unknown) => {
  assertTrustedIpc(event)
  await htmlGuestGoTo(index)
})

ipcMain.handle('present:html-guest-layout', (event, bounds: unknown, overlay: unknown) => {
  assertTrustedIpc(event)
  setHtmlGuestLayout(bounds, overlay)
})

ipcMain.handle('present:html-overlay-event', (event, payload: unknown) => {
  assertTrustedUiIpc(event)
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.webContents.send('present:html-overlay-event', payload)
})
