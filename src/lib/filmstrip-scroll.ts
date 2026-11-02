/**
 * Keep the active filmstrip preview fully inside `.filmstrip-scroller`.
 *
 * `scrollIntoView({ block: 'nearest' })` leaves partially visible items alone,
 * so ArrowDown onto a clipped last preview never reveals it until a later
 * navigation remounts or remeasures. Adjust scrollTop against the scroller
 * instead of the window.
 */
export function ensureFilmstripItemVisible(
  item: HTMLElement,
  options: { padding?: number } = {},
): void {
  const scroller = item.closest('.filmstrip-scroller')
  if (!(scroller instanceof HTMLElement)) return

  const padding = options.padding ?? 4
  const scrollerBox = scroller.getBoundingClientRect()
  const itemBox = item.getBoundingClientRect()

  let delta = 0
  // Compare against the raw edges so a flush-fit item is left alone; padding
  // only applies once we know the preview is actually clipped.
  if (itemBox.top < scrollerBox.top) {
    delta = itemBox.top - scrollerBox.top - padding
  } else if (itemBox.bottom > scrollerBox.bottom) {
    delta = itemBox.bottom - scrollerBox.bottom + padding
  }

  if (delta !== 0) {
    scroller.scrollTop += delta
  }
}
