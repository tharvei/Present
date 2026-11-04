import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('present power / sleep prevention', () => {
  it('main wires powerSaveBlocker helpers and quit release', () => {
    const main = readFileSync(path.join(root, 'electron/main.ts'), 'utf8')
    expect(main).toMatch(/setPresentingActive/)
    expect(main).toMatch(/stopPresentPowerBlocker/)
    expect(main).toMatch(/present:set-presenting/)
    expect(main).toMatch(/before-quit|will-quit/)
  })

  it('preload exposes setPresenting + presentPowerStatus', () => {
    const preload = readFileSync(path.join(root, 'electron/preload.ts'), 'utf8')
    expect(preload).toMatch(/setPresenting/)
    expect(preload).toMatch(/presentPowerStatus/)
  })

  it('module uses prevent-display-sleep', () => {
    const mod = readFileSync(path.join(root, 'electron/present-power.ts'), 'utf8')
    expect(mod).toMatch(/prevent-display-sleep/)
    expect(mod).toMatch(/powerSaveBlocker\.start/)
    expect(mod).toMatch(/powerSaveBlocker\.stop/)
  })

  it('App enables blocker while a deck is open', () => {
    const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
    expect(app).toMatch(/setPresenting\(Boolean\(deck\)\)/)
  })
})
