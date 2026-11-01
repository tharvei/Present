import { useEffect, useState } from 'react'
import { DeckWorkspace } from './components/DeckWorkspace'
import { warmPptxEngine } from './lib/pptx-engine'

function fileNameFromPath(filePath: string): string {
  return filePath.split(/[/\\]/).pop() ?? 'deck.pptx'
}

type OpenDeck = {
  filePath: string
  fileName: string
  source: ArrayBuffer
}

export default function App() {
  const [deck, setDeck] = useState<OpenDeck | null>(null)
  const [filmstripCollapsed, setFilmstripCollapsed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [engineReady, setEngineReady] = useState(false)
  const hasPresentApi = typeof window !== 'undefined' && Boolean(window.present)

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
    return () => {
      cancelled = true
    }
  }, [hasPresentApi])

  async function loadPath(filePath: string) {
    if (!window.present) {
      setError('Present bridge unavailable.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const bytes = await window.present.readFile(filePath)
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      const source = copy.buffer
      setDeck({
        filePath,
        fileName: fileNameFromPath(filePath),
        source,
      })
      console.info('[present] loaded', filePath, `(${bytes.byteLength} bytes)`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open presentation.')
      setDeck(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!window.present) return

    const offFile = window.present.onFileOpened((filePath) => {
      void loadPath(filePath)
    })
    const offStrip = window.present.onToggleFilmstrip(() => {
      setFilmstripCollapsed((v) => !v)
    })

    // Register listeners first, then ask main for any queued path (PRESENT_OPEN / early Open).
    void window.present.ready().then((queued) => {
      if (queued) void loadPath(queued)
    })

    return () => {
      offFile()
      offStrip()
    }
  }, [])

  async function onOpen() {
    if (!window.present) {
      setError('Present bridge unavailable.')
      return
    }
    // Dialog emits present:file-opened via main; avoid a double load here.
    await window.present.openDialog()
  }

  return (
    <div className="app-shell">
      <header className="titlebar">
        <div className="titlebar-brand">
          <span className="brand-mark">Present</span>
          {deck && <span className="deck-name">{deck.fileName}</span>}
        </div>
        <div className="titlebar-actions">
          <button type="button" className="ghost-btn" onClick={() => void onOpen()} disabled={!hasPresentApi}>
            Open
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => void window.present?.toggleFullscreen()}
            title="Fullscreen on this display (F)"
            disabled={!hasPresentApi}
          >
            Full screen
          </button>
        </div>
      </header>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      <div className="workspace">
        {deck ? (
          <DeckWorkspace
            key={deck.filePath}
            source={deck.source}
            fileName={deck.fileName}
            filmstripCollapsed={filmstripCollapsed}
            onToggleFilmstrip={() => setFilmstripCollapsed((v) => !v)}
            onError={(message) => setError(message)}
            onParsed={(presentation) => {
              console.info('[present] parsed slides', presentation.document.slides.length)
            }}
          />
        ) : (
          <main className="empty-state">
            <div className="empty-copy">
              <h1 className="empty-brand">Present</h1>
              <p className="empty-lead">
                Full-window slides. Stay on this screen. Click a preview to jump.
              </p>
              <button
                type="button"
                className="primary-btn"
                onClick={() => void onOpen()}
                disabled={loading || !engineReady || !hasPresentApi}
              >
                {!hasPresentApi
                  ? 'Bridge unavailable'
                  : loading
                    ? 'Opening…'
                    : engineReady
                      ? 'Open a .pptx'
                      : 'Preparing engine…'}
              </button>
              <p className="empty-hint">⌘O open · arrows navigate · F fullscreen · ⌘\\ filmstrip</p>
              <p className="empty-hint">Sample: samples/demo.pptx</p>
            </div>
            <div className="empty-glow" aria-hidden />
          </main>
        )}
      </div>
    </div>
  )
}
