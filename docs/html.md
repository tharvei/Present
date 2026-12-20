# HTML decks (`.html` / `.htm`)

Present opens a local HTML file as a live guest on the same filmstrip stage as PPTX, PDF, and Markdown. The page keeps its own layout, scripts, tabs, and sliders.

## Open

- File → Open, empty-state CTA, Recent, or `⌘O` / `Ctrl+O`
- Dialog filter **HTML** lists `.html` and `.htm` on macOS and Windows
- Path reads go through the same `safe-path` allowlist as other decks (realpath, empty-file, 512 MiB)

Try [`samples/sovereign-lora-industrial-rca-16x9.html`](../samples/sovereign-lora-industrial-rca-16x9.html).

## Slides

Present does **not** split HTML on `---`. Slide discovery, first match wins:

1. All `section.slide` elements in document order
2. Else elements with `data-present-slide`
3. Else one slide: the whole page

Filmstrip + Up/Down (and the other Present slide keys) drive that list. Clicks, in-page tabs, Prev/Next, and sliders stay inside the guest. If the page changes slide, the filmstrip follows.

A file with no slide markers is one filmstrip item; the page may still scroll.

## Isolation

- The guest is a sandboxed `WebContentsView` with **no** Present preload
- Guest pages run in a separate session partition from the Present UI
- Scripts run only inside the guest
- Network is denied; sibling CSS/JS/images load only from the opened file’s directory (`realpath`, no `..` / symlink escape)
- Popups, off-origin navigation, camera/mic, and guest fullscreen are denied
- Present **F** / Full Screen stays on the current display
- Laser, Draw, Cameo, Pointer, and Blank stay Present overlays above the guest

Speaker notes stay empty for HTML in this version. Stage engine (Auto / Extend / Hi‑fi / Raster) applies to PPTX only.

## Limits

- Remote HTML URLs are not opened
- Live reload on disk change is not included
- Mac App Store: opening a file may not grant its directory, so sibling assets can fail until a later folder grant
- Markdown remains the `---` format; interactive widgets belong in HTML
