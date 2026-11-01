/// <reference types="vite/client" />

import type { PresentApi } from '../electron/preload'

declare global {
  interface Window {
    present: PresentApi
  }
}

export {}
