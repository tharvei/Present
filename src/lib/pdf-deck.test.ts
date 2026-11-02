import { describe, expect, it } from 'vitest'
import { isPdfBytes, isPdfFileName } from './pdf-deck'

describe('pdf-deck', () => {
  it('detects PDF file names case-insensitively', () => {
    expect(isPdfFileName('deck.PDF')).toBe(true)
    expect(isPdfFileName('notes.pptx')).toBe(false)
  })

  it('detects PDF magic bytes', () => {
    expect(isPdfBytes(new TextEncoder().encode('%PDF-1.7....'))).toBe(true)
    expect(isPdfBytes(new TextEncoder().encode('PK\x03\x04'))).toBe(false)
    expect(isPdfBytes(new Uint8Array([0x25, 0x50]))).toBe(false)
  })
})
