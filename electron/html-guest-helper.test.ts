import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { HTML_GUEST_HELPER_SOURCE } from './html-guest-helper'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

function runHelper() {
  delete (window as unknown as { __presentHtmlGuest?: unknown }).__presentHtmlGuest
  return window.eval(HTML_GUEST_HELPER_SOURCE) as {
    slideCount: number
    labels: string[]
    index: number
    kind: string
  }
}

describe('HTML guest helper', () => {
  it('discovers five section.slide pages on the reference deck', () => {
    const html = readFileSync(
      path.join(root, 'samples/sovereign-lora-industrial-rca-16x9.html'),
      'utf8',
    )
    document.open()
    document.write(html)
    document.close()
    const snap = runHelper()
    expect(snap.kind).toBe('section')
    expect(snap.slideCount).toBe(5)
    expect(snap.labels[0]).toMatch(/LoRA Mechanics/)
    expect(snap.labels[1]).toMatch(/Industrial RCA Sim/)
    const guest = (
      window as unknown as {
        __presentHtmlGuest: { goTo: (i: number) => { index: number }; snapshot: () => { index: number } }
      }
    ).__presentHtmlGuest
    expect(guest.goTo(2).index).toBe(2)
    expect(document.querySelector('#slide-2')?.classList.contains('active')).toBe(true)
    expect(document.querySelector('#rank-slider')).toBeTruthy()
  })

  it('treats a page with no slide markers as one slide', () => {
    document.body.innerHTML = '<h1>Hello</h1><input id="rank-slider" type="range" />'
    const snap = runHelper()
    expect(snap.kind).toBe('page')
    expect(snap.slideCount).toBe(1)
  })
})
