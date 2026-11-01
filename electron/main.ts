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
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import {
  googleSlidesDisplayName,
  googleSlidesExportPptxUrl,
  parseGoogleSlidesUrl,
} from '../src/lib/google-slides'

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

function sendOpen(filePath: string) {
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
      sandbox: false,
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

  mainWindow.on('closed', () => {
    mainWindow = null
    rendererReady = false
  })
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
          label: 'Open Google Slides URL…',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => {
            mainWindow?.webContents.send('present:open-google-slides')
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    // Required for Cmd/Ctrl+C/V/X/A in renderer inputs (e.g. Slides URL dialog).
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
          label: 'Enter Full Screen',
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
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open presentation',
    properties: ['openFile'],
    filters: [{ name: 'PowerPoint', extensions: ['pptx'] }],
    defaultPath: path.join(__dirname, '../samples'),
  })
  if (result.canceled || result.filePaths.length === 0) return null
  // Return the path only — the titlebar Open handler loads it from the invoke
  // result. Menu / ⌘O callers broadcast via sendOpen after this resolves.
  return result.filePaths[0]
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media')
  })
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media')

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
  if (typeof filePath !== 'string' || filePath.length === 0) {
    throw new Error('Missing file path.')
  }
  await fs.access(filePath)
  sendOpen(filePath)
  return filePath
})

ipcMain.handle('present:read-file', async (_event, filePath: string) => {
  if (typeof filePath !== 'string' || filePath.length === 0) {
    throw new Error('Missing file path.')
  }
  const buf = await fs.readFile(filePath)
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
      'Unrecognized Google Slides URL. Use a Share link like https://docs.google.com/presentation/d/FILE_ID/…',
    )
  }

  let exportUrl: string
  try {
    exportUrl = googleSlidesExportPptxUrl(ref)
  } catch (err) {
    throw err instanceof Error ? err : new Error(String(err))
  }

  const response = await fetch(exportUrl, {
    redirect: 'follow',
    headers: {
      // Prefer the binary PPTX; Google still may return HTML for auth walls.
      Accept: 'application/vnd.openxmlformats-officedocument.presentationml.presentation,application/octet-stream,*/*',
    },
  })

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      'Google blocked the export (sign-in required). Share the deck as “Anyone with the link”, or download PPTX from Google Slides (File → Download) and open the file. OAuth for private decks is not wired yet — see docs/google-slides.md.',
    )
  }
  if (!response.ok) {
    throw new Error(`Google Slides export failed (HTTP ${response.status}).`)
  }

  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.byteLength < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    // HTML login / interstitials start with `<` — not a ZIP/PPTX.
    throw new Error(
      'Google returned a web page instead of a PPTX. Share the deck as “Anyone with the link” (Viewer), or download PPTX from Google Slides and open the file. Private OAuth is documented in docs/google-slides.md.',
    )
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
})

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
