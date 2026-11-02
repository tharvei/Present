/** pdf.js worker entry — runtime polyfills before worker code (Electron Chromium < 140). */
import './lib/pdfjs-runtime-polyfills'
import 'pdfjs-dist/build/pdf.worker.min.mjs'
