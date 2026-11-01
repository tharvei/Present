/**
 * Google Slides → PPTX via Google's export URL (no OAuth).
 * Works when the deck is reachable without sign-in (public / anyone-with-link).
 * See docs/google-slides.md for private decks and a future OAuth path.
 */

export type GoogleSlidesRef = {
  fileId: string
  /** `/d/e/…` published IDs are not PPTX-exportable. */
  kind: 'file' | 'published'
  /** Canonical URL stored in Recent. */
  sourceUrl: string
}

const BARE_ID = /^[a-zA-Z0-9_-]{25,}$/

export function isGoogleSlidesUrl(input: string): boolean {
  return parseGoogleSlidesUrl(input) !== null
}

export function parseGoogleSlidesUrl(input: string): GoogleSlidesRef | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  if (BARE_ID.test(trimmed) && !/[/:.]/.test(trimmed)) {
    return {
      fileId: trimmed,
      kind: 'file',
      sourceUrl: `https://docs.google.com/presentation/d/${trimmed}/edit`,
    }
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase()
  if (host !== 'docs.google.com' && host !== 'drive.google.com') return null

  const pathMatch = url.pathname.match(/\/presentation\/d\/(e\/)?([a-zA-Z0-9_-]+)/)
  if (pathMatch) {
    const published = Boolean(pathMatch[1])
    const fileId = pathMatch[2]
    return {
      fileId,
      kind: published ? 'published' : 'file',
      sourceUrl: published
        ? `https://docs.google.com/presentation/d/e/${fileId}/pub`
        : `https://docs.google.com/presentation/d/${fileId}/edit`,
    }
  }

  if (host === 'drive.google.com') {
    const id = url.searchParams.get('id')
    if (id && BARE_ID.test(id)) {
      return {
        fileId: id,
        kind: 'file',
        sourceUrl: `https://docs.google.com/presentation/d/${id}/edit`,
      }
    }
  }

  return null
}

/** PPTX export endpoint used by File → Download → Microsoft PowerPoint. */
export function googleSlidesExportPptxUrl(ref: GoogleSlidesRef): string {
  if (ref.kind === 'published') {
    throw new Error(
      'Published /d/e/ links cannot be exported as PPTX. Open the deck in Google Slides and copy the Share link (…/presentation/d/FILE_ID/…).',
    )
  }
  return `https://docs.google.com/presentation/d/${ref.fileId}/export/pptx`
}

export function googleSlidesDisplayName(ref: GoogleSlidesRef, titleHint?: string): string {
  const base = titleHint?.replace(/\.pptx$/i, '').trim()
  if (base) return `${base}.pptx`
  return `Google Slides ${ref.fileId.slice(0, 8)}.pptx`
}

export function googleSlidesRecentLabel(sourceUrl: string): string | null {
  const ref = parseGoogleSlidesUrl(sourceUrl)
  if (!ref) return null
  return `Slides · ${ref.fileId.slice(0, 10)}…`
}
