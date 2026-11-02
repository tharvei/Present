import { describe, expect, it } from 'vitest'
import { blankStageLabel, cycleBlankStage } from './blank-stage'

describe('blank-stage', () => {
  it('cycles off → black → white → off', () => {
    expect(cycleBlankStage('off')).toBe('black')
    expect(cycleBlankStage('black')).toBe('white')
    expect(cycleBlankStage('white')).toBe('off')
  })

  it('labels blank modes for chrome', () => {
    expect(blankStageLabel('off')).toBe('Blank')
    expect(blankStageLabel('black')).toBe('Blank black')
    expect(blankStageLabel('white')).toBe('Blank white')
  })
})
