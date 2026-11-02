import { useEffect, useId, useRef, useState } from 'react'
import { AnnotateControls } from './AnnotateControls'
import { ThemeControl } from './ThemeControl'
import type { AnnotateMode } from '@/lib/annotate'
import type { ThemePreference } from '@/lib/theme'
import type { ResolvedStageEngine, StageEnginePreference } from '@/lib/stage-engine'
import type { GoogleAuthStatus } from '../../electron/preload'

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
  googleAuth: GoogleAuthStatus | null
  googleAuthBusy?: boolean
  onGoogleSignIn: () => void
  onGoogleSignOut: () => void
  onGoogleCopyConfigPath?: () => void
  onGoogleRevealConfig?: () => void
  onGoogleRecheck?: () => void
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
  googleAuth,
  googleAuthBusy = false,
  onGoogleSignIn,
  onGoogleSignOut,
  onGoogleCopyConfigPath,
  onGoogleRevealConfig,
  onGoogleRecheck,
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
            <p className="settings-label">Google account</p>
            {googleAuth?.signedIn ? (
              <p className="settings-hint">
                Signed in{googleAuth.email ? ` as ${googleAuth.email}` : ''} — private Slides open via
                Drive export.
              </p>
            ) : googleAuth?.configured ? (
              <p className="settings-hint">
                OAuth client found. Sign in to open private Slides without changing Share settings.
              </p>
            ) : (
              <div className="settings-setup">
                <p className="settings-hint settings-hint--warn">
                  Sign in needs a Desktop OAuth client first (missing{' '}
                  <code className="settings-code">google-oauth-client.json</code>).
                </p>
                <ol className="settings-steps">
                  <li>Google Cloud → enable <strong>Drive API</strong></li>
                  <li>
                    Create OAuth client type <strong>Desktop app</strong>; scope{' '}
                    <code className="settings-code">drive.readonly</code>
                  </li>
                  <li>
                    Put <code className="settings-code">clientId</code> +{' '}
                    <code className="settings-code">clientSecret</code> in the JSON below (never paste
                    secrets into chat)
                  </li>
                </ol>
                {googleAuth?.configPath && (
                  <p className="settings-hint">
                    File: <code className="settings-code">{googleAuth.configPath}</code>
                  </p>
                )}
                <p className="settings-hint">Details: docs/google-slides.md</p>
              </div>
            )}
            <div className="theme-control" role="group" aria-label="Google account">
              {googleAuth?.signedIn ? (
                <button
                  type="button"
                  className="theme-chip"
                  disabled={googleAuthBusy}
                  onClick={onGoogleSignOut}
                >
                  Sign out
                </button>
              ) : googleAuth?.configured ? (
                <button
                  type="button"
                  className="theme-chip is-active"
                  disabled={googleAuthBusy}
                  onClick={onGoogleSignIn}
                  title="Sign in with Google"
                >
                  {googleAuthBusy ? 'Signing in…' : 'Sign in with Google'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="theme-chip is-active"
                    disabled={googleAuthBusy}
                    onClick={onGoogleRevealConfig}
                    title="Create a template JSON (if missing) and open the folder in Finder"
                  >
                    Open config folder
                  </button>
                  <button
                    type="button"
                    className="theme-chip"
                    disabled={googleAuthBusy}
                    onClick={onGoogleCopyConfigPath}
                    title="Copy the google-oauth-client.json path"
                  >
                    Copy path
                  </button>
                  <button
                    type="button"
                    className="theme-chip"
                    disabled={googleAuthBusy}
                    onClick={onGoogleRecheck}
                    title="Re-read google-oauth-client.json after you save clientId/secret"
                  >
                    Recheck
                  </button>
                </>
              )}
            </div>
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
