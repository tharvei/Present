import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setWasmSource, initWasm, parsePresentation } from '@extend-ai/react-pptx'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const wasmFile = path.join(root, 'node_modules/@extend-ai/react-pptx/dist/pptx_wasm_bg.wasm')
const pptxFile = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, 'samples/demo.pptx')

async function main() {
  const wasmBytes = fs.readFileSync(wasmFile)
  console.log('wasm bytes', wasmBytes.length)
  setWasmSource(wasmBytes.buffer.slice(wasmBytes.byteOffset, wasmBytes.byteOffset + wasmBytes.byteLength))
  await initWasm()
  console.log('initWasm ok')

  const pptx = fs.readFileSync(pptxFile)
  const ab = pptx.buffer.slice(pptx.byteOffset, pptx.byteOffset + pptx.byteLength)
  console.log('pptx', pptxFile, 'bytes', pptx.length)
  try {
    const parsed = await parsePresentation(ab)
    console.log(
      JSON.stringify(
        {
          ok: true,
          slides: parsed.document.slides.length,
          format: parsed.format,
          title: parsed.document.metadata?.title ?? null,
        },
        null,
        2,
      ),
    )
  } catch (err) {
    console.error('parse fail', err)
    process.exitCode = 1
  }
}

main()
