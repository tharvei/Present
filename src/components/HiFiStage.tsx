import { useEffect, useRef } from 'react'
import { PptxViewer } from '@aiden0z/pptx-renderer'

type Props = {
  source: ArrayBuffer
  slideIndex: number
  onSlideCount?: (count: number) => void
  onError?: (message: string) => void
}

/**
 * Experimental stage surface via Apache-2.0 `@aiden0z/pptx-renderer`.
 * Stronger DrawingML connector/path coverage than the default Extend engine —
 * validated against dense architecture decks in docs/render-fidelity.md.
 *
 * The library's fitMode:"contain" currently scales by width only and can clip
 * vertically. We keep native slide aspect ratio with true contain-fit:
 * scale = min(stageW/slideW, stageH/slideH).
 */
export function HiFiStage({ source, slideIndex, onSlideCount, onError }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const scalerRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<PptxViewer | null>(null)
  const readyRef = useRef(false)

  useEffect(() => {
    const frame = frameRef.current
    const scaler = scalerRef.current
    const host = hostRef.current
    if (!frame || !scaler || !host) return
    let cancelled = false
    readyRef.current = false

    const applyContainFit = () => {
      const viewer = viewerRef.current
      if (!viewer) return
      const slideW = viewer.slideWidth
      const slideH = viewer.slideHeight
      if (!(slideW > 0 && slideH > 0)) return
      const stageW = frame.clientWidth
      const stageH = frame.clientHeight
      if (!(stageW > 0 && stageH > 0)) return

      // True contain: never stretch; always keep native aspect ratio.
      const scale = Math.min(stageW / slideW, stageH / slideH)
      const displayW = slideW * scale
      const displayH = slideH * scale

      scaler.style.width = `${displayW}px`
      scaler.style.height = `${displayH}px`
      host.style.width = `${slideW}px`
      host.style.height = `${slideH}px`
      host.style.transform = `scale(${scale})`
      host.style.transformOrigin = 'top left'
    }

    // fitMode "none": render at intrinsic slide pixels; we own contain-fit above.
    const viewer = new PptxViewer(host, {
      fitMode: 'none',
      externalMedia: 'block',
      onSlideError: (_index, err) => {
        const message = err instanceof Error ? err.message : 'Hi‑fi stage failed to render a slide.'
        onError?.(message)
      },
    })
    viewerRef.current = viewer

    const ro = new ResizeObserver(() => {
      applyContainFit()
    })
    ro.observe(frame)

    void viewer
      .open(source.slice(0), { renderMode: 'slide', lazySlides: true })
      .then(async () => {
        if (cancelled) return
        onSlideCount?.(viewer.slideCount)
        await viewer.goToSlide(slideIndex)
        applyContainFit()
        readyRef.current = true
      })
      .catch((err: unknown) => {
        if (cancelled) return
        onError?.(err instanceof Error ? err.message : 'Hi‑fi stage failed to open the deck.')
      })

    return () => {
      cancelled = true
      readyRef.current = false
      viewerRef.current = null
      ro.disconnect()
      viewer.destroy()
      host.replaceChildren()
      host.style.width = ''
      host.style.height = ''
      host.style.transform = ''
      scaler.style.width = ''
      scaler.style.height = ''
    }
    // Re-open only when the deck bytes change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || !readyRef.current) return
    void viewer.goToSlide(slideIndex).catch(() => undefined)
  }, [slideIndex])

  return (
    <div className="hifi-stage" ref={frameRef}>
      <div className="hifi-stage-scaler" data-present-slide ref={scalerRef}>
        <div className="hifi-stage-host" ref={hostRef} />
      </div>
    </div>
  )
}
