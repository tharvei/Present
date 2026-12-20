import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  guestDocumentUrl,
  isAllowedGuestNavigation,
  isBlockedGuestNetworkUrl,
  relativePathFromGuestUrl,
  resolveGuestAssetPath,
} from './html-guest-path'

describe('HTML guest path scope', () => {
  it('parses in-token guest URLs and rejects traversal', () => {
    const token = 'abc123'
    expect(relativePathFromGuestUrl(guestDocumentUrl(token, 'deck.html'), token)).toBe('deck.html')
    expect(relativePathFromGuestUrl(`present-html://${token}/assets/app.css`, token)).toBe(
      'assets/app.css',
    )
    expect(relativePathFromGuestUrl(`present-html://${token}/../secret.txt`, token)).toBeNull()
    expect(relativePathFromGuestUrl(`present-html://other/deck.html`, token)).toBeNull()
    expect(isAllowedGuestNavigation(`present-html://${token}/deck.html`, token)).toBe(true)
    expect(isAllowedGuestNavigation('https://evil.example/', token)).toBe(false)
    expect(isBlockedGuestNetworkUrl('https://cdn.example/app.js')).toBe(true)
    expect(isBlockedGuestNetworkUrl(`present-html://${token}/deck.html`)).toBe(false)
  })

  it('serves files inside the deck directory and rejects symlink escape', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'present-html-guest-'))
    try {
      const deck = path.join(dir, 'deck.html')
      const css = path.join(dir, 'theme.css')
      await fs.writeFile(deck, '<html></html>')
      await fs.writeFile(css, 'body{}')
      await expect(resolveGuestAssetPath(dir, deck, 'theme.css')).resolves.toBe(await fs.realpath(css))
      await fs.symlink('/etc/passwd', path.join(dir, 'escape.css'))
      await expect(resolveGuestAssetPath(dir, deck, 'escape.css')).rejects.toThrow(/outside|not found/)
      await expect(resolveGuestAssetPath(dir, deck, '..')).rejects.toThrow()
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
})
