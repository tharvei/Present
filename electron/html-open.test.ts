import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('HTML open wiring', () => {
  it('advertises .html/.htm on every platform and keeps Keynote mac-only', () => {
    const main = readFileSync(path.join(root, 'electron/main.ts'), 'utf8')
    const safe = readFileSync(path.join(root, 'electron/safe-path.ts'), 'utf8')
    const guest = readFileSync(path.join(root, 'electron/html-guest.ts'), 'utf8')
    expect(main).toMatch(/['"]html['"]/)
    expect(main).toMatch(/['"]htm['"]/)
    expect(main).toMatch(/process\.platform === ['"]darwin['"]/)
    expect(main).toMatch(/present:html-guest-open/)
    expect(safe).toMatch(/\.html/)
    expect(safe).toMatch(/\.htm/)
    expect(safe).toMatch(/\.key/)
    expect(guest).toMatch(/sandbox:\s*true/)
    expect(guest).toMatch(/HTML_GUEST_PARTITION/)
    expect(guest).toMatch(/fromPartition/)
    expect(guest).toMatch(/WebContentsView/)
    expect(guest).toMatch(/nodeIntegration:\s*false/)
    const workspace = readFileSync(path.join(root, 'src/components/HtmlDeckWorkspace.tsx'), 'utf8')
    expect(workspace).not.toMatch(/<iframe/)
    expect(workspace).not.toMatch(/allow-same-origin/)
  })

  it('does not attach a Present preload to the guest', () => {
    const guest = readFileSync(path.join(root, 'electron/html-guest.ts'), 'utf8')
    const start = guest.indexOf('function guestWebPreferences')
    const end = guest.indexOf('function hardenGuestContents')
    const prefs = guest.slice(start, end)
    expect(prefs).not.toMatch(/preload/)
    const html = readFileSync(path.join(root, 'index.html'), 'utf8')
    expect(html).toMatch(/frame-src 'none'/)
    expect(html).not.toMatch(/present-html:/)
  })
})
