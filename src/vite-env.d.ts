/// <reference types="vite/client" />

import type { PresentApi } from '../electron/preload'

declare global {
  interface Window {
    present: PresentApi
  }
}

declare module '@extend-ai/react-pptx/pptx_wasm_bg.wasm?url' {
  const url: string
  export default url
}

export {}
