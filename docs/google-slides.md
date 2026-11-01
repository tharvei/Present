# Google Slides

Present opens Google Slides by downloading a **PPTX** and feeding it to the existing stage engines (**Auto** / Extend / Hi‑fi). Filmstrip, Pointer, Cameo, Laser, and Draw behave the same as for a local `.pptx`.

## How to open a Slides deck

1. Copy a Slides or Drive link (`https://docs.google.com/presentation/d/FILE_ID/…` or `https://drive.google.com/file/d/FILE_ID/…`).
2. In Present use the **Link** action:
   - Titlebar **Link**, or
   - Empty state **Open Link**, or
   - File → **Open Link…** (`⌘⇧O` / `Ctrl+Shift+O`)
3. Paste the Google Slides / Drive URL into the **Open Link** dialog and **Open**.

**Public / anyone-with-link:** Present fetches  
`https://docs.google.com/presentation/d/FILE_ID/export/pptx` (with fallbacks).

**Private decks:** Present signs in with Google (OAuth) and uses Drive  
`files.export` → PPTX with your access token. Configure once under Settings → Google account (Desktop client JSON or env vars below).

Published `/presentation/d/e/…` links are **not** exportable — use the normal `/d/FILE_ID/` Share link.

## Fidelity

Export matches **File → Download → Microsoft PowerPoint (.pptx)** in Google Slides. Layout quirks match that export. Once exported, **Auto** / Extend / Hi‑fi engines apply unchanged (contain-fit, ink, Cameo included).

## Configure Google OAuth (Trygve / local)

No client secrets are committed. You create a Desktop OAuth client in your Google Cloud project.

### 1. Google Cloud Console

1. Open [Google Cloud Console](https://console.cloud.google.com/) → select or create a project (e.g. `Present`).
2. **APIs & Services → Library** → enable **Google Drive API**.
3. **APIs & Services → OAuth consent screen**
   - User type: **External** (or Internal for Workspace-only).
   - App name: `Present`
   - Add your Google account as a **Test user** while the app is in Testing.
   - Scopes: add `https://www.googleapis.com/auth/drive.readonly` (or add it when creating the client).
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - Application type: **Desktop app**
   - Name: `Present desktop`
   - Create → copy **Client ID** and **Client secret**

Desktop clients allow loopback redirects (`http://127.0.0.1:<port>/oauth2callback`) used by Present’s PKCE flow.

### 2. Give Present the client

**Do not paste client secrets into chat.** Keep them only in the local config file or your shell env.

**Option A — config file (recommended)**

Path (macOS, Electron `name: present`):

`~/Library/Application Support/present/google-oauth-client.json`

In Present → **Settings → Google account**, use **Open config folder** (writes a template if missing) or **Copy path**, then edit the JSON:

```json
{
  "clientId": "YOUR_CLIENT_ID.apps.googleusercontent.com",
  "clientSecret": "YOUR_CLIENT_SECRET"
}
```

Click **Recheck**, then **Sign in with Google**.

**Scope Present requests:** `https://www.googleapis.com/auth/drive.readonly`  
(enough for Drive `files.get` / `files.export` of Slides → PPTX)

**Option B — environment variables**

```bash
export PRESENT_GOOGLE_CLIENT_ID="YOUR_CLIENT_ID.apps.googleusercontent.com"
export PRESENT_GOOGLE_CLIENT_SECRET="YOUR_CLIENT_SECRET"
npm run dev
```

See [`.env.example`](../.env.example).

### 3. Sign in

1. Present → **Settings** (hamburger) → **Sign in with Google**, or menu **Account → Sign in with Google…**
2. Browser opens → choose the Google account that owns/can open the deck → Allow.
3. Return to Present. Open a private Slides URL via **Link**.

Tokens are stored encrypted with Electron **safeStorage** (macOS Keychain-backed) as `google-oauth-tokens.bin` next to the client JSON. Use **Sign out** to delete them.

### 4. Verify with a private deck

After OAuth is configured and you are signed in:

```text
https://docs.google.com/presentation/d/1anA5y5o2daswP_4sbr4-7mCProqs2urVj_MmC3cBimU/edit?usp=sharing
```

Anonymous export returns 401 for this restricted file; signed-in Drive export should succeed for an account with access.

## Without OAuth

1. **File → Download → Microsoft PowerPoint (.pptx)** in Google Slides, then Present → **Open**, or
2. Share → General access → **Anyone with the link** (Viewer), then open the URL in Present.

`?usp=sharing` alone does **not** mean the deck is public.
