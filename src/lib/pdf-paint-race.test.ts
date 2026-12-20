import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const pdfSrc = readFileSync(path.join(root, 'src/components/PdfDeckWorkspace.tsx'), 'utf8')
const appSrc = readFileSync(path.join(root, 'src/App.tsx'), 'utf8')

describe('PDF paint / Draw race guards', () => {
  it('serializes page paints with a generation token and offscreen blit', () => {
    expect(pdfSrc).toMatch(/paintGenRef/)
    expect(pdfSrc).toMatch(/offscreen/)
    expect(pdfSrc).toMatch(/pageIndex !== indexRef\.current/)
    expect(pdfSrc).toMatch(/document\.createElement\('canvas'\)/)
  })

  it('keeps ResizeObserver stable across slide changes', () => {
    // Observer effect must depend on doc only — not currentIndex — so reconnect
    // storms do not race paints when ArrowDown advances.
    expect(pdfSrc).toMatch(/observer\.observe\(node\)[\s\S]*?\}, \[doc\]\)/)
  })

  it('ignores Space on focused tool buttons and blurs Draw/Laser on click', () => {
    expect(pdfSrc).toMatch(/shouldIgnoreStageNavKey/)
    expect(appSrc).toMatch(/setAnnotateTool\('draw'\)/)
    expect(appSrc).toMatch(/e\.currentTarget\.blur\(\)/)
  })

  it('pins ink commits to indexRef rather than a stale currentIndex closure', () => {
    expect(pdfSrc).toMatch(/const slide = indexRef\.current/)
  })

  it('does not reload the PDF when App re-renders Draw (onReady/onError identity)', () => {
    // Effect must depend on [source] only; callbacks go through useEffectEvent.
    expect(pdfSrc).toMatch(/reportReady|useEffectEvent/)
    expect(pdfSrc).toMatch(/\}, \[source\]\)/)
    expect(pdfSrc).not.toMatch(/\}, \[source, onError, onReady\]\)/)
  })

  it('opens PDFs with shipped cmaps/fonts (not bare getDocument data)', () => {
    expect(pdfSrc).toMatch(/createPdfjsDocumentParams/)
    expect(pdfSrc).not.toMatch(/getDocument\(\{\s*data:\s*source\.slice\(0\)\s*\}\)/)
  })

  it('keeps pdf.js XFA disabled in document params', () => {
    const paramsSrc = readFileSync(path.join(root, 'src/lib/pdfjs-document.ts'), 'utf8')
    expect(paramsSrc).toMatch(/enableXfa:\s*false/)
  })

  it('disables pdf.js scripting and tears down via the loading task', () => {
    const paramsSrc = readFileSync(path.join(root, 'src/lib/pdfjs-document.ts'), 'utf8')
    expect(paramsSrc).toMatch(/enableScripting:\s*false/)
    expect(pdfSrc).toMatch(/task\?\.destroy\(\)/)
    expect(pdfSrc).not.toMatch(/loaded\.destroy\(\)/)
    expect(pdfSrc).toMatch(/if \(cancelled\) return/)
  })
})
