import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const deckSrc = readFileSync(path.join(root, 'src/components/DeckWorkspace.tsx'), 'utf8')

describe('filmstrip / stage nav sync', () => {
  it('drives PPTX navigation from currentIndex instead of controller.next()', () => {
    expect(deckSrc).toMatch(/setCurrentIndex\(\(i\) => Math\.min\(slideCount - 1, i \+ 1\)\)/)
    expect(deckSrc).not.toMatch(/viewer\.controller\?\.next\(\)/)
    expect(deckSrc).not.toMatch(/viewer\.controller\?\.previous\(\)/)
  })

  it('does not double-call goToSlide on filmstrip select', () => {
    expect(deckSrc).toMatch(/onSelect=\{\(index\) => setCurrentIndex\(index\)\}/)
    expect(deckSrc).not.toMatch(/goToSlide\(index\)/)
  })

  it('uses a sticky filmstrip render window', () => {
    expect(deckSrc).toMatch(/computeFilmstripWindow/)
  })
})
