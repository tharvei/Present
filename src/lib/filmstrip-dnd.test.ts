import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const css = readFileSync(path.join(root, 'src/styles.css'), 'utf8')
const pdfSrc = readFileSync(path.join(root, 'src/components/PdfDeckWorkspace.tsx'), 'utf8')
const btnSrc = readFileSync(path.join(root, 'src/components/FilmstripItemButton.tsx'), 'utf8')

describe('filmstrip DnD / click priority', () => {
  it('disables native image drag on filmstrip surfaces', () => {
    expect(css).toMatch(/\.filmstrip-thumb-surface[\s\S]*?-webkit-user-drag:\s*none/)
    expect(pdfSrc).toMatch(/draggable=\{false\}/)
  })

  it('uses a pointer travel threshold so slight drag still selects', () => {
    expect(btnSrc).toMatch(/noteFilmstripPressMove/)
    expect(btnSrc).toMatch(/shouldSelectFromFilmstripPress/)
    expect(btnSrc).toMatch(/onDragStart/)
  })
})
