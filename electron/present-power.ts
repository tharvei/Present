/**
 * Keep display awake while presenting fullscreen with a deck open.
 * Windowed mode does not hold a blocker. Uses Electron powerSaveBlocker → IOPM on macOS.
 */
import { powerSaveBlocker } from 'electron'

export type PresentPowerStatus = {
  active: boolean
  blockerId: number | null
  type: 'prevent-display-sleep' | null
}

const BLOCKER_TYPE = 'prevent-display-sleep' as const

let blockerId: number | null = null

export function getPresentPowerStatus(): PresentPowerStatus {
  if (blockerId === null) {
    return { active: false, blockerId: null, type: null }
  }
  const active = powerSaveBlocker.isStarted(blockerId)
  if (!active) {
    blockerId = null
    return { active: false, blockerId: null, type: null }
  }
  return { active: true, blockerId, type: BLOCKER_TYPE }
}

/** Start display-sleep prevention (idempotent). */
export function startPresentPowerBlocker(): PresentPowerStatus {
  if (blockerId !== null && powerSaveBlocker.isStarted(blockerId)) {
    return getPresentPowerStatus()
  }
  blockerId = powerSaveBlocker.start(BLOCKER_TYPE)
  return getPresentPowerStatus()
}

/** Stop display-sleep prevention (idempotent). */
export function stopPresentPowerBlocker(): PresentPowerStatus {
  if (blockerId !== null) {
    try {
      if (powerSaveBlocker.isStarted(blockerId)) {
        powerSaveBlocker.stop(blockerId)
      }
    } catch {
      // Best-effort release on quit / teardown.
    }
    blockerId = null
  }
  return getPresentPowerStatus()
}

/**
 * Renderer reports keep-awake intent (deck open ∧ fullscreen).
 * true → block display sleep; false → release.
 */
export function setPresentingActive(active: boolean): PresentPowerStatus {
  return active ? startPresentPowerBlocker() : stopPresentPowerBlocker()
}
