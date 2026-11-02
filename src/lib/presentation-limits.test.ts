import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { MAX_PRESENTATION_BYTES } from './presentation-limits'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')

describe('presentation size limits', () => {
  it('uses a 512 MiB ceiling (Electron IPC-safe, matches prior safe-path)', () => {
    expect(MAX_PRESENTATION_BYTES).toBe(512 * 1024 * 1024)
  })

  it('overrides Extend’s 100 MiB parse default on the PPTX stage', () => {
    const deck = readFileSync(path.join(root, 'src/components/DeckWorkspace.tsx'), 'utf8')
    expect(deck).toMatch(/parseOptions=\{\{\s*maxInputBytes:\s*MAX_PRESENTATION_BYTES\s*\}\}/)
  })
})
