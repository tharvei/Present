# Present

**Present** is a full-window PowerPoint presenter: easy to present, and easy to stay present. Minimal chrome so discussion stays on the content — not the tool.

Open a `.pptx`, `.pdf`, Markdown `.md` deck, HTML `.html` guest, or a **Google Slides** Share link (exported as PPTX), fill the window with the current slide, and jump anywhere via a collapsible side filmstrip of slide previews. The stage **stays on the current window and display** (no surprise screen swaps), so Teams/Zoom share targets stay predictable.

Empty / opening screen: Present app icon above the brand, MIT credit bottom-left (**By Trygve Harvei, 2026 MIT License**).

## Stack

- **Electron** + **Vite** + **React** + **TypeScript**
- Default stage: **[@extend-ai/react-pptx](https://github.com/extend-hq/react-pptx)** (MIT) — Wasm parser, DOM/SVG stage, filmstrip thumbnails
- Hi‑fi stage: **[@aiden0z/pptx-renderer](https://github.com/aiden0z/pptx-renderer)** (Apache-2.0) — stronger DrawingML connectors on dense decks

Well-maintained MIT/ISC/Apache open-source components are preferred over reinventing PPTX rendering. See [`NOTICE.md`](NOTICE.md) for licenses.

## Requirements

- Node.js 20+ (tested with 26)
- macOS recommended (window chrome uses `hiddenInset` traffic lights); Windows ARM packaging is supported (`npm run dist:win`)

## Develop

```bash
cd ~/Documents/cursor/Present
npm install
npm run postinstall   # repairs Electron Frameworks extract if needed
npm run dev
```

This starts Vite and launches the Electron window. Try `samples/demo.pptx`, `samples/demo.md`, or `samples/sovereign-lora-industrial-rca-16x9.html`.

### Useful shortcuts

| Action | Shortcut |
| --- | --- |
| Open `.pptx` / `.pdf` / `.md` / `.html` (macOS also `.key`) | `⌘O` / `Ctrl+O` (Markdown `---` slides: [`docs/markdown.md`](docs/markdown.md); HTML guest: [`docs/html.md`](docs/html.md); Keynote → PPTX on macOS only: [`docs/keynote.md`](docs/keynote.md)) |
| Open Google Slides / Drive **Link** | Titlebar **Link** / empty **Open Link** / File → **Open Link…** / `⌘⇧O` / `Ctrl+Shift+O` (anyone-with-link; see [`docs/google-slides.md`](docs/google-slides.md)) |
| Recent files | Titlebar **Recent** (last 5 successful opens) |
| Prev / next slide | `←` `→` / `↑` `↓` / `PageUp` `PageDown` / `Space` |
| Toggle filmstrip | Sidebar icon (by traffic lights) / `⌘\` / `Ctrl+\` |
| High-visibility pointer | Titlebar **Pointer** |
| Laser pointer | Titlebar **Laser** — color/width in the ink bar or Settings (ephemeral trail) |
| Freehand draw | Titlebar **Draw** — per-slide ink in slide-normalized coords; **Clear** = current slide only |
| Cameo (camera PiP) | Titlebar **Cameo** — drag to move; `<` bottom-left, `>` default bottom-right |
| Speaker notes | Titlebar **Notes** / `N` — panel under the stage for the current slide |
| Blank black / white | Titlebar **Blank** cycles off → black → white; `B` / `W` toggle; `Esc` or click restores |
| Theme | Settings → **System** / **Light** / **Dark** |
| Stage engine | Settings → **Auto** / **Extend** / **Hi‑fi** / **Raster** (LibreOffice; see [`docs/render-fidelity.md`](docs/render-fidelity.md)) |
| Full screen / Window | Titlebar toggles **Full Screen** ↔ **Window**; also `F` or View menu (current display only) |

## Product principles

1. **Stay put** — never auto-move the stage to another display.
2. **Clean stage** — slides first; chrome stays quiet.
3. **Filmstrip is first-class** — click a preview to jump without leaving presenter mode.
4. **Contain-fit** — slides keep native aspect; letterbox/pillarbox, never stretch width-only.

## What’s working (v0.3)

- Open `.pptx`, `.pdf` (pages as slides), Markdown `.md` / `.markdown` (`---` slides), HTML `.html` / `.htm` (isolated guest), or on **macOS** `.key` (Keynote → PPTX) from File → Open, empty-state CTA, or Recent — see [`docs/markdown.md`](docs/markdown.md), [`docs/html.md`](docs/html.md), and [`docs/keynote.md`](docs/keynote.md). Windows: PPTX/PDF/Markdown/HTML/Link.
- **Link** — Google Slides / Drive Share URL → PPTX via **anyone-with-link** anonymous export (no Google sign-in in v0.3.0); see [`docs/google-slides.md`](docs/google-slides.md)
- Stage engines: **Auto** (connector scan → sticky Extend or Hi‑fi), force **Extend**, **Hi‑fi**, or **Raster** (LibreOffice → PDF pages)
- True contain-fit on Hi‑fi/OSS so ink and slide stay aligned on resize
- Collapsible filmstrip; keyboard navigation; same-display fullscreen with live **Full Screen** / **Window** label
- Display sleep blocked only in **fullscreen with a deck open** (`powerSaveBlocker` / macOS IOPM); windowed = no blocker; released on leave-fullscreen, empty state, window close, or quit
- **Cameo**, **Laser**, **Draw** (slide-normalized ink), **Notes** (`N`), **Blank** B/W (`B`/`W`), themes
- App icon on empty screen + Dock / packaged `build/icon.icns`
- Render-fidelity notes: [`docs/render-fidelity.md`](docs/render-fidelity.md)

## Packaged macOS `.dmg`

```bash
# Signed + notarized (Developer ID) — see docs/mac-signing.md
npm run dist:mac

# Unsigned (no Keychain cert / no Apple auth)
npm run dist:mac:unsigned

# Mac App Store .pkg (Apple Distribution + sandbox) — see docs/mac-app-store.md
npm run dist:mas
```

Builds into `release/` with `build/icon.icns`. Signing uses **Developer ID Application: Trygve Harvei (WX838P2L79)**; notarization needs `APPLE_ID` + app-specific password (or API key) in the environment / gitignored `.env.signing.local` — never commit secrets.

- Published builds: **[GitHub Releases](https://github.com/tharvei/Present/releases)** — download the latest `Present-*.dmg` asset.
- Full signing steps: [`docs/mac-signing.md`](docs/mac-signing.md)
- App Store path: [`docs/mac-app-store.md`](docs/mac-app-store.md)

## Packaged Windows ARM (`.exe`)

```bash
# Authenticode-signed NSIS arm64 — see docs/windows-signing.md
npm run dist:win

# Unsigned (no .pfx / CI without secrets) — label clearly if shared for QA
npm run dist:win:unsigned
```

Produces `release/Present-*-win-arm64.exe` (NSIS). Prefer building on Windows (`windows-latest` CI is wired in `.github/workflows/windows-arm64.yml`); Linux/macOS need Wine for NSIS. Signing needs `WIN_CSC_LINK` + `WIN_CSC_KEY_PASSWORD` (never commit `.pfx`).

- Signing steps: [`docs/windows-signing.md`](docs/windows-signing.md)

## App icon

- Master / packaging: `build/icon.png` (1024²), `build/icon.icns`, `build/icon.ico`
- Empty screen + Dock: same assets
- Packaged macOS: `package.json` → `build.mac.icon` → `build/icon.icns`
- Packaged Windows: `package.json` → `build.win.icon` → `build/icon.ico`

## Stubbed / not yet

- Native Keynote/IWA stage (open path converts via Keynote/LibreOffice instead)
- Legacy `.ppt` may already open via the OSS engine when Extend accepts it
See [`docs/roadmap-hooks.md`](docs/roadmap-hooks.md) for extension notes. See [`docs/mac-signing.md`](docs/mac-signing.md) for Developer ID + notarize.

## License

MIT — Copyright © 2026 Trygve Harvei ([`LICENSE`](LICENSE)). Third-party notices: [`NOTICE.md`](NOTICE.md).
