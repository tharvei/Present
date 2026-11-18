#!/usr/bin/env node
/**
 * Unsigned Windows arm64 NSIS build (QA / machines without Authenticode).
 * Never claims signing. Prefer labeling shared EXEs as unsigned.
 * See docs/windows-signing.md.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { releaseOutDir } from './release-out-dir.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = releaseOutDir()

process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'
console.log('[dist:win:unsigned] CSC_IDENTITY_AUTO_DISCOVERY=false')
console.log('[dist:win:unsigned] output:', outDir, '→ release/')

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
await run('node', ['./scripts/copy-release-artifacts.mjs'])
console.log('[dist:win:unsigned] done — artifact is UNSIGNED')
