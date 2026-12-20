/**
 * Anonymous Google Slides PPTX export with redirect host allowlisting,
 * HTTPS-only hops, and a byte cap. Main process only — the renderer never
 * fetches Google URLs (CSP connect-src is 'self').
 */
import { MAX_PRESENTATION_BYTES } from '../src/lib/presentation-limits'
import { assertSafePptxZip } from '../src/lib/pptx-zip-guard'
import {
  GOOGLE_SLIDES_SHARE_HINT,
  googleSlidesDisplayName,
  googleSlidesExportPptxUrls,
  isPptxZip,
  parseGoogleSlidesUrl,
  type GoogleSlidesRef,
} from '../src/lib/google-slides'

export const GOOGLE_FETCH_TIMEOUT_MS = 180_000
export const GOOGLE_FETCH_MAX_REDIRECTS = 8

const GOOGLE_FETCH_HEADERS = {
  Accept:
    'application/vnd.openxmlformats-officedocument.presentationml.presentation,application/octet-stream,*/*',
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
}

export type GoogleSlidesFetchOk = {
  bytes: Uint8Array
  fileId: string
  sourceUrl: string
  fileName: string
}

/** True for https Google-owned download / auth-wall hosts (no IPs, no userinfo). */
export function isAllowedGoogleFetchUrl(raw: string): boolean {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  if (url.protocol !== 'https:') return false
  if (url.username || url.password) return false
  const host = url.hostname.toLowerCase()
  if (!host || host === 'localhost' || host.endsWith('.localhost')) return false
  if (host.includes(':')) return false
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return false
  return (
    host === 'google.com' ||
    host.endsWith('.google.com') ||
    host.endsWith('.googleusercontent.com')
  )
}

export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function fileNameFromContentDisposition(
  disposition: string,
  ref: GoogleSlidesRef,
): string {
  const titleMatch =
    /filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i.exec(disposition)
  const rawTitle = safeDecodeURIComponent(
    (titleMatch?.[1] || titleMatch?.[2] || titleMatch?.[3] || '').trim(),
  )
  return googleSlidesDisplayName(ref, rawTitle || undefined)
}

export async function readResponseBytesLimited(
  response: Response,
  maxBytes: number = MAX_PRESENTATION_BYTES,
): Promise<Buffer> {
  const declared = response.headers.get('content-length')
  if (declared) {
    const length = Number(declared)
    if (Number.isFinite(length) && length > maxBytes) {
      throw new Error('Google Slides export is too large to open.')
    }
  }

  const body = response.body
  if (!body) {
    const buf = Buffer.from(await response.arrayBuffer())
    if (buf.byteLength > maxBytes) {
      throw new Error('Google Slides export is too large to open.')
    }
    return buf
  }

  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw new Error('Google Slides export is too large to open.')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)))
}

async function fetchFollowingAllowedRedirects(startUrl: string): Promise<Response> {
  let current = startUrl
  for (let hop = 0; hop <= GOOGLE_FETCH_MAX_REDIRECTS; hop++) {
    if (!isAllowedGoogleFetchUrl(current)) {
      throw new Error('Google Slides export redirected off Google.')
    }
    const response = await fetch(current, {
      redirect: 'manual',
      headers: GOOGLE_FETCH_HEADERS,
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    })
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) {
        throw new Error(`Google Slides export failed (HTTP ${response.status}).`)
      }
      current = new URL(location, current).href
      continue
    }
    return response
  }
  throw new Error('Google Slides export redirected too many times.')
}

export async function fetchPublicGoogleSlidesPptx(rawUrl: string): Promise<GoogleSlidesFetchOk> {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    throw new Error('Paste a Google Slides URL.')
  }
  if (rawUrl.length > 4096) {
    throw new Error('Google Slides URL is too long.')
  }
  const ref = parseGoogleSlidesUrl(rawUrl)
  if (!ref) {
    throw new Error(
      'Unrecognized Google Slides URL. Use a Share / Drive link like https://docs.google.com/presentation/d/FILE_ID/… or https://drive.google.com/file/d/FILE_ID/…',
    )
  }

  let exportUrls: string[]
  try {
    exportUrls = googleSlidesExportPptxUrls(ref)
  } catch (err) {
    throw err instanceof Error ? err : new Error(String(err))
  }

  let lastStatus = 0
  let sawAuthWall = false

  for (const exportUrl of exportUrls) {
    if (!isAllowedGoogleFetchUrl(exportUrl)) continue
    let response: Response
    try {
      response = await fetchFollowingAllowedRedirects(exportUrl)
    } catch (err) {
      if (err instanceof Error && /too large|redirected off Google|too many times/i.test(err.message)) {
        throw err
      }
      continue
    }
    lastStatus = response.status

    if (response.status === 401 || response.status === 403 || response.status === 404) {
      sawAuthWall = true
      continue
    }
    if (!response.ok) continue

    const buffer = await readResponseBytesLimited(response)
    if (!isPptxZip(buffer)) {
      sawAuthWall = true
      continue
    }
    assertSafePptxZip(buffer)

    const disposition = response.headers.get('content-disposition') ?? ''
    return {
      bytes: new Uint8Array(buffer),
      fileId: ref.fileId,
      sourceUrl: ref.sourceUrl,
      fileName: fileNameFromContentDisposition(disposition, ref),
    }
  }

  if (sawAuthWall || lastStatus === 401 || lastStatus === 403 || lastStatus === 404) {
    throw new Error(GOOGLE_SLIDES_SHARE_HINT)
  }
  throw new Error(
    `Google Slides export failed (HTTP ${lastStatus || 'unknown'}). ${GOOGLE_SLIDES_SHARE_HINT}`,
  )
}
