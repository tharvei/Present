import { describe, expect, it } from 'vitest'
import {
  decodeMarkdownBytes,
  extractMarkdownNotes,
  isExactDashLine,
  isMarkdownFileName,
  parseMarkdownDeck,
  splitMarkdownSlides,
  stripLeadingYaml,
} from './markdown-deck'
import { renderMarkdownHtml } from './markdown-render'

describe('markdown file names', () => {
  it('detects .md and .markdown case-insensitively', () => {
    expect(isMarkdownFileName('Talk.md')).toBe(true)
    expect(isMarkdownFileName('Talk.MARKDOWN')).toBe(true)
    expect(isMarkdownFileName('Talk.pptx')).toBe(false)
    expect(isMarkdownFileName('Talk.md.txt')).toBe(false)
  })
})

describe('exact --- line', () => {
  it('accepts only a lone --- line', () => {
    expect(isExactDashLine('---')).toBe(true)
    expect(isExactDashLine('---  ')).toBe(true)
    expect(isExactDashLine(' ***')).toBe(false)
    expect(isExactDashLine('***')).toBe(false)
    expect(isExactDashLine('___')).toBe(false)
    expect(isExactDashLine('- - -')).toBe(false)
    expect(isExactDashLine('----')).toBe(false)
    expect(isExactDashLine(' ---')).toBe(false)
  })
})

describe('stripLeadingYaml', () => {
  it('strips Marp-style front matter', () => {
    const src = '---\nmarp: true\ntheme: default\n---\n\n# Title\n'
    expect(stripLeadingYaml(src)).toBe('\n# Title\n')
  })

  it('does not treat a leading slide break as YAML', () => {
    const src = '---\n\n# One\n\n---\n\n# Two\n'
    expect(stripLeadingYaml(src)).toBe(src)
  })
})

describe('splitMarkdownSlides', () => {
  it('splits on a blank-line surrounded ---', () => {
    const slides = splitMarkdownSlides('# One\n\n---\n\n# Two\n')
    expect(slides).toHaveLength(2)
    expect(slides[0]?.markdown).toContain('# One')
    expect(slides[1]?.markdown).toContain('# Two')
  })

  it('honors the CommonMark setext blank-line rule', () => {
    const slides = splitMarkdownSlides('Title\n---\nBody still on this slide\n')
    expect(slides).toHaveLength(1)
    expect(slides[0]?.markdown).toContain('Title\n---')
  })

  it('does not split *** ___ or spaced dashes', () => {
    expect(splitMarkdownSlides('# A\n\n***\n\n# B\n')).toHaveLength(1)
    expect(splitMarkdownSlides('# A\n\n___\n\n# B\n')).toHaveLength(1)
    expect(splitMarkdownSlides('# A\n\n- - -\n\n# B\n')).toHaveLength(1)
  })

  it('never splits inside fenced code', () => {
    const src = '# Code\n\n```\n---\n```\n\n---\n\n# After\n'
    const slides = splitMarkdownSlides(src)
    expect(slides).toHaveLength(2)
    expect(slides[0]?.markdown).toContain('```\n---\n```')
    expect(slides[1]?.markdown).toContain('# After')
  })

  it('strips YAML before splitting', () => {
    const src = '---\nmarp: true\n---\n\n# One\n\n---\n\n# Two\n'
    const slides = splitMarkdownSlides(src)
    expect(slides).toHaveLength(2)
    expect(slides[0]?.markdown).not.toMatch(/marp:/)
  })

  it('returns a single empty slide for blank leftover content', () => {
    expect(splitMarkdownSlides('\n\n')).toEqual([{ markdown: '', notes: '' }])
  })
})

describe('speaker notes', () => {
  it('collects Marp HTML comments and drops directives', () => {
    const slide = extractMarkdownNotes(
      '# Hi\n\n<!-- _class: lead -->\n\n<!-- Remember the demo -->\n',
    )
    expect(slide.markdown).toContain('# Hi')
    expect(slide.markdown).not.toContain('_class')
    expect(slide.notes).toBe('Remember the demo')
  })

  it('collects reveal note: blocks', () => {
    const slide = extractMarkdownNotes('# Hi\n\nnote:\nSay this out loud\n')
    expect(slide.markdown.trim()).toBe('# Hi')
    expect(slide.notes).toBe('Say this out loud')
  })
})

describe('renderMarkdownHtml', () => {
  it('renders GFM tables and strips scripts', () => {
    const html = renderMarkdownHtml(
      '| A | B |\n| --- | --- |\n| 1 | 2 |\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n',
    )
    expect(html).toContain('<table>')
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/onerror/i)
  })

  it('keeps a setext heading as h2 rather than a break', () => {
    const html = renderMarkdownHtml('Title\n---\n')
    expect(html).toMatch(/<h2[^>]*>Title<\/h2>/)
    expect(html).not.toContain('<hr')
  })
})

describe('parseMarkdownDeck', () => {
  it('decodes UTF-8 bytes and splits', () => {
    const bytes = new TextEncoder().encode('# One\n\n---\n\n# Two\n')
    expect(decodeMarkdownBytes(bytes)).toContain('# One')
    expect(parseMarkdownDeck(bytes)).toHaveLength(2)
  })
})
