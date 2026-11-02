import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  session,
  shell,
  systemPreferences,
} from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import {
  GOOGLE_SLIDES_SHARE_HINT,
  googleSlidesDisplayName,
  googleSlidesExportPptxUrls,
  isPptxZip,
  parseGoogleSlidesUrl,
} from '../src/lib/google-slides'
import {
  clearGoogleTokens,
  ensureGoogleClientConfigTemplate,
  ensureGoogleSignIn,
  exportDrivePptx,
  getGoogleAuthStatus,
  googleConfigPath,
  revealGoogleConfigFolder,
} from './google-oauth'
import { convertPptxToPdf, getSofficeStatus } from './libreoffice'
import {
  readLastOpenDirectory,
  rememberOpenDirectoryFromFile,
} from './last-open-dir'
import { assertReadablePresentationPath } from './safe-path'
import { MAX_PRESENTATION_BYTES } from '../src/lib/presentation-limits'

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
  const names = process.platform === 'darwin' ? ['icon.icns', 'icon.png'] : ['icon.png', 'icon.icns']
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

function isAllowedRendererNavigation(url: string): boolean {
  const devServer = process.env.VITE_DEV_SERVER_URL
  if (devServer && (url === devServer || url.startsWith(`${devServer}/`))) return true
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'file:') return false
    const dist = process.env.DIST
    if (!dist) return false
    const filePath = fileURLToPath(parsed)
    const rel = path.relative(path.resolve(dist), filePath)
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
  } catch {
    return false
  }
}

function sendOpen(filePath: string) {
  // Remember folder for the next Open dialog (local files only).
  void rememberOpenDirectoryFromFile(filePath)
  if (!mainWindow || mainWindow.isDestroyed()) {
    pendingOpenPath = filePath
    return
  }
  if (!rendererReady) {
    pendingOpenPath = filePath
    return
  }
  mainWindow.webContents.send('present:file-opened', filePath)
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
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 14 },
    ...(icon ? { icon } : {}),
    // Stay on the display where the window was created / currently lives.
    // Do not set fullscreenable tricks or multi-display presenter mode.
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  })

  // Deny popups / unexpected navigations (defense in depth if renderer is compromised).
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedRendererNavigation(url)) event.preventDefault()
  })
  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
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
  })
  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('present:fullscreen-changed', false)
    setFullscreenMenuLabel(false)
  })

  mainWindow.on('closed', () => {
    mainWindow = null
    rendererReady = false
  })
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
              if (filePath) sendOpen(filePath)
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
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
      ],
    },
    {
      label: 'Account',
      submenu: [
        {
          label: 'Sign in with Google…',
          click: () => {
            void ensureGoogleSignIn().catch((err) => {
              dialog.showErrorBox(
                'Google sign-in',
                err instanceof Error ? err.message : String(err),
              )
            })
          },
        },
        {
          label: 'Sign out of Google',
          click: () => {
            void clearGoogleTokens()
          },
        },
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

async function openPresentationDialog(): Promise<string | null> {
  if (!mainWindow) return null
  const lastDir = await readLastOpenDirectory()
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open presentation',
    properties: ['openFile'],
    filters: [
      { name: 'Presentations', extensions: ['pptx', 'pdf'] },
      { name: 'PowerPoint', extensions: ['pptx'] },
      { name: 'PDF', extensions: ['pdf'] },
    ],
    // First launch / missing folder → omit defaultPath (OS default).
    ...(lastDir ? { defaultPath: lastDir } : {}),
  })
  if (result.canceled || result.filePaths.length === 0) return null
  const chosen = result.filePaths[0]
  void rememberOpenDirectoryFromFile(chosen)
  // Return the path only — the titlebar Open handler loads it from the invoke
  // result. Menu / ⌘O callers broadcast via sendOpen after this resolves.
  return chosen
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    const fromOurWindow = Boolean(mainWindow && !mainWindow.isDestroyed() && wc === mainWindow.webContents)
    callback(fromOurWindow && permission === 'media')
  })
  session.defaultSession.setPermissionCheckHandler((wc, permission) => {
    const fromOurWindow = Boolean(
      mainWindow && !mainWindow.isDestroyed() && wc && wc === mainWindow.webContents,
    )
    return fromOurWindow && permission === 'media'
  })

  applyDockIcon()
  buildMenu()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('present:renderer-ready', () => {
  rendererReady = true
  const queued = pendingOpenPath
  pendingOpenPath = null
  // Return the queued path once; the renderer loads it directly (avoid double event).
  return queued
})

ipcMain.handle('present:open-dialog', async () => openPresentationDialog())

ipcMain.handle('present:open-path', async (_event, filePath: string) => {
  const safePath = await assertReadablePresentationPath(filePath)
  sendOpen(safePath)
  return safePath
})

ipcMain.handle('present:read-file', async (_event, filePath: string) => {
  const safePath = await assertReadablePresentationPath(filePath)
  const buf = await fs.readFile(safePath)
  // Return a Uint8Array (not a sliced ArrayBuffer view) — clones cleanly over IPC.
  return new Uint8Array(buf)
})

ipcMain.handle('present:fetch-google-slides', async (_event, rawUrl: string) => {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    throw new Error('Paste a Google Slides URL.')
  }
  const ref = parseGoogleSlidesUrl(rawUrl)
  if (!ref) {
    throw new Error(
      'Unrecognized Google Slides URL. Use a Share / Drive link like https://docs.google.com/presentation/d/FILE_ID/… or https://drive.google.com/file/d/FILE_ID/…',
    )
  }

  let exportUrls: string[]
  try {
    exportUrls = googleSlidesExportPptxUrls(ref)
  } catch (err) {
    throw err instanceof Error ? err : new Error(String(err))
  }

  const headers = {
    Accept:
      'application/vnd.openxmlformats-officedocument.presentationml.presentation,application/octet-stream,*/*',
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  }

  let lastStatus = 0
  let sawAuthWall = false

  for (const exportUrl of exportUrls) {
    const response = await fetch(exportUrl, { redirect: 'follow', headers })
    lastStatus = response.status

    // Restricted decks often return 401/403; some share states surface as 404 on export.
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      sawAuthWall = true
      continue
    }
    if (!response.ok) continue

    const buffer = Buffer.from(await response.arrayBuffer())
    if (!isPptxZip(buffer)) {
      sawAuthWall = true
      continue
    }

    const disposition = response.headers.get('content-disposition') ?? ''
    const titleMatch =
      /filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i.exec(disposition)
    const rawTitle = decodeURIComponent(
      (titleMatch?.[1] || titleMatch?.[2] || titleMatch?.[3] || '').trim(),
    )

    return {
      bytes: new Uint8Array(buffer),
      fileId: ref.fileId,
      sourceUrl: ref.sourceUrl,
      fileName: googleSlidesDisplayName(ref, rawTitle || undefined),
    }
  }

  // Private / restricted: Drive export with the signed-in Google account.
  if (sawAuthWall || lastStatus === 401 || lastStatus === 403 || lastStatus === 404) {
    try {
      const authed = await exportDrivePptx(ref.fileId, { interactiveSignIn: true })
      return {
        bytes: authed.bytes,
        fileId: ref.fileId,
        sourceUrl: ref.sourceUrl,
        fileName: authed.fileName || googleSlidesDisplayName(ref),
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      throw new Error(`${detail}\n\n${GOOGLE_SLIDES_SHARE_HINT}`)
    }
  }
  throw new Error(
    `Google Slides export failed (HTTP ${lastStatus || 'unknown'}). ${GOOGLE_SLIDES_SHARE_HINT}`,
  )
})

ipcMain.handle('present:google-auth-status', async () => getGoogleAuthStatus())

ipcMain.handle('present:google-sign-in', async () => ensureGoogleSignIn())

ipcMain.handle('present:google-sign-out', async () => {
  await clearGoogleTokens()
  return getGoogleAuthStatus()
})

ipcMain.handle('present:google-copy-config-path', () => {
  const p = googleConfigPath()
  clipboard.writeText(p)
  return p
})

ipcMain.handle('present:google-reveal-config', async () => {
  await ensureGoogleClientConfigTemplate()
  return revealGoogleConfigFolder()
})

ipcMain.handle('present:google-write-client-template', async () => ensureGoogleClientConfigTemplate())

ipcMain.handle('present:toggle-fullscreen', () => {
  if (!mainWindow) return false
  // Explicitly keep window on its current display.
  mainWindow.setFullScreen(!mainWindow.isFullScreen())
  return mainWindow.isFullScreen()
})

ipcMain.handle('present:is-fullscreen', () => mainWindow?.isFullScreen() ?? false)

ipcMain.handle('present:request-camera', async () => {
  if (process.platform === 'darwin') {
    const status = systemPreferences.getMediaAccessStatus('camera')
    if (status === 'granted') return true
    if (status === 'denied' || status === 'restricted') return false
    return systemPreferences.askForMediaAccess('camera')
  }
  return true
})

ipcMain.handle('present:soffice-status', async () => getSofficeStatus())

ipcMain.handle('present:convert-pptx-pdf', async (_event, bytes: Uint8Array) => {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    throw new Error('Missing PPTX bytes for LibreOffice conversion.')
  }
  // Hard cap — matches presentation path / Extend parse limit.
  if (bytes.byteLength > MAX_PRESENTATION_BYTES) {
    throw new Error('Presentation is too large to rasterize.')
  }
  return convertPptxToPdf(bytes)
})
