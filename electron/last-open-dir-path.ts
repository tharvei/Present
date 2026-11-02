import path from 'node:path'

/** Parent folder of a local presentation path, or null for URLs / blanks. */
export function directoryFromPresentationPath(filePath: string): string | null {
  const trimmed = filePath.trim()
  if (!trimmed || /^https?:\/\//i.test(trimmed)) return null
  const dir = path.dirname(path.resolve(trimmed))
  if (!path.isAbsolute(dir)) return null
  return dir
}
