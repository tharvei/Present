# Roadmap hooks (not implemented)

## Cameo (shipped baseline)

- UI: titlebar **Cameo** toggle + `src/components/CameoSlot.tsx`
- Types / layout persistence: `src/lib/cameo.ts`
- Camera: `getUserMedia` in the renderer; macOS TCC via `present:request-camera`
- Overlay stays on the current window/display and does not affect fit-page stage fill
- Later: resize handle, device picker, optional un-mirrored mode in Settings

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
