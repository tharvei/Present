/** CommonMark/GFM → sanitized HTML for the Markdown stage. */
import DOMPurify from 'dompurify'
import { marked } from 'marked'

marked.setOptions({
  gfm: true,
  breaks: false,
})

const PURIFY = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['style', 'form', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'svg', 'math'],
  FORBID_ATTR: ['style'],
  ALLOW_DATA_ATTR: false,
}

export function renderMarkdownHtml(markdown: string): string {
  const raw = marked.parse(markdown, { async: false })
  const html = typeof raw === 'string' ? raw : ''
  return DOMPurify.sanitize(html, PURIFY)
}
