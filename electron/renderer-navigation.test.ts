import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isAllowedRendererNavigation, isPathInsideDir } from './renderer-navigation'

describe('renderer navigation allowlist', () => {
  const dist = path.resolve('/tmp/present-dist')

  it('allows packaged file URLs inside dist', () => {
    const indexUrl = pathToFileURL(path.join(dist, 'index.html')).href
    expect(isAllowedRendererNavigation(indexUrl, { distDir: dist, devServerUrl: null })).toBe(true)
  })

  it('rejects file URLs outside dist and non-file schemes', () => {
    const escapeUrl = pathToFileURL(path.resolve('/tmp/secret.txt')).href
    expect(isAllowedRendererNavigation(escapeUrl, { distDir: dist, devServerUrl: null })).toBe(false)
    expect(
      isAllowedRendererNavigation('https://evil.example/', { distDir: dist, devServerUrl: null }),
    ).toBe(false)
    expect(
      isAllowedRendererNavigation('file://evil.example/etc/passwd', {
        distDir: dist,
        devServerUrl: null,
      }),
    ).toBe(false)
  })

  it('allows the Vite dev server origin only', () => {
    const dev = 'http://127.0.0.1:5173'
    expect(
      isAllowedRendererNavigation(`${dev}/src/main.tsx`, { distDir: dist, devServerUrl: dev }),
    ).toBe(true)
    expect(
      isAllowedRendererNavigation('http://127.0.0.1:5173.evil/', {
        distDir: dist,
        devServerUrl: dev,
      }),
    ).toBe(false)
  })

  it('treats dist children as inside', () => {
    expect(isPathInsideDir(dist, path.join(dist, 'assets', 'app.js'))).toBe(true)
    expect(isPathInsideDir(dist, path.resolve(dist, '..', 'outside.js'))).toBe(false)
  })
})
