/**
 * Optional LibreOffice / soffice headless PPTX → PDF for the Raster stage.
 * Never interpolates renderer strings into a shell — fixed argv only.
 */
import { app } from 'electron'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { MAX_PRESENTATION_BYTES } from '../src/lib/presentation-limits'

const UNIX_CANDIDATES = [
  'soffice',
  'libreoffice',
  '/Applications/LibreOffice.app/Contents/MacOS/soffice',
  '/usr/local/bin/soffice',
  '/opt/homebrew/bin/soffice',
  '/usr/bin/soffice',
]

function windowsSofficeCandidates(): string[] {
  const fromEnv = [
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Programs', 'LibreOffice', 'program', 'soffice.exe')
      : null,
    process.env.PROGRAMFILES
      ? path.join(process.env.PROGRAMFILES, 'LibreOffice', 'program', 'soffice.exe')
      : null,
    process.env['ProgramFiles(x86)']
      ? path.join(process.env['ProgramFiles(x86)'], 'LibreOffice', 'program', 'soffice.exe')
      : null,
  ].filter((p): p is string => Boolean(p))
  return [
    'soffice',
    'soffice.exe',
    'libreoffice',
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    ...fromEnv,
  ]
}

function sofficeCandidates(): string[] {
  return process.platform === 'win32' ? windowsSofficeCandidates() : UNIX_CANDIDATES
}

function missingSofficeHint(): string {
  if (process.platform === 'win32') {
    return 'Install LibreOffice to enable the Raster stage (Windows: LibreOffice from libreoffice.org → Program Files\\LibreOffice\\program\\soffice.exe).'
  }
  if (process.platform === 'darwin') {
    return 'Install LibreOffice to enable the Raster stage (macOS: LibreOffice.app, or brew install --cask libreoffice).'
  }
  return 'Install LibreOffice to enable the Raster stage (soffice on PATH, e.g. apt install libreoffice).'
}

export type SofficeStatus = {
  available: boolean
  path: string | null
  hint: string | null
}

let cachedBinary: string | null | undefined

async function whichOnPath(name: string): Promise<string | null> {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
  for (const dir of dirs) {
    const candidate = path.join(dir, name)
    if (existsSync(candidate)) return candidate
  }
  return null
}

function isFilesystemCandidate(candidate: string): boolean {
  return candidate.includes('/') || candidate.includes('\\') || path.isAbsolute(candidate)
}

export async function resolveSofficePath(): Promise<string | null> {
  if (cachedBinary !== undefined) return cachedBinary
  for (const candidate of sofficeCandidates()) {
    if (isFilesystemCandidate(candidate)) {
      if (existsSync(candidate)) {
        cachedBinary = candidate
        return candidate
      }
      continue
    }
    const found = await whichOnPath(candidate)
    if (found) {
      cachedBinary = found
      return found
    }
  }
  cachedBinary = null
  return null
}

export async function getSofficeStatus(): Promise<SofficeStatus> {
  const bin = await resolveSofficePath()
  if (bin) {
    return { available: true, path: bin, hint: null }
  }
  return {
    available: false,
    path: null,
    hint: missingSofficeHint(),
  }
}

function cacheDir(): string {
  return path.join(app.getPath('userData'), 'raster-cache')
}

async function runSoffice(bin: string, args: string[], cwd: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      env: { ...process.env, SAL_USE_VCLPLUGIN: 'svp' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error('LibreOffice conversion timed out.'))
    }, 180_000)
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(`LibreOffice exited ${code}. ${stderr.trim() || ''}`.trim()))
    })
  })
}

/**
 * Convert a PPTX buffer to PDF via soffice. Results are cached under userData.
 */
export async function convertPptxToPdf(pptxBytes: Uint8Array): Promise<Uint8Array> {
  const bin = await resolveSofficePath()
  if (!bin) {
    throw new Error(
      'LibreOffice (soffice) was not found. Install LibreOffice, then pick Raster again.',
    )
  }
  if (pptxBytes.byteLength < 4 || pptxBytes[0] !== 0x50 || pptxBytes[1] !== 0x4b) {
    throw new Error('Raster conversion expects a PPTX package.')
  }

  const hash = createHash('sha256').update(pptxBytes).digest('hex').slice(0, 24)
  const outDir = cacheDir()
  await fs.mkdir(outDir, { recursive: true, mode: 0o700 })
  const cachedPdf = path.join(outDir, `${hash}.pdf`)
  if (existsSync(cachedPdf)) {
    const cached = await fs.readFile(cachedPdf)
    if (cached.byteLength > MAX_PRESENTATION_BYTES) {
      throw new Error('Raster PDF is too large to open.')
    }
    return new Uint8Array(cached)
  }

  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'present-raster-'))
  const inputPptx = path.join(work, 'deck.pptx')
  try {
    await fs.writeFile(inputPptx, pptxBytes)
    await runSoffice(
      bin,
      ['--headless', '--norestore', '--convert-to', 'pdf', '--outdir', work, inputPptx],
      work,
    )
    const produced = path.join(work, 'deck.pdf')
    if (!existsSync(produced)) {
      throw new Error('LibreOffice did not produce a PDF.')
    }
    const pdf = await fs.readFile(produced)
    if (pdf.byteLength > MAX_PRESENTATION_BYTES) {
      throw new Error('Raster PDF is too large to open.')
    }
    await fs.writeFile(cachedPdf, pdf, { mode: 0o600 })
    return new Uint8Array(pdf)
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
