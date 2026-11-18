# Windows signing (Authenticode)

Present ships a **Windows on ARM (arm64)** NSIS installer (`Present-*-win-arm64.exe`) when packaging succeeds. A **signed** build needs an Authenticode code-signing certificate; without one, use the unsigned script for internal QA only.

## Prerequisites

1. **Code-signing certificate** (OV or EV / Azure Trusted Signing), exported as a `.pfx` (or provided as base64).  
   Do **not** commit `.pfx` files or passwords.

2. Signing env (prefer Windows-specific vars so mac `CSC_*` secrets do not collide):

   ```bash
   export WIN_CSC_LINK="/absolute/path/to/present-windows.pfx"
   # or base64 of the .pfx contents:
   # export WIN_CSC_LINK="$(base64 < present-windows.pfx)"
   export WIN_CSC_KEY_PASSWORD="…"
   ```

   Optional local file (gitignored): `.env.signing.local` in the repo root:

   ```bash
   WIN_CSC_LINK=/absolute/path/to/present-windows.pfx
   WIN_CSC_KEY_PASSWORD=…
   ```

   electron-builder also accepts `CSC_LINK` + `CSC_KEY_PASSWORD` as a fallback; prefer `WIN_CSC_*` for multi-platform CI.

## Build

```bash
# loads .env.signing.local if present; Authenticode-signs the NSIS installer
npm run dist:win

# skip signing (CI / machines without a cert)
npm run dist:win:unsigned
```

Output is built under `/tmp/present-electron-release`, then copied to `release/Present-*-win-arm64.exe`.

### Host notes

| Host | Notes |
| --- | --- |
| **Windows** (x64 or ARM) | Preferred. `electron-builder --win --arm64` packs Electron’s official win32-arm64 zip on x64 runners. |
| **Linux / macOS** | Needs **Wine** for NSIS (or the `electronuserland/builder:wine` image). |
| **GitHub Actions** | `.github/workflows/windows-arm64.yml` builds on `windows-latest`; signs when `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` repository secrets exist. |

## Config (in repo, no secrets)

- `package.json` → `build.win` — NSIS, `arch: ["arm64"]`, `build/icon.ico`, artifact name `Present-${version}-${os}-${arch}.${ext}`
- `scripts/dist-win.mjs` — signed path (fails closed without cert env)
- `npm run dist:win:unsigned` — sets `CSC_IDENTITY_AUTO_DISCOVERY=false`

## Releases

- **Signed** EXE may be published as the primary Windows Release asset.
- **Unsigned** EXE is for QA only — label it clearly (e.g. `Present-*-win-arm64-unsigned.exe` or Release notes) and do not present it as the trusted download. SmartScreen will warn users.

## Troubleshooting

- `Missing Authenticode credentials` → set `WIN_CSC_*` or use `dist:win:unsigned`
- Wine / `wine64` errors on Linux → build on Windows CI instead
- SmartScreen still warns after signing → expected for new OV certs until reputation builds; EV/Azure Trusted Signing helps CI but is not instant trust under current Microsoft policy
