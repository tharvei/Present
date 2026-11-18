/**
 * macOS-only repair: incomplete @electron/get + extract-zip can leave
 * Electron.app without Frameworks. Windows/Linux use electron's own install.js
 * during the electron package install — do not re-import it here (Windows
 * absolute paths are not valid ESM import specifiers without file://).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import os from 'node:os'

if (process.platform !== 'darwin') {
  process.exit(0)
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const electronDir = path.join(root, 'node_modules', 'electron')
const pathFile = path.join(electronDir, 'path.txt')
const distDir = path.join(electronDir, 'dist')
const macBinary = path.join(
  electronDir,
  'dist',
  'Electron.app',
  'Contents',
  'MacOS',
  'Electron',
)
const framework = path.join(
  electronDir,
  'dist',
  'Electron.app',
  'Contents',
  'Frameworks',
  'Electron Framework.framework',
)

function writePathTxt() {
  // Electron's path loader does not trim; avoid a trailing newline.
  fs.writeFileSync(pathFile, 'Electron.app/Contents/MacOS/Electron')
}

function findCachedZip() {
  const cacheRoot = path.join(os.homedir(), 'Library', 'Caches', 'electron')
  if (!fs.existsSync(cacheRoot)) return null
  const entries = fs.readdirSync(cacheRoot, { withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const dir = path.join(cacheRoot, entry.name)
    const zip = fs.readdirSync(dir).find((f) => f.endsWith('.zip'))
    if (zip) return path.join(dir, zip)
  }
  return null
}

if (fs.existsSync(macBinary) && fs.existsSync(framework)) {
  if (!fs.existsSync(pathFile)) writePathTxt()
  process.exit(0)
}

// Incomplete extract from @electron/get + extract-zip has been observed;
// fall back to system unzip from the local cache when Frameworks are missing.
const zip = findCachedZip()
if (zip) {
  fs.rmSync(distDir, { recursive: true, force: true })
  fs.mkdirSync(distDir, { recursive: true })
  execFileSync('unzip', ['-q', zip, '-d', distDir], { stdio: 'inherit' })
  writePathTxt()
  console.log('Restored Electron dist from cache via unzip.')
  process.exit(0)
}

const installJs = path.join(electronDir, 'install.js')
if (fs.existsSync(installJs)) {
  await import(pathToFileURL(installJs).href)
}
