/** Stage paint engine preference + resolved runtime choice. */

export type StageEnginePreference = 'auto' | 'extend' | 'hifi' | 'raster'
/** Concrete engine that paints the stage. */
export type ResolvedStageEngine = 'extend' | 'hifi' | 'raster'

/** @deprecated use StageEnginePreference — kept as alias for call sites. */
export type StageEngine = StageEnginePreference

const STORAGE_KEY = 'present.stageEngine'

export function readStageEnginePreference(): StageEnginePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'auto' || raw === 'hifi' || raw === 'extend' || raw === 'raster') return raw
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
  if (preference === 'extend' || preference === 'hifi' || preference === 'raster') return preference
  // Auto never picks Raster — LibreOffice is an explicit opt-in (slow, install required).
  if (autoPick === 'hifi') return 'hifi'
  return 'extend'
}
