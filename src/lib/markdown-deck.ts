/** Detect / split Markdown decks opened as `---` slides. */

export const MAX_MARKDOWN_SLIDES = 500

export type MarkdownSlide = {
  markdown: string
  notes: string
}

export function isMarkdownFileName(fileName: string): boolean {
  return /\.(md|markdown)$/i.test(fileName)
}

export function decodeMarkdownBytes(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let text = new TextDecoder('utf-8').decode(view)
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

/** Exact `---` line: start of line, optional trailing spaces/tabs only. */
export function isExactDashLine(line: string): boolean {
  return /^---[ \t]*$/.test(line)
}

function isYamlKeyLine(line: string): boolean {
  return /^[A-Za-z_][\w-]*\s*:/.test(line.trim())
}

function looksLikeMarkdownSlideLine(line: string): boolean {
  const t = line.trim()
  if (!t) return false
  if (t.startsWith('#')) return true
  if (/^```/.test(t) || /^~~~/.test(t)) return true
  if (/^>\s/.test(t) || t === '>') return true
  if (/^[-*+]\s/.test(t)) return true
  if (/^\d+\.\s/.test(t)) return true
  return false
}

/**
 * Strip a leading YAML front-matter block. Requires `key: value` lines so a
 * leading slide-break `---` is not mistaken for front matter.
 */
export function stripLeadingYaml(source: string): string {
  const lines = source.split('\n')
  if (lines.length === 0 || !isExactDashLine(lines[0] ?? '')) return source

  let end = -1
  let sawKey = false
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (isExactDashLine(line) || /^\.\.\.[ \t]*$/.test(line)) {
      end = i
      break
    }
    if (looksLikeMarkdownSlideLine(line)) return source
    if (isYamlKeyLine(line)) sawKey = true
  }
  if (end < 0 || !sawKey) return source
  return lines.slice(end + 1).join('\n')
}

type FenceState = { char: '`' | '~'; length: number } | null

function matchFenceOpen(line: string): FenceState {
  const m = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line)
  if (!m) return null
  const ticks = m[2] ?? ''
  const char = ticks[0] === '~' ? '~' : '`'
  if (char === '`' && (m[3] ?? '').includes('`')) return null
  return { char, length: ticks.length }
}

function matchFenceClose(line: string, fence: NonNullable<FenceState>): boolean {
  const m = /^( {0,3})(`{3,}|~{3,})[ \t]*$/.exec(line)
  if (!m) return false
  const ticks = m[2] ?? ''
  return ticks[0] === fence.char && ticks.length >= fence.length
}

function previousLineIsBlank(lines: string[], index: number): boolean {
  if (index <= 0) return true
  return (lines[index - 1] ?? '').trim() === ''
}

function isMarpDirectiveComment(body: string): boolean {
  const t = body.trim()
  if (!t) return false
  if (t.startsWith('_')) return true
  // Single-line `key: value` / `paginate` style Marp directives.
  if (!t.includes('\n') && (/^[A-Za-z_][\w-]*\s*:/.test(t) || /^[A-Za-z_][\w-]*$/.test(t))) {
    return true
  }
  return false
}

/**
 * Pull Marp HTML-comment notes and reveal-style `note:` blocks off a slide.
 * Directives stay out of the visible slide and out of speaker notes.
 */
export function extractMarkdownNotes(slideMarkdown: string): MarkdownSlide {
  const notes: string[] = []
  let body = slideMarkdown.replace(/<!--([\s\S]*?)-->/g, (_all, inner: string) => {
    if (isMarpDirectiveComment(inner)) return ''
    const text = inner.replace(/^\n/, '').replace(/\n$/, '').trim()
    if (text) notes.push(text)
    return ''
  })

  const lines = body.split('\n')
  const kept: string[] = []
  let fence: FenceState = null
  let inRevealNotes = false
  const reveal: string[] = []

  for (const line of lines) {
    if (!fence) {
      const open = matchFenceOpen(line)
      if (open) {
        fence = open
        if (!inRevealNotes) kept.push(line)
        continue
      }
    } else if (matchFenceClose(line, fence)) {
      fence = null
      if (!inRevealNotes) kept.push(line)
      continue
    }

    if (!fence && !inRevealNotes) {
      const noteLine = /^note:\s?(.*)$/i.exec(line)
      if (noteLine) {
        inRevealNotes = true
        if (noteLine[1]?.trim()) reveal.push(noteLine[1])
        continue
      }
      kept.push(line)
      continue
    }

    if (inRevealNotes) {
      reveal.push(line)
      continue
    }
    kept.push(line)
  }

  const revealText = reveal.join('\n').trim()
  if (revealText) notes.push(revealText)

  return {
    markdown: kept.join('\n').replace(/^\n+/, '').replace(/\n+$/, ''),
    notes: notes.join('\n\n').trim(),
  }
}

/**
 * Split a Markdown deck into slides.
 * Rules: strip leading YAML; split only on a lone `---` line; never inside
 * fences; `Title` immediately followed by `---` is a CommonMark setext H2.
 */
export function splitMarkdownSlides(source: string): MarkdownSlide[] {
  const stripped = stripLeadingYaml(source)
  const lines = stripped.split('\n')
  const chunks: string[][] = [[]]
  let fence: FenceState = null

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''

    if (!fence) {
      const open = matchFenceOpen(line)
      if (open) {
        fence = open
        chunks[chunks.length - 1]!.push(line)
        continue
      }
    } else {
      chunks[chunks.length - 1]!.push(line)
      if (matchFenceClose(line, fence)) fence = null
      continue
    }

    const isBreak =
      isExactDashLine(line) && previousLineIsBlank(lines, i)
    if (isBreak) {
      chunks.push([])
      continue
    }
    chunks[chunks.length - 1]!.push(line)
  }

  const slides = chunks
    .map((chunk) => extractMarkdownNotes(chunk.join('\n')))
    .filter((slide) => slide.markdown.trim().length > 0 || slide.notes.trim().length > 0)

  if (slides.length === 0) {
    return [{ markdown: '', notes: '' }]
  }
  if (slides.length > MAX_MARKDOWN_SLIDES) {
    throw new Error(`Markdown deck has more than ${MAX_MARKDOWN_SLIDES} slides.`)
  }
  return slides
}

export function parseMarkdownDeck(bytes: ArrayBuffer | Uint8Array): MarkdownSlide[] {
  return splitMarkdownSlides(decodeMarkdownBytes(bytes))
}
