import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const css = readFileSync(path.join(root, 'src/styles.css'), 'utf8')
const annotateSrc = readFileSync(path.join(root, 'src/components/StageAnnotate.tsx'), 'utf8')
const pdfSrc = readFileSync(path.join(root, 'src/components/PdfDeckWorkspace.tsx'), 'utf8')

describe('PDF draw overlay stacking', () => {
  it('keeps PDF bitmap and ink in an isolated stage stack', () => {
    expect(css).toMatch(/\.stage-stack--pdf\s*\{[^}]*isolation:\s*isolate/s)
    expect(css).toMatch(/\.stage-annotate\s*\{[^}]*background:\s*transparent/s)
    expect(pdfSrc).toContain('stage-stack stage-stack--pdf')
  })

  it('requests an alpha 2d context for the ink canvas', () => {
    expect(annotateSrc).toMatch(/getContext\(\s*['"]2d['"]\s*,\s*\{\s*alpha:\s*true\s*\}/)
  })

  it('does not grow filmstrip active border-width (layout clip on last thumb)', () => {
    const activeThumb = css.match(/\.filmstrip-item\.is-active\s+\.filmstrip-thumb\s*\{[^}]+\}/s)?.[0]
    expect(activeThumb).toBeTruthy()
    expect(activeThumb).not.toMatch(/border-width\s*:/)
  })
})
