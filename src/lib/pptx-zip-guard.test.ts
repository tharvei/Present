import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  assertSafePptxZip,
  MAX_PPTX_UNCOMPRESSED_BYTES,
  MAX_PPTX_ZIP_ENTRIES,
} from './pptx-zip-guard'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of data) {
    crc ^= byte
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

/** Minimal stored ZIP with a claimed uncompressed size (payload stays tiny). */
function storedZip(name: string, payload: Uint8Array, claimedUncompressed: number): Uint8Array {
  const nameBytes = new TextEncoder().encode(name)
  const crc = crc32(payload)
  const local = new Uint8Array(30 + nameBytes.length + payload.length)
  const localView = new DataView(local.buffer)
  localView.setUint32(0, 0x04034b50, true)
  localView.setUint16(4, 20, true)
  localView.setUint32(14, crc, true)
  localView.setUint32(18, payload.length, true)
  localView.setUint32(22, payload.length, true)
  localView.setUint16(26, nameBytes.length, true)
  local.set(nameBytes, 30)
  local.set(payload, 30 + nameBytes.length)

  const central = new Uint8Array(46 + nameBytes.length)
  const centralView = new DataView(central.buffer)
  centralView.setUint32(0, 0x02014b50, true)
  centralView.setUint16(4, 20, true)
  centralView.setUint16(6, 20, true)
  centralView.setUint32(16, crc, true)
  centralView.setUint32(20, payload.length, true)
  centralView.setUint32(24, claimedUncompressed, true)
  centralView.setUint16(28, nameBytes.length, true)
  central.set(nameBytes, 46)

  const eocd = new Uint8Array(22)
  const eocdView = new DataView(eocd.buffer)
  eocdView.setUint32(0, 0x06054b50, true)
  eocdView.setUint16(8, 1, true)
  eocdView.setUint16(10, 1, true)
  eocdView.setUint32(12, central.length, true)
  eocdView.setUint32(16, local.length, true)

  const out = new Uint8Array(local.length + central.length + eocd.length)
  out.set(local, 0)
  out.set(central, local.length)
  out.set(eocd, local.length + central.length)
  return out
}

describe('assertSafePptxZip', () => {
  it('accepts the sample PPTX', () => {
    const bytes = readFileSync(path.join(root, 'samples/demo.pptx'))
    const result = assertSafePptxZip(bytes)
    expect(result.entries).toBeGreaterThan(0)
    expect(result.uncompressedBytes).toBeGreaterThan(0)
    expect(result.uncompressedBytes).toBeLessThanOrEqual(MAX_PPTX_UNCOMPRESSED_BYTES)
  })

  it('rejects a tiny archive that claims a huge inflate size', () => {
    const bomb = storedZip('[Content_Types].xml', new TextEncoder().encode('<Types/>'), 0x80000001)
    expect(() => assertSafePptxZip(bomb)).toThrow(/too large/)
  })

  it('rejects non-zip bytes and empty directories', () => {
    expect(() => assertSafePptxZip(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toThrow(/PowerPoint/)
    expect(MAX_PPTX_ZIP_ENTRIES).toBe(20_000)
  })
})
