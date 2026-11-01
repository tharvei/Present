import { useEffect, useId, useRef, useState } from 'react'
import { recentLabel } from '@/lib/recent'

type Props = {
  paths: string[]
  disabled?: boolean
  onPick: (filePath: string) => void
}

export function RecentMenu({ paths, disabled, onPick }: Props) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const empty = paths.length === 0
  const isDisabled = Boolean(disabled || empty)

  useEffect(() => {
    if (!open) return

    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="recent-menu" ref={rootRef}>
      <button
        type="button"
        className={`ghost-btn recent-trigger ${open ? 'is-pressed' : ''}`}
        disabled={isDisabled}
        aria-disabled={isDisabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        title={empty ? 'No recent presentations' : 'Open a recent presentation'}
        onClick={() => {
          if (isDisabled) return
          setOpen((v) => !v)
        }}
      >
        Recent
      </button>
      {open && !isDisabled && (
        <ul id={menuId} className="recent-dropdown" role="menu">
          {paths.map((filePath) => (
            <li key={filePath} role="none">
              <button
                type="button"
                role="menuitem"
                className="recent-item"
                title={filePath}
                onClick={() => {
                  setOpen(false)
                  onPick(filePath)
                }}
              >
                <span className="recent-item-name">{recentLabel(filePath)}</span>
                <span className="recent-item-path">{filePath}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
