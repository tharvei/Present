# Roadmap hooks (not implemented)

## Cameo (near-term)

- UI slot: `src/components/CameoSlot.tsx`
- Types: `CameoConfig` in `src/lib/cameo.ts`
- Wire `getUserMedia` in the renderer (or a dedicated Electron permission flow), mirror, and drag-to-reposition while keeping the stage on the current display
- Overlay should sit above the OSS stage surface in `DeckWorkspace` without moving the window to another display

## Laser / drawing (later)

- Suggested surface: overlay canvas sibling to `.stage-frame`
- Keep tools off by default so the stage stays clean

## Other formats (later)

- Google Slides / Keynote: prefer additional MIT/Apache OSS viewers behind the same presenter chrome
- Legacy `.ppt` already flows through `@extend-ai/react-pptx` when useful; widen the open dialog only when product-ready
- File open dialog filters in `electron/main.ts`

## Display policy (invariant)

- Fullscreen and window placement must use the **current** `BrowserWindow` display only
- Do not call APIs that move the window to “presenter screen” / secondary display automatically

## Rendering policy

- Prefer maintained OSS for PPTX fidelity (`@extend-ai/react-pptx` today) over custom OOXML reimplementation
- Record new dependency licenses in `NOTICE.md` / README when adding packages
