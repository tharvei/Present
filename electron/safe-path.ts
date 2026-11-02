/**
 * Validate presentation paths before main-process filesystem access.
 * Renderer-supplied paths must be regular .pptx / .pdf / .key (Keynote) only.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { MAX_PRESENTATION_BYTES } from '../src/lib/presentation-limits'

const ALLOWED_EXT = new Set(['.pptx', '.pdf', '.key'])

export async function assertReadablePresentationPath(filePath: unknown): Promise<string> {
  if (typeof filePath !== 'string' || filePath.length === 0) {
    throw new Error('Missing file path.')
  }
  if (filePath.length > 4096 || filePath.includes('\0')) {
    throw new Error('Invalid file path.')
  }
  // Google Slides URLs are handled by a different IPC channel.
  if (/^https?:\/\//i.test(filePath.trim()) || isGoogleLooksLikeUrl(filePath)) {
    throw new Error('Use Link to open Google Slides URLs.')
  }

  const resolved = path.resolve(filePath)
  const ext = path.extname(resolved).toLowerCase()
  if (!ALLOWED_EXT.has(ext)) {
    throw new Error('Only PowerPoint (.pptx), PDF (.pdf), or Keynote (.key) files can be opened.')
  }

  let real: string
  try {
    real = await fs.realpath(resolved)
  } catch {
    throw new Error('File not found.')
  }

  const realExt = path.extname(real).toLowerCase()
  if (!ALLOWED_EXT.has(realExt)) {
    throw new Error('Only PowerPoint (.pptx), PDF (.pdf), or Keynote (.key) files can be opened.')
  }

  const st = await fs.stat(real)
  const isKeynote = realExt === '.key'

  // Single-file .key is a regular file; package-form .key is a directory bundle.
  if (isKeynote) {
    if (!st.isFile() && !st.isDirectory()) {
      throw new Error('Keynote path must be a file or package.')
    }
    if (st.isDirectory()) {
      // Light package check — Index/ or Data/ are present in iWork bundles.
      try {
        await fs.access(path.join(real, 'Index'))
      } catch {
        try {
          await fs.access(path.join(real, 'Data'))
        } catch {
          throw new Error('Not a Keynote package (missing Index/Data).')
        }
      }
    } else if (st.size <= 0) {
      throw new Error('File is empty.')
    } else if (st.size > MAX_PRESENTATION_BYTES) {
      throw new Error('File is too large to open.')
    }
    return real
  }

  if (!st.isFile()) {
    throw new Error('Path is not a file.')
  }
  if (st.size <= 0) {
    throw new Error('File is empty.')
  }
  if (st.size > MAX_PRESENTATION_BYTES) {
    throw new Error('File is too large to open.')
  }
  return real
}

/** @deprecated use assertReadablePresentationPath */
export const assertReadablePptxPath = assertReadablePresentationPath

function isGoogleLooksLikeUrl(value: string): boolean {
  const t = value.trim().toLowerCase()
  return t.includes('docs.google.com/') || t.includes('drive.google.com/')
}
