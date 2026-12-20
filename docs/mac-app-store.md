# Mac App Store (MAS) vs Developer ID DMG

Present’s default ship path is a **Developer ID** signed + notarized `.dmg` (`npm run dist:mac`) for GitHub Releases. App Store uses a separate **`mas`** target. MIT is fine for the store (keep `LICENSE` / attribution in the bundle).

## Side by side

| | Developer ID DMG | Mac App Store |
| --- | --- | --- |
| Script | `npm run dist:mac` | `npm run dist:mas` |
| electron-builder | `dmg` + `zip` | `mas` → `.pkg` |
| Certs | **Developer ID Application** | **Apple Distribution** + **Mac Installer Distribution** |
| Profile | none | Mac App Store provisioning profile |
| Entitlements | `build/entitlements.mac.plist` (hardened runtime) | `build/entitlements.mas.plist` (+ inherit) |
| Sandbox | no | **required** |
| Upload | GitHub Releases | App Store Connect (Transporter) |

## Certs & profile

1. In [developer.apple.com](https://developer.apple.com) → Certificates: create **Apple Distribution** and **Mac Installer Distribution** (CSR from this Mac; private keys in login keychain).
2. Identifiers → App ID for `app.present.desktop` with App Sandbox + needed capabilities.
3. Profiles → **Mac App Store** distribution profile → download as `build/present.mas.provisionprofile` (gitignored locally) **or** set `MAS_PROVISIONING_PROFILE=/absolute/path.provisionprofile`.
4. Confirm identities: `security find-identity -p codesigning -v` (look for Apple Distribution / 3rd Party Mac Developer Installer as applicable).

## Build

```bash
# Profile path optional if build/present.mas.provisionprofile exists
export MAS_PROVISIONING_PROFILE="$HOME/Downloads/Present_MAS.provisionprofile"
npm run dist:mas
```

Artifacts land under `/tmp/present-electron-release` (same output dir as DMG builds). Upload the **`.pkg`** with Transporter to App Store Connect — not notarization.

## Sandbox entitlements (wired)

`build/entitlements.mas.plist`:

- `app-sandbox`
- `device.camera` (Cameo)
- `network.client` (HTTPS Slides anyone-with-link export)
- `files.user-selected.read-only` (Open dialog)
- Electron JIT / unsigned executable memory / disable library validation

Helpers inherit via `build/entitlements.mas.inherit.plist`.

## App Store Connect (brief)

1. Create the app record (macOS), privacy labels (camera, network), screenshots, review notes (MIT; how to open a sample deck).
2. Upload the MAS `.pkg`.
3. Keep the Developer ID DMG channel for direct download until MAS review is green.

## Known MAS product constraints

- **LibreOffice Raster** (`soffice` spawn) will not work in the sandbox unless you drop that engine for store builds.
- **Keynote `.key` open** (Apple Events → Keynote export) is for Developer ID / direct download builds; MAS sandbox generally blocks that automation — users should export PPTX/PDF in Keynote first. See [`docs/keynote.md`](./keynote.md).
- Google OAuth / local loopback sign-in is not used in v0.3.0 (Link is public export only).
- **HTML sibling assets** — opening a `.html` file may not grant its directory in the MAS sandbox, so CSS/JS/images next to the file can fail until a later folder grant. Single-file HTML still opens.
