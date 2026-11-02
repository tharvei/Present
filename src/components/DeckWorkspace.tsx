import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import {
  ReactPptxViewer,
  usePptxViewer,
  usePptxViewerThumbnails,
  type ParsedPresentation,
} from '@extend-ai/react-pptx'
import '@extend-ai/react-pptx/styles.css'
import { CameoSlot } from './CameoSlot'
import { Filmstrip } from './Filmstrip'
import { HiFiStage } from './HiFiStage'
import { SpeakerNotesPanel } from './SpeakerNotesPanel'
import { StageAnnotate } from './StageAnnotate'
import { shouldIgnoreStageNavKey } from '@/lib/stage-keys'
import { StagePointer } from './StagePointer'
import type { AnnotateMode, AnnotateStroke } from '@/lib/annotate'
import type { BlankStageMode } from '@/lib/blank-stage'
import {
  computeFilmstripWindow,
  type FilmstripRenderWindow,
} from '@/lib/filmstrip-window'
import { MAX_PRESENTATION_BYTES } from '@/lib/presentation-limits'
import type { ResolvedStageEngine } from '@/lib/stage-engine'

type Props = {
  source: ArrayBuffer
  fileName: string
  filmstripCollapsed: boolean
  pointerEnabled: boolean
  cameoEnabled: boolean
  annotateMode: AnnotateMode
  annotateColor: string
  annotateWidth: number
  /** Cleared by titlebar/Settings Clear — removes draw ink on the current slide only. */
  annotateClearRef: MutableRefObject<() => void>
  onAnnotateCanClearChange: (canClear: boolean) => void
  /** Concrete engine after Auto resolution — sticky for this deck. */
  resolvedStageEngine: ResolvedStageEngine
  notesOpen: boolean
  onToggleNotes: () => void
  blankMode: BlankStageMode
  onBlankModeChange: (mode: BlankStageMode) => void
  onToggleFilmstrip: () => void
  onCameoDenied?: (message: string) => void
  onParsed?: (presentation: ParsedPresentation) => void
  onError?: (message: string) => void
}

export function DeckWorkspace({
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
  resolvedStageEngine,
  notesOpen,
  onToggleNotes,
  blankMode,
  onBlankModeChange,
  onToggleFilmstrip,
  onCameoDenied,
  onParsed,
  onError,
}: Props) {
  const viewer = usePptxViewer()
  const stageRef = useRef<HTMLDivElement>(null)
  const filmstripWindowRef = useRef<FilmstripRenderWindow | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [slideCount, setSlideCount] = useState(0)
  /** Speaker notes text keyed by slide index (from Extend parse). */
  const [notesBySlide, setNotesBySlide] = useState<string[]>([])
  /** Draw ink keyed by slide index; laser stays ephemeral in StageAnnotate. */
  const [inkBySlide, setInkBySlide] = useState<Record<number, AnnotateStroke[]>>({})
  const useHiFi = resolvedStageEngine === 'hifi'
  // Pointer glow cursor stays available unless draw/laser are capturing the stage.
  const pointerActive = pointerEnabled && annotateMode === 'off'
  const annotateStrokes = inkBySlide[currentIndex] ?? []

  annotateClearRef.current = () => {
    setInkBySlide((prev) => {
      if (!(currentIndex in prev)) return prev
      const next = { ...prev }
      delete next[currentIndex]
      return next
    })
  }

  useEffect(() => {
    onAnnotateCanClearChange(annotateStrokes.length > 0)
  }, [annotateStrokes.length, onAnnotateCanClearChange])

  useEffect(() => {
    return () => onAnnotateCanClearChange(false)
  }, [onAnnotateCanClearChange])

  // Sticky window — avoid new array identities on every ArrowDown (thumb grey flash).
  useEffect(() => {
    filmstripWindowRef.current = null
  }, [slideCount])

  const visibleWindow = computeFilmstripWindow(
    currentIndex,
    slideCount,
    filmstripWindowRef.current,
  )
  filmstripWindowRef.current = visibleWindow

  const { thumbnails } = usePptxViewerThumbnails(viewer.controller, {
    resolution: { maxWidth: 180, maxHeight: 120 },
    renderWindow: visibleWindow,
    disabled: filmstripCollapsed,
  })

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (shouldIgnoreStageNavKey(e)) return

      // Always advance React state. Do NOT call controller.next()/previous() —
      // those read a stale latestSlideRef under rapid key repeat and drop steps,
      // so the filmstrip "current" selection lags or skips. Controlled
      // slideIndex={currentIndex} drives the Extend/Hi‑fi stage instead.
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

  useEffect(() => {
    const node = stageRef.current
    if (!node || useHiFi) return

    let frame = 0
    let second = 0
    const refit = () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(second)
      frame = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => {
          void viewer.controller?.setZoom('fit-page')
        })
      })
    }

    const observer = new ResizeObserver(refit)
    observer.observe(node)
    refit()
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(second)
      observer.disconnect()
    }
  }, [viewer.controller, filmstripCollapsed, slideCount, useHiFi])

  useEffect(() => {
    if (useHiFi) return
    const id = window.setTimeout(() => {
      void viewer.controller?.setZoom('fit-page')
    }, 0)
    return () => window.clearTimeout(id)
  }, [filmstripCollapsed, viewer.controller, useHiFi])

  const currentNotes = notesBySlide[currentIndex] ?? ''

  return (
    <>
      {!filmstripCollapsed && (
        <Filmstrip
          thumbnails={thumbnails}
          currentIndex={currentIndex}
          onSelect={(index) => setCurrentIndex(index)}
        />
      )}
      <div className={`stage-column ${notesOpen ? 'has-notes' : ''}`}>
        <StagePointer
          enabled={pointerActive}
          className="stage"
          aria-label={`${fileName} — slide ${currentIndex + 1}`}
        >
          <div className="stage-frame stage-frame--oss" ref={stageRef}>
            <div className={`stage-engine ${useHiFi ? 'is-hidden' : ''}`} aria-hidden={useHiFi}>
              <ReactPptxViewer
                ref={viewer.ref}
                source={source}
                mode="slide"
                slideIndex={currentIndex}
                zoom="fit-page"
                height="100%"
                showToolbar={false}
                showThumbnails={false}
                showNotes={false}
                showSlideLabels={false}
                // Extend defaults to 100 MiB; align with Present's 512 MiB open cap.
                parseOptions={{ maxInputBytes: MAX_PRESENTATION_BYTES }}
                className="pptx-stage-viewer"
                viewportClassName="pptx-stage-viewport"
                onReady={() => {
                  void viewer.controller?.setZoom('fit-page')
                }}
                onLoad={(presentation) => {
                  const slides = presentation.document.slides
                  setSlideCount(slides.length)
                  setNotesBySlide(
                    slides.map((slide) =>
                      (slide.notes ?? [])
                        .map((note) => note.text.trim())
                        .filter(Boolean)
                        .join('\n\n'),
                    ),
                  )
                  onParsed?.(presentation)
                  void viewer.controller?.setZoom('fit-page')
                }}
                onSlideChange={(index) => {
                  // Viewer-originated changes only; ignore echoes of our controlled index.
                  setCurrentIndex((current) => (current === index ? current : index))
                }}
                onError={(err) => onError?.(err.message)}
                renderLoading={() => <div className="stage-loading">Rendering slides…</div>}
              />
            </div>
            {useHiFi && (
              <HiFiStage
                source={source}
                slideIndex={currentIndex}
                onSlideCount={(count) => setSlideCount(count)}
                onError={onError}
              />
            )}
            <StageAnnotate
              mode={annotateMode}
              color={annotateColor}
              width={annotateWidth}
              slideIndex={currentIndex}
              strokes={annotateStrokes}
              onStrokesChange={(strokes) => {
                setInkBySlide((prev) => {
                  if (strokes.length === 0) {
                    if (!(currentIndex in prev)) return prev
                    const next = { ...prev }
                    delete next[currentIndex]
                    return next
                  }
                  return { ...prev, [currentIndex]: strokes }
                })
              }}
            />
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
