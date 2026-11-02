import { clipboard, contextBridge, ipcRenderer } from 'electron'

export type GoogleSlidesFetchResult = {
  bytes: Uint8Array
  fileId: string
  sourceUrl: string
  fileName: string
}

export type GoogleAuthStatus = {
  configured: boolean
  signedIn: boolean
  email: string | null
  safeStorageAvailable: boolean
  configPath: string
  hint: string | null
}

export type PresentApi = {
  ready: () => Promise<string | null>
  openDialog: () => Promise<string | null>
  openPath: (filePath: string) => Promise<string>
  readFile: (filePath: string) => Promise<Uint8Array>
  /** Download Google Slides as PPTX (anonymous export, then OAuth Drive export). */
  fetchGoogleSlides: (url: string) => Promise<GoogleSlidesFetchResult>
  googleAuthStatus: () => Promise<GoogleAuthStatus>
  googleSignIn: () => Promise<GoogleAuthStatus>
  googleSignOut: () => Promise<GoogleAuthStatus>
  googleCopyConfigPath: () => Promise<string>
  googleRevealConfig: () => Promise<string>
  googleWriteClientTemplate: () => Promise<{ configPath: string; created: boolean }>
  /** Sync clipboard text (Edit menu paste + Slides dialog Cmd/Ctrl+V). */
  readClipboardText: () => string
  toggleFullscreen: () => Promise<boolean>
  isFullscreen: () => Promise<boolean>
  /** macOS camera TCC prompt (and Electron media permission). */
  requestCameraAccess: () => Promise<boolean>
  sofficeStatus: () => Promise<{ available: boolean; path: string | null; hint: string | null }>
  /** LibreOffice headless PPTX → PDF for Raster stage. */
  convertPptxToPdf: (bytes: Uint8Array) => Promise<Uint8Array>
  onFileOpened: (cb: (filePath: string) => void) => () => void
  onToggleFilmstrip: (cb: () => void) => () => void
  onOpenGoogleSlides: (cb: () => void) => () => void
  /** Fired when Electron enter/leave-full-screen changes (menu, F, traffic lights, etc.). */
  onFullscreenChange: (cb: (fullscreen: boolean) => void) => () => void
}

const api: PresentApi = {
  ready: () => ipcRenderer.invoke('present:renderer-ready'),
  openDialog: () => ipcRenderer.invoke('present:open-dialog'),
  openPath: (filePath: string) => ipcRenderer.invoke('present:open-path', filePath),
  readFile: (filePath: string) => ipcRenderer.invoke('present:read-file', filePath),
  fetchGoogleSlides: (url) => ipcRenderer.invoke('present:fetch-google-slides', url),
  googleAuthStatus: () => ipcRenderer.invoke('present:google-auth-status'),
  googleSignIn: () => ipcRenderer.invoke('present:google-sign-in'),
  googleSignOut: () => ipcRenderer.invoke('present:google-sign-out'),
  googleCopyConfigPath: () => ipcRenderer.invoke('present:google-copy-config-path'),
  googleRevealConfig: () => ipcRenderer.invoke('present:google-reveal-config'),
  googleWriteClientTemplate: () => ipcRenderer.invoke('present:google-write-client-template'),
  readClipboardText: () => clipboard.readText(),
  toggleFullscreen: () => ipcRenderer.invoke('present:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('present:is-fullscreen'),
  requestCameraAccess: () => ipcRenderer.invoke('present:request-camera'),
  sofficeStatus: () => ipcRenderer.invoke('present:soffice-status'),
  convertPptxToPdf: (bytes) => ipcRenderer.invoke('present:convert-pptx-pdf', bytes),
  onFileOpened: (cb) => {
    const handler = (_: Electron.IpcRendererEvent, filePath: string) => cb(filePath)
    ipcRenderer.on('present:file-opened', handler)
    return () => ipcRenderer.removeListener('present:file-opened', handler)
  },
  onToggleFilmstrip: (cb) => {
    const handler = () => cb()
    ipcRenderer.on('present:toggle-filmstrip', handler)
    return () => ipcRenderer.removeListener('present:toggle-filmstrip', handler)
  },
  onOpenGoogleSlides: (cb) => {
    const handler = () => cb()
    ipcRenderer.on('present:open-google-slides', handler)
    return () => ipcRenderer.removeListener('present:open-google-slides', handler)
  },
  onFullscreenChange: (cb) => {
    const handler = (_: Electron.IpcRendererEvent, fullscreen: boolean) => cb(Boolean(fullscreen))
    ipcRenderer.on('present:fullscreen-changed', handler)
    return () => ipcRenderer.removeListener('present:fullscreen-changed', handler)
  },
}

contextBridge.exposeInMainWorld('present', api)
