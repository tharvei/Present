import { describe, expect, it } from 'vitest'
import {
  createPdfjsDocumentParams,
  pdfjsAssetBaseUrls,
  PresentPdfjsBinaryDataFactory,
} from './pdfjs-document'

describe('pdfjs-document', () => {
  it('builds trailing-slash asset URLs under pdfjs/', () => {
    const urls = pdfjsAssetBaseUrls('file:///tmp/Present/dist/index.html')
    expect(urls.cMapUrl).toBe('file:///tmp/Present/dist/pdfjs/cmaps/')
    expect(urls.standardFontDataUrl).toBe('file:///tmp/Present/dist/pdfjs/standard_fonts/')
    expect(urls.wasmUrl).toBe('file:///tmp/Present/dist/pdfjs/wasm/')
  })

  it('forces shipped fonts and IPC BinaryDataFactory', () => {
    const params = createPdfjsDocumentParams(new Uint8Array([1, 2, 3]), {
      baseURI: 'http://127.0.0.1:5173/',
      readResource: async () => new Uint8Array([9]),
    })
    expect(params.useSystemFonts).toBe(false)
    expect(params.useWorkerFetch).toBe(false)
    expect(params.enableXfa).toBe(false)
    expect(params.enableScripting).toBe(false)
    expect(params.cMapPacked).toBe(true)
    expect(params.cMapUrl).toMatch(/\/pdfjs\/cmaps\/$/)
    expect(params.standardFontDataUrl).toMatch(/\/pdfjs\/standard_fonts\/$/)
    expect(params.wasmUrl).toMatch(/\/pdfjs\/wasm\/$/)
    expect(params.BinaryDataFactory).toBeTypeOf('function')
  })

  it('BinaryDataFactory reads via the injected IPC reader', async () => {
    const seen: string[] = []
    const factory = new PresentPdfjsBinaryDataFactory(
      {
        cMapUrl: 'file:///cmaps/',
        standardFontDataUrl: 'file:///fonts/',
        wasmUrl: 'file:///wasm/',
      },
      async (kind, filename) => {
        seen.push(`${kind}:${filename}`)
        return new Uint8Array([7, 7])
      },
    )
    const bytes = await factory.fetch({ kind: 'standardFontDataUrl', filename: 'FoxitSerif.pfb' })
    expect(seen).toEqual(['standardFontDataUrl:FoxitSerif.pfb'])
    expect(Array.from(bytes)).toEqual([7, 7])
  })
})
