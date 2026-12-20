import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron/simple'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const pptxDist = path.join(rootDir, 'node_modules/@extend-ai/react-pptx/dist')

/** Serve/copy the Wasm parser worker that Vite's dep optimizer fails to emit. */
function pptxWorkerAssets(): Plugin {
  const workerFile = path.join(pptxDist, 'native-parser-worker.js')
  const wasmFile = path.join(pptxDist, 'pptx_wasm_bg.wasm')

  function syncIntoDepsDir() {
    const depsDir = path.join(rootDir, 'node_modules/.vite/deps')
    if (!fs.existsSync(depsDir)) return
    if (fs.existsSync(workerFile)) {
      fs.copyFileSync(workerFile, path.join(depsDir, 'native-parser-worker.js'))
    }
    if (fs.existsSync(wasmFile)) {
      fs.copyFileSync(wasmFile, path.join(depsDir, 'pptx_wasm_bg.wasm'))
    }
  }

  return {
    name: 'present-pptx-worker-assets',
    configureServer(server) {
      syncIntoDepsDir()
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? ''
        if (url.includes('native-parser-worker.js') && fs.existsSync(workerFile)) {
          res.setHeader('Content-Type', 'text/javascript')
          fs.createReadStream(workerFile).pipe(res)
          return
        }
        if (url.includes('pptx_wasm_bg.wasm') && url.includes('.vite/deps') && fs.existsSync(wasmFile)) {
          res.setHeader('Content-Type', 'application/wasm')
          fs.createReadStream(wasmFile).pipe(res)
          return
        }
        next()
      })
      const timer = setInterval(syncIntoDepsDir, 1000)
      server.httpServer?.once('close', () => clearInterval(timer))
    },
    buildStart() {
      syncIntoDepsDir()
    },
  }
}

/**
 * Copy pdf.js cmaps / standard_fonts / wasm into dist/pdfjs so electron-builder
 * ships them inside asar (build.files includes dist). Main reads them over IPC
 * because packaged file:// pages cannot useWorkerFetch (http/https only).
 */
function pdfjsAssetCopy(): Plugin {
  const pdfjsRoot = path.join(rootDir, 'node_modules/pdfjs-dist')
  const assetDirs = ['cmaps', 'standard_fonts', 'wasm'] as const

  function copyInto(destRoot: string) {
    for (const dir of assetDirs) {
      const from = path.join(pdfjsRoot, dir)
      if (!fs.existsSync(from)) {
        throw new Error(`[present-pdfjs-assets] missing ${from}`)
      }
      const to = path.join(destRoot, 'pdfjs', dir)
      fs.mkdirSync(path.dirname(to), { recursive: true })
      fs.cpSync(from, to, { recursive: true })
    }
  }

  return {
    name: 'present-pdfjs-assets',
    closeBundle() {
      const outDir = path.join(rootDir, 'dist')
      // Renderer build writes dist/; electron main/preload builds also hit closeBundle.
      if (!fs.existsSync(outDir)) return
      copyInto(outDir)
    },
  }
}

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
  assetsInclude: ['**/*.wasm'],
  optimizeDeps: {
    // Prebundle so CJS deps (regl, react-dom/server) get ESM interop.
    // Worker file is restored by pptxWorkerAssets().
    include: ['@extend-ai/react-pptx', '@aiden0z/pptx-renderer', 'regl'],
  },
  worker: {
    format: 'es',
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(rootDir, 'index.html'),
        'html-overlay': path.resolve(rootDir, 'html-overlay.html'),
      },
    },
  },
  plugins: [
    react(),
    pptxWorkerAssets(),
    pdfjsAssetCopy(),
    electron({
      main: {
        entry: 'electron/main.ts',
        onstart({ startup }) {
          // Dev Chromium flags are opt-in — open remote debugging is a local attack surface.
          const args = ['.', '--enable-logging']
          if (process.env.PRESENT_NO_SANDBOX === '1') args.push('--no-sandbox')
          if (process.env.PRESENT_REMOTE_DEBUG === '1') {
            args.push('--remote-debugging-port=9222', '--remote-allow-origins=*')
          }
          void startup(args)
        },
      },
      preload: {
        input: 'electron/preload.ts',
        vite: {
          build: {
            rollupOptions: {
              output: {
                format: 'cjs',
                entryFileNames: 'preload.cjs',
              },
            },
          },
        },
      },
      renderer: {},
    }),
  ],
})

