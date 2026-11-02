/**
 * Open Apple Keynote (.key) by converting to PPTX.
 * Primary: Keynote.app AppleScript export (bundle id, avoids name collisions).
 * Fallback: LibreOffice / libetonyek when soffice is installed.
 * Never interpolates paths into a shell — fixed argv only.
 */
import { app } from 'electron'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { resolveSofficePath } from './libreoffice'

export const KEYNOTE_BUNDLE_ID = 'com.apple.iWork.Keynote'
export const KEYNOTE_APP_PATH = '/Applications/Keynote.app'

export type KeynoteStatus = {
  available: boolean
  /** true when Keynote.app is present (macOS). */
  keynoteApp: boolean
  /** true when LibreOffice soffice can be used as fallback. */
  libreOffice: boolean
  hint: string | null
}

function cacheDir(): string {
  return path.join(app.getPath('userData'), 'keynote-cache')
}

export function isKeynotePath(filePath: string): boolean {
  return path.extname(filePath).toLowerCase() === '.key'
}

export function isKeynoteAppInstalled(): boolean {
  return process.platform === 'darwin' && existsSync(KEYNOTE_APP_PATH)
}

/** AppleScript body used by convert — paths arrive via osascript argv. */
export function keynoteExportAppleScript(): string {
  return [
    'on run argv',
    '  if (count of argv) < 2 then error "Keynote export needs input and output paths."',
    '  set inPath to item 1 of argv',
    '  set outPath to item 2 of argv',
    '  with timeout of 300 seconds',
    `    tell application id "${KEYNOTE_BUNDLE_ID}"`,
    '      set theDoc to open (POSIX file inPath)',
    '      export theDoc to (POSIX file outPath) as Microsoft PowerPoint',
    '      close theDoc saving no',
    '    end tell',
    '  end timeout',
    'end run',
    '',
  ].join('\n')
}

export async function getKeynoteStatus(): Promise<KeynoteStatus> {
  const keynoteApp = isKeynoteAppInstalled()
  const soffice = await resolveSofficePath()
  const libreOffice = Boolean(soffice)
  const available = keynoteApp || libreOffice
  let hint: string | null = null
  if (!available) {
    hint =
      process.platform === 'darwin'
        ? 'Install Keynote (App Store) to open .key files, or LibreOffice for a lower-fidelity fallback. See docs/keynote.md.'
        : 'Opening .key requires LibreOffice (libetonyek). Install LibreOffice, or export to PPTX/PDF from Keynote on a Mac. See docs/keynote.md.'
  } else if (!keynoteApp && libreOffice) {
    hint = 'Keynote.app not found — using LibreOffice import (lower fidelity).'
  }
  return { available, keynoteApp, libreOffice, hint }
}

async function fingerprint(sourcePath: string): Promise<string> {
  const st = await fs.stat(sourcePath)
  return createHash('sha256')
    .update(`${sourcePath}\0${st.mtimeMs}\0${st.size}\0${st.isDirectory() ? 'dir' : 'file'}`)
    .digest('hex')
    .slice(0, 24)
}

function isPptxZip(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

async function runOsascript(script: string, argvPaths: [string, string]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    // osascript - <in> <out>  →  script on stdin, paths in argv (no shell).
    const child = spawn('osascript', ['-', argvPaths[0], argvPaths[1]], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(
        new Error(
          'Keynote export timed out. If macOS asked for Automation permission, allow Present to control Keynote and try again.',
        ),
      )
    }, 320_000)
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else {
        const detail = stderr.trim()
        reject(
          new Error(
            detail
              ? `Keynote export failed: ${detail}`
              : `Keynote export failed (osascript exit ${code}).`,
          ),
        )
      }
    })
    child.stdin.write(script)
    child.stdin.end()
  })
}

async function runSofficeConvert(bin: string, args: string[], cwd: string): Promise<void> {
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
      reject(new Error('LibreOffice Keynote conversion timed out.'))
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

async function ensureKeynoteLaunched(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn('open', ['-a', KEYNOTE_APP_PATH], { stdio: 'ignore' })
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`Could not launch Keynote (open exit ${code}).`))
    })
  })
  // Give Keynote a moment before AppleEvents (avoids cold-start timeouts).
  await new Promise((r) => setTimeout(r, 1500))
}

async function exportViaKeynote(sourcePath: string, outPptx: string): Promise<void> {
  if (!isKeynoteAppInstalled()) {
    throw new Error('Keynote.app was not found in /Applications.')
  }
  await ensureKeynoteLaunched()
  await runOsascript(keynoteExportAppleScript(), [sourcePath, outPptx])
}

async function exportViaLibreOffice(sourcePath: string, workDir: string): Promise<string> {
  const bin = await resolveSofficePath()
  if (!bin) {
    throw new Error('LibreOffice (soffice) was not found.')
  }
  // Copy into the work dir so package-form .key and odd paths are stable for soffice.
  const base = 'deck.key'
  const inputCopy = path.join(workDir, base)
  await fs.cp(sourcePath, inputCopy, { recursive: true })
  await runSofficeConvert(
    bin,
    ['--headless', '--norestore', '--convert-to', 'pptx', '--outdir', workDir, inputCopy],
    workDir,
  )
  const produced = path.join(workDir, 'deck.pptx')
  if (!existsSync(produced)) {
    throw new Error('LibreOffice did not produce a PPTX from the Keynote file.')
  }
  return produced
}

/**
 * Convert a local .key path to PPTX bytes (cached under userData/keynote-cache).
 */
export async function convertKeynoteToPptx(sourcePath: string): Promise<Uint8Array> {
  if (!isKeynotePath(sourcePath)) {
    throw new Error('Keynote conversion expects a .key path.')
  }

  const status = await getKeynoteStatus()
  if (!status.available) {
    throw new Error(status.hint || 'Cannot open Keynote files on this machine.')
  }

  const hash = await fingerprint(sourcePath)
  const outDir = cacheDir()
  await fs.mkdir(outDir, { recursive: true })
  const cached = path.join(outDir, `${hash}.pptx`)
  if (existsSync(cached)) {
    const hit = await fs.readFile(cached)
    if (isPptxZip(hit)) return new Uint8Array(hit)
  }

  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'present-keynote-'))
  const outPptx = path.join(work, 'export.pptx')
  const errors: string[] = []

  try {
    if (status.keynoteApp) {
      try {
        await exportViaKeynote(sourcePath, outPptx)
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err))
      }
    }

    if (!existsSync(outPptx) && status.libreOffice) {
      try {
        const produced = await exportViaLibreOffice(sourcePath, work)
        await fs.copyFile(produced, outPptx)
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err))
      }
    }

    if (!existsSync(outPptx)) {
      throw new Error(
        [
          'Could not convert this Keynote deck to PPTX.',
          ...errors,
          'On macOS, allow Present to control Keynote (System Settings → Privacy & Security → Automation), or File → Export To → PowerPoint in Keynote and Open the .pptx. See docs/keynote.md.',
        ]
          .filter(Boolean)
          .join('\n'),
      )
    }

    const bytes = await fs.readFile(outPptx)
    if (!isPptxZip(bytes)) {
      throw new Error('Keynote conversion did not produce a valid PPTX package.')
    }
    await fs.writeFile(cached, bytes)
    return new Uint8Array(bytes)
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
