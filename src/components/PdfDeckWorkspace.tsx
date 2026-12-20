import { useEffect, useEffectEvent, useRef, useState, type MutableRefObject } from 'react'
import '@/lib/pdfjs-runtime-polyfills'
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
} from 'pdfjs-dist'
import pdfWorkerUrl from '@/pdf.worker?worker&url'
import { CameoSlot } from './CameoSlot'
import { SpeakerNotesPanel } from './SpeakerNotesPanel'
import { StageAnnotate } from './StageAnnotate'
import { StagePointer } from './StagePointer'
import type { AnnotateMode, AnnotateStroke } from '@/lib/annotate'
import type { BlankStageMode } from '@/lib/blank-stage'
import { FilmstripItemButton } from './FilmstripItemButton'
import { ensureFilmstripItemVisible } from '@/lib/filmstrip-scroll'
import { createPdfjsDocumentParams } from '@/lib/pdfjs-document'
import { shouldIgnoreStageNavKey } from '@/lib/stage-keys'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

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
  onReady?: (pageCount: number) => void
}

type Thumb = { index: number; url: string | null; status: 'loading' | 'ready' | 'error' }

/**
 * PDF pages as slides — contain-fit canvas stage + filmstrip thumbs.
 * Speaker notes stay empty (PDFs rarely embed Present-compatible notes).
 */
export function PdfDeckWorkspace({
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
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const filmstripItemRefs = useRef(new Map<number, HTMLButtonElement>())
  /** Monotonic paint generation — drop stale async pdf.js renders. */
  const paintGenRef = useRef(0)
  const indexRef = useRef(0)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [slideCount, setSlideCount] = useState(0)
  const [thumbs, setThumbs] = useState<Thumb[]>([])
  const [inkBySlide, setInkBySlide] = useState<Record<number, AnnotateStroke[]>>({})
  const pointerActive = pointerEnabled && annotateMode === 'off'
  const annotateStrokes = inkBySlide[currentIndex] ?? []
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

  // Stable callbacks — App passes inline lambdas; putting them in effect deps
  // reloaded the PDF and reset currentIndex to 0 whenever Draw/Laser toggled.
  const reportReady = useEffectEvent((pages: number) => {
    onReady?.(pages)
  })
  const reportError = useEffectEvent((message: string) => {
    onError?.(message)
  })

  useEffect(() => {
    let cancelled = false
    let task: PDFDocumentLoadingTask | null = null
    void (async () => {
      try {
        task = getDocument(createPdfjsDocumentParams(source.slice(0)))
        const loaded = await task.promise
        if (cancelled) {
          await task.destroy()
          return
        }
        setDoc(loaded)
        setSlideCount(loaded.numPages)
        setCurrentIndex(0)
        setInkBySlide({})
        setThumbs(
          Array.from({ length: loaded.numPages }, (_, index) => ({
            index,
            url: null,
            status: 'loading' as const,
          })),
        )
        reportReady(loaded.numPages)
      } catch (err) {
        // Strict Mode / source changes destroy the in-flight loading task.
        if (cancelled) return
        const message = err instanceof Error ? err.message : 'Failed to open PDF.'
        if (/aborted/i.test(message)) return
        reportError(message)
      }
    })()
    return () => {
      cancelled = true
      // pdf.js 6 removed PDFDocumentProxy.destroy(); tear down via the loading task.
      void task?.destroy()
    }
  }, [source])

  const paintPage = useEffectEvent(async (pageIndex: number) => {
    const pdf = doc
    const canvas = canvasRef.current
    const frame = stageRef.current
    if (!pdf || !canvas || !frame) return

    // Bump generation first so overlapping paints (nav + Draw toolbar resize)
    // never clear the visible canvas and then lose the race → black / wrong page.
    const gen = ++paintGenRef.current
    try {
      const page = await pdf.getPage(pageIndex + 1)
      if (gen !== paintGenRef.current) return

      const base = page.getViewport({ scale: 1 })
      const stageW = Math.max(1, frame.clientWidth)
      const stageH = Math.max(1, frame.clientHeight)
      const scale = Math.min(stageW / base.width, stageH / base.height)
      const viewport = page.getViewport({ scale: Math.max(0.1, scale) })
      const outputScale = Math.min(2, window.devicePixelRatio || 1)
      const cssW = viewport.width
      const cssH = viewport.height
      const bufW = Math.floor(cssW * outputScale)
      const bufH = Math.floor(cssH * outputScale)

      // Rasterize off-screen, then blit — resizing the live canvas clears it to
      // transparent and the stage matte reads as an intermittent black page.
      const offscreen = document.createElement('canvas')
      offscreen.width = bufW
      offscreen.height = bufH
      const offCtx = offscreen.getContext('2d')
      if (!offCtx) return
      offCtx.setTransform(outputScale, 0, 0, outputScale, 0, 0)
      await page.render({ canvasContext: offCtx, viewport, canvas: offscreen }).promise
      if (gen !== paintGenRef.current) return
      // Index may have moved while we rendered; never paste a stale page.
      if (pageIndex !== indexRef.current) return

      canvas.width = bufW
      canvas.height = bufH
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) return
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, bufW, bufH)
      ctx.drawImage(offscreen, 0, 0)
    } catch (err) {
      if (gen !== paintGenRef.current) return
      throw err
    }
  })

  useEffect(() => {
    if (!doc) return
    void paintPage(currentIndex).catch((err) => {
      reportError(err instanceof Error ? err.message : 'Failed to render PDF page.')
    })
  }, [doc, currentIndex])

  useEffect(() => {
    const node = stageRef.current
    if (!node || !doc) return
    // Stable observer — do not rebuild on every slide (reconnect races paints).
    const observer = new ResizeObserver(() => {
      void paintPage(indexRef.current).catch(() => undefined)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [doc])

  // Lazy filmstrip thumbs
  useEffect(() => {
    if (!doc || filmstripCollapsed) return
    let cancelled = false
    void (async () => {
      for (let i = 0; i < doc.numPages; i++) {
        if (cancelled) return
        try {
          const page = await doc.getPage(i + 1)
          const viewport = page.getViewport({ scale: 0.2 })
          const canvas = document.createElement('canvas')
          canvas.width = Math.floor(viewport.width)
          canvas.height = Math.floor(viewport.height)
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          await page.render({ canvasContext: ctx, viewport, canvas }).promise
          const url = canvas.toDataURL('image/jpeg', 0.72)
          if (cancelled) return
          setThumbs((prev) =>
            prev.map((t) => (t.index === i ? { ...t, url, status: 'ready' } : t)),
          )
        } catch {
          if (cancelled) return
          setThumbs((prev) =>
            prev.map((t) => (t.index === i ? { ...t, status: 'error' } : t)),
          )
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [doc, filmstripCollapsed])

  useEffect(() => {
    const active = filmstripItemRefs.current.get(currentIndex)
    if (!active || filmstripCollapsed) return
    const reveal = () => ensureFilmstripItemVisible(active)
    reveal()
    const frame = requestAnimationFrame(reveal)
    return () => cancelAnimationFrame(frame)
  }, [currentIndex, filmstripCollapsed, thumbs.length])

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

  return (
    <>
      {!filmstripCollapsed && (
        <aside className="filmstrip" aria-label="PDF page previews">
          <div className="filmstrip-chrome">
            <span className="filmstrip-count">
              {slideCount > 0 ? `${currentIndex + 1} / ${slideCount}` : '…'}
            </span>
          </div>
          <div className="filmstrip-scroller" role="list">
            {thumbs.map((thumb) => (
              <FilmstripItemButton
                key={thumb.index}
                index={thumb.index}
                active={thumb.index === currentIndex}
                label={`Go to page ${thumb.index + 1}`}
                onSelect={setCurrentIndex}
                buttonRef={(node) => {
                  if (node) filmstripItemRefs.current.set(thumb.index, node)
                  else filmstripItemRefs.current.delete(thumb.index)
                }}
              >
                <span className="filmstrip-index">{thumb.index + 1}</span>
                <span className="filmstrip-thumb">
                  {thumb.url ? (
                    <img
                      className="filmstrip-thumb-surface"
                      src={thumb.url}
                      alt=""
                      draggable={false}
                    />
                  ) : (
                    <span
                      className={`filmstrip-thumb-status ${thumb.status === 'error' ? 'is-error' : ''}`}
                    >
                      {thumb.status === 'error' ? '!' : '…'}
                    </span>
                  )}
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
          aria-label={`${fileName} — page ${currentIndex + 1}`}
        >
          <div className="stage-frame stage-frame--oss stage-frame--pdf" ref={stageRef}>
            <div className="stage-stack stage-stack--pdf">
              <div className="pdf-stage-surface">
                <canvas ref={canvasRef} className="pdf-stage-canvas" />
              </div>
              <StageAnnotate
                mode={annotateMode}
                color={annotateColor}
                width={annotateWidth}
                slideIndex={currentIndex}
                strokes={annotateStrokes}
                onStrokesChange={(strokes) => {
                  // Pin ink to the slide index at commit time (ref), not a
                  // stale render closure — Draw enable/resize must not migrate strokes.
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
                    ? 'Blank black stage — click or press B / Esc to show pages'
                    : 'Blank white stage — click or press W / Esc to show pages'
                }
                title="Click or Esc to restore the page"
              />
            )}
          </div>
        </StagePointer>
        <SpeakerNotesPanel
          open={notesOpen}
          slideIndex={currentIndex}
          slideCount={slideCount}
          notesText=""
          onClose={onToggleNotes}
        />
      </div>
    </>
  )
}
