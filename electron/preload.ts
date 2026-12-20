import { clipboard, contextBridge, ipcRenderer } from 'electron'

export type GoogleSlidesFetchResult = {
  bytes: Uint8Array
  fileId: string
  sourceUrl: string
  fileName: string
}

export type KeynoteStatus = {
  available: boolean
  keynoteApp: boolean
  libreOffice: boolean
  hint: string | null
}

export type PresentPowerStatus = {
  active: boolean
  blockerId: number | null
  type: 'prevent-display-sleep' | null
}

export type HtmlGuestOpenResult = {
  filePath: string
  fileName: string
  url: string
  slideCount: number
  labels: string[]
  index: number
}

export type PresentApi = {
  /** Node process.platform from the main/preload process. */
  platform: NodeJS.Platform
  ready: () => Promise<string | null>
  openDialog: () => Promise<string | null>
  openPath: (filePath: string) => Promise<string>
  /** Read .pptx/.pdf/.md/.html bytes, or convert .key → PPTX bytes (Keynote/LibreOffice). */
  readFile: (filePath: string) => Promise<Uint8Array>
  /** Download Google Slides as PPTX via anonymous anyone-with-link export. */
  fetchGoogleSlides: (url: string) => Promise<GoogleSlidesFetchResult>
  /** Sync clipboard text (Edit menu paste + Slides dialog Cmd/Ctrl+V). */
  readClipboardText: () => string
  toggleFullscreen: () => Promise<boolean>
  isFullscreen: () => Promise<boolean>
  /** macOS camera TCC prompt (and Electron media permission). */
  requestCameraAccess: () => Promise<boolean>
  sofficeStatus: () => Promise<{ available: boolean; path: string | null; hint: string | null }>
  keynoteStatus: () => Promise<KeynoteStatus>
  /**
   * Keep display awake (Electron powerSaveBlocker) while deck open ∧ fullscreen.
   * Pass false for windowed / empty; main also releases on quit.
   */
  setPresenting: (active: boolean) => Promise<PresentPowerStatus>
  presentPowerStatus: () => Promise<PresentPowerStatus>
  /** LibreOffice headless PPTX → PDF for Raster stage. */
  convertPptxToPdf: (bytes: Uint8Array) => Promise<Uint8Array>
  /**
   * Read a pdf.js CMap / standard-font / wasm file from packaged dist/pdfjs
   * (or node_modules in dev). Used because file:// cannot fetch for the worker.
   */
  readPdfjsResource: (
    kind: 'cMapUrl' | 'standardFontDataUrl' | 'wasmUrl',
    filename: string,
  ) => Promise<Uint8Array>
  htmlGuestOpen: (filePath: string) => Promise<HtmlGuestOpenResult>
  htmlGuestClose: () => Promise<void>
  htmlGuestGoTo: (index: number) => Promise<void>
  htmlGuestLayout: (
    bounds: { x: number; y: number; width: number; height: number },
    overlay: unknown,
  ) => Promise<void>
  htmlOverlayEvent: (event: unknown) => Promise<void>
  onFileOpened: (cb: (filePath: string) => void) => () => void
  onToggleFilmstrip: (cb: () => void) => () => void
  onOpenGoogleSlides: (cb: () => void) => () => void
  /** Fired when Electron enter/leave-full-screen changes (menu, F, traffic lights, etc.). */
  onFullscreenChange: (cb: (fullscreen: boolean) => void) => () => void
  onHtmlGuestEvent: (cb: (event: unknown) => void) => () => void
  onHtmlOverlayState: (cb: (state: unknown) => void) => () => void
  onHtmlOverlayEvent: (cb: (event: unknown) => void) => () => void
}

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_: Electron.IpcRendererEvent, payload: T) => cb(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: PresentApi = {
  platform: process.platform,
  ready: () => ipcRenderer.invoke('present:renderer-ready'),
  openDialog: () => ipcRenderer.invoke('present:open-dialog'),
  openPath: (filePath: string) => ipcRenderer.invoke('present:open-path', filePath),
  readFile: (filePath: string) => ipcRenderer.invoke('present:read-file', filePath),
  fetchGoogleSlides: (url) => ipcRenderer.invoke('present:fetch-google-slides', url),
  readClipboardText: () => clipboard.readText(),
  toggleFullscreen: () => ipcRenderer.invoke('present:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('present:is-fullscreen'),
  requestCameraAccess: () => ipcRenderer.invoke('present:request-camera'),
  sofficeStatus: () => ipcRenderer.invoke('present:soffice-status'),
  keynoteStatus: () => ipcRenderer.invoke('present:keynote-status'),
  setPresenting: (active) => ipcRenderer.invoke('present:set-presenting', active),
  presentPowerStatus: () => ipcRenderer.invoke('present:present-power-status'),
  convertPptxToPdf: (bytes) => ipcRenderer.invoke('present:convert-pptx-pdf', bytes),
  readPdfjsResource: (kind, filename) =>
    ipcRenderer.invoke('present:pdfjs-resource', kind, filename),
  htmlGuestOpen: (filePath) => ipcRenderer.invoke('present:html-guest-open', filePath),
  htmlGuestClose: () => ipcRenderer.invoke('present:html-guest-close'),
  htmlGuestGoTo: (index) => ipcRenderer.invoke('present:html-guest-goto', index),
  htmlGuestLayout: (bounds, overlay) =>
    ipcRenderer.invoke('present:html-guest-layout', bounds, overlay),
  htmlOverlayEvent: (event) => ipcRenderer.invoke('present:html-overlay-event', event),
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
  onHtmlGuestEvent: (cb) => subscribe('present:html-guest-event', cb),
  onHtmlOverlayState: (cb) => subscribe('present:html-overlay-state', cb),
  onHtmlOverlayEvent: (cb) => subscribe('present:html-overlay-event', cb),
}

contextBridge.exposeInMainWorld('present', api)
