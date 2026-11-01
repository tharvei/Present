import { contextBridge, ipcRenderer } from 'electron'

export type PresentApi = {
  ready: () => Promise<string | null>
  openDialog: () => Promise<string | null>
  openPath: (filePath: string) => Promise<string>
  readFile: (filePath: string) => Promise<Uint8Array>
  toggleFullscreen: () => Promise<boolean>
  isFullscreen: () => Promise<boolean>
  /** macOS camera TCC prompt (and Electron media permission). */
  requestCameraAccess: () => Promise<boolean>
  onFileOpened: (cb: (filePath: string) => void) => () => void
  onToggleFilmstrip: (cb: () => void) => () => void
}

const api: PresentApi = {
  ready: () => ipcRenderer.invoke('present:renderer-ready'),
  openDialog: () => ipcRenderer.invoke('present:open-dialog'),
  openPath: (filePath: string) => ipcRenderer.invoke('present:open-path', filePath),
  readFile: (filePath: string) => ipcRenderer.invoke('present:read-file', filePath),
  toggleFullscreen: () => ipcRenderer.invoke('present:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('present:is-fullscreen'),
  requestCameraAccess: () => ipcRenderer.invoke('present:request-camera'),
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
}

contextBridge.exposeInMainWorld('present', api)
