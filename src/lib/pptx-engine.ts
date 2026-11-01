/**
 * OSS PowerPoint engine: @extend-ai/react-pptx (MIT).
 * Point the Wasm parser at the packaged binary so Electron/Vite resolve it locally.
 */
import { initWasm, setWasmSource } from '@extend-ai/react-pptx'
import wasmUrl from '@extend-ai/react-pptx/pptx_wasm_bg.wasm?url'

setWasmSource(wasmUrl)

/** Eagerly compile Wasm when the window is idle; safe to await before first open. */
export async function warmPptxEngine(): Promise<void> {
  await initWasm(wasmUrl)
}

export type { ParsedPresentation, PptxViewerController } from '@extend-ai/react-pptx'
