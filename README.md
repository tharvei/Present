# Present

**Present** is a full-window PowerPoint presenter: easy to present, and easy to stay present. Minimal chrome so discussion stays on the content — not the tool.

Open a `.pptx` or a **Google Slides** Share link (exported as PPTX), fill the window with the current slide, and jump anywhere via a collapsible side filmstrip of slide previews. The stage **stays on the current window and display** (no surprise screen swaps), so Teams/Zoom share targets stay predictable.

## Stack

- **Electron** + **Vite** + **React** + **TypeScript**
- Slide engine: **[@extend-ai/react-pptx](https://github.com/extend-hq/react-pptx)** (MIT) — Wasm parser, DOM/SVG stage render, detached filmstrip thumbnails

Well-maintained MIT/ISC open-source components are preferred over reinventing PPTX rendering. See [`NOTICE.md`](NOTICE.md) for licenses.

## Requirements

- Node.js 20+ (tested with 26)
- macOS recommended (window chrome uses `hiddenInset` traffic lights); Windows/Linux should also run

## Develop

```bash
cd ~/Documents/cursor/Present
npm install
npm run postinstall   # repairs Electron Frameworks extract if needed
npm run dev
```

This starts Vite and launches the Electron window. Try `samples/demo.pptx`.

### Useful shortcuts

| Action | Shortcut |
| --- | --- |
| Open `.pptx` | `⌘O` / `Ctrl+O` |
| Open Google Slides URL | Titlebar **Slides** / `⌘⇧O` / `Ctrl+Shift+O` (public export or Google OAuth for private) |
| Sign in with Google | Settings hamburger / Account menu (private Slides; see [`docs/google-slides.md`](docs/google-slides.md)) |
| Recent files | Titlebar **Recent** (last 5 successful opens) |
| Prev / next slide | `←` `→` / `↑` `↓` / `PageUp` `PageDown` / `Space` |
| Toggle filmstrip | Sidebar icon (by traffic lights) / `⌘\` / `Ctrl+\` |
| High-visibility pointer | Titlebar **Pointer** toggle |
| Laser pointer | Titlebar **Laser** — color/width in the ink bar or Settings |
| Freehand draw | Titlebar **Draw** — color/width + **Clear** (current slide; session only) |
| Cameo (camera PiP) | Titlebar **Cameo** toggle — drag to move; allow camera when prompted |
| Theme / stage engine | Titlebar hamburger → Settings (**Auto** / Extend / Hi‑fi) |
| Full screen (this display only) | `F` or View menu |

## Product principles

1. **Stay put** — never auto-move the stage to another display.
2. **Clean stage** — slides first; chrome stays quiet.
3. **Filmstrip is first-class** — click a preview to jump without leaving presenter mode.

## What’s working (v0.2)

- Open `.pptx` from File → Open or the empty-state CTA
- Open **Google Slides** via Share URL → PPTX export, with optional Google OAuth for private decks; see [`docs/google-slides.md`](docs/google-slides.md)
- High-fidelity stage via `@extend-ai/react-pptx` (fit-page, slide mode)
- Collapsible filmstrip with OSS thumbnail renderer; click to navigate
- Keyboard navigation and same-display fullscreen
- **Cameo** — optional mirrored camera PiP on the stage (drag to reposition)
- **Laser** / **Draw** — laser is ephemeral; draw ink is per-slide (Clear removes the current slide)
- Theme + experimental **Hi‑fi** stage engine in the hamburger Settings menu
- Render-fidelity notes: [`docs/render-fidelity.md`](docs/render-fidelity.md)

## App icon

- Master / packaging: `build/icon.png` (1024²) and `build/icon.icns`
- Dev Dock: `app.dock.setIcon` from those files in `electron/main.ts`
- Packaged macOS: electron-builder `build.mac.icon` → `build/icon.icns` (builder script not wired yet)

## Stubbed / not yet

- LibreOffice/`soffice` raster stage (see render-fidelity follow-up)
- Apple Keynote as a first-class target (legacy `.ppt` may already open via the OSS engine)
- Packaged installers (`electron-builder` dependency / npm script not wired yet; `package.json#build` is ready)

See [`docs/roadmap-hooks.md`](docs/roadmap-hooks.md) for extension notes.

## License

MIT — Copyright © 2026 Trygve Harvei ([`LICENSE`](LICENSE)). Third-party notices: [`NOTICE.md`](NOTICE.md).
