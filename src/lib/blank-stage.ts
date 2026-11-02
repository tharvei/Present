/** Full-stage black/white blank (classic presenter privacy / focus). */

export type BlankStageMode = 'off' | 'black' | 'white'

export function cycleBlankStage(mode: BlankStageMode): BlankStageMode {
  if (mode === 'off') return 'black'
  if (mode === 'black') return 'white'
  return 'off'
}

export function blankStageLabel(mode: BlankStageMode): string {
  if (mode === 'black') return 'Blank black'
  if (mode === 'white') return 'Blank white'
  return 'Blank'
}
