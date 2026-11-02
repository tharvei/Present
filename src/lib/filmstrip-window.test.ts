import { describe, expect, it } from 'vitest'
import { computeFilmstripWindow } from './filmstrip-window'

describe('computeFilmstripWindow', () => {
  it('builds an initial window around the current slide', () => {
    const window = computeFilmstripWindow(5, 20, null)
    expect(window.visibleSlideIndexes[0]).toBe(1)
    expect(window.visibleSlideIndexes.at(-1)).toBe(13)
    expect(window.visibleSlideIndexes).toContain(5)
  })

  it('reuses the previous window identity while the slide stays away from edges', () => {
    const first = computeFilmstripWindow(5, 20, null)
    const second = computeFilmstripWindow(6, 20, first)
    const third = computeFilmstripWindow(7, 20, second)
    expect(second).toBe(first)
    expect(third).toBe(first)
  })

  it('recomputes when the active slide nears the window edge', () => {
    const first = computeFilmstripWindow(5, 20, null)
    // first window is [1..13]; edge=2 means recompute when within 2 of lo/hi
    const nearEnd = computeFilmstripWindow(12, 20, first)
    expect(nearEnd).not.toBe(first)
    expect(nearEnd.visibleSlideIndexes).toContain(12)
    expect(nearEnd.visibleSlideIndexes[0]).toBeLessThanOrEqual(10)
  })

  it('handles empty decks', () => {
    expect(computeFilmstripWindow(0, 0, null)).toEqual({
      visibleSlideIndexes: [],
      prefetchSlideIndexes: [],
    })
  })
})
