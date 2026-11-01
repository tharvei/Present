/** Hook point for Cameo (presenter camera overlay) — not implemented in v1. */
export type CameoConfig = {
  enabled: boolean
  /** Normalized position of the overlay within the stage (0–1). */
  x: number
  y: number
  width: number
  height: number
  mirror: boolean
}

export const DEFAULT_CAMEO: CameoConfig = {
  enabled: false,
  x: 0.72,
  y: 0.68,
  width: 0.24,
  height: 0.28,
  mirror: true,
}
