/** Detect / label HTML decks opened as an isolated guest page. */

export const MAX_HTML_SLIDES = 500

export function isHtmlFileName(fileName: string): boolean {
  return /\.html?$/i.test(fileName)
}
