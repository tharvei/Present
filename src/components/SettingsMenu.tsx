import { useEffect, useId, useRef, useState } from 'react'
import { AnnotateControls } from './AnnotateControls'
import { ThemeControl } from './ThemeControl'
import type { AnnotateMode } from '@/lib/annotate'
import type { ThemePreference } from '@/lib/theme'
import type { ResolvedStageEngine, StageEnginePreference } from '@/lib/stage-engine'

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
  stageEnginePreference: StageEnginePreference
  onStageEnginePreferenceChange: (engine: StageEnginePreference) => void
  resolvedStageEngine: ResolvedStageEngine
  autoReason?: string | null
  sofficeAvailable?: boolean | null
  sofficeHint?: string | null
  showAnnotateTools?: boolean
  /** When false (Windows product surface), do not promise Keynote as an open path. */
  keynoteOpenSupported?: boolean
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
  stageEnginePreference,
  onStageEnginePreferenceChange,
  resolvedStageEngine,
  autoReason = null,
  sofficeAvailable = null,
  sofficeHint = null,
  showAnnotateTools = false,
  keynoteOpenSupported = true,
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
            <p className="settings-label">
              {keynoteOpenSupported ? 'Google Slides / Keynote' : 'Google Slides'}
            </p>
            <p className="settings-hint">
              {keynoteOpenSupported ? (
                <>
                  <strong>Link</strong> opens anyone-with-link Slides URLs. Open{' '}
                  <strong>.md</strong> decks split on <strong>---</strong>. Open{' '}
                  <strong>.html</strong> as a live guest. Open a local <strong>.key</strong> to
                  convert via Keynote (or LibreOffice) → PPTX. Limits: docs/markdown.md,
                  docs/html.md, docs/google-slides.md, docs/keynote.md.
                </>
              ) : (
                <>
                  <strong>Link</strong> opens anyone-with-link Slides URLs. Windows opens{' '}
                  <strong>.pptx</strong> / <strong>.pdf</strong> / <strong>.md</strong> /{' '}
                  <strong>.html</strong> (and Link). Keynote stays mac-only — export PPTX/PDF on
                  a Mac. Limits: docs/markdown.md, docs/html.md, docs/google-slides.md,
                  docs/keynote.md.
                </>
              )}
            </p>
          </div>
          <div className="settings-section" role="none">
            <p className="settings-label" id={`${menuId}-engine`}>
              Stage engine
            </p>
            <div className="theme-control" role="group" aria-labelledby={`${menuId}-engine`}>
              <button
                type="button"
                className={`theme-chip ${stageEnginePreference === 'auto' ? 'is-active' : ''}`}
                aria-pressed={stageEnginePreference === 'auto'}
                onClick={() => onStageEnginePreferenceChange('auto')}
                title="Extend by default; Hi‑fi when the open deck looks connector-heavy"
              >
                Auto
              </button>
              <button
                type="button"
                className={`theme-chip ${stageEnginePreference === 'extend' ? 'is-active' : ''}`}
                aria-pressed={stageEnginePreference === 'extend'}
                onClick={() => onStageEnginePreferenceChange('extend')}
                title="Always @extend-ai/react-pptx"
              >
                Extend
              </button>
              <button
                type="button"
                className={`theme-chip ${stageEnginePreference === 'hifi' ? 'is-active' : ''}`}
                aria-pressed={stageEnginePreference === 'hifi'}
                onClick={() => onStageEnginePreferenceChange('hifi')}
                title="Always experimental Hi‑fi (@aiden0z/pptx-renderer)"
              >
                Hi‑fi
              </button>
              <button
                type="button"
                className={`theme-chip ${stageEnginePreference === 'raster' ? 'is-active' : ''}`}
                aria-pressed={stageEnginePreference === 'raster'}
                onClick={() => onStageEnginePreferenceChange('raster')}
                title={
                  sofficeAvailable
                    ? 'LibreOffice soffice → PDF pages (near-PowerPoint static fidelity)'
                    : sofficeHint || 'Requires LibreOffice (soffice) installed'
                }
              >
                Raster
              </button>
            </div>
            <p className="settings-hint">
              Using{' '}
              <strong>
                {resolvedStageEngine === 'hifi'
                  ? 'Hi‑fi'
                  : resolvedStageEngine === 'raster'
                    ? 'Raster'
                    : 'Extend'}
              </strong>
              {stageEnginePreference === 'auto'
                ? autoReason
                  ? ` — Auto (${autoReason})`
                  : ' — Auto (scanning…)'
                : ' — manual'}
              {resolvedStageEngine === 'raster'
                ? '. LibreOffice export → PDF stage (cached).'
                : '. Filmstrip stays on Extend for PPTX.'}
              {stageEnginePreference === 'raster' && sofficeAvailable === false
                ? ` ${sofficeHint ?? 'Install LibreOffice to use Raster.'}`
                : ''}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
