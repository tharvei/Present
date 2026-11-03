import { describe, expect, it } from 'vitest'
import { formatBridgeError, isKeynoteFileName } from './bridge-error'

describe('formatBridgeError', () => {
  it('strips Electron invoke prefixes', () => {
    expect(
      formatBridgeError(
        new Error(
          "Error invoking remote method 'present:read-file': Error: Could not convert this Keynote deck to PPTX.",
        ),
      ),
    ).toBe('Could not convert this Keynote deck to PPTX.')
  })

  it('passes through plain messages', () => {
    expect(formatBridgeError(new Error('File not found.'))).toBe('File not found.')
  })
})

describe('isKeynoteFileName', () => {
  it('detects .key', () => {
    expect(isKeynoteFileName('Talk.key')).toBe(true)
    expect(isKeynoteFileName('Talk.pptx')).toBe(false)
  })
})
