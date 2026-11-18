#!/usr/bin/env node
/** Copy electron-builder dmg/zip/exe artifacts from the pack output into ./release. */
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { releaseOutDir } from './release-out-dir.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = releaseOutDir()
const localRelease = path.join(root, 'release')
const artifactRe = /\.(dmg|zip|exe|blockmap|yml|yaml|json)$/i

if (!existsSync(outDir)) {
  console.warn('[copy-release] missing', outDir)
  process.exit(0)
}
mkdirSync(localRelease, { recursive: true })
for (const name of readdirSync(outDir)) {
  if (!artifactRe.test(name)) continue
  cpSync(path.join(outDir, name), path.join(localRelease, name), { recursive: true })
}
console.log('[copy-release] synced artifacts →', localRelease)
