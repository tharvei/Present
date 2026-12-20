/**
 * DocumentInitParameters for Present's packaged Electron renderer.
 *
 * - Ship cmaps / standard_fonts / wasm under dist/pdfjs (Vite plugin).
 * - Load them via main-process IPC (file:// cannot useWorkerFetch).
 * - Disable useSystemFonts so Windows does not substitute broken glyphs for
 *   PDF standard fonts (Helvetica/Times/…) that macOS happens to have.
 */
export type PdfjsBinaryKind = 'cMapUrl' | 'standardFontDataUrl' | 'wasmUrl'

/** Subset of pdf.js DocumentInitParameters we always set for Present. */
export type PdfjsDocumentInit = {
  data: ArrayBuffer | Uint8Array
  cMapUrl: string
  cMapPacked: true
  standardFontDataUrl: string
  wasmUrl: string
  useWorkerFetch: false
  useSystemFonts: false
  enableXfa: false
  /** GHSA-hq66-cqwq-w95j: never run PDF JavaScript in Present. */
  enableScripting: false
  stopAtErrors: false
  BinaryDataFactory: new (urls: PdfjsFactoryUrls) => PresentPdfjsBinaryDataFactory
}

type PdfjsResourceReader = (kind: PdfjsBinaryKind, filename: string) => Promise<Uint8Array>

export type PdfjsFactoryUrls = {
  cMapUrl?: string | null
  standardFontDataUrl?: string | null
  wasmUrl?: string | null
}

/** Placeholder base URLs — required by pdf.js even when BinaryDataFactory serves bytes. */
export function pdfjsAssetBaseUrls(baseURI: string = typeof document !== 'undefined' ? document.baseURI : 'file:///'): {
  cMapUrl: string
  standardFontDataUrl: string
  wasmUrl: string
} {
  const root = new URL('pdfjs/', baseURI)
  return {
    cMapUrl: new URL('cmaps/', root).href,
    standardFontDataUrl: new URL('standard_fonts/', root).href,
    wasmUrl: new URL('wasm/', root).href,
  }
}

/**
 * BinaryDataFactory used when useWorkerFetch is false (packaged file:// and our
 * explicit setting). pdf.js constructs it as `new Factory({ cMapUrl, … })`.
 */
export class PresentPdfjsBinaryDataFactory {
  cMapUrl: string
  standardFontDataUrl: string
  wasmUrl: string
  #read: PdfjsResourceReader

  constructor(urls: PdfjsFactoryUrls, read: PdfjsResourceReader = defaultResourceReader) {
    this.cMapUrl = urls.cMapUrl ?? ''
    this.standardFontDataUrl = urls.standardFontDataUrl ?? ''
    this.wasmUrl = urls.wasmUrl ?? ''
    this.#read = read
  }

  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    if (kind !== 'cMapUrl' && kind !== 'standardFontDataUrl' && kind !== 'wasmUrl') {
      throw new Error(`Unsupported pdf.js resource kind: ${kind}`)
    }
    if (!this[kind]) {
      throw new Error(`Ensure that the \`${kind}\` API parameter is provided.`)
    }
    const bytes = await this.#read(kind, filename)
    return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  }
}

function defaultResourceReader(kind: PdfjsBinaryKind, filename: string): Promise<Uint8Array> {
  const api = typeof window !== 'undefined' ? window.present : undefined
  if (!api?.readPdfjsResource) {
    return Promise.reject(
      new Error('pdf.js resource IPC unavailable — open Present as the Electron app.'),
    )
  }
  return api.readPdfjsResource(kind, filename)
}

/** Options for getDocument({ … }) — always prefer shipped fonts over system fallback. */
export function createPdfjsDocumentParams(
  data: ArrayBuffer | Uint8Array,
  options?: {
    baseURI?: string
    readResource?: PdfjsResourceReader
  },
): PdfjsDocumentInit {
  const urls = pdfjsAssetBaseUrls(options?.baseURI)
  const read = options?.readResource ?? defaultResourceReader

  // pdf.js does `new BinaryDataFactory({ cMapUrl, standardFontDataUrl, wasmUrl })`.
  class PresentFactory extends PresentPdfjsBinaryDataFactory {
    constructor(factoryUrls: PdfjsFactoryUrls) {
      super(factoryUrls, read)
    }
  }

  return {
    data,
    cMapUrl: urls.cMapUrl,
    cMapPacked: true,
    standardFontDataUrl: urls.standardFontDataUrl,
    wasmUrl: urls.wasmUrl,
    // Packaged file:// fails isValidFetchUrl; keep factory path everywhere for consistency.
    useWorkerFetch: false,
    // Critical on Windows: system font substitution garbles PDF standard fonts.
    useSystemFonts: false,
    // XFA is unused for slide PDFs and widens the parser surface.
    enableXfa: false,
    // pdf.js annotation scripting is unused for slides and is the GHSA-hq66 vector.
    enableScripting: false,
    stopAtErrors: false,
    BinaryDataFactory: PresentFactory,
  }
}
