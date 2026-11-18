import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(path.join(root, 'electron/libreoffice.ts'), 'utf8')

describe('LibreOffice soffice discovery', () => {
  it('includes Windows Program Files soffice candidates', () => {
    expect(source).toContain('C:\\\\Program Files\\\\LibreOffice\\\\program\\\\soffice.exe')
    expect(source).toContain('C:\\\\Program Files (x86)\\\\LibreOffice\\\\program\\\\soffice.exe')
    expect(source).toMatch(/windowsSofficeCandidates/)
  })

  it('uses platform-specific missing hints', () => {
    expect(source).toMatch(/missingSofficeHint/)
    expect(source).toMatch(/win32/)
    expect(source).toMatch(/Program Files/)
  })
})
