#!/usr/bin/env node
/**
 * Signed Windows arm64 NSIS build (Authenticode via electron-builder).
 * Loads optional gitignored `.env.signing.local`, then runs electron-builder.
 * Never prints secret values.
 *
 * Prefer WIN_CSC_LINK + WIN_CSC_KEY_PASSWORD so mac CSC_* secrets do not collide.
 * Build output goes to /tmp/present-electron-release, then .exe artifacts copy to ./release.
 *
 * On non-Windows hosts NSIS typically needs Wine (or use GitHub Actions windows-latest).
 * See docs/windows-signing.md.
 */
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { releaseOutDir } from './release-out-dir.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(root, '.env.signing.local')
const outDir = releaseOutDir()

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return
  const text = readFileSync(filePath, 'utf8')
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (!(key in process.env) || !process.env[key]) {
      process.env[key] = val
    }
  }
  console.log('[dist:win] loaded .env.signing.local (values not printed)')
}

loadEnvFile(envFile)
delete process.env.CSC_IDENTITY_AUTO_DISCOVERY

const hasWinCsc =
  Boolean(process.env.WIN_CSC_LINK?.trim()) && Boolean(process.env.WIN_CSC_KEY_PASSWORD?.trim())
const hasGenericCsc =
  Boolean(process.env.CSC_LINK?.trim()) && Boolean(process.env.CSC_KEY_PASSWORD?.trim())

console.log('[dist:win] WIN_CSC_LINK set:', Boolean(process.env.WIN_CSC_LINK?.trim()))
console.log('[dist:win] WIN_CSC_KEY_PASSWORD set:', Boolean(process.env.WIN_CSC_KEY_PASSWORD?.trim()))
console.log('[dist:win] CSC_LINK fallback set:', Boolean(process.env.CSC_LINK?.trim()))
console.log('[dist:win] output:', outDir)

if (!hasWinCsc && !hasGenericCsc) {
  console.error(
    '[dist:win] Missing Authenticode credentials.\n' +
      '  Set WIN_CSC_LINK (path or base64 .pfx) + WIN_CSC_KEY_PASSWORD\n' +
      '  in the environment or .env.signing.local\n' +
      '  See docs/windows-signing.md — or use npm run dist:win:unsigned',
  )
  process.exit(1)
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: 'inherit',
      env: process.env,
      shell: process.platform === 'win32',
    })
    child.on('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${cmd} ${args.join(' ')} exited ${code}`))
    })
  })
}

await run('npm', ['run', 'build'])
await run('npx', [
  'electron-builder',
  '--win',
  '--arm64',
  '--publish',
  'never',
  `--config.directories.output=${outDir}`,
])

const localRelease = path.join(root, 'release')
mkdirSync(localRelease, { recursive: true })
if (existsSync(outDir)) {
  const artifactRe = /\.(exe|blockmap|yml|yaml|json)$/i
  for (const name of readdirSync(outDir)) {
    if (!artifactRe.test(name)) continue
    cpSync(path.join(outDir, name), path.join(localRelease, name), { recursive: true })
  }
  console.log('[dist:win] copied exe artifacts to release/ from', outDir)
}

console.log('[dist:win] done — see release/ (secrets were not printed)')
