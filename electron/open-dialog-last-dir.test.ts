import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const mainSrc = readFileSync(path.join(root, 'electron/main.ts'), 'utf8')

describe('open dialog last directory', () => {
  it('uses the persisted last folder instead of hardcoding samples', () => {
    expect(mainSrc).toMatch(/readLastOpenDirectory/)
    expect(mainSrc).toMatch(/rememberOpenDirectoryFromFile/)
    expect(mainSrc).not.toMatch(/defaultPath:\s*path\.join\(__dirname,\s*['\"]\.\.\/samples['\"]\)/)
  })

  it('omits defaultPath on first launch so the OS picks', () => {
    expect(mainSrc).toMatch(/\.\.\.\(lastDir \? \{ defaultPath: lastDir \} : \{\}\)/)
  })
})
