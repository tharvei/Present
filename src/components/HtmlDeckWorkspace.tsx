import { useEffect, useEffectEvent, useRef, useState, type MutableRefObject } from 'react'
import { SpeakerNotesPanel } from './SpeakerNotesPanel'
import { StagePointer } from './StagePointer'
import type { AnnotateMode, AnnotateStroke } from '@/lib/annotate'
import type { BlankStageMode } from '@/lib/blank-stage'
import { FilmstripItemButton } from './FilmstripItemButton'
import { ensureFilmstripItemVisible } from '@/lib/filmstrip-scroll'
import { shouldIgnoreStageNavKey } from '@/lib/stage-keys'

type Props = {
  filePath: string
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

type Thumb = { index: number; url: string | null; status: 'loading' | 'ready' | 'error' }

type GuestEvent =
  | { type: 'ready'; slideCount: number; labels: string[]; index: number }
  | { type: 'index'; index: number; slideCount: number }
  | { type: 'thumb'; index: number; dataUrl: string }
  | {
      type: 'key'
      key: string
      meta: boolean
      ctrl: boolean
      alt: boolean
      shift: boolean
      editable: boolean
    }

type OverlayEvent =
  | { type: 'strokes'; strokes: AnnotateStroke[] }
  | { type: 'blank-off' }
  | { type: 'cameo-denied'; message: string }
  | {
      type: 'key'
      key: string
      meta: boolean
      ctrl: boolean
      alt: boolean
      shift: boolean
    }

/**
 * HTML decks render in a main-owned guest view. Present chrome stays here;
 * overlay tools are painted in a transparent overlay above the guest.
 */
export function HtmlDeckWorkspace({
  filePath,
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
  const slotRef = useRef<HTMLDivElement>(null)
  const indexRef = useRef(0)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [slideCount, setSlideCount] = useState(0)
  const [labels, setLabels] = useState<string[]>([])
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

  const reportReady = useEffectEvent((count: number) => {
    onReady?.(count)
  })
  const reportError = useEffectEvent((message: string) => {
    onError?.(message)
  })
  const reportCameoDenied = useEffectEvent((message: string) => {
    onCameoDenied?.(message)
  })
  const clearBlank = useEffectEvent(() => {
    onBlankModeChange('off')
  })

  const goTo = useEffectEvent((index: number) => {
    const max = Math.max(slideCount, thumbs.length, 1) - 1
    const next = Math.max(0, Math.min(max, index))
    setCurrentIndex(next)
    void window.present?.htmlGuestGoTo?.(next)
  })

  const publishLayout = useEffectEvent(() => {
    const slot = slotRef.current
    if (!slot || !window.present?.htmlGuestLayout) return
    const rect = slot.getBoundingClientRect()
    void window.present.htmlGuestLayout(
      { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      {
        pointerEnabled: pointerActive,
        cameoEnabled,
        annotateMode,
        annotateColor,
        annotateWidth,
        blankMode,
        slideIndex: indexRef.current,
        strokes: inkBySlide[indexRef.current] ?? [],
      },
    )
  })

  useEffect(() => {
    const api = window.present
    if (!api?.onHtmlGuestEvent || !api.htmlGuestOpen) {
      reportError('HTML guest bridge unavailable.')
      return
    }
    const off = api.onHtmlGuestEvent((event) => {
      const payload = event as GuestEvent
      if (payload.type === 'ready') {
        setSlideCount(payload.slideCount)
        setLabels(payload.labels)
        setCurrentIndex(payload.index)
        setThumbs(
          Array.from({ length: payload.slideCount }, (_, index) => ({
            index,
            url: null,
            status: 'loading' as const,
          })),
        )
        reportReady(payload.slideCount)
        return
      }
      if (payload.type === 'index') {
        setSlideCount(payload.slideCount)
        setCurrentIndex(payload.index)
        return
      }
      if (payload.type === 'thumb') {
        setThumbs((prev) => {
          const base =
            prev.length > payload.index
              ? prev
              : Array.from({ length: payload.index + 1 }, (_, index) => ({
                  index,
                  url: null,
                  status: 'loading' as const,
                }))
          return base.map((thumb) =>
            thumb.index === payload.index
              ? { ...thumb, url: payload.dataUrl, status: 'ready' as const }
              : thumb,
          )
        })
      }
    })
    const offOverlay = api.onHtmlOverlayEvent?.((event) => {
      const payload = event as OverlayEvent
      if (payload.type === 'strokes') {
        const slide = indexRef.current
        setInkBySlide((prev) => {
          if (payload.strokes.length === 0) {
            if (!(slide in prev)) return prev
            const next = { ...prev }
            delete next[slide]
            return next
          }
          return { ...prev, [slide]: payload.strokes }
        })
        return
      }
      if (payload.type === 'blank-off') {
        clearBlank()
        return
      }
      if (payload.type === 'cameo-denied') reportCameoDenied(payload.message)
      if (payload.type === 'key') {
        handleNavKey({
          key: payload.key,
          metaKey: payload.meta,
          ctrlKey: payload.ctrl,
          altKey: payload.alt,
          shiftKey: payload.shift,
          target: document.body,
          preventDefault() {},
        } as unknown as KeyboardEvent)
      }
    })

    let cancelled = false
    void api
      .htmlGuestOpen(filePath)
      .then((opened) => {
        if (cancelled) return
        if (opened.slideCount > 1) setSlideCount(opened.slideCount)
        setLabels(opened.labels)
        setCurrentIndex(opened.index)
        publishLayout()
      })
      .catch((err: unknown) => {
        if (!cancelled) reportError(err instanceof Error ? err.message : 'Failed to open HTML.')
      })

    return () => {
      cancelled = true
      off()
      offOverlay?.()
      void api.htmlGuestClose?.()
    }
  }, [filePath])

  useEffect(() => {
    publishLayout()
  }, [
    pointerActive,
    cameoEnabled,
    annotateMode,
    annotateColor,
    annotateWidth,
    blankMode,
    currentIndex,
    inkBySlide,
    notesOpen,
    filmstripCollapsed,
  ])

  useEffect(() => {
    const slot = slotRef.current
    if (!slot) return
    const ro = new ResizeObserver(() => publishLayout())
    ro.observe(slot)
    window.addEventListener('resize', publishLayout)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', publishLayout)
    }
  }, [])

  useEffect(() => {
    const active = filmstripItemRefs.current.get(currentIndex)
    if (!active || filmstripCollapsed) return
    const reveal = () => ensureFilmstripItemVisible(active)
    reveal()
    const frame = requestAnimationFrame(reveal)
    return () => cancelAnimationFrame(frame)
  }, [currentIndex, filmstripCollapsed, thumbs.length])

  const handleNavKey = useEffectEvent((e: KeyboardEvent) => {
    if (shouldIgnoreStageNavKey(e)) return
    if (
      e.key === 'ArrowRight' ||
      e.key === 'ArrowDown' ||
      e.key === 'PageDown' ||
      e.key === ' '
    ) {
      e.preventDefault()
      goTo(indexRef.current + 1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault()
      goTo(indexRef.current - 1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      goTo(0)
    } else if (e.key === 'End' && slideCount > 0) {
      e.preventDefault()
      goTo(slideCount - 1)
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
  })

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      handleNavKey(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const api = window.present
    if (!api?.onHtmlGuestEvent) return
    return api.onHtmlGuestEvent((event) => {
      const payload = event as GuestEvent
      if (payload.type !== 'key') return
      if (payload.editable && payload.key !== 'ArrowUp' && payload.key !== 'ArrowDown') return
      handleNavKey({
        key: payload.key,
        metaKey: payload.meta,
        ctrlKey: payload.ctrl,
        altKey: payload.alt,
        shiftKey: payload.shift,
        target: document.body,
        preventDefault() {},
      } as unknown as KeyboardEvent)
    })
  }, [])

  return (
    <>
      {!filmstripCollapsed && (
        <aside className="filmstrip" aria-label="HTML slide previews">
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
                label={labels[thumb.index] || `Go to slide ${thumb.index + 1}`}
                onSelect={(index) => goTo(index)}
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
          enabled={false}
          className="stage"
          aria-label={`${fileName} — slide ${currentIndex + 1}`}
        >
          <div className="stage-frame stage-frame--html">
            <div className="stage-stack stage-stack--html" ref={slotRef}>
              <div className="html-stage-placeholder">Opening HTML…</div>
            </div>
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
