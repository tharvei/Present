/**
 * Allow renderer navigations only to the Vite dev server origin or the
 * packaged `dist/` tree. Used for will-navigate, will-redirect, and
 * will-frame-navigate.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export function isPathInsideDir(parent: string, child: string): boolean {
  const root = path.resolve(parent)
  const target = path.resolve(child)
  const rel = path.relative(root, target)
  if (rel === '') return true
  if (rel.startsWith('..') || path.isAbsolute(rel)) return false
  if (process.platform === 'win32') {
    const rootLower = root.toLowerCase()
    const targetLower = target.toLowerCase()
    return targetLower === rootLower || targetLower.startsWith(`${rootLower}${path.sep}`)
  }
  return true
}

export function isAllowedRendererNavigation(
  url: string,
  options: { distDir?: string | null; devServerUrl?: string | null } = {},
): boolean {
  const devServer = options.devServerUrl ?? process.env.VITE_DEV_SERVER_URL
  if (devServer) {
    try {
      const target = new URL(url)
      const allowed = new URL(devServer)
      if (target.origin === allowed.origin) return true
    } catch {
      if (url === devServer || url.startsWith(`${devServer}/`)) return true
    }
  }
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'file:') return false
    if (parsed.username || parsed.password) return false
    const dist = options.distDir ?? process.env.DIST
    if (!dist) return false
    const filePath = fileURLToPath(parsed)
    return isPathInsideDir(dist, filePath)
  } catch {
    return false
  }
}
