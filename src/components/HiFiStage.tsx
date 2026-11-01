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
 */
export function HiFiStage({ source, slideIndex, onSlideCount, onError }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<PptxViewer | null>(null)
  const readyRef = useRef(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    readyRef.current = false

    const viewer = new PptxViewer(host, {
      fitMode: 'contain',
      externalMedia: 'block',
      onSlideError: (_index, err) => {
        const message = err instanceof Error ? err.message : 'Hi‑fi stage failed to render a slide.'
        onError?.(message)
      },
    })
    viewerRef.current = viewer

    void viewer
      .open(source.slice(0), { renderMode: 'slide', lazySlides: true })
      .then(async () => {
        if (cancelled) return
        onSlideCount?.(viewer.slideCount)
        await viewer.goToSlide(slideIndex)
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
      viewer.destroy()
      host.replaceChildren()
    }
    // Re-open only when the deck bytes change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || !readyRef.current) return
    void viewer.goToSlide(slideIndex).catch(() => undefined)
  }, [slideIndex])

  return <div className="hifi-stage" ref={hostRef} />
}
