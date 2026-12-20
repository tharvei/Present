/**
 * Session-only stage annotation (laser + freehand). Not persisted across restarts.
 * Draw ink is stored per slide index; laser trails are ephemeral (not stored).
 * Clear removes drawings on the current slide only.
 *
 * Ink points are slide-normalized (0–1 within the contain-fitted slide content),
 * then mapped to the stage frame on paint so strokes track resize/letterboxing.
 */

export type AnnotateMode = 'off' | 'laser' | 'draw'

export type AnnotatePoint = { x: number; y: number }

export type AnnotateStroke = {
  id: string
  /** Normalized 0–1 coordinates within the contain-fitted slide content. */
  points: AnnotatePoint[]
  color: string
  width: number
  kind: 'draw' | 'laser'
}

/** Stage-local CSS pixel box for the contain-fitted slide. */
export type SlideContentRect = {
  left: number
  top: number
  width: number
  height: number
}

const SLIDE_CONTENT_SELECTORS = [
  '[data-present-slide]',
  '.hifi-stage-scaler',
  '[data-rpv-slide-wrapper]',
  '.pdf-stage-canvas',
  '.markdown-slide-surface',
  '.html-stage-placeholder',
  '.stage-frame--html',
  '.html-overlay-stage',
] as const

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

/**
 * Resolve the contain-fitted slide box relative to `stage` (stage-frame).
 * Falls back to the full stage while the slide surface is still mounting.
 */
export function resolveSlideContentRect(stage: HTMLElement): SlideContentRect {
  const stageBox = stage.getBoundingClientRect()
  const stageW = Math.max(1, stageBox.width)
  const stageH = Math.max(1, stageBox.height)

  for (const selector of SLIDE_CONTENT_SELECTORS) {
    const el = stage.querySelector(selector)
    if (!(el instanceof HTMLElement)) continue
    const box = el.getBoundingClientRect()
    if (box.width < 2 || box.height < 2) continue
    return {
      left: box.left - stageBox.left,
      top: box.top - stageBox.top,
      width: box.width,
      height: box.height,
    }
  }

  return { left: 0, top: 0, width: stageW, height: stageH }
}

/** Map a pointer in stage-local CSS pixels → slide-normalized 0–1. */
export function stagePointToSlideNorm(
  stageX: number,
  stageY: number,
  slide: SlideContentRect,
): AnnotatePoint {
  const w = Math.max(1e-6, slide.width)
  const h = Math.max(1e-6, slide.height)
  return {
    x: clamp01((stageX - slide.left) / w),
    y: clamp01((stageY - slide.top) / h),
  }
}

/** Map slide-normalized 0–1 → stage-local CSS pixels. */
export function slideNormToStagePoint(
  point: AnnotatePoint,
  slide: SlideContentRect,
): AnnotatePoint {
  return {
    x: slide.left + point.x * slide.width,
    y: slide.top + point.y * slide.height,
  }
}

/**
 * Scale ink width with the slide's contain-fit size (vs the stage), so strokes
 * thicken/thin with the slide instead of staying locked to stage CSS pixels.
 */
export function inkWidthForSlide(
  width: number,
  slide: SlideContentRect,
  stageW: number,
  stageH: number,
): number {
  const slideMin = Math.min(slide.width, slide.height)
  const stageMin = Math.max(1e-6, Math.min(stageW, stageH))
  return width * (slideMin / stageMin)
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n))
}
