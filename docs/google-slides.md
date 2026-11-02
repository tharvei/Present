# Google Slides

Present opens Google Slides by downloading a **PPTX** and feeding it to the existing stage engines (**Auto** / Extend / Hi‑fi / Raster). Filmstrip, Pointer, Cameo, Laser, and Draw behave the same as for a local `.pptx`.

**v0.3.0:** Link open is **anyone-with-link (anonymous export) only**. Google OAuth / Sign in was removed for this release.

## How to open a Slides deck

1. In Google Slides: **Share → General access → Anyone with the link → Viewer** (or Public).
2. Copy a Slides or Drive link (`https://docs.google.com/presentation/d/FILE_ID/…` or `https://drive.google.com/file/d/FILE_ID/…`).
3. In Present use the **Link** action:
   - Titlebar **Link**, or
   - Empty state **Open Link**, or
   - File → **Open Link…** (`⌘⇧O` / `Ctrl+Shift+O`)
4. Paste the URL into the **Open Link** dialog and **Open**.

Present fetches `https://docs.google.com/presentation/d/FILE_ID/export/pptx` (with fallbacks).

Published `/presentation/d/e/…` links are **not** exportable — use the normal `/d/FILE_ID/` Share link.

`?usp=sharing` alone does **not** mean the deck is public.

## Private decks

Without OAuth, private / restricted decks cannot be opened via Link. Either:

1. **Share → Anyone with the link** (Viewer), then use Link, or
2. **File → Download → Microsoft PowerPoint (.pptx)** in Google Slides, then Present → **Open**.

## Fidelity

Export matches **File → Download → Microsoft PowerPoint (.pptx)** in Google Slides. Layout quirks match that export. Once exported, **Auto** / Extend / Hi‑fi / Raster engines apply unchanged (contain-fit, ink, Cameo included).
