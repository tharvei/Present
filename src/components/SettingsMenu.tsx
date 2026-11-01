import { useEffect, useId, useRef, useState } from 'react'
import { AnnotateControls } from './AnnotateControls'
import { ThemeControl } from './ThemeControl'
import type { AnnotateMode } from '@/lib/annotate'
import type { ThemePreference } from '@/lib/theme'
import type { StageEngine } from '@/lib/stage-engine'

type Props = {
  theme: ThemePreference
  onThemeChange: (value: ThemePreference) => void
  annotateMode: AnnotateMode
  annotateColor: string
  annotateWidth: number
  canClearAnnotate: boolean
  onAnnotateColorChange: (color: string) => void
  onAnnotateWidthChange: (width: number) => void
  onClearAnnotate: () => void
  stageEngine: StageEngine
  onStageEngineChange: (engine: StageEngine) => void
  showAnnotateTools?: boolean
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

/** Right-side hamburger: theme, annotate ink, stage engine. */
export function SettingsMenu({
  theme,
  onThemeChange,
  annotateMode,
  annotateColor,
  annotateWidth,
  canClearAnnotate,
  onAnnotateColorChange,
  onAnnotateWidthChange,
  onClearAnnotate,
  stageEngine,
  onStageEngineChange,
  showAnnotateTools = false,
}: Props) {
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
          {showAnnotateTools && (
            <div className="settings-section" role="none">
              <p className="settings-label">Ink (laser / draw)</p>
              <AnnotateControls
                mode={annotateMode}
                color={annotateColor}
                width={annotateWidth}
                canClear={canClearAnnotate}
                onColorChange={onAnnotateColorChange}
                onWidthChange={onAnnotateWidthChange}
                onClear={onClearAnnotate}
              />
            </div>
          )}
          <div className="settings-section" role="none">
            <p className="settings-label" id={`${menuId}-engine`}>
              Stage engine
            </p>
            <div className="theme-control" role="group" aria-labelledby={`${menuId}-engine`}>
              <button
                type="button"
                className={`theme-chip ${stageEngine === 'extend' ? 'is-active' : ''}`}
                aria-pressed={stageEngine === 'extend'}
                onClick={() => onStageEngineChange('extend')}
                title="Default @extend-ai/react-pptx"
              >
                Extend
              </button>
              <button
                type="button"
                className={`theme-chip ${stageEngine === 'hifi' ? 'is-active' : ''}`}
                aria-pressed={stageEngine === 'hifi'}
                onClick={() => onStageEngineChange('hifi')}
                title="Experimental high-fidelity OSS (@aiden0z/pptx-renderer)"
              >
                Hi‑fi
              </button>
            </div>
            <p className="settings-hint">
              Hi‑fi is experimental — denser connectors may improve; filmstrip still uses Extend.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
