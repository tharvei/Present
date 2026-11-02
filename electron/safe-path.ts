/**
 * Validate presentation paths before main-process filesystem access.
 * Renderer-supplied paths must be regular .pptx files only.
 */
import fs from 'node:fs/promises'
import path from 'node:path'

const MAX_PPTX_BYTES = 512 * 1024 * 1024 // 512 MiB

export async function assertReadablePptxPath(filePath: unknown): Promise<string> {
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
  if (path.extname(resolved).toLowerCase() !== '.pptx') {
    throw new Error('Only PowerPoint (.pptx) files can be opened.')
  }

  let real: string
  try {
    real = await fs.realpath(resolved)
  } catch {
    throw new Error('File not found.')
  }

  if (path.extname(real).toLowerCase() !== '.pptx') {
    throw new Error('Only PowerPoint (.pptx) files can be opened.')
  }

  const st = await fs.stat(real)
  if (!st.isFile()) {
    throw new Error('Path is not a file.')
  }
  if (st.size <= 0) {
    throw new Error('File is empty.')
  }
  if (st.size > MAX_PPTX_BYTES) {
    throw new Error('Presentation is too large to open.')
  }
  return real
}

function isGoogleLooksLikeUrl(value: string): boolean {
  const t = value.trim().toLowerCase()
  return t.includes('docs.google.com/') || t.includes('drive.google.com/')
}
