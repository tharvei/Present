# Roadmap hooks

## Cameo (shipped baseline)

- UI: titlebar **Cameo** toggle + `src/components/CameoSlot.tsx`
- Types / layout persistence: `src/lib/cameo.ts`
- Camera: `getUserMedia` in the renderer; macOS TCC via `present:request-camera`
- Overlay stays on the current window/display and does not affect fit-page stage fill
- Keyboard snaps: `<` bottom-left, `>` default bottom-right (while Cameo is on)
- Later: resize handle, device picker, optional un-mirrored mode in Settings

## Laser / drawing (shipped baseline)

- Titlebar **Laser** / **Draw** + ink controls (color / width / Clear)
- Overlay canvas: `src/components/StageAnnotate.tsx`
- Draw ink is keyed by slide index for the open deck (session-only; not saved to disk)
- Points are **slide-normalized** (0–1 in the contain-fitted slide) and map to the stage on paint/resize
- **Clear** removes drawings on the **current slide** only
- Laser trails stay ephemeral (fade out; not stored across slides)
- Coexists with Pointer (Pointer glow pauses while Laser/Draw capture) and Cameo
- Later: undo, remote laser for call sharing

## Render fidelity

- See [`docs/render-fidelity.md`](./render-fidelity.md)
- Default stage: `@extend-ai/react-pptx`
- Experimental Hi‑fi stage: `@aiden0z/pptx-renderer` (Settings → Auto / Extend / Hi‑fi)
- Auto: per-deck OOXML connector scan (`src/lib/connector-heaviness.ts`); sticky for the open deck
- LibreOffice/`soffice` **Raster** stage (Settings) when installed — PPTX→PDF cache

## Google Slides (v0.3.0)

- Share URL → **anyone-with-link** anonymous PPTX export only (Google OAuth / Sign in removed for this release)
- Private decks: download PPTX in Slides, or set Share → Anyone with the link
- Same presenter chrome after load (filmstrip / Pointer / Cameo / Laser / Draw)
- Docs: [`docs/google-slides.md`](./google-slides.md)

## Other formats

- **PDF** pages open as slides (`pdfjs-dist`) — same chrome as PPTX
- **Markdown (`.md` / `.markdown`)** — `---` decks rendered as sanitized CommonMark/GFM slides; see [`docs/markdown.md`](./markdown.md).
- **HTML (`.html` / `.htm`)** — isolated guest page with filmstrip discovery of `section.slide`; see [`docs/html.md`](./html.md).
- **Keynote (`.key`)** — convert via Keynote.app AppleScript → PPTX (LibreOffice fallback); see [`docs/keynote.md`](./keynote.md). Native IWA viewer remains a non-goal.
- Legacy `.ppt` already flows through `@extend-ai/react-pptx` when useful; widen the open dialog only when product-ready
- File open dialog filters in `electron/main.ts`

## Display policy (invariant)

- Fullscreen and window placement must use the **current** `BrowserWindow` display only
- Do not call APIs that move the window to “presenter screen” / secondary display automatically

## Rendering policy

- Prefer maintained OSS for PPTX fidelity over custom OOXML reimplementation
- Record new dependency licenses in `NOTICE.md` / README when adding packages
