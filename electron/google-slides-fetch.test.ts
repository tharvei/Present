import { describe, expect, it } from 'vitest'
import { parseGoogleSlidesUrl } from '../src/lib/google-slides'
import {
  fileNameFromContentDisposition,
  isAllowedGoogleFetchUrl,
  readResponseBytesLimited,
  safeDecodeURIComponent,
} from './google-slides-fetch'

describe('Google Slides public fetch guards', () => {
  it('allows https Google download hosts and rejects others', () => {
    expect(isAllowedGoogleFetchUrl('https://docs.google.com/presentation/d/abc/export/pptx')).toBe(
      true,
    )
    expect(isAllowedGoogleFetchUrl('https://drive.google.com/uc?id=abc')).toBe(true)
    expect(
      isAllowedGoogleFetchUrl('https://doc-00-00-docs.googleusercontent.com/docs/securesc/abc'),
    ).toBe(true)
    expect(isAllowedGoogleFetchUrl('http://docs.google.com/presentation/d/abc/export/pptx')).toBe(
      false,
    )
    expect(isAllowedGoogleFetchUrl('https://evil.example/export/pptx')).toBe(false)
    expect(isAllowedGoogleFetchUrl('https://google.com.evil.example/export')).toBe(false)
    expect(isAllowedGoogleFetchUrl('https://127.0.0.1/export')).toBe(false)
    expect(isAllowedGoogleFetchUrl('https://user:pass@docs.google.com/export')).toBe(false)
  })

  it('does not throw on malformed content-disposition encodings', () => {
    const ref = parseGoogleSlidesUrl(
      'https://docs.google.com/presentation/d/abcdefghijklmnopqrstuv/edit',
    )
    expect(ref).not.toBeNull()
    expect(safeDecodeURIComponent('%E0%A4%A')).toBe('%E0%A4%A')
    expect(fileNameFromContentDisposition('attachment; filename="%E0%A4%A.pptx"', ref!)).toMatch(
      /\.pptx$/,
    )
  })

  it('rejects oversized declared content-length', async () => {
    const response = new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
      headers: { 'content-length': '100' },
    })
    await expect(readResponseBytesLimited(response, 16)).rejects.toThrow(/too large/)
  })

  it('reads a small body under the cap', async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04])
    const response = new Response(bytes)
    const buf = await readResponseBytesLimited(response, 16)
    expect(Array.from(buf)).toEqual([0x50, 0x4b, 0x03, 0x04])
  })
})
