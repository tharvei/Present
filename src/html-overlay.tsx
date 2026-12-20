import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CameoSlot } from './components/CameoSlot'
import { StageAnnotate } from './components/StageAnnotate'
import type { AnnotateMode, AnnotateStroke } from '@/lib/annotate'
import type { BlankStageMode } from '@/lib/blank-stage'
import './styles.css'

type OverlayState = {
  pointerEnabled: boolean
  cameoEnabled: boolean
  annotateMode: AnnotateMode
  annotateColor: string
  annotateWidth: number
  blankMode: BlankStageMode
  slideIndex: number
  strokes: AnnotateStroke[]
}

const empty: OverlayState = {
  pointerEnabled: false,
  cameoEnabled: false,
  annotateMode: 'off',
  annotateColor: '#ff3b30',
  annotateWidth: 4,
  blankMode: 'off',
  slideIndex: 0,
  strokes: [],
}

function HtmlOverlayApp() {
  const [state, setState] = useState<OverlayState>(empty)
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const api = window.present
    if (!api?.onHtmlOverlayState) return
    return api.onHtmlOverlayState((payload) => {
      const next = payload as OverlayState
      setState({
        ...empty,
        ...next,
        strokes: Array.isArray(next.strokes) ? next.strokes : [],
      })
    })
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      window.present?.htmlOverlayEvent?.({
        type: 'key',
        key: e.key,
        meta: e.metaKey,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        shift: e.shiftKey,
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      className={`html-overlay-stage ${state.pointerEnabled ? 'stage--pointer-on' : ''}`}
      onPointerMove={(e) => {
        if (!state.pointerEnabled) return
        const rect = e.currentTarget.getBoundingClientRect()
        setPointer({ x: e.clientX - rect.left, y: e.clientY - rect.top })
      }}
      onPointerLeave={() => setPointer(null)}
    >
      <StageAnnotate
        mode={state.annotateMode}
        color={state.annotateColor}
        width={state.annotateWidth}
        slideIndex={state.slideIndex}
        strokes={state.strokes}
        onStrokesChange={(strokes) => {
          window.present?.htmlOverlayEvent?.({ type: 'strokes', strokes })
        }}
      />
      <CameoSlot
        enabled={state.cameoEnabled}
        onDenied={(message) => {
          window.present?.htmlOverlayEvent?.({ type: 'cameo-denied', message })
        }}
      />
      {state.blankMode !== 'off' && (
        <button
          type="button"
          className={`stage-blank is-${state.blankMode}`}
          onClick={() => window.present?.htmlOverlayEvent?.({ type: 'blank-off' })}
          aria-label={
            state.blankMode === 'black'
              ? 'Blank black stage — click or press B / Esc to show slides'
              : 'Blank white stage — click or press W / Esc to show slides'
          }
        />
      )}
      {state.pointerEnabled && pointer && (
        <div
          className="stage-pointer"
          style={{ transform: `translate(${pointer.x}px, ${pointer.y}px)` }}
          aria-hidden
        />
      )}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HtmlOverlayApp />
  </StrictMode>,
)
