/**
 * Directory-scoped resolution for the HTML guest protocol.
 * Every request is realpath'd; `..` and symlink escapes are rejected.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { isPathInsideDir } from './renderer-navigation'

export const HTML_GUEST_SCHEME = 'present-html'
export const HTML_GUEST_PARTITION = 'present-html-guest'

export const HTML_GUEST_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'self'",
  "style-src 'unsafe-inline' 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "worker-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
}

export function mimeForGuestPath(filePath: string): string {
  return MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream'
}

export function isHtmlGuestUrl(url: string, token: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === `${HTML_GUEST_SCHEME}:` && parsed.hostname === token
  } catch {
    return false
  }
}

export function guestDocumentUrl(token: string, fileName: string): string {
  return `${HTML_GUEST_SCHEME}://${token}/${encodeURIComponent(fileName)}`
}

/** Decode a guest request into a relative path under the deck directory. */
export function relativePathFromGuestUrl(url: string, token: string): string | null {
  if (!isHtmlGuestUrl(url, token)) return null
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(url) || /%2e%2e/i.test(url)) return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.username || parsed.password) return null
  let pathname = parsed.pathname || '/'
  try {
    pathname = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (pathname.includes('\0')) return null
  const trimmed = pathname.replace(/^\/+/, '')
  if (!trimmed || trimmed === '.') return ''
  if (trimmed.split(/[/\\]/).some((part) => part === '..')) return null
  return trimmed
}

export async function resolveGuestAssetPath(
  scopeDir: string,
  entryFile: string,
  relativePath: string,
): Promise<string> {
  const scopeReal = await fs.realpath(scopeDir)
  const candidate =
    relativePath === ''
      ? entryFile
      : path.resolve(scopeReal, relativePath)
  let real: string
  try {
    real = await fs.realpath(candidate)
  } catch {
    throw new Error('Guest asset not found.')
  }
  if (!isPathInsideDir(scopeReal, real)) {
    throw new Error('Guest asset is outside the deck directory.')
  }
  const st = await fs.stat(real)
  if (!st.isFile()) {
    throw new Error('Guest asset is not a file.')
  }
  return real
}

export function isAllowedGuestNavigation(url: string, token: string): boolean {
  if (url === 'about:blank') return true
  return isHtmlGuestUrl(url, token)
}

export function isBlockedGuestNetworkUrl(url: string): boolean {
  const lower = url.trim().toLowerCase()
  if (lower.startsWith(`${HTML_GUEST_SCHEME}:`)) return false
  if (lower.startsWith('devtools:')) return false
  if (lower.startsWith('blob:')) return false
  if (lower.startsWith('data:')) return false
  if (lower.startsWith('about:')) return false
  return true
}
