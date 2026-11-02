/**
 * Hard ceiling for a presentation loaded into Present (disk → IPC → renderer).
 *
 * Kept at 512 MiB to match Electron’s practical structured-clone / shared-memory
 * IPC ceiling (~V8 max string / BigBuffer before allocation failure). Larger
 * decks still cost RAM (file bytes + parsed DOM/SVG or pdf.js bitmaps); this
 * only raises the parse gate to the same limit we already enforce on open.
 *
 * Note: `@extend-ai/react-pptx` defaults `maxInputBytes` to 100 MiB — override
 * via ReactPptxViewer `parseOptions` or files between 100–512 MiB fail after open.
 */
export const MAX_PRESENTATION_BYTES = 512 * 1024 * 1024
