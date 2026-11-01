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

  useEffect(() => {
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
  }, [])

  async function loadPath(filePath: string) {
    setLoading(true)
    setError(null)
    try {
      const buffer = await window.present.readFile(filePath)
      // Detach a copy so Electron's transferable buffer cannot be neutered later.
      const source = buffer.slice(0)
      setDeck({
        filePath,
        fileName: fileNameFromPath(filePath),
        source,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open presentation.')
      setDeck(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const offFile = window.present.onFileOpened((filePath) => {
      void loadPath(filePath)
    })
    const offStrip = window.present.onToggleFilmstrip(() => {
      setFilmstripCollapsed((v) => !v)
    })
    return () => {
      offFile()
      offStrip()
    }
  }, [])

  async function onOpen() {
    const path = await window.present.openDialog()
    if (path) await loadPath(path)
  }

  return (
    <div className="app-shell">
      <header className="titlebar">
        <div className="titlebar-brand">
          <span className="brand-mark">Present</span>
          {deck && <span className="deck-name">{deck.fileName}</span>}
        </div>
        <div className="titlebar-actions">
          <button type="button" className="ghost-btn" onClick={() => void onOpen()}>
            Open
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => void window.present.toggleFullscreen()}
            title="Fullscreen on this display (F)"
          >
            Full screen
          </button>
        </div>
      </header>

      <div className="workspace">
        {deck ? (
          <DeckWorkspace
            key={deck.filePath}
            source={deck.source}
            fileName={deck.fileName}
            filmstripCollapsed={filmstripCollapsed}
            onToggleFilmstrip={() => setFilmstripCollapsed((v) => !v)}
            onError={(message) => setError(message)}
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
                disabled={loading || !engineReady}
              >
                {loading ? 'Opening…' : engineReady ? 'Open a .pptx' : 'Preparing engine…'}
              </button>
              {error && <p className="error-text">{error}</p>}
              <p className="empty-hint">⌘O open · arrows navigate · F fullscreen · ⌘\\ filmstrip</p>
            </div>
            <div className="empty-glow" aria-hidden />
          </main>
        )}
      </div>
    </div>
  )
}
