#!/usr/bin/env node
/**
 * Signed + notarized macOS build.
 * Loads optional gitignored `.env.signing.local`, then runs electron-builder.
 * Never prints secret values.
 *
 * Build output goes to /tmp/present-electron-release (outside ~/Documents) so
 * Sequoia's sticky com.apple.provenance xattr cannot break codesign, then
 * artifacts are copied into ./release for local convenience.
 */
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(root, '.env.signing.local')
const outDir = '/tmp/present-electron-release'

// Prefer SHA-1 identity hash — Keychain may contain duplicate CN certs (old unpaired + new).
const DEFAULT_CSC_NAME = 'E19C057489A70DD94FB391CDA0CC1D5850749DC4'
const DEFAULT_TEAM_ID = 'WX838P2L79'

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
  console.log('[dist:mac] loaded .env.signing.local (values not printed)')
}

loadEnvFile(envFile)

process.env.CSC_NAME = process.env.CSC_NAME || DEFAULT_CSC_NAME
process.env.APPLE_TEAM_ID = process.env.APPLE_TEAM_ID || DEFAULT_TEAM_ID
process.env.COPYFILE_DISABLE = '1'
delete process.env.CSC_IDENTITY_AUTO_DISCOVERY

const hasAppleId =
  Boolean(process.env.APPLE_ID?.trim()) &&
  Boolean(process.env.APPLE_APP_SPECIFIC_PASSWORD?.trim())
const hasApiKey =
  Boolean(process.env.APPLE_API_KEY?.trim() || process.env.APPLE_API_KEY_PATH?.trim()) &&
  Boolean(process.env.APPLE_API_KEY_ID?.trim()) &&
  Boolean(process.env.APPLE_API_ISSUER?.trim())

console.log('[dist:mac] CSC_NAME set:', Boolean(process.env.CSC_NAME))
console.log('[dist:mac] APPLE_TEAM_ID set:', Boolean(process.env.APPLE_TEAM_ID))
console.log('[dist:mac] notarize auth: apple-id=', hasAppleId, ' api-key=', hasApiKey)
console.log('[dist:mac] output:', outDir)

if (!hasAppleId && !hasApiKey) {
  console.error(
    '[dist:mac] Missing notarization credentials.\n' +
      '  Set APPLE_ID + APPLE_APP_SPECIFIC_PASSWORD + APPLE_TEAM_ID\n' +
      '  (or App Store Connect API key env vars) in the environment or .env.signing.local\n' +
      '  See docs/mac-signing.md — or use npm run dist:mac:unsigned',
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
await run('npx', ['electron-builder', '--mac', 'dmg', 'zip'])

const localRelease = path.join(root, 'release')
mkdirSync(localRelease, { recursive: true })
if (existsSync(outDir)) {
  // Only copy distributable files — avoid cpSync of mac-arm64 (framework symlinks break).
  const artifactRe = /\.(dmg|zip|blockmap|yml|yaml|json)$/i
  for (const name of readdirSync(outDir)) {
    if (!artifactRe.test(name)) continue
    cpSync(path.join(outDir, name), path.join(localRelease, name), { recursive: true })
  }
  console.log('[dist:mac] copied dmg/zip artifacts to release/ from', outDir)
}

console.log('[dist:mac] done — see release/ (secrets were not printed)')
