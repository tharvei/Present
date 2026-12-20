# Markdown decks (`.md` / `.markdown`)

Present opens a local Markdown file as slides on the same filmstrip stage as PPTX and PDF. There is no Marp or reveal.js runtime: each slide is static, sanitized CommonMark/GFM.

## Open

- File → Open, empty-state CTA, Recent, or `⌘O` / `Ctrl+O`
- Dialog filter **Markdown** lists `.md` and `.markdown` on macOS and Windows
- Path reads go through the same `safe-path` allowlist as other decks (realpath, empty-file, 512 MiB)

Try [`samples/demo.md`](../samples/demo.md).

## Slide breaks

Present splits only on a **lone `---` line**:

| Rule | Behavior |
| --- | --- |
| Exact `---` | The line must be `---` (optional trailing spaces). `***`, `___`, and `- - -` stay inside the slide. |
| Leading YAML | A front-matter block at the start of the file (`---` … `---`) is stripped and is not a slide. |
| Fenced code | `---` inside ` ``` ` or `~~~` fences does not split. |
| Setext headings | `Title` immediately followed by `---` is a CommonMark H2. Put a blank line before `---` to start a new slide. |

A file with no slide breaks is one slide.

## Speaker notes

Press **N** or titlebar **Notes**. Present collects:

- Marp-style HTML comments that are not directives (`<!-- Remember the demo -->`)
- reveal-style `note:` blocks (the rest of the slide after `note:`)

Marp directives such as `<!-- _class: lead -->` are dropped from the stage and from notes.

## Limits

- Interactive HTML, Marp themes, and reveal runtimes are out of scope. Open live widgets as an HTML deck ([`docs/html.md`](./html.md)).
- Links on the slide do not navigate the Present window.
- Remote and sibling images are blocked by Present’s renderer CSP (`img-src` is `'self' data: blob:`). Prefer `data:` images if a slide needs a picture.
- Stage engine (Auto / Extend / Hi‑fi / Raster) applies to PPTX only.

## Security

Markdown is untrusted input. Present parses it in the renderer, sanitizes the HTML with DOMPurify, and inserts only that markup. Scripts, event handlers, iframes, and inline styles are stripped.
