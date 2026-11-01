import { useEffect, useState } from 'react'
import { Filmstrip } from './components/Filmstrip'
import { Stage } from './components/Stage'
import { parsePptx } from './lib/pptx'
import type { Presentation } from './lib/pptx/types'

function fileNameFromPath(filePath: string): string {
  return filePath.split(/[/\\]/).pop() ?? 'deck.pptx'
}

export default function App() {
  const [presentation, setPresentation] = useState<Presentation | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [filmstripCollapsed, setFilmstripCollapsed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function loadPath(filePath: string) {
    setLoading(true)
    setError(null)
    try {
      const buffer = await window.present.readFile(filePath)
      const deck = await parsePptx(buffer, {
        filePath,
        fileName: fileNameFromPath(filePath),
      })
      if (deck.slides.length === 0) {
        setError('No slides found in this file.')
        setPresentation(null)
        return
      }
      setPresentation(deck)
      setCurrentIndex(0)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open presentation.')
      setPresentation(null)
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

  useEffect(() => {
    if (!presentation) return

    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault()
        setCurrentIndex((i) => Math.min(i + 1, (presentation?.slides.length ?? 1) - 1))
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        setCurrentIndex((i) => Math.max(i - 1, 0))
      } else if (e.key === 'Home') {
        setCurrentIndex(0)
      } else if (e.key === 'End' && presentation) {
        setCurrentIndex(presentation.slides.length - 1)
      } else if (e.key === 'f' || e.key === 'F') {
        void window.present.toggleFullscreen()
      } else if (e.key === '\\' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setFilmstripCollapsed((v) => !v)
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [presentation])

  async function onOpen() {
    const path = await window.present.openDialog()
    if (path) await loadPath(path)
  }

  return (
    <div className="app-shell">
      <header className="titlebar">
        <div className="titlebar-brand">
          <span className="brand-mark">Present</span>
          {presentation && <span className="deck-name">{presentation.fileName}</span>}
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
        {presentation ? (
          <>
            <Filmstrip
              presentation={presentation}
              currentIndex={currentIndex}
              collapsed={filmstripCollapsed}
              onSelect={setCurrentIndex}
              onToggle={() => setFilmstripCollapsed((v) => !v)}
            />
            <Stage presentation={presentation} currentIndex={currentIndex} />
          </>
        ) : (
          <main className="empty-state">
            <div className="empty-copy">
              <h1 className="empty-brand">Present</h1>
              <p className="empty-lead">
                Full-window slides. Stay on this screen. Click a preview to jump.
              </p>
              <button type="button" className="primary-btn" onClick={() => void onOpen()} disabled={loading}>
                {loading ? 'Opening…' : 'Open a .pptx'}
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
