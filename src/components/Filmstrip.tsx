import { SlideView } from './SlideView'
import type { Presentation } from '@/lib/pptx/types'

type Props = {
  presentation: Presentation
  currentIndex: number
  collapsed: boolean
  onSelect: (index: number) => void
  onToggle: () => void
}

export function Filmstrip({
  presentation,
  currentIndex,
  collapsed,
  onSelect,
  onToggle,
}: Props) {
  return (
    <aside className={`filmstrip ${collapsed ? 'is-collapsed' : ''}`} aria-label="Slide previews">
      <div className="filmstrip-chrome">
        <button type="button" className="ghost-btn" onClick={onToggle} title="Toggle filmstrip (⌘\\)">
          {collapsed ? 'Show previews' : 'Hide'}
        </button>
        {!collapsed && (
          <span className="filmstrip-count">
            {currentIndex + 1} / {presentation.slides.length}
          </span>
        )}
      </div>

      {!collapsed && (
        <div className="filmstrip-scroller" role="list">
          {presentation.slides.map((slide) => {
            const active = slide.index === currentIndex
            return (
              <button
                key={slide.id}
                type="button"
                role="listitem"
                className={`filmstrip-item ${active ? 'is-active' : ''}`}
                onClick={() => onSelect(slide.index)}
                aria-current={active ? 'true' : undefined}
                aria-label={`Go to ${slide.name}`}
              >
                <span className="filmstrip-index">{slide.index + 1}</span>
                <div className="filmstrip-thumb">
                  <SlideView slide={slide} size={presentation.size} thumbnail />
                </div>
              </button>
            )
          })}
        </div>
      )}
    </aside>
  )
}
