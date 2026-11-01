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

/** Google file IDs are usually 25–44 chars; allow a slightly wider band. */
const FILE_ID = /^[a-zA-Z0-9_-]{20,128}$/

export function isGoogleSlidesUrl(input: string): boolean {
  return parseGoogleSlidesUrl(input) !== null
}

export function parseGoogleSlidesUrl(input: string): GoogleSlidesRef | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  if (FILE_ID.test(trimmed) && !/[/:.]/.test(trimmed)) {
    return fileRef(trimmed)
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase()
  if (
    host !== 'docs.google.com' &&
    host !== 'drive.google.com' &&
    host !== 'drive.usercontent.google.com'
  ) {
    return null
  }

  // /presentation/d/FILE_ID/… or /presentation/d/e/PUB_ID/…
  const presentationMatch = url.pathname.match(
    /\/presentation\/d\/(?:(e)\/)?([a-zA-Z0-9_-]+)/i,
  )
  if (presentationMatch) {
    const published = Boolean(presentationMatch[1])
    const fileId = presentationMatch[2]
    if (!FILE_ID.test(fileId)) return null
    if (published) {
      return {
        fileId,
        kind: 'published',
        sourceUrl: `https://docs.google.com/presentation/d/e/${fileId}/pub`,
      }
    }
    return fileRef(fileId)
  }

  // Drive file links: /file/d/FILE_ID/…
  const fileMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i)
  if (fileMatch && FILE_ID.test(fileMatch[1])) {
    return fileRef(fileMatch[1])
  }

  // open?id= / uc?id= / any ?id= query on Drive/Docs hosts
  const queryId = url.searchParams.get('id')
  if (queryId && FILE_ID.test(queryId)) {
    return fileRef(queryId)
  }

  return null
}

function fileRef(fileId: string): GoogleSlidesRef {
  return {
    fileId,
    kind: 'file',
    sourceUrl: `https://docs.google.com/presentation/d/${fileId}/edit`,
  }
}

/** Ordered PPTX export candidates (path form first — matches File → Download). */
export function googleSlidesExportPptxUrls(ref: GoogleSlidesRef): string[] {
  if (ref.kind === 'published') {
    throw new Error(
      'Published /d/e/ links cannot be exported as PPTX. Open the deck in Google Slides and copy the Share link (…/presentation/d/FILE_ID/…).',
    )
  }
  const id = encodeURIComponent(ref.fileId)
  return [
    `https://docs.google.com/presentation/d/${id}/export/pptx`,
    `https://docs.google.com/presentation/d/${id}/export?format=pptx`,
    `https://docs.google.com/feeds/download/presentations/Export?id=${id}&exportFormat=pptx`,
  ]
}

/** @deprecated Prefer googleSlidesExportPptxUrls — kept for call sites that want the primary URL. */
export function googleSlidesExportPptxUrl(ref: GoogleSlidesRef): string {
  return googleSlidesExportPptxUrls(ref)[0]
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

export function isPptxZip(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

/** Shared copy when Google refuses anonymous export (restricted / not shared). */
export const GOOGLE_SLIDES_SHARE_HINT =
  'This deck is not shared for anonymous download. In Google Slides → Share → General access → “Anyone with the link” (Viewer), then try again — or File → Download → Microsoft PowerPoint (.pptx) and Open the file. OAuth for private decks is not wired yet (docs/google-slides.md).'
