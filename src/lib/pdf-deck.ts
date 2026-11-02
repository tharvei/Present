/** Detect / label PDF decks opened as page slides. */

export function isPdfFileName(fileName: string): boolean {
  return /\.pdf$/i.test(fileName)
}

export function isPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  )
}
