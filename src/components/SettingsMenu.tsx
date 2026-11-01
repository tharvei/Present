import { useEffect, useId, useRef, useState } from 'react'
import { ThemeControl } from './ThemeControl'
import type { ThemePreference } from '@/lib/theme'

type Props = {
  theme: ThemePreference
  onThemeChange: (value: ThemePreference) => void
}

function HamburgerIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path d="M2.5 4.25h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M2.5 8h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M2.5 11.75h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

/** Right-side hamburger: settings (theme) for now. */
export function SettingsMenu({ theme, onThemeChange }: Props) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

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
    <div className="settings-menu" ref={rootRef}>
      <button
        type="button"
        className={`icon-btn settings-trigger ${open ? 'is-active' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Settings"
        title="Settings"
        onClick={() => setOpen((v) => !v)}
      >
        <HamburgerIcon />
      </button>
      {open && (
        <div id={menuId} className="settings-dropdown" role="menu">
          <p className="settings-heading">Settings</p>
          <div className="settings-section" role="none">
            <p className="settings-label" id={`${menuId}-theme`}>
              Theme
            </p>
            <ThemeControl value={theme} onChange={onThemeChange} />
          </div>
        </div>
      )}
    </div>
  )
}
