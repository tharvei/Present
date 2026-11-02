/**
 * Google OAuth (Desktop + PKCE loopback) for private Slides → PPTX via Drive export.
 * Tokens are encrypted with Electron safeStorage when available.
 */
import { app, safeStorage, shell } from 'electron'
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'

const SCOPES = ['https://www.googleapis.com/auth/drive.readonly']
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files'
const PPTX_MIME =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
const SLIDES_MIME = 'application/vnd.google-apps.presentation'

export type GoogleAuthStatus = {
  configured: boolean
  signedIn: boolean
  email: string | null
  safeStorageAvailable: boolean
  configPath: string
  hint: string | null
}

type ClientConfig = {
  clientId: string
  clientSecret?: string
}

type TokenSet = {
  accessToken: string
  refreshToken?: string
  expiresAt: number
  email?: string | null
  scope?: string
  tokenType?: string
}

let memoryTokens: TokenSet | null = null
let signInInFlight: Promise<TokenSet> | null = null

function clientConfigPath(): string {
  return path.join(app.getPath('userData'), 'google-oauth-client.json')
}

function tokenVaultPath(): string {
  return path.join(app.getPath('userData'), 'google-oauth-tokens.bin')
}

function setupHint(): string {
  return (
    `Create a Google Cloud Desktop OAuth client, then save clientId (and clientSecret) to ${clientConfigPath()} ` +
    `or set PRESENT_GOOGLE_CLIENT_ID / PRESENT_GOOGLE_CLIENT_SECRET. See docs/google-slides.md.`
  )
}

export async function getGoogleAuthStatus(): Promise<GoogleAuthStatus> {
  const config = await loadClientConfig()
  const tokens = await loadTokens()
  return {
    configured: Boolean(config?.clientId),
    signedIn: Boolean(tokens?.refreshToken || tokens?.accessToken),
    email: tokens?.email ?? null,
    safeStorageAvailable: safeStorage.isEncryptionAvailable(),
    configPath: clientConfigPath(),
    hint: config?.clientId ? null : setupHint(),
  }
}

/** Ensure userData exists; optionally write a placeholder client JSON (never overwrites). */
export async function ensureGoogleClientConfigTemplate(): Promise<{
  configPath: string
  created: boolean
}> {
  const file = clientConfigPath()
  await fs.mkdir(path.dirname(file), { recursive: true })
  if (existsSync(file)) {
    return { configPath: file, created: false }
  }
  const stub = {
    clientId: 'YOUR_CLIENT_ID.apps.googleusercontent.com',
    clientSecret: 'YOUR_CLIENT_SECRET',
  }
  await fs.writeFile(file, `${JSON.stringify(stub, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  })
  return { configPath: file, created: true }
}

export async function revealGoogleConfigFolder(): Promise<string> {
  const dir = path.dirname(clientConfigPath())
  await fs.mkdir(dir, { recursive: true })
  const err = await shell.openPath(dir)
  if (err) throw new Error(err)
  return dir
}

export function googleConfigPath(): string {
  return clientConfigPath()
}

async function loadClientConfig(): Promise<ClientConfig | null> {
  const envId = process.env.PRESENT_GOOGLE_CLIENT_ID?.trim()
  const envSecret = process.env.PRESENT_GOOGLE_CLIENT_SECRET?.trim()
  if (envId) {
    return { clientId: envId, clientSecret: envSecret || undefined }
  }

  const file = clientConfigPath()
  if (!existsSync(file)) return null
  try {
    const raw = JSON.parse(await fs.readFile(file, 'utf8')) as {
      clientId?: string
      client_id?: string
      clientSecret?: string
      client_secret?: string
    }
    const clientId = (raw.clientId || raw.client_id || '').trim()
    if (!clientId) return null
    const clientSecret = (raw.clientSecret || raw.client_secret || '').trim() || undefined
    // Best-effort: keep OAuth client JSON owner-readable only.
    await fs.chmod(file, 0o600).catch(() => undefined)
    return { clientId, clientSecret }
  } catch {
    return null
  }
}

async function loadTokens(): Promise<TokenSet | null> {
  if (memoryTokens) return memoryTokens
  const file = tokenVaultPath()
  if (!existsSync(file)) return null
  try {
    const blob = await fs.readFile(file)
    if (!safeStorage.isEncryptionAvailable()) {
      console.warn('[present] safeStorage unavailable; ignoring on-disk Google tokens')
      return null
    }
    const parsed = JSON.parse(safeStorage.decryptString(blob)) as TokenSet
    if (!parsed?.accessToken && !parsed?.refreshToken) return null
    memoryTokens = parsed
    return parsed
  } catch (err) {
    console.warn('[present] failed to read Google token vault', err)
    return null
  }
}

async function saveTokens(tokens: TokenSet): Promise<void> {
  memoryTokens = tokens
  if (!safeStorage.isEncryptionAvailable()) {
    console.warn('[present] safeStorage unavailable; Google tokens kept in memory only')
    return
  }
  await fs.writeFile(tokenVaultPath(), safeStorage.encryptString(JSON.stringify(tokens)), {
    mode: 0o600,
  })
}

export async function clearGoogleTokens(): Promise<void> {
  memoryTokens = null
  try {
    await fs.unlink(tokenVaultPath())
  } catch {
    // ignore missing
  }
}

function b64url(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function pkcePair(): { verifier: string; challenge: string } {
  const verifier = b64url(randomBytes(32))
  const challenge = b64url(createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function htmlPage(title: string, body: string): string {
  const safeTitle = escapeHtml(title)
  const safeBody = escapeHtml(body)
  return `<!doctype html><meta charset="utf-8"/><title>${safeTitle}</title>
  <body style="font-family:system-ui;padding:2rem;background:#111;color:#f3ebe1">
  <h1 style="font-size:1.2rem">${safeTitle}</h1>
  <p>${safeBody}</p>
  <p style="opacity:.7">You can close this tab and return to Present.</p>
  </body>`
}

async function exchangeCode(
  config: ClientConfig,
  code: string,
  redirectUri: string,
  verifier: string,
): Promise<TokenSet> {
  const body = new URLSearchParams({
    client_id: config.clientId,
    code,
    code_verifier: verifier,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  })
  if (config.clientSecret) body.set('client_secret', config.clientSecret)

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  const json = (await res.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    scope?: string
    token_type?: string
    error?: string
    error_description?: string
  }
  if (!res.ok || !json.access_token) {
    throw new Error(
      json.error_description || json.error || `Token exchange failed (HTTP ${res.status}).`,
    )
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: Date.now() + Math.max(30, (json.expires_in ?? 3600) - 60) * 1000,
    scope: json.scope,
    tokenType: json.token_type,
  }
}

async function refreshAccessToken(config: ClientConfig, tokens: TokenSet): Promise<TokenSet> {
  if (!tokens.refreshToken) {
    throw new Error('Google session expired. Sign in again from Settings.')
  }
  const body = new URLSearchParams({
    client_id: config.clientId,
    grant_type: 'refresh_token',
    refresh_token: tokens.refreshToken,
  })
  if (config.clientSecret) body.set('client_secret', config.clientSecret)

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  const json = (await res.json()) as {
    access_token?: string
    expires_in?: number
    scope?: string
    token_type?: string
    error?: string
    error_description?: string
  }
  if (!res.ok || !json.access_token) {
    await clearGoogleTokens()
    throw new Error(
      json.error_description || json.error || 'Google refresh failed. Sign in again from Settings.',
    )
  }
  const next: TokenSet = {
    ...tokens,
    accessToken: json.access_token,
    expiresAt: Date.now() + Math.max(30, (json.expires_in ?? 3600) - 60) * 1000,
    scope: json.scope ?? tokens.scope,
    tokenType: json.token_type ?? tokens.tokenType,
  }
  await saveTokens(next)
  return next
}

async function fetchUserEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return null
    const json = (await res.json()) as { email?: string }
    return json.email ?? null
  } catch {
    return null
  }
}

async function signInWithGoogleImpl(): Promise<TokenSet> {
  const config = await loadClientConfig()
  if (!config?.clientId) throw new Error(setupHint())

  const { verifier, challenge } = pkcePair()
  const state = b64url(randomBytes(16))

  const { server, port } = await new Promise<{
    server: ReturnType<typeof createServer>
    port: number
  }>((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind OAuth loopback port.'))
        return
      }
      resolve({ server, port: addr.port })
    })
  })

  const redirectUri = `http://127.0.0.1:${port}/oauth2callback`

  const code = await new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => {
      server.close()
      reject(new Error('Google sign-in timed out. Try again from Present → Settings.'))
    }, 5 * 60 * 1000)

    server.on('request', (req, res) => {
      try {
        const u = new URL(req.url || '/', 'http://127.0.0.1')
        if (u.pathname !== '/oauth2callback') {
          res.writeHead(404)
          res.end('Not found')
          return
        }
        const err = u.searchParams.get('error')
        if (err) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(htmlPage('Google sign-in failed', err))
          clearTimeout(timeout)
          server.close()
          reject(new Error(`Google OAuth error: ${err}`))
          return
        }
        const gotState = u.searchParams.get('state')
        const gotCode = u.searchParams.get('code')
        if (!gotCode || gotState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(htmlPage('Google sign-in failed', 'Invalid OAuth state or missing code.'))
          clearTimeout(timeout)
          server.close()
          reject(new Error('Invalid OAuth callback.'))
          return
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(htmlPage('Signed in to Present', 'Google authorization complete.'))
        clearTimeout(timeout)
        server.close()
        resolve(gotCode)
      } catch (e) {
        clearTimeout(timeout)
        server.close()
        reject(e)
      }
    })

    const auth = new URL(AUTH_URL)
    auth.searchParams.set('client_id', config.clientId)
    auth.searchParams.set('redirect_uri', redirectUri)
    auth.searchParams.set('response_type', 'code')
    auth.searchParams.set('scope', SCOPES.join(' '))
    auth.searchParams.set('state', state)
    auth.searchParams.set('code_challenge', challenge)
    auth.searchParams.set('code_challenge_method', 'S256')
    auth.searchParams.set('access_type', 'offline')
    auth.searchParams.set('prompt', 'consent')

    void shell.openExternal(auth.toString()).catch((e) => {
      clearTimeout(timeout)
      server.close()
      reject(e)
    })
  })

  let tokens = await exchangeCode(config, code, redirectUri, verifier)
  tokens.email = await fetchUserEmail(tokens.accessToken)
  const prev = await loadTokens()
  if (!tokens.refreshToken && prev?.refreshToken) {
    tokens = { ...tokens, refreshToken: prev.refreshToken }
  }
  if (!tokens.refreshToken) {
    console.warn('[present] Google did not return a refresh_token; session may not persist')
  }
  await saveTokens(tokens)
  return tokens
}

export async function ensureGoogleSignIn(): Promise<GoogleAuthStatus> {
  if (signInInFlight) {
    await signInInFlight
    return getGoogleAuthStatus()
  }
  signInInFlight = signInWithGoogleImpl()
  try {
    await signInInFlight
    return getGoogleAuthStatus()
  } finally {
    signInInFlight = null
  }
}

async function getValidAccessToken(interactive: boolean): Promise<string> {
  const config = await loadClientConfig()
  if (!config?.clientId) throw new Error(setupHint())

  let tokens = await loadTokens()
  if (!tokens) {
    if (!interactive) {
      throw new Error('Not signed in to Google. Use Settings → Sign in with Google.')
    }
    await ensureGoogleSignIn()
    tokens = await loadTokens()
    if (!tokens) throw new Error('Google sign-in failed.')
  }

  if (tokens.expiresAt > Date.now() + 15_000 && tokens.accessToken) {
    return tokens.accessToken
  }

  if (tokens.refreshToken) {
    tokens = await refreshAccessToken(config, tokens)
    return tokens.accessToken
  }

  if (!interactive) {
    throw new Error('Google session expired. Sign in again from Settings.')
  }
  await clearGoogleTokens()
  await ensureGoogleSignIn()
  tokens = await loadTokens()
  if (!tokens?.accessToken) throw new Error('Google sign-in failed.')
  return tokens.accessToken
}

export type DrivePptxExport = {
  bytes: Uint8Array
  fileName: string
  fileId: string
}

/** Export a Google Slides file (or download a Drive PPTX) using the user token. */
export async function exportDrivePptx(
  fileId: string,
  opts: { interactiveSignIn?: boolean } = {},
): Promise<DrivePptxExport> {
  const interactive = opts.interactiveSignIn !== false
  let accessToken = await getValidAccessToken(interactive)

  const metaUrl = `${DRIVE_FILES}/${encodeURIComponent(fileId)}?fields=id,name,mimeType`
  let metaRes = await fetch(metaUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (metaRes.status === 401) {
    const config = await loadClientConfig()
    const tokens = await loadTokens()
    if (config && tokens?.refreshToken) {
      await refreshAccessToken(config, tokens)
      accessToken = (await loadTokens())!.accessToken
      metaRes = await fetch(metaUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    } else if (interactive) {
      await clearGoogleTokens()
      await ensureGoogleSignIn()
      accessToken = await getValidAccessToken(false)
      metaRes = await fetch(metaUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    }
  }
  if (metaRes.status === 404) {
    throw new Error(
      'Google Drive could not find that file with your signed-in account (404). Confirm the URL and that this Google account can open it.',
    )
  }
  if (metaRes.status === 403) {
    throw new Error(
      'This Google account cannot access that deck (403). Sign in with an account that has access, or ask the owner to share it.',
    )
  }
  if (!metaRes.ok) {
    throw new Error(`Drive metadata failed (HTTP ${metaRes.status}).`)
  }

  const meta = (await metaRes.json()) as { id: string; name?: string; mimeType?: string }
  const name = (meta.name || 'Google Slides').replace(/\.pptx$/i, '')
  const mime = meta.mimeType || ''

  const downloadUrl =
    mime === SLIDES_MIME || mime.startsWith('application/vnd.google-apps.')
      ? `${DRIVE_FILES}/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent(PPTX_MIME)}`
      : `${DRIVE_FILES}/${encodeURIComponent(fileId)}?alt=media`

  const fileRes = await fetch(downloadUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!fileRes.ok) {
    throw new Error(
      `Drive export failed (HTTP ${fileRes.status}). ${
        fileRes.status === 403
          ? 'This account may lack access, or the file type cannot export to PPTX.'
          : 'Try Sign out / Sign in from Settings.'
      }`,
    )
  }
  const buffer = Buffer.from(await fileRes.arrayBuffer())
  if (buffer.byteLength < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new Error('Drive export did not return a PPTX. The file may not be a Slides deck.')
  }

  return {
    bytes: new Uint8Array(buffer),
    fileName: `${name}.pptx`,
    fileId,
  }
}
