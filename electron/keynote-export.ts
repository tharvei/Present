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
import { MAX_PRESENTATION_BYTES } from '../src/lib/presentation-limits'
import { assertSafePptxZip } from '../src/lib/pptx-zip-guard'

export const KEYNOTE_BUNDLE_ID = 'com.apple.iWork.Keynote'
export const KEYNOTE_APP_PATH = '/Applications/Keynote.app'

const KEYNOTE_ATTEMPT_TIMEOUT_MS = 120_000
const KEYNOTE_OSASCRIPT_KILL_MS = 130_000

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

/** Map raw osascript / Keynote failures to actionable copy. */
export function formatKeynoteExportFailure(detail: string): string {
  const d = detail.trim()
  if (/timed out|-1712/i.test(d)) {
    return (
      'Keynote export timed out. Quit other Keynote windows, allow Present → Keynote under ' +
      'System Settings → Privacy & Security → Automation, then try again — or File → Export To → ' +
      'PowerPoint in Keynote and Open the .pptx. See docs/keynote.md.'
    )
  }
  if (/Connection is invalid|-609/i.test(d)) {
    return (
      'Keynote Automation connection failed (−609). Grant Present control of Keynote ' +
      '(System Settings → Privacy & Security → Automation), relaunch both apps, or export to PPTX ' +
      'manually. See docs/keynote.md.'
    )
  }
  if (/not authorized|osascript is not allowed|(-1743)/i.test(d)) {
    return (
      'macOS blocked Keynote Automation. Allow Present to control Keynote under ' +
      'System Settings → Privacy & Security → Automation. See docs/keynote.md.'
    )
  }
  return d ? `Keynote export failed: ${d}` : 'Keynote export failed.'
}

/** AppleScript: open path argv[1], export PPTX to argv[2], close. */
export function keynoteExportAppleScript(): string {
  return [
    'on run argv',
    '  if (count of argv) < 2 then error "Keynote export needs input and output paths."',
    '  set inPath to item 1 of argv',
    '  set outPath to item 2 of argv',
    `  with timeout of ${Math.floor(KEYNOTE_ATTEMPT_TIMEOUT_MS / 1000)} seconds`,
    `    tell application id "${KEYNOTE_BUNDLE_ID}"`,
    '      set theDoc to open (POSIX file inPath)',
    '      try',
    '        export theDoc to (POSIX file outPath) as Microsoft PowerPoint',
    '      on error errMsg number errNum',
    '        try',
    '          close theDoc saving no',
    '        end try',
    '        error errMsg number errNum',
    '      end try',
    '      close theDoc saving no',
    '    end tell',
    '  end timeout',
    'end run',
    '',
  ].join('\n')
}

/** AppleScript: export front document after LaunchServices open. */
export function keynoteExportFrontDocumentAppleScript(): string {
  return [
    'on run argv',
    '  if (count of argv) < 1 then error "Keynote export needs an output path."',
    '  set outPath to item 1 of argv',
    `  with timeout of ${Math.floor(KEYNOTE_ATTEMPT_TIMEOUT_MS / 1000)} seconds`,
    `    tell application id "${KEYNOTE_BUNDLE_ID}"`,
    '      set tries to 0',
    '      repeat until (count of documents) > 0',
    '        delay 0.5',
    '        set tries to tries + 1',
    '        if tries > 40 then error "Keynote did not open the document."',
    '      end repeat',
    '      set theDoc to front document',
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
  // Keynote.app Automation is mac-only. Windows/Linux never promise Keynote — LibreOffice
  // may still import .key when soffice exists; otherwise export PPTX/PDF on a Mac.
  const available = keynoteApp || libreOffice
  let hint: string | null = null
  if (!available) {
    if (process.platform === 'darwin') {
      hint =
        'Install Keynote (App Store) to open .key files, or LibreOffice for a lower-fidelity fallback. See docs/keynote.md.'
    } else if (process.platform === 'win32') {
      hint =
        'Windows builds open PPTX, PDF, and Google Slides links. Keynote (.key) is not a Windows open path — export to PPTX/PDF on a Mac, or install LibreOffice for a lower-fidelity .key import. See docs/keynote.md.'
    } else {
      hint =
        'Opening .key requires LibreOffice (libetonyek). Install LibreOffice, or export to PPTX/PDF from Keynote on a Mac. See docs/keynote.md.'
    }
  } else if (!keynoteApp && libreOffice) {
    hint =
      process.platform === 'darwin'
        ? 'Keynote.app not found — using LibreOffice import (lower fidelity).'
        : 'Using LibreOffice to import .key (lower fidelity). Prefer exporting PPTX/PDF from Keynote on a Mac.'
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

async function runOsascript(script: string, argv: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn('osascript', ['-', ...argv], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error('AppleEvent timed out. (-1712)'))
    }, KEYNOTE_OSASCRIPT_KILL_MS)
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(stderr.trim() || `osascript exit ${code}`))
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

async function spawnOk(command: string, args: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'ignore' })
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${command} exited ${code}`))
    })
  })
}

async function waitForKeynoteReady(maxMs = 15_000): Promise<void> {
  const start = Date.now()
  let lastErr: unknown
  while (Date.now() - start < maxMs) {
    try {
      await runOsascript(
        `tell application id "${KEYNOTE_BUNDLE_ID}" to get name\n`,
        [],
      )
      return
    } catch (err) {
      lastErr = err
      await new Promise((r) => setTimeout(r, 500))
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error('Keynote did not become ready for Automation.')
}

async function ensureKeynoteLaunched(): Promise<void> {
  await spawnOk('open', ['-a', KEYNOTE_APP_PATH])
  await waitForKeynoteReady()
}

async function exportViaKeynoteScript(
  sourcePath: string,
  outPptx: string,
): Promise<void> {
  await ensureKeynoteLaunched()
  await runOsascript(keynoteExportAppleScript(), [sourcePath, outPptx])
}

async function exportViaKeynoteFrontDocument(
  sourcePath: string,
  outPptx: string,
): Promise<void> {
  await ensureKeynoteLaunched()
  await spawnOk('open', ['-a', KEYNOTE_APP_PATH, sourcePath])
  await runOsascript(keynoteExportFrontDocumentAppleScript(), [outPptx])
}

async function exportViaKeynote(sourcePath: string, outPptx: string): Promise<void> {
  if (!isKeynoteAppInstalled()) {
    throw new Error('Keynote.app was not found in /Applications.')
  }

  // Short ASCII work copy — avoids some AppleEvent path edge cases.
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'present-key-in-'))
  const inputCopy = path.join(work, 'deck.key')
  try {
    await fs.cp(sourcePath, inputCopy, { recursive: true })

    const errors: string[] = []
    for (const attempt of [
      () => exportViaKeynoteScript(inputCopy, outPptx),
      () => exportViaKeynoteFrontDocument(inputCopy, outPptx),
    ]) {
      if (existsSync(outPptx)) return
      try {
        await attempt()
        if (existsSync(outPptx)) return
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err))
        // Hard Automation failures rarely recover on immediate retry of the same path.
        if (/Connection is invalid|-609|not authorized|-1743/i.test(String(err))) {
          break
        }
      }
    }
    throw new Error(formatKeynoteExportFailure(errors.filter(Boolean).join(' | ') || 'unknown'))
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}

async function exportViaLibreOffice(sourcePath: string, workDir: string): Promise<string> {
  const bin = await resolveSofficePath()
  if (!bin) {
    throw new Error('LibreOffice (soffice) was not found.')
  }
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
  await fs.mkdir(outDir, { recursive: true, mode: 0o700 })
  const cached = path.join(outDir, `${hash}.pptx`)
  if (existsSync(cached)) {
    const hit = await fs.readFile(cached)
    if (hit.byteLength > MAX_PRESENTATION_BYTES) {
      throw new Error('File is too large to open.')
    }
    if (isPptxZip(hit)) {
      assertSafePptxZip(hit)
      return new Uint8Array(hit)
    }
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
      const detail = errors.filter(Boolean).join('\n')
      const guided = /docs\/keynote\.md|Automation/i.test(detail)
      throw new Error(
        [
          'Could not convert this Keynote deck to PPTX.',
          detail,
          guided
            ? null
            : 'On macOS, allow Present to control Keynote (System Settings → Privacy & Security → Automation), or File → Export To → PowerPoint in Keynote and Open the .pptx. See docs/keynote.md.',
        ]
          .filter(Boolean)
          .join('\n'),
      )
    }

    const bytes = await fs.readFile(outPptx)
    if (bytes.byteLength > MAX_PRESENTATION_BYTES) {
      throw new Error('File is too large to open.')
    }
    if (!isPptxZip(bytes)) {
      throw new Error('Keynote conversion did not produce a valid PPTX package.')
    }
    assertSafePptxZip(bytes)
    await fs.writeFile(cached, bytes, { mode: 0o600 })
    return new Uint8Array(bytes)
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
