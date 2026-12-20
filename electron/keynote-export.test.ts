import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  formatKeynoteExportFailure,
  isKeynotePath,
  keynoteExportAppleScript,
  keynoteExportFrontDocumentAppleScript,
  KEYNOTE_BUNDLE_ID,
} from './keynote-export'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('Keynote open support', () => {
  it('detects .key paths case-insensitively', () => {
    expect(isKeynotePath('/tmp/Deck.key')).toBe(true)
    expect(isKeynotePath('/tmp/Deck.KEY')).toBe(true)
    expect(isKeynotePath('/tmp/Deck.pptx')).toBe(false)
  })

  it('AppleScript targets the iWork Keynote bundle id (not display name)', () => {
    const script = keynoteExportAppleScript()
    expect(script).toContain(`tell application id "${KEYNOTE_BUNDLE_ID}"`)
    expect(script).toContain('as Microsoft PowerPoint')
    expect(script).toContain('close theDoc saving no')
    expect(script).not.toContain('close d saving no')
    expect(script).not.toMatch(/tell application "Keynote"/)
    expect(keynoteExportFrontDocumentAppleScript()).toContain('front document')
  })

  it('maps Automation failures to actionable copy', () => {
    expect(formatKeynoteExportFailure('AppleEvent timed out. (-1712)')).toMatch(/Automation/)
    expect(formatKeynoteExportFailure('Connection is invalid. (-609)')).toMatch(/−609|-609/)
    expect(formatKeynoteExportFailure('Connection is invalid. (-609)')).toMatch(/Automation/)
  })

  it('wires .key into the open dialog, safe-path, and read-file convert path', () => {
    const main = readFileSync(path.join(root, 'electron/main.ts'), 'utf8')
    const safe = readFileSync(path.join(root, 'electron/safe-path.ts'), 'utf8')
    // Open dialog advertises Keynote on darwin only; convert path stays available for LO fallback.
    expect(main).toMatch(/openDialogFilters/)
    expect(main).toMatch(/['"]key['"]/)
    expect(main).toMatch(/process\.platform === ['"]darwin['"]/)
    expect(main).toMatch(/convertKeynoteToPptx/)
    expect(main).toMatch(/present:keynote-status/)
    expect(safe).toMatch(/\.key/)
    expect(safe).toMatch(/packageByteSize|isDirectory/)
  })
})
