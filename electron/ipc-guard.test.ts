import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isTrustedIpcSender } from './ipc-guard'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('IPC sender guard', () => {
  it('accepts only the live main window webContents', () => {
    const main = { id: 1 }
    expect(isTrustedIpcSender(main, main, false)).toBe(true)
    expect(isTrustedIpcSender({ id: 2 }, main, false)).toBe(false)
    expect(isTrustedIpcSender(main, main, true)).toBe(false)
    expect(isTrustedIpcSender(main, null, false)).toBe(false)
  })

  it('wires sender checks and navigation guards in main', () => {
    const main = readFileSync(path.join(root, 'electron/main.ts'), 'utf8')
    expect(main).toMatch(/assertTrustedIpc/)
    expect(main).toMatch(/app\.enableSandbox\(\)/)
    expect(main).toMatch(/will-redirect/)
    expect(main).toMatch(/will-frame-navigate/)
    expect(main).toMatch(/navigateOnDragDrop:\s*false/)
    expect(main).toMatch(/fetchPublicGoogleSlidesPptx/)
    expect(main).not.toMatch(/redirect:\s*'follow'/)
    expect(main).toMatch(/PRESENT_DEVTOOLS/)
    expect(main).toMatch(/present:read-clipboard-text/)
    expect(main).toMatch(/isCameraOnlyMediaPermission/)
    const preload = readFileSync(path.join(root, 'electron/preload.ts'), 'utf8')
    expect(preload).toMatch(/import \{ contextBridge, ipcRenderer \} from 'electron'/)
    expect(preload).not.toMatch(/clipboard\.readText/)
    expect(preload).toMatch(/present:read-clipboard-text/)
  })
})
