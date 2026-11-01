import type { PptxSlideThumbnailItem } from '@extend-ai/react-pptx'

type Props = {
  thumbnails: PptxSlideThumbnailItem[]
  currentIndex: number
  collapsed: boolean
  onSelect: (index: number) => void
  onToggle: () => void
}

export function Filmstrip({
  thumbnails,
  currentIndex,
  collapsed,
  onSelect,
  onToggle,
}: Props) {
  const count = thumbnails.length

  return (
    <aside className={`filmstrip ${collapsed ? 'is-collapsed' : ''}`} aria-label="Slide previews">
      <div className="filmstrip-chrome">
        <button type="button" className="ghost-btn" onClick={onToggle} title="Toggle filmstrip (⌘\\)">
          {collapsed ? 'Show previews' : 'Hide'}
        </button>
        {!collapsed && count > 0 && (
          <span className="filmstrip-count">
            {currentIndex + 1} / {count}
          </span>
        )}
      </div>

      {!collapsed && (
        <div className="filmstrip-scroller" role="list">
          {thumbnails.map((thumbnail) => {
            const active = thumbnail.slideIndex === currentIndex
            return (
              <button
                key={thumbnail.slideIndex}
                type="button"
                role="listitem"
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
      )}
    </aside>
  )
}
