# Third-party notices

Present itself is MIT-licensed — see [`LICENSE`](LICENSE) (Copyright © 2026 Trygve Harvei).
The opening screen credit (“By Trygve Harvei, 2026 MIT License”) refers to that license.

The following open-source components are used at runtime or bundled by dependencies.
Prefer this file (and package `LICENSE` texts under `node_modules`) when redistributing.

## Direct runtime dependencies

| Package | License | Role |
| --- | --- | --- |
| [@extend-ai/react-pptx](https://github.com/extend-hq/react-pptx) | MIT | Default PPTX/PPT parse + stage render + filmstrip thumbnails (Wasm) |
| [@aiden0z/pptx-renderer](https://github.com/aiden0z/pptx-renderer) | Apache-2.0 | Optional / Auto-selected high-fidelity stage engine (connectors/paths) |
| [jszip](https://github.com/Stuk/jszip) | MIT | PPTX zip scan for Auto connector heaviness |
| [marked](https://github.com/markedjs/marked) | MIT | CommonMark/GFM parse for Markdown slides |
| [DOMPurify](https://github.com/cure53/DOMPurify) | MPL-2.0 OR Apache-2.0 | Sanitize Markdown slide HTML |
| [pdfjs-dist](https://github.com/mozilla/pdf.js) | Apache-2.0 | PDF pages as slides |
| [react](https://github.com/facebook/react) | MIT | UI |
| [react-dom](https://github.com/facebook/react) | MIT | UI |

## Notable transitive / bundled notices (via `@extend-ai/react-pptx`)

Summarized from the package’s own `THIRD_PARTY_NOTICES.md`:

| Component | License | Role |
| --- | --- | --- |
| `@tanstack/react-virtual` / `@tanstack/virtual-core` | MIT | Virtualized rails |
| `d3-scale`, `d3-shape`, `d3-hierarchy`, `d3-geo` | ISC | Chart geometry |
| `topojson-client`, `us-atlas`, `world-atlas` | ISC | Map chart boundaries |
| `regl` | MIT | Chart WebGL helper |

Upstream license texts for those ISC/MIT notices ship inside
`node_modules/@extend-ai/react-pptx/THIRD_PARTY_LICENSES/`.

## Dev / packaging toolchain

Electron, Vite, TypeScript, and related build tooling are used during development
and packaging. Their licenses (typically MIT / BSD-style) remain as published by
their authors under `node_modules/*/LICENSE*`.
