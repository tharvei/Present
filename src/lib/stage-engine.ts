/** Stage paint engine preference + resolved runtime choice. */

export type StageEnginePreference = 'auto' | 'extend' | 'hifi'
/** Concrete engine that paints the stage. */
export type ResolvedStageEngine = 'extend' | 'hifi'

/** @deprecated use StageEnginePreference — kept as alias for call sites. */
export type StageEngine = StageEnginePreference

const STORAGE_KEY = 'present.stageEngine'

export function readStageEnginePreference(): StageEnginePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'auto' || raw === 'hifi' || raw === 'extend') return raw
  } catch {
    // ignore
  }
  return 'auto'
}

/** @deprecated use readStageEnginePreference */
export const readStageEngine = readStageEnginePreference

export function storeStageEnginePreference(engine: StageEnginePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, engine)
  } catch {
    // ignore
  }
}

/** @deprecated use storeStageEnginePreference */
export const storeStageEngine = storeStageEnginePreference

export function resolveStageEngine(
  preference: StageEnginePreference,
  autoPick: ResolvedStageEngine | null,
): ResolvedStageEngine {
  if (preference === 'extend' || preference === 'hifi') return preference
  return autoPick ?? 'extend'
}
