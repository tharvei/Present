/**
 * Reject PPTX packages whose ZIP directory claims a huge uncompressed size.
 * Parsers inflate slide XML in memory; a small archive can otherwise exhaust RAM.
 *
 * Inspects the central directory only — does not inflate entries.
 */
import { MAX_PRESENTATION_BYTES } from './presentation-limits'

/** Uncompressed ceiling: 4× the on-disk open cap, still bounded for inflate. */
export const MAX_PPTX_UNCOMPRESSED_BYTES = MAX_PRESENTATION_BYTES * 4

/** OOXML decks with media stay well below this; zip bombs often use huge counts. */
export const MAX_PPTX_ZIP_ENTRIES = 20_000

const EOCD_SIG = 0x06054b50
const ZIP64_EOCD_SIG = 0x06064b50
const ZIP64_LOCATOR_SIG = 0x07064b50
const CD_SIG = 0x02014b50
const MAX_EOCD_COMMENT = 0xffff

export type PptxZipGuardResult = {
  entries: number
  uncompressedBytes: number
}

function asBytes(source: ArrayBuffer | Uint8Array): Uint8Array {
  return source instanceof Uint8Array ? source : new Uint8Array(source)
}

function u16(view: DataView, offset: number): number {
  return view.getUint16(offset, true)
}

function u32(view: DataView, offset: number): number {
  return view.getUint32(offset, true)
}

function u64(view: DataView, offset: number): number {
  const value = view.getBigUint64(offset, true)
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('PowerPoint package directory is too large to open.')
  }
  return Number(value)
}

function findEocdOffset(bytes: Uint8Array, view: DataView): number {
  if (bytes.byteLength < 22) {
    throw new Error('Not a PowerPoint package.')
  }
  const min = Math.max(0, bytes.byteLength - (22 + MAX_EOCD_COMMENT))
  for (let offset = bytes.byteLength - 22; offset >= min; offset--) {
    if (u32(view, offset) !== EOCD_SIG) continue
    const commentLen = u16(view, offset + 20)
    if (offset + 22 + commentLen === bytes.byteLength) return offset
  }
  throw new Error('Not a PowerPoint package.')
}

function readZip64Directory(
  view: DataView,
  eocdOffset: number,
): { entries: number; cdSize: number; cdOffset: number } | null {
  if (eocdOffset < 20) return null
  const locator = eocdOffset - 20
  if (u32(view, locator) !== ZIP64_LOCATOR_SIG) return null
  const zip64Offset = u64(view, locator + 8)
  if (zip64Offset + 56 > view.byteLength) {
    throw new Error('PowerPoint package directory is truncated.')
  }
  if (u32(view, zip64Offset) !== ZIP64_EOCD_SIG) {
    throw new Error('PowerPoint package directory is invalid.')
  }
  return {
    entries: u64(view, zip64Offset + 32),
    cdSize: u64(view, zip64Offset + 40),
    cdOffset: u64(view, zip64Offset + 48),
  }
}

/**
 * Validate a PPTX ZIP: entry count and claimed uncompressed size stay bounded.
 * Throws a user-facing error when the package looks like a zip bomb.
 */
export function assertSafePptxZip(source: ArrayBuffer | Uint8Array): PptxZipGuardResult {
  const bytes = asBytes(source)
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('Not a PowerPoint package.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const eocdOffset = findEocdOffset(bytes, view)

  let entries = u16(view, eocdOffset + 10)
  let cdSize = u32(view, eocdOffset + 12)
  let cdOffset = u32(view, eocdOffset + 16)

  if (entries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const zip64 = readZip64Directory(view, eocdOffset)
    if (!zip64) {
      throw new Error('PowerPoint package directory is invalid.')
    }
    entries = zip64.entries
    cdSize = zip64.cdSize
    cdOffset = zip64.cdOffset
  }

  if (entries <= 0) {
    throw new Error('PowerPoint package is empty.')
  }
  if (entries > MAX_PPTX_ZIP_ENTRIES) {
    throw new Error('PowerPoint package has too many files to open safely.')
  }
  if (cdOffset < 0 || cdSize < 0 || cdOffset + cdSize > bytes.byteLength) {
    throw new Error('PowerPoint package directory is truncated.')
  }

  let cursor = cdOffset
  const cdEnd = cdOffset + cdSize
  let uncompressedBytes = 0
  let seen = 0

  while (cursor + 46 <= cdEnd) {
    if (u32(view, cursor) !== CD_SIG) {
      throw new Error('PowerPoint package directory is invalid.')
    }
    const compressed = u32(view, cursor + 20)
    const uncompressed = u32(view, cursor + 24)
    const nameLen = u16(view, cursor + 28)
    const extraLen = u16(view, cursor + 30)
    const commentLen = u16(view, cursor + 32)
    const next = cursor + 46 + nameLen + extraLen + commentLen
    if (next > cdEnd) {
      throw new Error('PowerPoint package directory is truncated.')
    }

    let entryUncompressed = uncompressed
    if (uncompressed === 0xffffffff || compressed === 0xffffffff) {
      entryUncompressed = zip64UncompressedSize(view, cursor + 46 + nameLen, extraLen)
    }
    if (entryUncompressed > MAX_PPTX_UNCOMPRESSED_BYTES) {
      throw new Error('PowerPoint package expands too large to open safely.')
    }
    uncompressedBytes += entryUncompressed
    if (uncompressedBytes > MAX_PPTX_UNCOMPRESSED_BYTES) {
      throw new Error('PowerPoint package expands too large to open safely.')
    }

    seen += 1
    if (seen > MAX_PPTX_ZIP_ENTRIES) {
      throw new Error('PowerPoint package has too many files to open safely.')
    }
    cursor = next
  }

  if (seen !== entries) {
    throw new Error('PowerPoint package directory is invalid.')
  }

  return { entries: seen, uncompressedBytes }
}

function zip64UncompressedSize(view: DataView, extraOffset: number, extraLen: number): number {
  const extraEnd = extraOffset + extraLen
  let cursor = extraOffset
  while (cursor + 4 <= extraEnd) {
    const headerId = u16(view, cursor)
    const dataSize = u16(view, cursor + 2)
    const dataStart = cursor + 4
    const dataEnd = dataStart + dataSize
    if (dataEnd > extraEnd) break
    if (headerId === 0x0001 && dataSize >= 8) {
      return u64(view, dataStart)
    }
    cursor = dataEnd
  }
  throw new Error('PowerPoint package directory is invalid.')
}
