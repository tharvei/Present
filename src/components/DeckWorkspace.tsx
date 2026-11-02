import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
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
import { StagePointer } from './StagePointer'
import type { AnnotateMode, AnnotateStroke } from '@/lib/annotate'
import type { BlankStageMode } from '@/lib/blank-stage'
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

  const visibleWindow = useMemo(() => {
    const start = Math.max(0, currentIndex - 4)
    const end = Math.min(Math.max(slideCount - 1, 0), currentIndex + 8)
    const visible: number[] = []
    for (let i = start; i <= end; i++) visible.push(i)
    const prefetch: number[] = []
    for (let i = end + 1; i <= Math.min(slideCount - 1, end + 4); i++) prefetch.push(i)
    for (let i = Math.max(0, start - 2); i < start; i++) prefetch.push(i)
    return { visibleSlideIndexes: visible, prefetchSlideIndexes: prefetch }
  }, [currentIndex, slideCount])

  const { thumbnails } = usePptxViewerThumbnails(viewer.controller, {
    resolution: { maxWidth: 180, maxHeight: 120 },
    renderWindow: visibleWindow,
    disabled: filmstripCollapsed,
  })

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false
      if (target.isContentEditable) return true
      const tag = target.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
    }

    function onKey(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return

      if (
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === 'PageDown' ||
        e.key === ' '
      ) {
        e.preventDefault()
        if (useHiFi) {
          setCurrentIndex((i) => Math.min(slideCount - 1, i + 1))
        } else {
          void viewer.controller?.next()
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        if (useHiFi) {
          setCurrentIndex((i) => Math.max(0, i - 1))
        } else {
          void viewer.controller?.previous()
        }
      } else if (e.key === 'Home') {
        e.preventDefault()
        if (useHiFi) setCurrentIndex(0)
        else void viewer.controller?.goToSlide(0)
      } else if (e.key === 'End' && slideCount > 0) {
        e.preventDefault()
        if (useHiFi) setCurrentIndex(slideCount - 1)
        else void viewer.controller?.goToSlide(slideCount - 1)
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
  }, [
    viewer.controller,
    slideCount,
    onToggleFilmstrip,
    onToggleNotes,
    blankMode,
    onBlankModeChange,
    useHiFi,
  ])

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
          onSelect={(index) => {
            setCurrentIndex(index)
            if (!useHiFi) void viewer.controller?.goToSlide(index)
          }}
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
                onSlideChange={(index) => setCurrentIndex(index)}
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
