import { describe, expect, it } from 'vitest'
import { isEditableKeyTarget, shouldIgnoreStageNavKey } from './stage-keys'

function keyEvent(key: string, target: EventTarget | null): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key, bubbles: true })
  Object.defineProperty(e, 'target', { value: target })
  return e
}

describe('stage-keys', () => {
  it('treats inputs as editable', () => {
    const input = document.createElement('input')
    expect(isEditableKeyTarget(input)).toBe(true)
    expect(isEditableKeyTarget(document.createElement('div'))).toBe(false)
  })

  it('ignores Space/Enter when a toolbar button is focused', () => {
    const draw = document.createElement('button')
    draw.textContent = 'Draw'
    document.body.appendChild(draw)
    expect(shouldIgnoreStageNavKey(keyEvent(' ', draw))).toBe(true)
    expect(shouldIgnoreStageNavKey(keyEvent('Enter', draw))).toBe(true)
    expect(shouldIgnoreStageNavKey(keyEvent('ArrowRight', draw))).toBe(false)
  })

  it('allows Space to advance when focus is on the stage', () => {
    const stage = document.createElement('div')
    stage.className = 'stage'
    document.body.appendChild(stage)
    expect(shouldIgnoreStageNavKey(keyEvent(' ', stage))).toBe(false)
  })
})
