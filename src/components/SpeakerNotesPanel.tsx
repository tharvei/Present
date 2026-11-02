type Props = {
  open: boolean
  slideIndex: number
  slideCount: number
  notesText: string
  onClose: () => void
}

/** Presenter-facing notes for the current slide (not shown on the stage). */
export function SpeakerNotesPanel({ open, slideIndex, slideCount, notesText, onClose }: Props) {
  if (!open) return null

  const body = notesText.trim()
  const label =
    slideCount > 0 ? `Slide ${slideIndex + 1} of ${slideCount}` : 'Speaker notes'

  return (
    <aside className="speaker-notes" aria-label="Speaker notes">
      <div className="speaker-notes-chrome">
        <div className="speaker-notes-heading">
          <span className="speaker-notes-title">Notes</span>
          <span className="speaker-notes-meta">{label}</span>
        </div>
        <button
          type="button"
          className="ghost-btn speaker-notes-close"
          onClick={onClose}
          title="Hide speaker notes (N)"
          aria-label="Hide speaker notes"
        >
          Hide
        </button>
      </div>
      <div className="speaker-notes-body">
        {body ? (
          <p className="speaker-notes-text">{body}</p>
        ) : (
          <p className="speaker-notes-empty">No speaker notes on this slide.</p>
        )}
      </div>
    </aside>
  )
}
