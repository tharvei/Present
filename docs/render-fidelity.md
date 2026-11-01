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
| **B. `@aiden0z/pptx-renderer` Hi‑fi stage** | Apache-2.0 | Browser-native HTML/SVG; explicit connector/arrow work; no native helper | Larger bundle; filmstrip still on Extend; experimental API surface | **Experimental toggle** (Settings → Stage engine → Hi‑fi) |
| **C. LibreOffice / `soffice` raster export** | MPL/LGPL suite | Near-PowerPoint static fidelity for stage bitmaps | Requires installing LibreOffice; slow export; blurry when zooming; breaks selectable text | Documented follow-up (not installed on this machine) |
| **D. Hybrid (Hi‑fi stage + Extend thumbs, or soffice cache)** | — | Best of both | Complexity, dual parsers, cache management | Follow-up after Hi‑fi soak |

## Recommendation

1. **Short term:** use **Settings → Stage engine → Hi‑fi** for decks where
   connectors matter. Prefer Extend for everyday decks and filmstrip performance.
2. **Next:** soak Hi‑fi on ABB-class decks; if still short, add optional
   `soffice --headless --convert-to pdf` (or PNG) raster stage behind the same
   engine picker, keeping Present on the current display/window.
3. Do **not** reinvent OOXML connectors in-house while maintained Apache/MIT
   renderers exist (product preference).

## How to try Hi‑fi

1. Open a `.pptx`.
2. Open the titlebar hamburger → **Stage engine** → **Hi‑fi**.
3. Compare connectors on architecture slides.
4. Switch back to **Extend** anytime.

Filmstrip thumbnails continue to use Extend in this PR to avoid a second
thumbnail pipeline.
