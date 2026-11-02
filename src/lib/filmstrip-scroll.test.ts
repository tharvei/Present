import { afterEach, describe, expect, it } from 'vitest'
import { ensureFilmstripItemVisible } from './filmstrip-scroll'

function mountStrip(opts: {
  scrollerHeight: number
  itemHeight: number
  itemCount: number
  scrollTop?: number
}) {
  const scroller = document.createElement('div')
  scroller.className = 'filmstrip-scroller'
  Object.defineProperty(scroller, 'clientHeight', { value: opts.scrollerHeight, configurable: true })
  Object.defineProperty(scroller, 'scrollHeight', {
    value: opts.itemHeight * opts.itemCount,
    configurable: true,
  })
  scroller.scrollTop = opts.scrollTop ?? 0

  const items: HTMLButtonElement[] = []
  for (let i = 0; i < opts.itemCount; i++) {
    const item = document.createElement('button')
    item.className = 'filmstrip-item'
    item.dataset.slideIndex = String(i)
    scroller.appendChild(item)
    items.push(item)
  }

  document.body.appendChild(scroller)

  const scrollerTop = 100
  scroller.getBoundingClientRect = () =>
    ({
      top: scrollerTop,
      bottom: scrollerTop + opts.scrollerHeight,
      left: 0,
      right: 200,
      width: 200,
      height: opts.scrollerHeight,
      x: 0,
      y: scrollerTop,
      toJSON() {
        return {}
      },
    }) as DOMRect

  for (let i = 0; i < items.length; i++) {
    const topInScroller = i * opts.itemHeight - scroller.scrollTop
    items[i].getBoundingClientRect = () =>
      ({
        top: scrollerTop + topInScroller,
        bottom: scrollerTop + topInScroller + opts.itemHeight,
        left: 0,
        right: 200,
        width: 200,
        height: opts.itemHeight,
        x: 0,
        y: scrollerTop + topInScroller,
        toJSON() {
          return {}
        },
      }) as DOMRect
  }

  return { scroller, items }
}

afterEach(() => {
  document.body.replaceChildren()
})

describe('ensureFilmstripItemVisible', () => {
  it('scrolls a partially visible last preview fully into view on ArrowDown land', () => {
    // 3 items × 100px in a 250px scroller — last item starts at 200 and is clipped 50px.
    const { scroller, items } = mountStrip({
      scrollerHeight: 250,
      itemHeight: 100,
      itemCount: 3,
      scrollTop: 0,
    })

    ensureFilmstripItemVisible(items[2])

    expect(scroller.scrollTop).toBe(54) // 50 clipped + 4px padding
  })

  it('scrolls upward when the active preview is clipped at the top', () => {
    const { scroller, items } = mountStrip({
      scrollerHeight: 250,
      itemHeight: 100,
      itemCount: 5,
      scrollTop: 120,
    })

    ensureFilmstripItemVisible(items[1])

    // Item 1 sits at y=100-120=-20 relative → needs scrollTop 100-4=96? 
    // topInScroller = 100 - 120 = -20; item top = 80; scroller top+pad = 104
    // delta = 80 - 104 = -24 → scrollTop 96
    expect(scroller.scrollTop).toBe(96)
  })

  it('leaves a fully visible preview alone', () => {
    const { scroller, items } = mountStrip({
      scrollerHeight: 250,
      itemHeight: 100,
      itemCount: 3,
      scrollTop: 0,
    })

    ensureFilmstripItemVisible(items[0])
    expect(scroller.scrollTop).toBe(0)

    ensureFilmstripItemVisible(items[1])
    expect(scroller.scrollTop).toBe(0)
  })

  it('no-ops when the item is not inside a filmstrip scroller', () => {
    const orphan = document.createElement('button')
    document.body.appendChild(orphan)
    expect(() => ensureFilmstripItemVisible(orphan)).not.toThrow()
  })
})
