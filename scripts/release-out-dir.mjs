/** Shared electron-builder output dir (mac wants /tmp to avoid Documents xattrs). */
import os from 'node:os'
import path from 'node:path'

export function releaseOutDir() {
  if (process.env.PRESENT_ELECTRON_RELEASE_DIR?.trim()) {
    return process.env.PRESENT_ELECTRON_RELEASE_DIR.trim()
  }
  if (process.platform === 'win32') {
    return path.join(os.tmpdir(), 'present-electron-release')
  }
  return '/tmp/present-electron-release'
}
