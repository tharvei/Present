import { useEffect, useId, useRef, useState } from 'react'

type Props = {
  open: boolean
  busy: boolean
  onClose: () => void
  onSubmit: (url: string) => void
}

/** Compact URL prompt for Google Slides → PPTX export. */
export function GoogleSlidesDialog({ open, busy, onClose, onSubmit }: Props) {
  const titleId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState('')

  useEffect(() => {
    if (!open) return
    setUrl('')
    const id = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => window.clearTimeout(id)
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])

  if (!open) return null

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={() => !busy && onClose()}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="modal-title">
          Open Link
        </h2>
        <p className="modal-lead">
          Paste a Google Slides Share / Drive link. Present downloads a PPTX export and opens it with
          the same stage (filmstrip, Pointer, Cameo, Draw). The deck must be{' '}
          <strong>Anyone with the link</strong> (Viewer) — or download a PPTX and use Open.
        </p>
        <label className="modal-field">
          <span className="modal-field-label">Link</span>
          <input
            ref={inputRef}
            type="text"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            className="modal-input"
            placeholder="https://docs.google.com/presentation/d/…"
            value={url}
            disabled={busy}
            onChange={(e) => setUrl(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData?.getData('text/plain')
              if (typeof text === 'string' && text.length > 0) {
                e.preventDefault()
                setUrl(text.trim())
              }
            }}
            onKeyDown={(e) => {
              // Electron without Edit→Paste roles never delivers paste; bridge clipboard as fallback.
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && !busy) {
                e.preventDefault()
                void window.present?.readClipboardText?.().then((text) => {
                  if (typeof text === 'string' && text.length > 0) {
                    setUrl(text.trim())
                  }
                })
                return
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                const trimmed = url.trim()
                if (trimmed && !busy) onSubmit(trimmed)
              }
            }}
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="ghost-btn" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={busy || url.trim().length === 0}
            onClick={() => onSubmit(url.trim())}
          >
            {busy ? 'Downloading…' : 'Open'}
          </button>
        </div>
      </div>
    </div>
  )
}
