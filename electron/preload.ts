import { contextBridge, ipcRenderer } from 'electron'

export type PresentApi = {
  openDialog: () => Promise<string | null>
  readFile: (filePath: string) => Promise<ArrayBuffer>
  toggleFullscreen: () => Promise<boolean>
  isFullscreen: () => Promise<boolean>
  onFileOpened: (cb: (filePath: string) => void) => () => void
  onToggleFilmstrip: (cb: () => void) => () => void
}

const api: PresentApi = {
  openDialog: () => ipcRenderer.invoke('present:open-dialog'),
  readFile: (filePath: string) => ipcRenderer.invoke('present:read-file', filePath),
  toggleFullscreen: () => ipcRenderer.invoke('present:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('present:is-fullscreen'),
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
