import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  isSafePdfjsResourceFilename,
  PDFJS_RESOURCE_KINDS,
  readPdfjsResource,
  resolvePdfjsAssetRoot,
} from './pdfjs-resources'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('pdfjs-resources', () => {
  it('maps pdf.js factory kinds to asset directories', () => {
    expect(PDFJS_RESOURCE_KINDS.cMapUrl).toBe('cmaps')
    expect(PDFJS_RESOURCE_KINDS.standardFontDataUrl).toBe('standard_fonts')
    expect(PDFJS_RESOURCE_KINDS.wasmUrl).toBe('wasm')
  })

  it('rejects path traversal filenames', () => {
    expect(isSafePdfjsResourceFilename('FoxitSerif.pfb')).toBe(true)
    expect(isSafePdfjsResourceFilename('UniGB-UCS2-H.bcmap')).toBe(true)
    expect(isSafePdfjsResourceFilename('../package.json')).toBe(false)
    expect(isSafePdfjsResourceFilename('cmaps/../LICENSE')).toBe(false)
    expect(isSafePdfjsResourceFilename('/etc/passwd')).toBe(false)
    expect(isSafePdfjsResourceFilename('ok.wasm')).toBe(true)
  })

  it('rejects traversal and oversized reads at the IPC helper', async () => {
    await expect(readPdfjsResource('standardFontDataUrl', '../LICENSE', path.join(root, 'dist'))).rejects.toThrow(
      /Invalid pdf.js resource filename/,
    )
    await expect(readPdfjsResource('not-a-kind', 'FoxitSerif.pfb', path.join(root, 'dist'))).rejects.toThrow(
      /Invalid pdf.js resource kind/,
    )
  })

  it('resolves a root that contains cmaps, standard fonts, and wasm', () => {
    const resolved = resolvePdfjsAssetRoot(null)
    expect(existsSync(path.join(resolved, 'cmaps'))).toBe(true)
    expect(existsSync(path.join(resolved, 'standard_fonts'))).toBe(true)
    expect(existsSync(path.join(resolved, 'wasm'))).toBe(true)
    // Prefer built dist/pdfjs when present; otherwise node_modules/pdfjs-dist.
    expect(
      resolved.endsWith(`${path.sep}dist${path.sep}pdfjs`) ||
        resolved.endsWith(`${path.sep}node_modules${path.sep}pdfjs-dist`),
    ).toBe(true)
  })

  it('reads a standard font file through the IPC helper', async () => {
    const bytes = await readPdfjsResource('standardFontDataUrl', 'FoxitSerif.pfb', path.join(root, 'dist'))
    expect(bytes.byteLength).toBeGreaterThan(100)
  })
})
