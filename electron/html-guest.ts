/**
 * Isolated HTML guest in a main-owned WebContentsView.
 * Separate session partition, no Present preload, directory-scoped assets, network denied.
 */
import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  BrowserWindow,
  WebContentsView,
  protocol,
  session,
  type Rectangle,
  type Session,
  type WebContents,
} from 'electron'
import { HTML_GUEST_HELPER_SOURCE, HTML_GUEST_REPORT_PREFIX } from './html-guest-helper'
import {
  HTML_GUEST_CSP,
  HTML_GUEST_PARTITION,
  HTML_GUEST_SCHEME,
  guestDocumentUrl,
  isAllowedGuestNavigation,
  isBlockedGuestNetworkUrl,
  mimeForGuestPath,
  relativePathFromGuestUrl,
  resolveGuestAssetPath,
} from './html-guest-path'
import { assertReadablePresentationPath } from './safe-path'

export type HtmlGuestReady = {
  filePath: string
  fileName: string
  url: string
  slideCount: number
  labels: string[]
  index: number
}

export type HtmlGuestBounds = {
  x: number
  y: number
  width: number
  height: number
}

export type HtmlOverlayState = {
  pointerEnabled: boolean
  cameoEnabled: boolean
  annotateMode: string
  annotateColor: string
  annotateWidth: number
  blankMode: string
  slideIndex: number
  strokes: unknown[]
}

type GuestSession = {
  token: string
  filePath: string
  fileName: string
  scopeDir: string
}

let protocolReady = false
let active: GuestSession | null = null
let hostWindow: BrowserWindow | null = null
let guestView: WebContentsView | null = null
let overlayWindow: BrowserWindow | null = null
let thumbWindow: BrowserWindow | null = null
let thumbGen = 0
let lastBounds: HtmlGuestBounds = { x: 0, y: 0, width: 0, height: 0 }
let lastOverlay: HtmlOverlayState | null = null
let overlayInteractive = false
let thumbsStarted = false
let emitToHost: ((channel: string, payload: unknown) => void) | null = null
let loadOverlay: ((win: BrowserWindow) => Promise<void>) | null = null

export function registerHtmlGuestScheme() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: HTML_GUEST_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ])
}

export function setHtmlGuestHost(
  win: BrowserWindow | null,
  emit: ((channel: string, payload: unknown) => void) | null,
  overlayLoader?: ((win: BrowserWindow) => Promise<void>) | null,
) {
  hostWindow = win
  emitToHost = emit
  loadOverlay = overlayLoader ?? null
}

export function getActiveHtmlGuestToken(): string | null {
  return active?.token ?? null
}

export function isActiveHtmlGuestUrl(url: string): boolean {
  const token = active?.token
  return Boolean(token && isAllowedGuestNavigation(url, token))
}

export function getHtmlOverlayContents(): WebContents | null {
  if (!overlayWindow || overlayWindow.isDestroyed()) return null
  return overlayWindow.webContents
}

function guestSession(): Session {
  return session.fromPartition(HTML_GUEST_PARTITION, { cache: false })
}

function guestWebPreferences(): Electron.WebPreferences {
  return {
    partition: HTML_GUEST_PARTITION,
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    navigateOnDragDrop: false,
    spellcheck: false,
  }
}

function emitGuestKey(input: Electron.Input, editable: boolean) {
  const key = input.key === 'Spacebar' ? ' ' : input.key
  emitToHost?.('present:html-guest-event', {
    type: 'key',
    key,
    meta: Boolean(input.meta),
    ctrl: Boolean(input.control),
    alt: Boolean(input.alt),
    shift: Boolean(input.shift),
    editable,
  })
}

function hardenGuestContents(contents: WebContents, token: string, liveGuest = false) {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const block = (event: { preventDefault: () => void }, url: string) => {
    if (!isAllowedGuestNavigation(url, token)) event.preventDefault()
  }
  contents.on('will-navigate', (event, url) => block(event, url))
  contents.on('will-redirect', (event, url) => block(event, url))
  contents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
  contents.on('enter-html-full-screen', () => {
    void contents.executeJavaScript('document.exitFullscreen && document.exitFullscreen()', true)
  })
  if (!liveGuest) return
  contents.on('console-message', (_event, _level, message) => {
    handleHtmlGuestConsole(String(message))
  })
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const key = input.key === 'Spacebar' ? ' ' : input.key
    const hostOnly =
      key === 'ArrowUp' ||
      key === 'ArrowDown' ||
      key === 'f' ||
      key === 'F' ||
      key === 'n' ||
      key === 'N' ||
      key === 'b' ||
      key === 'B' ||
      key === 'w' ||
      key === 'W' ||
      key === 'Escape'
    if (!hostOnly) return
    event.preventDefault()
    emitGuestKey(input, false)
  })
}

function parseGuestReport(message: string): Record<string, unknown> | null {
  if (!message.startsWith(HTML_GUEST_REPORT_PREFIX)) return null
  try {
    const parsed = JSON.parse(message.slice(HTML_GUEST_REPORT_PREFIX.length)) as unknown
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

function clampCount(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(500, Math.floor(n))
}

function clampIndex(value: unknown, count: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(count - 1, Math.floor(n)))
}

function sanitizeLabels(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 500).map((item, i) => {
    const text = typeof item === 'string' ? item.replace(/\s+/g, ' ').trim() : ''
    return text.slice(0, 120) || `Slide ${i + 1}`
  })
}

function sanitizeBounds(value: unknown): HtmlGuestBounds | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const x = Number(raw.x)
  const y = Number(raw.y)
  const width = Number(raw.width)
  const height = Number(raw.height)
  if (![x, y, width, height].every((n) => Number.isFinite(n))) return null
  return {
    x: Math.max(0, Math.round(x)),
    y: Math.max(0, Math.round(y)),
    width: Math.max(0, Math.round(width)),
    height: Math.max(0, Math.round(height)),
  }
}

export function handleHtmlGuestConsole(message: string) {
  const report = parseGuestReport(String(message))
  if (!report || !emitToHost) return
  if (report.type === 'ready') {
    emitToHost('present:html-guest-event', {
      type: 'ready',
      slideCount: clampCount(report.slideCount),
      labels: sanitizeLabels(report.labels),
      index: clampIndex(report.index, clampCount(report.slideCount)),
    })
    if (!thumbsStarted) {
      thumbsStarted = true
      void captureThumbs()
    }
    return
  }
  if (report.type === 'index') {
    const count = clampCount(report.slideCount)
    emitToHost('present:html-guest-event', {
      type: 'index',
      index: clampIndex(report.index, count),
      slideCount: count,
    })
    return
  }
  if (report.type === 'key' && typeof report.key === 'string') {
    const key = report.key
    if (
      key === 'ArrowUp' ||
      key === 'ArrowDown' ||
      key === 'f' ||
      key === 'F' ||
      key === 'n' ||
      key === 'N' ||
      key === 'b' ||
      key === 'B' ||
      key === 'w' ||
      key === 'W' ||
      key === 'Escape'
    ) {
      return
    }
    emitToHost('present:html-guest-event', {
      type: 'key',
      key,
      meta: Boolean(report.meta),
      ctrl: Boolean(report.ctrl),
      alt: Boolean(report.alt),
      shift: Boolean(report.shift),
      editable: Boolean(report.editable),
    })
  }
}

export async function ensureHtmlGuestProtocol() {
  if (protocolReady) return
  const ses = guestSession()
  ses.protocol.handle(HTML_GUEST_SCHEME, async (request) => {
    const current = active
    if (!current) return new Response('No HTML deck is open.', { status: 404 })
    const relative = relativePathFromGuestUrl(request.url, current.token)
    if (relative === null) return new Response('Blocked', { status: 403 })
    try {
      const filePath = await resolveGuestAssetPath(current.scopeDir, current.filePath, relative)
      const body = await fs.readFile(filePath)
      const mime = mimeForGuestPath(filePath)
      const headers: Record<string, string> = {
        'Content-Type': mime,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      }
      if (mime.startsWith('text/html')) {
        headers['Content-Security-Policy'] = HTML_GUEST_CSP
      }
      return new Response(body, { status: 200, headers })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
  ses.webRequest.onBeforeRequest((details, callback) => {
    if (isBlockedGuestNetworkUrl(details.url)) {
      callback({ cancel: true })
      return
    }
    callback({})
  })
  ses.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false)
  })
  ses.setPermissionCheckHandler(() => false)
  protocolReady = true
}

function destroyThumbWindow() {
  thumbGen += 1
  if (thumbWindow && !thumbWindow.isDestroyed()) thumbWindow.destroy()
  thumbWindow = null
}

function destroyGuestView() {
  if (guestView && hostWindow && !hostWindow.isDestroyed()) {
    try {
      hostWindow.contentView.removeChildView(guestView)
    } catch {
      // view may already be detached
    }
  }
  if (guestView && !guestView.webContents.isDestroyed()) {
    guestView.webContents.close()
  }
  guestView = null
}

function destroyOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.destroy()
  overlayWindow = null
}

export function closeHtmlGuest() {
  destroyThumbWindow()
  destroyOverlayWindow()
  destroyGuestView()
  active = null
  lastOverlay = null
  thumbsStarted = false
}

function applyGuestBounds() {
  if (!guestView) return
  const bounds: Rectangle = { ...lastBounds }
  guestView.setBounds(bounds)
  guestView.setVisible(bounds.width > 1 && bounds.height > 1)
}

function screenBoundsForStage(): Rectangle | null {
  if (!hostWindow || hostWindow.isDestroyed()) return null
  if (lastBounds.width < 2 || lastBounds.height < 2) return null
  const content = hostWindow.getContentBounds()
  return {
    x: content.x + lastBounds.x,
    y: content.y + lastBounds.y,
    width: lastBounds.width,
    height: lastBounds.height,
  }
}

function applyOverlayBounds() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return
  const screen = screenBoundsForStage()
  if (!screen) {
    overlayWindow.hide()
    return
  }
  overlayWindow.setBounds(screen)
  overlayWindow.setIgnoreMouseEvents(!overlayInteractive, { forward: true })
  if (!overlayWindow.isVisible()) overlayWindow.showInactive()
}

async function injectHelper(contents: WebContents) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (contents.isDestroyed()) return
    try {
      await contents.executeJavaScript(HTML_GUEST_HELPER_SOURCE, true)
      const ready = await contents.executeJavaScript('Boolean(window.__presentHtmlGuest)', true)
      if (ready) return
    } catch (err) {
      if (attempt === 19) console.warn('[present] html guest helper inject failed', err)
    }
    await new Promise((r) => setTimeout(r, 50))
  }
}

async function ensureGuestView() {
  if (!hostWindow || hostWindow.isDestroyed() || !active) return
  await ensureHtmlGuestProtocol()
  if (!guestView || guestView.webContents.isDestroyed()) {
    guestView = new WebContentsView({
      webPreferences: guestWebPreferences(),
    })
    guestView.setBackgroundColor('#050403')
    hardenGuestContents(guestView.webContents, active.token, true)
    hostWindow.contentView.addChildView(guestView)
    guestView.webContents.on('did-finish-load', () => {
      if (guestView && !guestView.webContents.isDestroyed()) {
        void injectHelper(guestView.webContents)
      }
    })
  }
  applyGuestBounds()
  const token = active.token
  const url = guestDocumentUrl(token, active.fileName)
  try {
    await guestView.webContents.loadURL(url)
  } catch (err) {
    if (!active || active.token !== token) return
    throw err
  }
}

async function ensureOverlayWindow() {
  if (!hostWindow || hostWindow.isDestroyed() || !active) return
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    applyOverlayBounds()
    return
  }
  overlayWindow = new BrowserWindow({
    parent: hostWindow,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: true,
    show: false,
    webPreferences: {
      preload: path.join(path.dirname(fileURLToPath(import.meta.url)), 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      navigateOnDragDrop: false,
    },
  })
  overlayWindow.setAlwaysOnTop(true, 'pop-up-menu')
  overlayWindow.setIgnoreMouseEvents(true, { forward: true })
  overlayWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  if (loadOverlay) await loadOverlay(overlayWindow)
  applyOverlayBounds()
  if (lastOverlay) {
    overlayWindow.webContents.send('present:html-overlay-state', lastOverlay)
  }
}

export async function openHtmlGuest(filePath: unknown): Promise<HtmlGuestReady> {
  const safePath = await assertReadablePresentationPath(filePath)
  const ext = path.extname(safePath).toLowerCase()
  if (ext !== '.html' && ext !== '.htm') {
    throw new Error('Only HTML (.html / .htm) files can open as an HTML deck.')
  }
  await ensureHtmlGuestProtocol()
  closeHtmlGuest()
  const token = randomBytes(16).toString('hex')
  const fileName = path.basename(safePath)
  active = {
    token,
    filePath: safePath,
    fileName,
    scopeDir: path.dirname(safePath),
  }
  await ensureGuestView()
  await ensureOverlayWindow()
  return {
    filePath: safePath,
    fileName,
    url: guestDocumentUrl(token, fileName),
    slideCount: 1,
    labels: ['Slide 1'],
    index: 0,
  }
}

export function setHtmlGuestLayout(bounds: unknown, overlay: unknown) {
  const nextBounds = sanitizeBounds(bounds)
  if (nextBounds) lastBounds = nextBounds
  if (overlay && typeof overlay === 'object') {
    const raw = overlay as Record<string, unknown>
    lastOverlay = {
      pointerEnabled: Boolean(raw.pointerEnabled),
      cameoEnabled: Boolean(raw.cameoEnabled),
      annotateMode: typeof raw.annotateMode === 'string' ? raw.annotateMode : 'off',
      annotateColor: typeof raw.annotateColor === 'string' ? raw.annotateColor : '#ff3b30',
      annotateWidth: Number.isFinite(Number(raw.annotateWidth)) ? Number(raw.annotateWidth) : 4,
      blankMode: typeof raw.blankMode === 'string' ? raw.blankMode : 'off',
      slideIndex: clampIndex(raw.slideIndex, 500),
      strokes: Array.isArray(raw.strokes) ? raw.strokes.slice(0, 2000) : [],
    }
    overlayInteractive =
      lastOverlay.annotateMode !== 'off' || lastOverlay.blankMode !== 'off'
  }
  applyGuestBounds()
  applyOverlayBounds()
  if (overlayWindow && !overlayWindow.isDestroyed() && lastOverlay) {
    overlayWindow.webContents.send('present:html-overlay-state', lastOverlay)
  }
}

export function syncHtmlGuestWindow() {
  applyGuestBounds()
  applyOverlayBounds()
}

export async function htmlGuestGoTo(index: unknown) {
  if (!guestView || guestView.webContents.isDestroyed()) return
  const i = clampIndex(index, 500)
  try {
    await guestView.webContents.executeJavaScript(
      `window.__presentHtmlGuest && window.__presentHtmlGuest.goTo(${i})`,
      true,
    )
  } catch {
    // guest may still be loading
  }
}

async function captureThumbs() {
  const current = active
  if (!current) return
  const gen = ++thumbGen
  if (thumbWindow && !thumbWindow.isDestroyed()) thumbWindow.destroy()
  thumbWindow = null

  let count = 1
  if (guestView && !guestView.webContents.isDestroyed()) {
    try {
      const snap = (await guestView.webContents.executeJavaScript(
        'window.__presentHtmlGuest && window.__presentHtmlGuest.snapshot()',
        true,
      )) as { slideCount?: number }
      count = clampCount(snap?.slideCount)
    } catch {
      count = 1
    }
  }

  thumbWindow = new BrowserWindow({
    show: false,
    x: -2400,
    y: 0,
    width: 1280,
    height: 720,
    paintWhenInitiallyHidden: true,
    skipTaskbar: true,
    focusable: false,
    webPreferences: guestWebPreferences(),
  })
  hardenGuestContents(thumbWindow.webContents, current.token)
  try {
    thumbWindow.showInactive()
    await thumbWindow.loadURL(guestDocumentUrl(current.token, current.fileName))
    await injectHelper(thumbWindow.webContents)
    for (let i = 0; i < count; i++) {
      if (gen !== thumbGen || !thumbWindow || thumbWindow.isDestroyed()) return
      await thumbWindow.webContents.executeJavaScript(
        `window.__presentHtmlGuest && window.__presentHtmlGuest.goTo(${i})`,
        true,
      )
      await thumbWindow.webContents.executeJavaScript(
        'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))))',
        true,
      )
      await new Promise((r) => setTimeout(r, 160))
      if (gen !== thumbGen || !thumbWindow || thumbWindow.isDestroyed()) return
      const image = await thumbWindow.webContents.capturePage()
      emitToHost?.('present:html-guest-event', {
        type: 'thumb',
        index: i,
        dataUrl: image.toDataURL(),
      })
    }
  } catch (err) {
    console.warn('[present] html thumb capture failed', err)
  } finally {
    if (gen === thumbGen && thumbWindow && !thumbWindow.isDestroyed()) {
      thumbWindow.destroy()
      thumbWindow = null
    }
  }
}