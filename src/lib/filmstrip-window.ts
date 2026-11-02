/**
 * Sticky filmstrip render window.
 *
 * Recomputing visible/prefetch indexes on every slide change churns
 * `usePptxViewerThumbnails` (new array identities → prefetch/status "rendering"),
 * which disposes live thumb DOM and flashes grey during moderate-speed nav.
 * Keep the previous window until the active slide nears an edge.
 */

export type FilmstripRenderWindow = {
  visibleSlideIndexes: number[]
  prefetchSlideIndexes: number[]
}

export function computeFilmstripWindow(
  currentIndex: number,
  slideCount: number,
  previous: FilmstripRenderWindow | null,
  options: { back?: number; forward?: number; edge?: number; prefetch?: number } = {},
): FilmstripRenderWindow {
  const back = options.back ?? 4
  const forward = options.forward ?? 8
  const edge = options.edge ?? 2
  const prefetch = options.prefetch ?? 4

  if (slideCount <= 0) {
    return { visibleSlideIndexes: [], prefetchSlideIndexes: [] }
  }

  const clamped = Math.max(0, Math.min(slideCount - 1, currentIndex))
  const prevVis = previous?.visibleSlideIndexes ?? []
  if (prevVis.length > 0) {
    const lo = prevVis[0]!
    const hi = prevVis[prevVis.length - 1]!
    // Still comfortably inside the previous window — reuse identities.
    if (clamped - lo >= edge && hi - clamped >= edge) {
      return previous!
    }
  }

  const start = Math.max(0, clamped - back)
  const end = Math.min(slideCount - 1, clamped + forward)
  const visibleSlideIndexes: number[] = []
  for (let i = start; i <= end; i++) visibleSlideIndexes.push(i)

  const prefetchSlideIndexes: number[] = []
  for (let i = end + 1; i <= Math.min(slideCount - 1, end + prefetch); i++) {
    prefetchSlideIndexes.push(i)
  }
  for (let i = Math.max(0, start - Math.ceil(prefetch / 2)); i < start; i++) {
    prefetchSlideIndexes.push(i)
  }

  return { visibleSlideIndexes, prefetchSlideIndexes }
}
