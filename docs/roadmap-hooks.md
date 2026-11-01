# Roadmap hooks

## Cameo (shipped baseline)

- UI: titlebar **Cameo** toggle + `src/components/CameoSlot.tsx`
- Types / layout persistence: `src/lib/cameo.ts`
- Camera: `getUserMedia` in the renderer; macOS TCC via `present:request-camera`
- Overlay stays on the current window/display and does not affect fit-page stage fill
- Later: resize handle, device picker, optional un-mirrored mode in Settings

## Laser / drawing (shipped baseline)

- Titlebar **Laser** / **Draw** + ink controls (color / width / Clear)
- Overlay canvas: `src/components/StageAnnotate.tsx`
- Draw ink is keyed by slide index for the open deck (session-only; not saved to disk)
- **Clear** removes drawings on the **current slide** only
- Laser trails stay ephemeral (fade out; not stored across slides)
- Coexists with Pointer (Pointer glow pauses while Laser/Draw capture) and Cameo
- Later: undo, remote laser for call sharing

## Render fidelity

- See [`docs/render-fidelity.md`](./render-fidelity.md)
- Default stage: `@extend-ai/react-pptx`
- Experimental Hi‑fi stage: `@aiden0z/pptx-renderer` (Settings → Auto / Extend / Hi‑fi)
- Auto: per-deck OOXML connector scan (`src/lib/connector-heaviness.ts`); sticky for the open deck
- Follow-up: optional LibreOffice/`soffice` raster export when installed

## Other formats (later)

- Google Slides / Keynote: prefer additional MIT/Apache OSS viewers behind the same presenter chrome
- Legacy `.ppt` already flows through `@extend-ai/react-pptx` when useful; widen the open dialog only when product-ready
- File open dialog filters in `electron/main.ts`

## Display policy (invariant)

- Fullscreen and window placement must use the **current** `BrowserWindow` display only
- Do not call APIs that move the window to “presenter screen” / secondary display automatically

## Rendering policy

- Prefer maintained OSS for PPTX fidelity over custom OOXML reimplementation
- Record new dependency licenses in `NOTICE.md` / README when adding packages
