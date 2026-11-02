# Render fidelity — dense connectors vs PowerPoint

## Symptom

Complex ABB energy-architecture slides (many curved green/yellow connectors and
arrows) look wrong in Present’s default stage: connectors collapse into boxy
hollow rectangles / chunky dashes instead of smooth stroked paths.

Comparison shots (same slide):

| Present (default Extend engine) | PowerPoint |
| --- | --- |
| ![Present](./media/fidelity-present-abb.png) | ![PowerPoint](./media/fidelity-powerpoint-abb.png) |

## Root cause (default engine)

Present’s default stage uses **`@extend-ai/react-pptx` (MIT)**. It is excellent
for general PPTX/PPT viewing, filmstrip thumbnails, and fit-page navigation, but
its DrawingML connector / multi-segment path coverage is incomplete for dense
architecture diagrams. Preset connectors and curved connector routes often
degrade to geometry bounds rather than true stroke paths — matching the boxy
green/yellow artifacts above.

`onWarning` / `showDiagnostics` can surface some `degraded-rendering` cases, but
they do not recover missing connector geometry.

## Options evaluated

| Path | License | Pros | Cons | Status in Present |
| --- | --- | --- | --- | --- |
| **A. Stay on Extend** | MIT | Already wired; fast Wasm; filmstrip | Connector fidelity gap on dense decks | Default |
| **B. `@aiden0z/pptx-renderer` Hi‑fi stage** | Apache-2.0 | Browser-native HTML/SVG; explicit connector/arrow work; no native helper | Larger bundle; filmstrip still on Extend; experimental API surface | Settings → Stage engine → **Auto** / Hi‑fi |
| **C. LibreOffice / `soffice` raster export** | MPL/LGPL suite | Near-PowerPoint static fidelity for stage bitmaps | Requires installing LibreOffice; slow first export; blurry when zooming; no selectable text | Settings → Stage engine → **Raster** (PPTX → PDF via soffice, then PDF page stage; cached under userData) |
| **D. Hybrid (Hi‑fi stage + Extend thumbs, or soffice cache)** | — | Best of both | Complexity, dual parsers, cache management | Follow-up after Hi‑fi soak |

## Recommendation

1. **Default:** Settings → Stage engine → **Auto** (also the fresh-install default).
   Auto keeps **Extend** unless a one-shot PPTX scan finds connector-heavy OOXML
   (`p:cxnSp` / bent|curved connector presets), then sticks on **Hi‑fi** for that
   whole deck (no per-slide thrashing).
2. Force **Extend** or **Hi‑fi** manually anytime.
3. If Auto/Hi‑fi still falls short on a deck, choose **Raster** (LibreOffice
   `soffice --headless --convert-to pdf`) — Present stays on the current
   display/window; first conversion is slow, then cached.
4. Do **not** reinvent OOXML connectors in-house while maintained Apache/MIT
   renderers exist (product preference).

## Auto decision rules

Scan once when a deck opens (preference = Auto):

- Hi‑fi if **≥ 8** connector shapes in the deck, **or**
- Hi‑fi if **≥ 5** connectors on any single slide, **or**
- Hi‑fi if **≥ 3** slides contain connectors;
- otherwise Extend.

Settings shows the resolved engine and a short reason string.

## How to try Hi‑fi

1. Open a `.pptx` (Auto may already pick Hi‑fi).
2. Or open the titlebar hamburger → **Stage engine** → **Hi‑fi**.
3. Compare connectors on architecture slides.
4. Switch back to **Extend** or **Auto** anytime.

Filmstrip thumbnails continue to use Extend to avoid a second thumbnail pipeline.

## Contain-fit + ink

Hi‑fi and Extend stages **contain-fit** the slide (native aspect; letterbox/pillarbox — never width-only stretch). Draw ink is stored in **slide-normalized** coordinates and remapped through the fitted slide rect on resize so strokes stay locked to the content.
