import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ReactPptxViewer,
  usePptxViewer,
  usePptxViewerThumbnails,
  type ParsedPresentation,
} from '@extend-ai/react-pptx'
import '@extend-ai/react-pptx/styles.css'
import { CameoSlot } from './CameoSlot'
import { Filmstrip } from './Filmstrip'
import { StagePointer } from './StagePointer'

type Props = {
  source: ArrayBuffer
  fileName: string
  filmstripCollapsed: boolean
  pointerEnabled: boolean
  cameoEnabled: boolean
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
  onToggleFilmstrip,
  onCameoDenied,
  onParsed,
  onError,
}: Props) {
  const viewer = usePptxViewer()
  const stageRef = useRef<HTMLDivElement>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [slideCount, setSlideCount] = useState(0)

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
        void viewer.controller?.next()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        void viewer.controller?.previous()
      } else if (e.key === 'Home') {
        e.preventDefault()
        void viewer.controller?.goToSlide(0)
      } else if (e.key === 'End' && slideCount > 0) {
        e.preventDefault()
        void viewer.controller?.goToSlide(slideCount - 1)
      } else if (e.key === 'f' || e.key === 'F') {
        void window.present?.toggleFullscreen()
      } else if (e.key === '\\' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        onToggleFilmstrip()
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewer.controller, slideCount, onToggleFilmstrip])

  // Keep contain-fit when the stage size changes (window resize, filmstrip toggle).
  useEffect(() => {
    const node = stageRef.current
    if (!node) return

    let frame = 0
    let second = 0
    const refit = () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(second)
      // Double rAF so layout settles after the filmstrip mounts/unmounts.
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
  }, [viewer.controller, filmstripCollapsed, slideCount])

  // Explicit refit when the sidebar toggles (in case ResizeObserver batches oddly).
  useEffect(() => {
    const id = window.setTimeout(() => {
      void viewer.controller?.setZoom('fit-page')
    }, 0)
    return () => window.clearTimeout(id)
  }, [filmstripCollapsed, viewer.controller])

  return (
    <>
      {!filmstripCollapsed && (
        <Filmstrip
          thumbnails={thumbnails}
          currentIndex={currentIndex}
          onSelect={(index) => {
            setCurrentIndex(index)
            void viewer.controller?.goToSlide(index)
          }}
        />
      )}
      <StagePointer
        enabled={pointerEnabled}
        className="stage"
        aria-label={`${fileName} — slide ${currentIndex + 1}`}
      >
        <div className="stage-frame stage-frame--oss" ref={stageRef}>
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
              setSlideCount(presentation.document.slides.length)
              onParsed?.(presentation)
              void viewer.controller?.setZoom('fit-page')
            }}
            onSlideChange={(index) => setCurrentIndex(index)}
            onError={(err) => onError?.(err.message)}
            renderLoading={() => <div className="stage-loading">Rendering slides…</div>}
          />
          <CameoSlot enabled={cameoEnabled} onDenied={onCameoDenied} />
        </div>
      </StagePointer>
    </>
  )
}
