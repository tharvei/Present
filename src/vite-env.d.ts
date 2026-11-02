/// <reference types="vite/client" />

import type { PresentApi } from '../electron/preload'

declare global {
  interface Window {
    present?: PresentApi
  }
}

declare module 'regl' {
  const createREGL: unknown
  export default createREGL
}

declare module '@extend-ai/react-pptx/pptx_wasm_bg.wasm?url' {
  const url: string
  export default url
}

declare module 'pdfjs-dist/build/pdf.worker.min.mjs?url' {
  const url: string
  export default url
}

declare module '*?worker&url' {
  const url: string
  export default url
}

export {}
