/**
 * Filmstrip press vs accidental drag.
 *
 * Present has no slide-reorder DnD. PDF thumbs are <img>, and Chromium starts
 * native image drag after a few pixels of movement — that cancels `click`,
 * flashes grey, and leaves the page unselected. Track pointer travel and only
 * treat the gesture as a select when movement stays under the threshold.
 */

export const FILMSTRIP_DRAG_THRESHOLD_PX = 10

export type FilmstripPressState = {
  pointerId: number
  startX: number
  startY: number
  index: number
  dragged: boolean
}

export function beginFilmstripPress(
  pointerId: number,
  clientX: number,
  clientY: number,
  index: number,
): FilmstripPressState {
  return { pointerId, startX: clientX, startY: clientY, index, dragged: false }
}

export function noteFilmstripPressMove(
  press: FilmstripPressState | null,
  pointerId: number,
  clientX: number,
  clientY: number,
  thresholdPx: number = FILMSTRIP_DRAG_THRESHOLD_PX,
): FilmstripPressState | null {
  if (!press || press.pointerId !== pointerId) return press
  if (press.dragged) return press
  const dx = clientX - press.startX
  const dy = clientY - press.startY
  if (dx * dx + dy * dy >= thresholdPx * thresholdPx) {
    return { ...press, dragged: true }
  }
  return press
}

/** True when pointerup should select the thumb (click won over drag). */
export function shouldSelectFromFilmstripPress(
  press: FilmstripPressState | null,
  pointerId: number,
): press is FilmstripPressState {
  return Boolean(press && press.pointerId === pointerId && !press.dragged)
}
