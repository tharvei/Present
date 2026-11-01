import { googleSlidesRecentLabel } from './google-slides'

const STORAGE_KEY = 'present.recentPaths'
export const RECENT_LIMIT = 5

export function readRecentPaths(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.length > 0)
      .slice(0, RECENT_LIMIT)
  } catch {
    return []
  }
}

export function rememberRecentPath(filePath: string): string[] {
  const normalized = filePath.trim()
  if (!normalized) return readRecentPaths()
  const next = [normalized, ...readRecentPaths().filter((p) => p !== normalized)].slice(
    0,
    RECENT_LIMIT,
  )
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore quota / private mode
  }
  return next
}

export function recentLabel(filePath: string): string {
  const slides = googleSlidesRecentLabel(filePath)
  if (slides) return slides
  const parts = filePath.split(/[/\\]/)
  return parts[parts.length - 1] || filePath
}
