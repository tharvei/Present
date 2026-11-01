import { useEffect, useMemo, useState } from 'react'
import {
  ReactPptxViewer,
  usePptxViewer,
  usePptxViewerThumbnails,
  type ParsedPresentation,
} from '@extend-ai/react-pptx'
import '@extend-ai/react-pptx/styles.css'
import { CameoSlot } from './CameoSlot'
import { Filmstrip } from './Filmstrip'
import { DEFAULT_CAMEO } from '@/lib/cameo'

type Props = {
  source: ArrayBuffer
  fileName: string
  filmstripCollapsed: boolean
  onToggleFilmstrip: () => void
  onParsed?: (presentation: ParsedPresentation) => void
  onError?: (message: string) => void
}

export function DeckWorkspace({
  source,
  fileName,
  filmstripCollapsed,
  onToggleFilmstrip,
  onParsed,
  onError,
}: Props) {
  const viewer = usePptxViewer()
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
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault()
        void viewer.controller?.next()
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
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

  return (
    <>
      <Filmstrip
        thumbnails={thumbnails}
        currentIndex={currentIndex}
        collapsed={filmstripCollapsed}
        onSelect={(index) => {
          setCurrentIndex(index)
          void viewer.controller?.goToSlide(index)
        }}
        onToggle={onToggleFilmstrip}
      />
      <div className="stage" aria-label={`${fileName} — slide ${currentIndex + 1}`}>
        <div className="stage-frame stage-frame--oss">
          <ReactPptxViewer
            ref={viewer.ref}
            source={source}
            mode="slide"
            slideIndex={currentIndex}
            defaultZoom="fit-page"
            showToolbar={false}
            showThumbnails={false}
            showNotes={false}
            showSlideLabels={false}
            className="pptx-stage-viewer"
            viewportClassName="pptx-stage-viewport"
            onLoad={(presentation) => {
              setSlideCount(presentation.document.slides.length)
              onParsed?.(presentation)
            }}
            onSlideChange={(index) => setCurrentIndex(index)}
            onError={(err) => onError?.(err.message)}
            renderLoading={() => <div className="stage-loading">Rendering slides…</div>}
          />
          <CameoSlot config={DEFAULT_CAMEO} />
        </div>
      </div>
    </>
  )
}
