import type { CSSProperties } from 'react'
import {
  ANNOTATE_COLORS,
  ANNOTATE_WIDTHS,
  type AnnotateMode,
} from '@/lib/annotate'

type Props = {
  mode: AnnotateMode
  color: string
  width: number
  canClear: boolean
  onColorChange: (color: string) => void
  onWidthChange: (width: number) => void
  onClear: () => void
}

/** Color / width / clear for laser + draw (Clear = current slide draw ink only). */
export function AnnotateControls({
  mode,
  color,
  width,
  canClear,
  onColorChange,
  onWidthChange,
  onClear,
}: Props) {
  const disabled = mode === 'off'
  return (
    <div className={`annotate-controls ${disabled ? 'is-disabled' : ''}`} role="group" aria-label="Annotate tools">
      <div className="annotate-swatches" role="group" aria-label="Ink color">
        {ANNOTATE_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`annotate-swatch ${color === c.value ? 'is-active' : ''}`}
            style={{ '--swatch': c.value } as CSSProperties}
            title={c.label}
            aria-label={c.label}
            aria-pressed={color === c.value}
            disabled={disabled}
            onClick={() => onColorChange(c.value)}
          />
        ))}
      </div>
      <div className="annotate-widths" role="group" aria-label="Stroke width">
        {ANNOTATE_WIDTHS.map((w) => (
          <button
            key={w.id}
            type="button"
            className={`ghost-btn annotate-width ${width === w.value ? 'is-pressed' : ''}`}
            aria-pressed={width === w.value}
            disabled={disabled}
            onClick={() => onWidthChange(w.value)}
          >
            {w.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="ghost-btn"
        disabled={disabled || !canClear}
        onClick={onClear}
        title="Clear drawings on this slide"
      >
        Clear
      </button>
    </div>
  )
}
