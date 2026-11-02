/**
 * Persist the directory of the last locally opened presentation so the Open
 * dialog returns there next time. First launch (no stored path) omits
 * defaultPath and lets the OS pick.
 */
import { app } from 'electron'
import fs from 'node:fs/promises'
import path from 'node:path'
import { directoryFromPresentationPath } from './last-open-dir-path'

export { directoryFromPresentationPath } from './last-open-dir-path'

const FILE_NAME = 'last-open-dir.json'

type Store = { directory?: string }

function storePath(): string {
  return path.join(app.getPath('userData'), FILE_NAME)
}

export async function readLastOpenDirectory(): Promise<string | undefined> {
  try {
    const raw = await fs.readFile(storePath(), 'utf8')
    const parsed = JSON.parse(raw) as Store
    if (typeof parsed.directory !== 'string' || parsed.directory.length === 0) {
      return undefined
    }
    const resolved = path.resolve(parsed.directory)
    const st = await fs.stat(resolved)
    if (!st.isDirectory()) return undefined
    return resolved
  } catch {
    return undefined
  }
}

export async function rememberOpenDirectoryFromFile(filePath: string): Promise<void> {
  const directory = directoryFromPresentationPath(filePath)
  if (!directory) return
  try {
    const st = await fs.stat(directory)
    if (!st.isDirectory()) return
    const payload: Store = { directory }
    await fs.writeFile(storePath(), `${JSON.stringify(payload)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    })
  } catch {
    // ignore missing dirs / read-only userData
  }
}
