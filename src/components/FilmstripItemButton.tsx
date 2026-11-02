import { useRef, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import {
  beginFilmstripPress,
  noteFilmstripPressMove,
  shouldSelectFromFilmstripPress,
  type FilmstripPressState,
} from '@/lib/filmstrip-press'

type Props = {
  index: number
  active: boolean
  label: string
  onSelect: (index: number) => void
  children: ReactNode
  buttonRef?: (node: HTMLButtonElement | null) => void
}

/**
 * Filmstrip thumb control. Suppresses native image DnD and only fires select
 * when pointer travel stays under the drag threshold so slight click+drag
 * still changes the current page.
 */
export function FilmstripItemButton({
  index,
  active,
  label,
  onSelect,
  children,
  buttonRef,
}: Props) {
  const pressRef = useRef<FilmstripPressState | null>(null)

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return
    pressRef.current = beginFilmstripPress(e.pointerId, e.clientX, e.clientY, index)
  }

  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    pressRef.current = noteFilmstripPressMove(
      pressRef.current,
      e.pointerId,
      e.clientX,
      e.clientY,
    )
  }

  function onPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const press = pressRef.current
    pressRef.current = null
    if (shouldSelectFromFilmstripPress(press, e.pointerId)) {
      onSelect(press.index)
    }
  }

  function onPointerCancel() {
    pressRef.current = null
  }

  return (
    <button
      type="button"
      role="listitem"
      data-slide-index={index}
      ref={buttonRef}
      className={`filmstrip-item ${active ? 'is-active' : ''}`}
      aria-current={active ? 'true' : undefined}
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      // Keyboard activation (Space/Enter) uses click with detail 0; mouse select
      // is owned by pointerup so a thresholded drag does not also fire click.
      onClick={(e) => {
        if (e.detail === 0) onSelect(index)
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {children}
    </button>
  )
}
