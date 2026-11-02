import { useEffect, useRef } from 'react'
import type { PptxSlideThumbnailItem } from '@extend-ai/react-pptx'
import { ensureFilmstripItemVisible } from '@/lib/filmstrip-scroll'

type Props = {
  thumbnails: PptxSlideThumbnailItem[]
  currentIndex: number
  onSelect: (index: number) => void
}

export function Filmstrip({ thumbnails, currentIndex, onSelect }: Props) {
  const count = thumbnails.length
  const itemRefs = useRef(new Map<number, HTMLButtonElement>())

  // Keep the active preview fully in the filmstrip viewport, and keep keyboard
  // focus on it when focus is already inside the strip (preventScroll avoids
  // scrolling the window).
  useEffect(() => {
    const active = itemRefs.current.get(currentIndex)
    if (!active) return

    const reveal = () => ensureFilmstripItemVisible(active)
    reveal()
    // Active chrome / thumb paint can change layout after the first paint;
    // remeasure once so a clipped last preview is not left for the next key.
    const frame = requestAnimationFrame(reveal)

    const focused = document.activeElement
    if (
      focused instanceof HTMLElement &&
      focused.classList.contains('filmstrip-item') &&
      focused !== active
    ) {
      active.focus({ preventScroll: true })
    }

    return () => cancelAnimationFrame(frame)
  }, [currentIndex])

  return (
    <aside className="filmstrip" aria-label="Slide previews">
      <div className="filmstrip-chrome">
        {count > 0 && (
          <span className="filmstrip-count">
            {currentIndex + 1} / {count}
          </span>
        )}
      </div>

      <div className="filmstrip-scroller" role="list">
        {thumbnails.map((thumbnail) => {
          const active = thumbnail.slideIndex === currentIndex
          return (
            <button
              key={thumbnail.slideIndex}
              type="button"
              role="listitem"
              data-slide-index={thumbnail.slideIndex}
              ref={(node) => {
                if (node) itemRefs.current.set(thumbnail.slideIndex, node)
                else itemRefs.current.delete(thumbnail.slideIndex)
              }}
              className={`filmstrip-item ${active ? 'is-active' : ''}`}
              onClick={() => onSelect(thumbnail.slideIndex)}
              aria-current={active ? 'true' : undefined}
              aria-label={`Go to slide ${thumbnail.slideNumber}`}
            >
              <span className="filmstrip-index">{thumbnail.slideNumber}</span>
              <div
                className="filmstrip-thumb"
                style={{
                  width: '100%',
                  aspectRatio: `${thumbnail.aspectRatio || 16 / 9}`,
                  minHeight: 72,
                }}
              >
                <div
                  ref={thumbnail.containerRef}
                  className="filmstrip-thumb-surface"
                  style={{
                    width: '100%',
                    height: '100%',
                  }}
                />
                {thumbnail.status === 'rendering' && (
                  <span className="filmstrip-thumb-status" aria-hidden>
                    …
                  </span>
                )}
                {thumbnail.status === 'error' && (
                  <span className="filmstrip-thumb-status is-error" aria-hidden>
                    !
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </aside>
  )
}
