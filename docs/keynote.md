# Apple Keynote (`.key`)

Present does **not** render Keynote natively. Opening a `.key` file converts it to **PPTX**, then uses the same stage engines as PowerPoint (**Auto** / Extend / Hi‑fi / Raster).

## How to open

1. File → **Open…** / titlebar **Open** / empty-state CTA (filter includes **Keynote**).
2. Choose a `.key` deck (single-file or package).
3. Wait for conversion, then present as usual (filmstrip, Pointer, Cameo, Laser, Draw, Notes, Blank).

Recent remembers the original `.key` path; reopening converts again (cached by path + mtime).

## Conversion (macOS)

**Preferred:** Keynote.app exports **File → Export To → PowerPoint** via AppleScript (`com.apple.iWork.Keynote`). Present targets the bundle id so a differently named “Keynote” app cannot steal the automation.

**Fallback:** LibreOffice Impress (`soffice --convert-to pptx`) via **libetonyek** when Keynote.app is missing or export fails.

First Keynote open may prompt **System Settings → Privacy & Security → Automation** — allow **Present** to control **Keynote**.

Present retries export (scripted open + LaunchServices open of the front document). Empty-state shows **Converting Keynote…** while that runs. Export closes only the temporary copy Present opened — other Keynote documents stay open.

### Automation errors (−1712 / −609)

If export times out (`-1712`) or returns **Connection is invalid** (`-609`):

1. Quit extra Keynote windows / “Keynote Creator Studio” if installed under a confusing name.
2. Confirm **Present** is allowed under **Privacy & Security → Automation → Keynote**.
3. Relaunch Present and Keynote, then retry — or **File → Export To → PowerPoint** and Open the `.pptx`.

On some hosts, Keynote still answers simple AppleEvents (`get name`) while `open`/`export` fail until Automation is granted to the exact Present binary (dev vs packaged).

## Limits

| Topic | Behavior |
| --- | --- |
| Fidelity | Matches Apple’s PowerPoint export (or LibreOffice import). Transitions, some effects, and fonts may differ from Keynote play. |
| Platform | **macOS + Keynote** is the supported open path. **Windows** product surface is PPTX/PDF/Markdown/Link (Open dialog does not list `.key`). LibreOffice may still import `.key` if `soffice` is installed; otherwise export PPTX/PDF on a Mac. |
| MAS | Sandboxed Mac App Store builds generally **cannot** automate Keynote; use the Developer ID DMG, or export PPTX/PDF in Keynote and Open that file. |
| Size | Source and exported PPTX still respect the 512 MiB open cap (package bundles are summed). |
| Package vs file | Both single-file `.key` and package bundles are accepted; packages must look like iWork (`Index/` or `Data/`). |
| Speed | Large decks can take minutes; Keynote may briefly activate. Failed Automation fails after retries (~a few minutes worst case). |
| Animations / notes | Only what the PPTX (or Raster PDF) export carries — not a Keynote rehearsal clone. |

## Without conversion tools

In Keynote: **File → Export To → PowerPoint (.pptx)** or **PDF**, then Present → **Open**.

## Dev smoke (Clawd)

```bash
PRESENT_REMOTE_DEBUG=1 npm run dev
# other terminal:
node scripts/cdp-smoke.mjs
```

Optional: place `samples/smoke.key` for the Keynote case (gitignored locally if huge).

## Related

- [`docs/render-fidelity.md`](./render-fidelity.md) — stage engines after PPTX/PDF load
- [`docs/mac-app-store.md`](./mac-app-store.md) — sandbox constraints
