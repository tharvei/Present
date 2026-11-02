#!/usr/bin/env node
/**
 * Mac App Store (.pkg) build via electron-builder `mas` target.
 * Requires Apple Distribution + Mac Installer certs and a MAS provisioning profile.
 * See docs/mac-app-store.md — secrets stay out of git.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const profile =
  process.env.MAS_PROVISIONING_PROFILE?.trim() ||
  path.join(root, 'build/present.mas.provisionprofile')

console.log('[dist:mas] Apple Distribution / Mac Installer certs must be in Keychain')
console.log('[dist:mas] provisioning profile:', existsSync(profile) ? profile : '(missing — set MAS_PROVISIONING_PROFILE)')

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

const args = ['electron-builder', '--mac', 'mas']
if (existsSync(profile)) {
  args.push(`--config.mas.provisioningProfile=${profile}`)
}

await run('npx', args)
console.log('[dist:mas] done — upload the .pkg from /tmp/present-electron-release via Transporter')
