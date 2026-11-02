/** Cameo — presenter camera overlay on the stage (same window / display). */

export type CameoConfig = {
  enabled: boolean
  /** Normalized top-left of the overlay within the stage (0–1). */
  x: number
  y: number
  /** Normalized width; height follows for a circular cameo. */
  size: number
  mirror: boolean
}

const STORAGE_KEY = 'present.cameoLayout'

export const DEFAULT_CAMEO: CameoConfig = {
  enabled: false,
  x: 0.74,
  y: 0.7,
  /** ~75% of the previous default (0.22 → 0.165). */
  size: 0.165,
  mirror: true,
}

type StoredLayout = Pick<CameoConfig, 'x' | 'y' | 'size' | 'mirror'>

export function readCameoLayout(): StoredLayout {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const { x, y, size, mirror } = DEFAULT_CAMEO
      return { x, y, size, mirror }
    }
    const parsed = JSON.parse(raw) as Partial<StoredLayout>
    return {
      x: clamp01(typeof parsed.x === 'number' ? parsed.x : DEFAULT_CAMEO.x),
      y: clamp01(typeof parsed.y === 'number' ? parsed.y : DEFAULT_CAMEO.y),
      size: clamp(typeof parsed.size === 'number' ? parsed.size : DEFAULT_CAMEO.size, 0.12, 0.4),
      mirror: typeof parsed.mirror === 'boolean' ? parsed.mirror : DEFAULT_CAMEO.mirror,
    }
  } catch {
    const { x, y, size, mirror } = DEFAULT_CAMEO
    return { x, y, size, mirror }
  }
}

export function storeCameoLayout(layout: StoredLayout): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        x: clamp01(layout.x),
        y: clamp01(layout.y),
        size: clamp(layout.size, 0.12, 0.4),
        mirror: layout.mirror,
      }),
    )
  } catch {
    // ignore quota / private mode
  }
}

function clamp01(n: number): number {
  return clamp(n, 0, 1)
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

/** Keep the cameo fully inside the stage given normalized size. */
export function clampCameoPosition(x: number, y: number, size: number): { x: number; y: number } {
  const max = Math.max(0, 1 - size)
  return {
    x: clamp(x, 0, max),
    y: clamp(y, 0, max),
  }
}

/** Margin from stage edges for left snap (normalized). */
const SNAP_INSET = 0.02

/** Bottom-left snap (`<` while Cameo is on). */
export function cameoBottomLeft(size: number): { x: number; y: number } {
  return clampCameoPosition(SNAP_INSET, 1 - size - SNAP_INSET, size)
}

/**
 * Restore default bottom-right (`>` while Cameo is on).
 * Uses DEFAULT_CAMEO x/y, clamped for the current size.
 */
export function cameoBottomRight(size: number): { x: number; y: number } {
  return clampCameoPosition(DEFAULT_CAMEO.x, DEFAULT_CAMEO.y, size)
}
