import { useEffect, useEffectEvent, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { CameoSlot } from './CameoSlot'
import { SpeakerNotesPanel } from './SpeakerNotesPanel'
import { StageAnnotate } from './StageAnnotate'
import { StagePointer } from './StagePointer'
import type { AnnotateMode, AnnotateStroke } from '@/lib/annotate'
import type { BlankStageMode } from '@/lib/blank-stage'
import { FilmstripItemButton } from './FilmstripItemButton'
import { ensureFilmstripItemVisible } from '@/lib/filmstrip-scroll'
import { parseMarkdownDeck, type MarkdownSlide } from '@/lib/markdown-deck'
import { renderMarkdownHtml } from '@/lib/markdown-render'
import { shouldIgnoreStageNavKey } from '@/lib/stage-keys'

type Props = {
  source: ArrayBuffer
  fileName: string
  filmstripCollapsed: boolean
  pointerEnabled: boolean
  cameoEnabled: boolean
  annotateMode: AnnotateMode
  annotateColor: string
  annotateWidth: number
  annotateClearRef: MutableRefObject<() => void>
  onAnnotateCanClearChange: (canClear: boolean) => void
  notesOpen: boolean
  onToggleNotes: () => void
  blankMode: BlankStageMode
  onBlankModeChange: (mode: BlankStageMode) => void
  onToggleFilmstrip: () => void
  onCameoDenied?: (message: string) => void
  onError?: (message: string) => void
  onReady?: (slideCount: number) => void
}

type RenderedSlide = MarkdownSlide & { html: string }

function MarkdownHtml({ html, className }: { html: string; className: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />
}

/**
 * Markdown `---` slides on the existing filmstrip stage.
 * Static sanitized HTML — no Marp/reveal runtime.
 */
export function MarkdownDeckWorkspace({
  source,
  fileName,
  filmstripCollapsed,
  pointerEnabled,
  cameoEnabled,
  annotateMode,
  annotateColor,
  annotateWidth,
  annotateClearRef,
  onAnnotateCanClearChange,
  notesOpen,
  onToggleNotes,
  blankMode,
  onBlankModeChange,
  onToggleFilmstrip,
  onCameoDenied,
  onError,
  onReady,
}: Props) {
  const filmstripItemRefs = useRef(new Map<number, HTMLButtonElement>())
  const indexRef = useRef(0)
  const [slides, setSlides] = useState<RenderedSlide[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [inkBySlide, setInkBySlide] = useState<Record<number, AnnotateStroke[]>>({})
  const pointerActive = pointerEnabled && annotateMode === 'off'
  const annotateStrokes = inkBySlide[currentIndex] ?? []
  const slideCount = slides.length
  indexRef.current = currentIndex

  annotateClearRef.current = () => {
    const slide = indexRef.current
    setInkBySlide((prev) => {
      if (!(slide in prev)) return prev
      const next = { ...prev }
      delete next[slide]
      return next
    })
  }

  useEffect(() => {
    onAnnotateCanClearChange(annotateStrokes.length > 0)
  }, [annotateStrokes.length, onAnnotateCanClearChange])

  useEffect(() => {
    return () => onAnnotateCanClearChange(false)
  }, [onAnnotateCanClearChange])

  const reportReady = useEffectEvent((count: number) => {
    onReady?.(count)
  })
  const reportError = useEffectEvent((message: string) => {
    onError?.(message)
  })

  useEffect(() => {
    try {
      const parsed = parseMarkdownDeck(source)
      const rendered = parsed.map((slide) => ({
        ...slide,
        html: renderMarkdownHtml(slide.markdown),
      }))
      setSlides(rendered)
      setCurrentIndex(0)
      setInkBySlide({})
      reportReady(rendered.length)
    } catch (err) {
      setSlides([])
      reportError(err instanceof Error ? err.message : 'Failed to open Markdown.')
    }
  }, [source])

  useEffect(() => {
    const active = filmstripItemRefs.current.get(currentIndex)
    if (!active || filmstripCollapsed) return
    const reveal = () => ensureFilmstripItemVisible(active)
    reveal()
    const frame = requestAnimationFrame(reveal)
    return () => cancelAnimationFrame(frame)
  }, [currentIndex, filmstripCollapsed, slides.length])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (shouldIgnoreStageNavKey(e)) return
      if (
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === 'PageDown' ||
        e.key === ' '
      ) {
        e.preventDefault()
        setCurrentIndex((i) => Math.min(slideCount - 1, i + 1))
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        setCurrentIndex((i) => Math.max(0, i - 1))
      } else if (e.key === 'Home') {
        e.preventDefault()
        setCurrentIndex(0)
      } else if (e.key === 'End' && slideCount > 0) {
        e.preventDefault()
        setCurrentIndex(slideCount - 1)
      } else if (e.key === 'f' || e.key === 'F') {
        void window.present?.toggleFullscreen()
      } else if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        onToggleNotes()
      } else if ((e.key === 'b' || e.key === 'B') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        onBlankModeChange(blankMode === 'black' ? 'off' : 'black')
      } else if ((e.key === 'w' || e.key === 'W') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        onBlankModeChange(blankMode === 'white' ? 'off' : 'white')
      } else if (e.key === 'Escape' && blankMode !== 'off') {
        e.preventDefault()
        onBlankModeChange('off')
      } else if (e.key === '\\' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        onToggleFilmstrip()
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [slideCount, onToggleFilmstrip, onToggleNotes, blankMode, onBlankModeChange])

  const current = slides[currentIndex]
  const currentNotes = current?.notes ?? ''
  const filmstripSlides = useMemo(() => slides, [slides])

  return (
    <>
      {!filmstripCollapsed && (
        <aside className="filmstrip" aria-label="Markdown slide previews">
          <div className="filmstrip-chrome">
            <span className="filmstrip-count">
              {slideCount > 0 ? `${currentIndex + 1} / ${slideCount}` : '…'}
            </span>
          </div>
          <div className="filmstrip-scroller" role="list">
            {filmstripSlides.map((slide, index) => (
              <FilmstripItemButton
                key={index}
                index={index}
                active={index === currentIndex}
                label={`Go to slide ${index + 1}`}
                onSelect={setCurrentIndex}
                buttonRef={(node) => {
                  if (node) filmstripItemRefs.current.set(index, node)
                  else filmstripItemRefs.current.delete(index)
                }}
              >
                <span className="filmstrip-index">{index + 1}</span>
                <span className="filmstrip-thumb">
                  <span className="filmstrip-thumb-surface markdown-thumb-surface">
                    <MarkdownHtml html={slide.html} className="markdown-thumb-body" />
                  </span>
                </span>
              </FilmstripItemButton>
            ))}
          </div>
        </aside>
      )}
      <div className={`stage-column ${notesOpen ? 'has-notes' : ''}`}>
        <StagePointer
          enabled={pointerActive}
          className="stage"
          aria-label={`${fileName} — slide ${currentIndex + 1}`}
        >
          <div className="stage-frame stage-frame--oss stage-frame--md">
            <div className="stage-stack stage-stack--md">
              <div
                className="markdown-slide-surface"
                data-present-slide=""
                onClick={(e) => {
                  const target = e.target
                  if (target instanceof HTMLElement && target.closest('a')) {
                    e.preventDefault()
                  }
                }}
              >
                {current ? (
                  <MarkdownHtml html={current.html} className="markdown-slide-body" />
                ) : (
                  <div className="stage-loading">Rendering slides…</div>
                )}
              </div>
              <StageAnnotate
                mode={annotateMode}
                color={annotateColor}
                width={annotateWidth}
                slideIndex={currentIndex}
                strokes={annotateStrokes}
                onStrokesChange={(strokes) => {
                  const slide = indexRef.current
                  setInkBySlide((prev) => {
                    if (strokes.length === 0) {
                      if (!(slide in prev)) return prev
                      const next = { ...prev }
                      delete next[slide]
                      return next
                    }
                    return { ...prev, [slide]: strokes }
                  })
                }}
              />
            </div>
            <CameoSlot enabled={cameoEnabled} onDenied={onCameoDenied} />
            {blankMode !== 'off' && (
              <button
                type="button"
                className={`stage-blank is-${blankMode}`}
                onClick={() => onBlankModeChange('off')}
                aria-label={
                  blankMode === 'black'
                    ? 'Blank black stage — click or press B / Esc to show slides'
                    : 'Blank white stage — click or press W / Esc to show slides'
                }
                title="Click or Esc to restore the slide"
              />
            )}
          </div>
        </StagePointer>
        <SpeakerNotesPanel
          open={notesOpen}
          slideIndex={currentIndex}
          slideCount={slideCount}
          notesText={currentNotes}
          onClose={onToggleNotes}
        />
      </div>
    </>
  )
}
