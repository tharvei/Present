import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { directoryFromPresentationPath } from './last-open-dir-path'

describe('directoryFromPresentationPath', () => {
  it('returns the parent directory of a local presentation', () => {
    const file = path.join('/Users/trygve/Decks', 'q1.pptx')
    expect(directoryFromPresentationPath(file)).toBe(path.join('/Users/trygve/Decks'))
  })

  it('ignores Google Slides / http URLs', () => {
    expect(directoryFromPresentationPath('https://docs.google.com/presentation/d/abc')).toBeNull()
  })

  it('ignores blank paths', () => {
    expect(directoryFromPresentationPath('')).toBeNull()
    expect(directoryFromPresentationPath('   ')).toBeNull()
  })
})
