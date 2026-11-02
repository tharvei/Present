# macOS signing & notarization

Present ships a **Developer ID Application** signed, notarized `.dmg` when credentials are available on the build machine.

## Prerequisites

1. **Developer ID Application** identity in Keychain (private key paired):
   ```bash
   security find-identity -p codesigning -v
   ```
   Expected CN shape: `Developer ID Application: Trygve Harvei (WX838P2L79)`  
   Team ID: `WX838P2L79`

2. Notarization auth (pick one — **never commit secrets**):

   **A. Apple ID + app-specific password** (simplest on a personal Mac)
   - [appleid.apple.com](https://appleid.apple.com) → Sign-In and Security → App-Specific Passwords → generate one for “Present notarize”
   - Export in the shell that runs the build:
     ```bash
     export APPLE_ID="you@example.com"
     export APPLE_APP_SPECIFIC_PASSWORD="xxxx-xxxx-xxxx-xxxx"
     export APPLE_TEAM_ID="WX838P2L79"
     ```

   **B. App Store Connect API key**
   ```bash
   export APPLE_API_KEY_ID="..."
   export APPLE_API_ISSUER="..."
   export APPLE_API_KEY="/absolute/path/to/AuthKey_XXX.p8"
   export APPLE_TEAM_ID="WX838P2L79"
   ```

   Optional local file (gitignored): `.env.signing.local` in the repo root:
   ```bash
   APPLE_ID=...
   APPLE_APP_SPECIFIC_PASSWORD=...
   APPLE_TEAM_ID=WX838P2L79
   ```

## Build

```bash
# loads .env.signing.local if present; signs with Developer ID + notarizes
npm run dist:mac

# skip signing (CI / machines without certs)
npm run dist:mac:unsigned
```

Output is built under `/tmp/present-electron-release` (outside `~/Documents`, where Sequoia’s sticky `com.apple.provenance` breaks codesign), then copied to `release/Present-*-arm64.dmg` (and zip). Upload to [GitHub Releases](https://github.com/tharvei/Present/releases).

For **Mac App Store** (`.pkg`, Apple Distribution, sandbox), see [`docs/mac-app-store.md`](./mac-app-store.md) and `npm run dist:mas`.

## Config (in repo, no secrets)

- Identity: `CSC_NAME` defaults to the Developer ID SHA-1 hash on this machine (or CN)
- `build/entitlements.mac.plist` — hardened runtime + camera (Cameo)
- `package.json` → `build.mac.hardenedRuntime`, `notarize: true` (team via `APPLE_TEAM_ID`)
- `scripts/after-pack-strip-xattr.cjs` — clears xattrs before codesign

## Troubleshooting

- `resource fork, Finder information, or similar detritus not allowed` → do not codesign under `~/Documents`; `dist:mac` already packs to `/tmp`
- `0 valid identities` → install Developer ID Application cert **with** its private key (CSR from this machine)
- Notarize fails with auth → regenerate app-specific password; confirm Team ID `WX838P2L79`
- Gatekeeper still blocks → wait for notarization staple (`xcrun stapler validate Present.app`)
