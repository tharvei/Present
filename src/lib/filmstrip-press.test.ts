import { describe, expect, it } from 'vitest'
import {
  FILMSTRIP_DRAG_THRESHOLD_PX,
  beginFilmstripPress,
  noteFilmstripPressMove,
  shouldSelectFromFilmstripPress,
} from './filmstrip-press'

describe('filmstrip-press', () => {
  it('selects when movement stays under the drag threshold', () => {
    let press = beginFilmstripPress(1, 100, 100, 3)
    press = noteFilmstripPressMove(press, 1, 100 + FILMSTRIP_DRAG_THRESHOLD_PX - 1, 100)!
    expect(press.dragged).toBe(false)
    expect(shouldSelectFromFilmstripPress(press, 1)).toBe(true)
  })

  it('rejects select once movement reaches the drag threshold', () => {
    let press = beginFilmstripPress(1, 100, 100, 3)
    press = noteFilmstripPressMove(press, 1, 100 + FILMSTRIP_DRAG_THRESHOLD_PX, 100)!
    expect(press.dragged).toBe(true)
    expect(shouldSelectFromFilmstripPress(press, 1)).toBe(false)
  })

  it('ignores moves from a different pointer id', () => {
    const press = beginFilmstripPress(1, 100, 100, 2)
    const next = noteFilmstripPressMove(press, 99, 500, 500)
    expect(next?.dragged).toBe(false)
  })
})
