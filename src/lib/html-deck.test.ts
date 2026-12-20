import { describe, expect, it } from 'vitest'
import { isHtmlFileName } from './html-deck'

describe('html file names', () => {
  it('detects .html and .htm case-insensitively', () => {
    expect(isHtmlFileName('Talk.HTML')).toBe(true)
    expect(isHtmlFileName('talk.htm')).toBe(true)
    expect(isHtmlFileName('talk.md')).toBe(false)
    expect(isHtmlFileName('talk.pptx')).toBe(false)
  })
})
