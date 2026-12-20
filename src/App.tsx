import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { AnnotateControls } from './components/AnnotateControls'
import { DeckWorkspace } from './components/DeckWorkspace'
import { GoogleSlidesDialog } from './components/GoogleSlidesDialog'
import { RecentMenu } from './components/RecentMenu'
import { SettingsMenu } from './components/SettingsMenu'
import { SidebarLayoutIcon } from './components/SidebarLayoutIcon'
import {
  DEFAULT_ANNOTATE_COLOR,
  DEFAULT_ANNOTATE_WIDTH,
  type AnnotateMode,
} from '@/lib/annotate'
import { isGoogleSlidesUrl } from '@/lib/google-slides'
import { warmPptxEngine } from './lib/pptx-engine'
import { readRecentPaths, rememberRecentPath } from '@/lib/recent'
import {
  analyzeConnectorHeaviness,
  autoPickFromHeaviness,
} from '@/lib/connector-heaviness'
import {
  readStageEnginePreference,
  resolveStageEngine,
  storeStageEnginePreference,
  type ResolvedStageEngine,
  type StageEnginePreference,
} from '@/lib/stage-engine'
import {
  applyResolvedTheme,
  readStoredTheme,
  resolveTheme,
  storeTheme,
  type ThemePreference,
} from '@/lib/theme'
import { blankStageLabel, cycleBlankStage, type BlankStageMode } from '@/lib/blank-stage'
import { formatBridgeError, isKeynoteFileName } from '@/lib/bridge-error'
import { isPdfBytes, isPdfFileName } from '@/lib/pdf-deck'
import { isMarkdownFileName } from '@/lib/markdown-deck'
import { isHtmlFileName } from '@/lib/html-deck'
import { PdfDeckWorkspace } from './components/PdfDeckWorkspace'
import { MarkdownDeckWorkspace } from './components/MarkdownDeckWorkspace'
import { HtmlDeckWorkspace } from './components/HtmlDeckWorkspace'
import presentIcon from '@/assets/present-icon.png'

function fileNameFromPath(filePath: string): string {
  return filePath.split(/[/\\]/).pop() ?? 'deck.pptx'
}

type OpenDeck = {
  filePath: string
  fileName: string
  source: ArrayBuffer
  kind: 'pptx' | 'pdf' | 'markdown' | 'html'
}

export default function App() {
  const [deck, setDeck] = useState<OpenDeck | null>(null)
  const [filmstripCollapsed, setFilmstripCollapsed] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [blankMode, setBlankMode] = useState<BlankStageMode>('off')
  const [pointerEnabled, setPointerEnabled] = useState(false)
  const [cameoEnabled, setCameoEnabled] = useState(false)
  const [annotateMode, setAnnotateMode] = useState<AnnotateMode>('off')
  const [annotateColor, setAnnotateColor] = useState<string>(DEFAULT_ANNOTATE_COLOR)
  const [annotateWidth, setAnnotateWidth] = useState<number>(DEFAULT_ANNOTATE_WIDTH)
  const [canClearAnnotate, setCanClearAnnotate] = useState(false)
  const clearAnnotateRef = useRef<() => void>(() => {})
  const [stageEnginePreference, setStageEnginePreference] = useState<StageEnginePreference>(() =>
    readStageEnginePreference(),
  )
  const [autoPick, setAutoPick] = useState<ResolvedStageEngine | null>(null)
  const [autoReason, setAutoReason] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingLabel, setLoadingLabel] = useState('Opening…')
  const [engineReady, setEngineReady] = useState(false)
  const [slidesDialogOpen, setSlidesDialogOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => readStoredTheme())
  const [recentPaths, setRecentPaths] = useState<string[]>(() => readRecentPaths())
  const [sofficeAvailable, setSofficeAvailable] = useState<boolean | null>(null)
  const [sofficeHint, setSofficeHint] = useState<string | null>(null)
  const [rasterPdf, setRasterPdf] = useState<ArrayBuffer | null>(null)
  const [rasterBusy, setRasterBusy] = useState(false)
  const hasPresentApi = typeof window !== 'undefined' && Boolean(window.present)
  const platform = window.present?.platform
  const isMac = platform === 'darwin'
  // Keynote is a macOS open path only; Windows UX is PPTX/PDF/Markdown/HTML/Link.
  const keynoteOpenSupported = !platform || platform === 'darwin'
  const resolvedStageEngine = resolveStageEngine(stageEnginePreference, autoPick)

  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('platform-darwin', 'platform-win32', 'platform-linux')
    if (platform === 'darwin' || platform === 'win32' || platform === 'linux') {
      root.classList.add(`platform-${platform}`)
    }
  }, [platform])

  useEffect(() => {
    storeStageEnginePreference(stageEnginePreference)
  }, [stageEnginePreference])

  // Prevent display sleep only while fullscreen with a deck open (windowed = no blocker).
  // Synced via fullscreen state from enter/leave-full-screen + titlebar toggle.
  useEffect(() => {
    if (!window.present?.setPresenting) return
    const keepAwake = Boolean(deck) && fullscreen
    void window.present.setPresenting(keepAwake)
    return () => {
      void window.present?.setPresenting?.(false)
    }
  }, [deck, fullscreen])

  useEffect(() => {
    if (!deck || deck.kind === 'pdf' || deck.kind === 'markdown' || deck.kind === 'html') {
      setAutoPick(null)
      setAutoReason(
        deck?.kind === 'pdf'
          ? 'PDF pages (raster)'
          : deck?.kind === 'markdown'
            ? 'Markdown slides'
            : deck?.kind === 'html'
              ? 'HTML guest'
              : null,
      )
      return
    }
    if (stageEnginePreference !== 'auto') {
      setAutoReason(null)
      return
    }

    let cancelled = false
    setAutoPick(null)
    setAutoReason(null)
    void analyzeConnectorHeaviness(deck.source)
      .then((report) => {
        if (cancelled) return
        const pick = autoPickFromHeaviness(report)
        setAutoPick(pick)
        setAutoReason(
          pick === 'hifi'
            ? `Hi‑fi — ${report.reason}`
            : `Extend — ${report.reason}`,
        )
        console.info('[present] stage auto-pick', pick, report.reason)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setAutoPick('extend')
        setAutoReason(
          `Extend — scan failed (${err instanceof Error ? err.message : 'unknown'})`,
        )
      })

    return () => {
      cancelled = true
    }
  }, [deck, stageEnginePreference])

  function setAnnotateTool(next: AnnotateMode) {
    setAnnotateMode((current) => (current === next ? 'off' : next))
  }

  useEffect(() => {
    const apply = () => applyResolvedTheme(resolveTheme(themePreference))
    apply()
    storeTheme(themePreference)

    if (themePreference !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const onChange = () => apply()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [themePreference])

  useEffect(() => {
    if (!hasPresentApi) {
      setError('Present bridge failed to load (preload). Restart the app.')
      return
    }

    let cancelled = false
    void warmPptxEngine()
      .then(() => {
        if (!cancelled) setEngineReady(true)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to initialize PPTX engine.')
        }
      })
    void window.present?.sofficeStatus?.()
      .then((status) => {
        if (cancelled) return
        setSofficeAvailable(status.available)
        setSofficeHint(status.hint)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [hasPresentApi])

  useEffect(() => {
    if (!deck || deck.kind !== 'pptx' || resolvedStageEngine !== 'raster') {
      setRasterPdf(null)
      setRasterBusy(false)
      return
    }
    if (!window.present?.convertPptxToPdf) {
      setError('Raster stage needs the Present bridge (convertPptxToPdf).')
      return
    }

    let cancelled = false
    setRasterBusy(true)
    setRasterPdf(null)
    void (async () => {
      try {
        const pdf = await window.present!.convertPptxToPdf(new Uint8Array(deck.source))
        if (cancelled) return
        const copy = new Uint8Array(pdf.byteLength)
        copy.set(pdf)
        setRasterPdf(copy.buffer)
        setSofficeAvailable(true)
      } catch (err) {
        if (cancelled) return
        setRasterPdf(null)
        setError(err instanceof Error ? err.message : 'LibreOffice raster conversion failed.')
        await window.present?.sofficeStatus?.().then((status) => {
          setSofficeAvailable(status.available)
          setSofficeHint(status.hint)
        })
      } finally {
        if (!cancelled) setRasterBusy(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [deck, resolvedStageEngine])

  async function loadGoogleSlides(url: string) {
    if (!window.present) {
      setError('Present bridge unavailable.')
      return
    }
    setLoadingLabel('Downloading Slides…')
    setLoading(true)
    setError(null)
    setDeck(null)
    try {
      const result = await window.present.fetchGoogleSlides(url)
      const copy = new Uint8Array(result.bytes.byteLength)
      copy.set(result.bytes)
      setDeck({
        filePath: result.sourceUrl,
        fileName: result.fileName,
        source: copy.buffer,
        kind: 'pptx',
      })
      setCanClearAnnotate(false)
      setAnnotateMode('off')
      setBlankMode('off')
      setSlidesDialogOpen(false)
      setRecentPaths(rememberRecentPath(result.sourceUrl))
      console.info(
        '[present] loaded google slides',
        result.sourceUrl,
        `(${result.bytes.byteLength} bytes)`,
      )
    } catch (err) {
      setError(formatBridgeError(err, 'Failed to open Google Slides.'))
    } finally {
      setLoading(false)
      setLoadingLabel('Opening…')
    }
  }

  async function loadPath(filePath: string) {
    if (!window.present) {
      setError('Present bridge unavailable.')
      return
    }
    if (isGoogleSlidesUrl(filePath)) {
      await loadGoogleSlides(filePath)
      return
    }
    const fileName = fileNameFromPath(filePath)
    setLoadingLabel(isKeynoteFileName(fileName) ? 'Converting Keynote…' : 'Opening…')
    setLoading(true)
    setError(null)
    // Drop the previous deck so a long Keynote convert does not leave a stale stage up.
    setDeck(null)
    try {
      if (isHtmlFileName(fileName)) {
        // Keep untrusted HTML out of the Present renderer; the guest loads it.
        setDeck({
          filePath,
          fileName,
          source: new ArrayBuffer(0),
          kind: 'html',
        })
        setCanClearAnnotate(false)
        setAnnotateMode('off')
        setBlankMode('off')
        setRecentPaths(rememberRecentPath(filePath))
        console.info('[present] loaded', filePath, '(html guest)')
        return
      }
      const bytes = await window.present.readFile(filePath)
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      const source = copy.buffer
      const kind: OpenDeck['kind'] = isMarkdownFileName(fileName)
        ? 'markdown'
        : isPdfFileName(fileName) || isPdfBytes(copy)
          ? 'pdf'
          : 'pptx'
      setDeck({
        filePath,
        fileName,
        source,
        kind,
      })
      setCanClearAnnotate(false)
      setAnnotateMode('off')
      setBlankMode('off')
      setRecentPaths(rememberRecentPath(filePath))
      console.info('[present] loaded', filePath, `(${bytes.byteLength} bytes, ${kind})`)
    } catch (err) {
      setError(formatBridgeError(err, 'Failed to open presentation.'))
      setDeck(null)
    } finally {
      setLoading(false)
      setLoadingLabel('Opening…')
    }
  }

  // Keep IPC / menu opens on the latest loadPath (avoids stale closures after HMR).
  const onFileOpened = useEffectEvent((filePath: string) => {
    void loadPath(filePath)
  })
  const onOpenGoogleSlidesMenu = useEffectEvent(() => {
    setSlidesDialogOpen(true)
  })

  useEffect(() => {
    if (!window.present) return

    const offFile = window.present.onFileOpened((filePath) => {
      onFileOpened(filePath)
    })
    const offStrip = window.present.onToggleFilmstrip(() => {
      setFilmstripCollapsed((v) => !v)
    })
    const offSlides = window.present.onOpenGoogleSlides(() => {
      onOpenGoogleSlidesMenu()
    })
    const offFullscreen = window.present.onFullscreenChange((next) => {
      setFullscreen(next)
    })

    void window.present.ready().then((queued) => {
      if (queued) onFileOpened(queued)
    })
    void window.present.isFullscreen().then(setFullscreen).catch(() => undefined)

    return () => {
      offFile()
      offStrip()
      offSlides()
      offFullscreen()
    }
  }, [])

  async function onOpen() {
    if (!window.present) {
      setError('Present bridge unavailable.')
      return
    }
    // Prefer the dialog return value so Open always uses this render's loadPath
    // (and still updates Recent). Main no longer broadcasts for this invoke.
    const filePath = await window.present.openDialog()
    if (filePath) await loadPath(filePath)
  }

  return (
    <div className="app-shell">
      <header className="titlebar">
        <div className="titlebar-leading">
          {deck && (
            <button
              type="button"
              className={`icon-btn filmstrip-toggle ${filmstripCollapsed ? '' : 'is-active'}`}
              onClick={() => setFilmstripCollapsed((v) => !v)}
              title={filmstripCollapsed ? 'Show slide previews (⌘\\)' : 'Hide slide previews (⌘\\)'}
              aria-label={filmstripCollapsed ? 'Show slide previews' : 'Hide slide previews'}
              aria-pressed={!filmstripCollapsed}
            >
              <SidebarLayoutIcon />
            </button>
          )}
          <div className="titlebar-brand">
            <span className="brand-mark">Present</span>
            {deck && <span className="deck-name">{deck.fileName}</span>}
          </div>
        </div>
        <div className="titlebar-actions">
          {deck && (
            <button
              type="button"
              className={`ghost-btn ${pointerEnabled ? 'is-pressed' : ''}`}
              onClick={() => setPointerEnabled((v) => !v)}
              aria-pressed={pointerEnabled}
              title="High-visibility pointer on the stage"
            >
              Pointer
            </button>
          )}
          {deck && (
            <button
              type="button"
              className={`ghost-btn ${annotateMode === 'laser' ? 'is-pressed' : ''}`}
              onClick={(e) => {
                setAnnotateTool('laser')
                // Blur so a following Space advances the deck instead of toggling Laser.
                e.currentTarget.blur()
              }}
              aria-pressed={annotateMode === 'laser'}
              title="Laser pointer on the stage"
            >
              Laser
            </button>
          )}
          {deck && (
            <button
              type="button"
              className={`ghost-btn ${annotateMode === 'draw' ? 'is-pressed' : ''}`}
              onClick={(e) => {
                setAnnotateTool('draw')
                // Blur so Space after enabling Draw does not toggle the tool / feel
                // like the slide jumped when AnnotateControls remount and resize.
                e.currentTarget.blur()
              }}
              aria-pressed={annotateMode === 'draw'}
              title="Freehand draw on the stage"
            >
              Draw
            </button>
          )}
          {deck && annotateMode !== 'off' && (
            <AnnotateControls
              mode={annotateMode}
              color={annotateColor}
              width={annotateWidth}
              canClear={canClearAnnotate}
              onColorChange={setAnnotateColor}
              onWidthChange={setAnnotateWidth}
              onClear={() => clearAnnotateRef.current()}
            />
          )}
          {deck && (
            <button
              type="button"
              className={`ghost-btn ${cameoEnabled ? 'is-pressed' : ''}`}
              onClick={() => setCameoEnabled((v) => !v)}
              aria-pressed={cameoEnabled}
              title="Show your camera as a cameo on the stage"
            >
              Cameo
            </button>
          )}
          {deck && (
            <button
              type="button"
              className={`ghost-btn ${notesOpen ? 'is-pressed' : ''}`}
              onClick={() => setNotesOpen((v) => !v)}
              aria-pressed={notesOpen}
              title="Speaker notes for the current slide (N)"
            >
              Notes
            </button>
          )}
          {deck && (
            <button
              type="button"
              className={`ghost-btn ${blankMode !== 'off' ? 'is-pressed' : ''}`}
              onClick={() => setBlankMode((mode) => cycleBlankStage(mode))}
              aria-pressed={blankMode !== 'off'}
              title="Blank the stage black → white → off (B / W)"
            >
              {blankStageLabel(blankMode)}
            </button>
          )}
          <RecentMenu
            paths={recentPaths}
            disabled={!hasPresentApi || loading}
            onPick={(filePath) => {
              void loadPath(filePath)
            }}
          />
          <button
            type="button"
            className="ghost-btn"
            onClick={() => setSlidesDialogOpen(true)}
            disabled={!hasPresentApi || loading}
            title="Open a Google Slides Share link as PPTX (⌘⇧O)"
            aria-label="Open link"
          >
            Link
          </button>
          <button type="button" className="ghost-btn" onClick={() => void onOpen()} disabled={!hasPresentApi}>
            Open
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              void window.present?.toggleFullscreen()?.then(setFullscreen)
            }}
            title={
              fullscreen
                ? 'Exit fullscreen (F)'
                : 'Fullscreen on this display (F)'
            }
            aria-pressed={fullscreen}
            disabled={!hasPresentApi}
          >
            {fullscreen ? 'Window' : 'Full Screen'}
          </button>
          <SettingsMenu
            theme={themePreference}
            onThemeChange={setThemePreference}
            annotateMode={annotateMode}
            annotateColor={annotateColor}
            annotateWidth={annotateWidth}
            canClearAnnotate={canClearAnnotate}
            onAnnotateColorChange={setAnnotateColor}
            onAnnotateWidthChange={setAnnotateWidth}
            onClearAnnotate={() => clearAnnotateRef.current()}
            stageEnginePreference={stageEnginePreference}
            onStageEnginePreferenceChange={setStageEnginePreference}
            resolvedStageEngine={resolvedStageEngine}
            autoReason={autoReason}
            sofficeAvailable={sofficeAvailable}
            sofficeHint={sofficeHint}
            showAnnotateTools={Boolean(deck)}
            keynoteOpenSupported={keynoteOpenSupported}
          />
        </div>
      </header>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      <GoogleSlidesDialog
        open={slidesDialogOpen}
        busy={loading}
        onClose={() => {
          if (!loading) setSlidesDialogOpen(false)
        }}
        onSubmit={(url) => {
          void loadGoogleSlides(url)
        }}
      />

      <div className={`workspace ${deck && filmstripCollapsed ? 'is-filmstrip-hidden' : ''}`}>
        {deck ? (
          deck.kind === 'html' ? (
            <HtmlDeckWorkspace
              key={`${deck.filePath}-html`}
              filePath={deck.filePath}
              fileName={deck.fileName}
              filmstripCollapsed={filmstripCollapsed}
              pointerEnabled={pointerEnabled}
              cameoEnabled={cameoEnabled}
              annotateMode={annotateMode}
              annotateColor={annotateColor}
              annotateWidth={annotateWidth}
              annotateClearRef={clearAnnotateRef}
              onAnnotateCanClearChange={setCanClearAnnotate}
              notesOpen={notesOpen}
              onToggleNotes={() => setNotesOpen((v) => !v)}
              blankMode={blankMode}
              onBlankModeChange={setBlankMode}
              onToggleFilmstrip={() => setFilmstripCollapsed((v) => !v)}
              onCameoDenied={(message) => {
                setCameoEnabled(false)
                setError(message)
              }}
              onError={(message) => setError(message)}
              onReady={(count) => console.info('[present] html slides', count)}
            />
          ) : deck.kind === 'markdown' ? (
            <MarkdownDeckWorkspace
              key={`${deck.filePath}-md`}
              source={deck.source}
              fileName={deck.fileName}
              filmstripCollapsed={filmstripCollapsed}
              pointerEnabled={pointerEnabled}
              cameoEnabled={cameoEnabled}
              annotateMode={annotateMode}
              annotateColor={annotateColor}
              annotateWidth={annotateWidth}
              annotateClearRef={clearAnnotateRef}
              onAnnotateCanClearChange={setCanClearAnnotate}
              notesOpen={notesOpen}
              onToggleNotes={() => setNotesOpen((v) => !v)}
              blankMode={blankMode}
              onBlankModeChange={setBlankMode}
              onToggleFilmstrip={() => setFilmstripCollapsed((v) => !v)}
              onCameoDenied={(message) => {
                setCameoEnabled(false)
                setError(message)
              }}
              onError={(message) => setError(message)}
              onReady={(count) => console.info('[present] markdown slides', count)}
            />
          ) : deck.kind === 'pdf' || (resolvedStageEngine === 'raster' && rasterPdf) ? (
            <PdfDeckWorkspace
              key={`${deck.filePath}-pdf-${resolvedStageEngine === 'raster' ? 'raster' : 'file'}`}
              source={deck.kind === 'pdf' ? deck.source : rasterPdf!}
              fileName={deck.fileName}
              filmstripCollapsed={filmstripCollapsed}
              pointerEnabled={pointerEnabled}
              cameoEnabled={cameoEnabled}
              annotateMode={annotateMode}
              annotateColor={annotateColor}
              annotateWidth={annotateWidth}
              annotateClearRef={clearAnnotateRef}
              onAnnotateCanClearChange={setCanClearAnnotate}
              notesOpen={notesOpen}
              onToggleNotes={() => setNotesOpen((v) => !v)}
              blankMode={blankMode}
              onBlankModeChange={setBlankMode}
              onToggleFilmstrip={() => setFilmstripCollapsed((v) => !v)}
              onCameoDenied={(message) => {
                setCameoEnabled(false)
                setError(message)
              }}
              onError={(message) => setError(message)}
              onReady={(pages) => console.info('[present] pdf pages', pages)}
            />
          ) : resolvedStageEngine === 'raster' && rasterBusy ? (
            <main className="empty-state">
              <div className="empty-copy">
                <p className="empty-lead">Rasterizing with LibreOffice…</p>
                <p className="empty-hint">First run can take a minute; results are cached.</p>
              </div>
            </main>
          ) : (
            <DeckWorkspace
              key={deck.filePath}
              source={deck.source}
              fileName={deck.fileName}
              filmstripCollapsed={filmstripCollapsed}
              pointerEnabled={pointerEnabled}
              cameoEnabled={cameoEnabled}
              annotateMode={annotateMode}
              annotateColor={annotateColor}
              annotateWidth={annotateWidth}
              annotateClearRef={clearAnnotateRef}
              onAnnotateCanClearChange={setCanClearAnnotate}
              resolvedStageEngine={resolvedStageEngine === 'raster' ? 'extend' : resolvedStageEngine}
              notesOpen={notesOpen}
              onToggleNotes={() => setNotesOpen((v) => !v)}
              blankMode={blankMode}
              onBlankModeChange={setBlankMode}
              onToggleFilmstrip={() => setFilmstripCollapsed((v) => !v)}
              onCameoDenied={(message) => {
                setCameoEnabled(false)
                setError(message)
              }}
              onError={(message) => setError(message)}
              onParsed={(presentation) => {
                console.info('[present] parsed slides', presentation.document.slides.length)
              }}
            />
          )
        ) : (
          <main className="empty-state">
            <div className="empty-copy">
              <img
                className="empty-logo"
                src={presentIcon}
                alt=""
                width={128}
                height={128}
                draggable={false}
              />
              <h1 className="empty-brand">Present</h1>
              <p className="empty-lead">
                Full-window slides. Stay on this screen. Click a preview to jump.
              </p>
              <div className="empty-actions">
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => void onOpen()}
                  disabled={loading || !engineReady || !hasPresentApi}
                >
                  {!hasPresentApi
                    ? 'Bridge unavailable'
                    : loading
                      ? loadingLabel
                      : engineReady
                        ? keynoteOpenSupported
                          ? 'Open .pptx / .pdf / .md / .html / .key'
                          : 'Open .pptx / .pdf / .md / .html'
                        : 'Preparing engine…'}
                </button>
                <button
                  type="button"
                  className="ghost-btn empty-secondary"
                  onClick={() => setSlidesDialogOpen(true)}
                  disabled={loading || !engineReady || !hasPresentApi}
                >
                  Open Link
                </button>
              </div>
              <p className="empty-hint">
                {isMac
                  ? '⌘O open · ⌘⇧O Link · arrows · N notes · B/W blank · F fullscreen'
                  : 'Ctrl+O open · Ctrl+Shift+O Link · arrows · N notes · B/W blank · F fullscreen'}
              </p>
            </div>
            <p className="empty-credit">By Trygve Harvei, 2026 MIT License</p>
            <div className="empty-glow" aria-hidden />
          </main>
        )}
      </div>
    </div>
  )
}
