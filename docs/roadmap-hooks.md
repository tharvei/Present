# Roadmap hooks (not implemented)

## Cameo (near-term)

- UI slot: `src/components/CameoSlot.tsx` + `DEFAULT_CAMEO` in the same file
- Types: `CameoConfig` in `src/lib/pptx/types.ts`
- Wire `getUserMedia` in the renderer (or a dedicated Electron permission flow), mirror, and drag-to-reposition while keeping the stage on the current display

## Laser / drawing (later)

- Suggested surface: overlay canvas sibling to `.stage-frame`
- Keep tools off by default so the stage stays clean

## Other formats (later)

- Google Slides / Keynote parsers behind the same `Presentation` model in `src/lib/pptx/types.ts`
- File open dialog filters in `electron/main.ts`

## Display policy (invariant)

- Fullscreen and window placement must use the **current** `BrowserWindow` display only
- Do not call APIs that move the window to “presenter screen” / secondary display automatically
