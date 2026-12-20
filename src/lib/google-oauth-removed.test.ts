import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GOOGLE_SLIDES_SHARE_HINT } from './google-slides'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')

describe('Google OAuth removed (v0.3.0)', () => {
  it('no longer ships the OAuth main-process module', () => {
    expect(existsSync(path.join(root, 'electron/google-oauth.ts'))).toBe(false)
  })

  it('keeps Link open but drops sign-in IPC and Account menu', () => {
    const main = readFileSync(path.join(root, 'electron/main.ts'), 'utf8')
    const preload = readFileSync(path.join(root, 'electron/preload.ts'), 'utf8')
    expect(main).toMatch(/present:fetch-google-slides/)
    expect(main).toMatch(/fetchPublicGoogleSlidesPptx/)
    expect(main).not.toMatch(/present:google-sign-in/)
    expect(main).not.toMatch(/Sign in with Google/)
    expect(main).not.toMatch(/exportDrivePptx/)
    expect(preload).toMatch(/fetchGoogleSlides/)
    expect(preload).not.toMatch(/googleSignIn/)
  })

  it('share hint tells users to use anyone-with-link or download PPTX', () => {
    expect(GOOGLE_SLIDES_SHARE_HINT).toMatch(/Anyone with the link/)
    expect(GOOGLE_SLIDES_SHARE_HINT).not.toMatch(/Sign in with Google/)
  })
})
