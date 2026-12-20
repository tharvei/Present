/**
 * Serve pdf.js CMap / standard-font / wasm bytes from the packaged `dist/pdfjs`
 * tree (or node_modules in dev). Packaged Electron loads the renderer over
 * `file://`, where pdf.js worker fetch is disabled (`isValidFetchUrl` only
 * accepts http/https) — so the renderer loads these via IPC instead.
 */
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const PDFJS_RESOURCE_KINDS = {
  cMapUrl: 'cmaps',
  standardFontDataUrl: 'standard_fonts',
  wasmUrl: 'wasm',
} as const

export type PdfjsResourceKind = keyof typeof PDFJS_RESOURCE_KINDS

const KIND_SET = new Set<string>(Object.keys(PDFJS_RESOURCE_KINDS))

/** Fonts / cmaps / wasm are small; cap IPC reads well below the deck limit. */
export const MAX_PDFJS_RESOURCE_BYTES = 32 * 1024 * 1024

/** Basename-only: no separators, no absolute paths, no traversal. */
export function isSafePdfjsResourceFilename(filename: string): boolean {
  if (typeof filename !== 'string' || filename.length === 0 || filename.length > 256) {
    return false
  }
  if (filename.includes('\0')) return false
  if (path.isAbsolute(filename)) return false
  if (filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    return false
  }
  // pdf.js asks for names like UniGB-UCS2-H.bcmap / FoxitSerif.pfb / openjpeg.wasm
  return /^[A-Za-z0-9._-]+$/.test(filename)
}

export function isPdfjsResourceKind(kind: unknown): kind is PdfjsResourceKind {
  return typeof kind === 'string' && KIND_SET.has(kind)
}

/**
 * Prefer built `dist/pdfjs` (shipped in asar via build.files → dist). Fall back
 * to `node_modules/pdfjs-dist` for Vite / unsigned local runs before a full build.
 */
export function resolvePdfjsAssetRoot(distDir?: string | null): string {
  const candidates = [
    distDir ? path.join(distDir, 'pdfjs') : null,
    process.env.DIST ? path.join(process.env.DIST, 'pdfjs') : null,
    path.join(__dirname, '../dist/pdfjs'),
    path.join(__dirname, '../node_modules/pdfjs-dist'),
  ]
  for (const candidate of candidates) {
    if (!candidate) continue
    if (
      existsSync(path.join(candidate, 'cmaps')) &&
      existsSync(path.join(candidate, 'standard_fonts')) &&
      existsSync(path.join(candidate, 'wasm'))
    ) {
      return candidate
    }
  }
  throw new Error(
    'pdf.js font/cmap assets missing. Run a full Vite build so dist/pdfjs is copied, or install pdfjs-dist.',
  )
}

export async function readPdfjsResource(
  kind: unknown,
  filename: unknown,
  distDir?: string | null,
): Promise<Uint8Array> {
  if (!isPdfjsResourceKind(kind)) {
    throw new Error('Invalid pdf.js resource kind.')
  }
  if (typeof filename !== 'string' || !isSafePdfjsResourceFilename(filename)) {
    throw new Error('Invalid pdf.js resource filename.')
  }

  const root = resolvePdfjsAssetRoot(distDir)
  const subdir = PDFJS_RESOURCE_KINDS[kind]
  const allowedDir = path.resolve(root, subdir)
  const resolved = path.resolve(allowedDir, filename)
  const rel = path.relative(allowedDir, resolved)
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('pdf.js resource path escape.')
  }

  let realDir: string
  let realFile: string
  try {
    realDir = await fs.realpath(allowedDir)
    realFile = await fs.realpath(resolved)
  } catch {
    throw new Error('pdf.js resource not found.')
  }
  const realRel = path.relative(realDir, realFile)
  if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
    throw new Error('pdf.js resource path escape.')
  }

  const st = await fs.stat(realFile)
  if (!st.isFile()) {
    throw new Error('pdf.js resource is not a file.')
  }
  if (st.size <= 0 || st.size > MAX_PDFJS_RESOURCE_BYTES) {
    throw new Error('pdf.js resource is too large.')
  }

  const buf = await fs.readFile(realFile)
  return new Uint8Array(buf)
}
