# Present

**Present** is a full-window PowerPoint presenter: easy to present, and easy to stay present. Minimal chrome so discussion stays on the content — not the tool.

Open a `.pptx`, fill the window with the current slide, and jump anywhere via a collapsible side filmstrip of slide previews. The stage **stays on the current window and display** (no surprise screen swaps), so Teams/Zoom share targets stay predictable.

## Stack

- **Electron** + **Vite** + **React** + **TypeScript**
- Local `.pptx` parsing via **JSZip** + **fast-xml-parser** (shapes, text, images, backgrounds)

## Requirements

- Node.js 20+ (tested with 26)
- macOS recommended (window chrome uses `hiddenInset` traffic lights); Windows/Linux should also run

## Develop

```bash
cd ~/Documents/cursor/Present
npm install
npm run dev
```

This starts Vite and launches the Electron window.

### Useful shortcuts

| Action | Shortcut |
| --- | --- |
| Open `.pptx` | `⌘O` / `Ctrl+O` |
| Prev / next slide | `←` `→` / `PageUp` `PageDown` / `Space` |
| Toggle filmstrip | `⌘\` / `Ctrl+\` |
| Full screen (this display only) | `F` or View menu |

## Product principles

1. **Stay put** — never auto-move the stage to another display.
2. **Clean stage** — slides first; chrome stays quiet.
3. **Filmstrip is first-class** — click a preview to jump without leaving presenter mode.

## What’s working (v0.1 MVP)

- Open `.pptx` from File → Open or the empty-state CTA
- Full-bleed stage sized to the deck’s aspect ratio
- Collapsible thumbnail filmstrip; click to navigate
- Keyboard navigation and same-display fullscreen
- Stub `CameoSlot` reserved for presenter camera overlay

## Stubbed / not yet

- **Cameo** (camera overlay) — layout hook only (`src/components/CameoSlot.tsx`)
- Laser pointer and on-slide drawing
- Google Slides / Apple Keynote
- Full OOXML fidelity (charts, SmartArt, complex theme fonts, animations, slide masters beyond basics)
- Packaged installers (`electron-builder` not wired yet)

See [`docs/roadmap-hooks.md`](docs/roadmap-hooks.md) for extension notes.

## License

MIT
