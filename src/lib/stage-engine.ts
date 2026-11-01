/** Which slide engine paints the main stage (filmstrip may stay on Extend). */

export type StageEngine = 'extend' | 'hifi'

const STORAGE_KEY = 'present.stageEngine'

export function readStageEngine(): StageEngine {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'hifi' || raw === 'extend') return raw
  } catch {
    // ignore
  }
  return 'extend'
}

export function storeStageEngine(engine: StageEngine): void {
  try {
    localStorage.setItem(STORAGE_KEY, engine)
  } catch {
    // ignore
  }
}
