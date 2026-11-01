# Google Slides

Present opens Google Slides by downloading Google’s **PPTX export** and feeding it to the existing stage engines (`@extend-ai/react-pptx` / Hi‑fi). Filmstrip, Pointer, Cameo, Laser, and Draw behave the same as for a local `.pptx`.

## How to open a Slides deck

1. In Google Slides, click **Share** → set **Anyone with the link** to **Viewer** (or make the file public).
2. Copy the link (`https://docs.google.com/presentation/d/FILE_ID/…`).
3. In Present:
   - Titlebar **Slides**, or
   - Empty state **Open Google Slides URL**, or
   - File → **Open Google Slides URL…** (`⌘⇧O` / `Ctrl+Shift+O`)
4. Paste the URL and **Open**. Present fetches  
   `https://docs.google.com/presentation/d/FILE_ID/export/pptx`  
   and loads the bytes like a normal deck.

Published `/presentation/d/e/…` links are **not** exportable — use the Share link with a normal `/d/FILE_ID/` id.

## Fidelity

Export uses the same Microsoft PowerPoint pipeline as **File → Download → Microsoft PowerPoint (.pptx)** in Google Slides. Layout quirks match that export (animations, some fonts, and Google-only objects may differ). Once exported, Auto / Extend / Hi‑fi engines apply unchanged.

## Private decks (no OAuth yet)

If Google returns a login page or HTTP 401/403/404 on export:

1. **Preferred today:** In Google Slides use **File → Download → Microsoft PowerPoint (.pptx)**, then Present → **Open** the file.
2. Or temporarily share **Anyone with the link** (Viewer), open in Present, then revoke sharing.

`?usp=sharing` on an edit link does **not** mean the deck is public — General access must be **Anyone with the link**. Restricted decks fail anonymous PPTX export even when you can open them while signed in.

### Future OAuth path (not implemented)

For private Drive files without changing share settings:

1. Register a Google Cloud OAuth client (Desktop) with scopes  
   `https://www.googleapis.com/auth/drive.readonly`  
   (or `drive.file` if the user picks via Google Picker).
2. Electron main: OAuth loopback / PKCE → access token.
3. Call Drive  
   `GET https://www.googleapis.com/drive/v3/files/{fileId}/export?mimeType=application/vnd.openxmlformats-officedocument.presentationml.presentation`  
   with `Authorization: Bearer …`.
4. Pass the PPTX bytes into the same deck loader used for the public export path.

Until that lands, Present does **not** store Google credentials.
