/**
 * pdfjs-dist 5.7+ uses ES2024 APIs not yet in Electron 37 (Chromium 138):
 * - Uint8Array#toHex (fingerprints)
 * - Map#getOrInsertComputed (internal caches / render)
 * Apply in the renderer and in the dedicated worker entry before pdf.worker loads.
 */

export function ensurePdfjsRuntimePolyfills(): void {
  const u8 = Uint8Array.prototype as Uint8Array & { toHex?: () => string }
  if (typeof u8.toHex !== 'function') {
    u8.toHex = function toHex(this: Uint8Array): string {
      let out = ''
      for (let i = 0; i < this.length; i++) {
        out += this[i]!.toString(16).padStart(2, '0')
      }
      return out
    }
  }

  const U8 = Uint8Array as unknown as { fromHex?: (hex: string) => Uint8Array }
  if (typeof U8.fromHex !== 'function') {
    U8.fromHex = (hex: string) => {
      const clean = hex.replace(/\s+/g, '')
      if (clean.length % 2 !== 0) throw new SyntaxError('Invalid hex string length')
      const bytes = new Uint8Array(clean.length / 2)
      for (let i = 0; i < bytes.length; i++) {
        const byte = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16)
        if (Number.isNaN(byte)) throw new SyntaxError('Invalid hex string')
        bytes[i] = byte
      }
      return bytes
    }
  }

  const mapProto = Map.prototype as Map<unknown, unknown> & {
    getOrInsert?: (key: unknown, defaultValue: unknown) => unknown
    getOrInsertComputed?: (key: unknown, callbackFn: (key: unknown) => unknown) => unknown
  }

  if (typeof mapProto.getOrInsert !== 'function') {
    mapProto.getOrInsert = function getOrInsert(key, defaultValue) {
      if (this.has(key)) return this.get(key)
      this.set(key, defaultValue)
      return defaultValue
    }
  }

  if (typeof mapProto.getOrInsertComputed !== 'function') {
    mapProto.getOrInsertComputed = function getOrInsertComputed(key, callbackFn) {
      if (this.has(key)) return this.get(key)
      const value = callbackFn(key)
      this.set(key, value)
      return value
    }
  }
}

ensurePdfjsRuntimePolyfills()
