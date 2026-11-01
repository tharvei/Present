/**
 * Session-only stage annotation (laser + freehand). Not persisted across restarts.
 * Draw ink is stored per slide index; laser trails are ephemeral (not stored).
 * Clear removes drawings on the current slide only.
 */

export type AnnotateMode = 'off' | 'laser' | 'draw'

export type AnnotatePoint = { x: number; y: number }

export type AnnotateStroke = {
  id: string
  /** Normalized 0–1 coordinates within the stage frame. */
  points: AnnotatePoint[]
  color: string
  width: number
  kind: 'draw' | 'laser'
}

export const ANNOTATE_COLORS = [
  { id: 'red', label: 'Red', value: '#ff3b30' },
  { id: 'amber', label: 'Amber', value: '#ff9f0a' },
  { id: 'lime', label: 'Lime', value: '#30d158' },
  { id: 'blue', label: 'Blue', value: '#0a84ff' },
  { id: 'white', label: 'White', value: '#f5f5f7' },
] as const

export const ANNOTATE_WIDTHS = [
  { id: 'thin', label: 'Thin', value: 2.5 },
  { id: 'medium', label: 'Medium', value: 4.5 },
  { id: 'thick', label: 'Thick', value: 8 },
] as const

export const DEFAULT_ANNOTATE_COLOR = ANNOTATE_COLORS[0].value
export const DEFAULT_ANNOTATE_WIDTH = ANNOTATE_WIDTHS[1].value

export function newStrokeId(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
