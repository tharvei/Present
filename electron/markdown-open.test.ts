import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('Markdown open wiring', () => {
  it('advertises .md/.markdown on every platform and keeps Keynote mac-only', () => {
    const main = readFileSync(path.join(root, 'electron/main.ts'), 'utf8')
    const safe = readFileSync(path.join(root, 'electron/safe-path.ts'), 'utf8')
    expect(main).toMatch(/openDialogFilters/)
    expect(main).toMatch(/['"]md['"]/)
    expect(main).toMatch(/['"]markdown['"]/)
    expect(main).toMatch(/process\.platform === ['"]darwin['"]/)
    expect(safe).toMatch(/\.md/)
    expect(safe).toMatch(/\.markdown/)
    expect(safe).toMatch(/\.key/)
  })
})
