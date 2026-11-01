import type { CameoConfig } from '@/lib/cameo'

/**
 * Cameo (presenter camera overlay) — stub for near-term work.
 * Layout slot is reserved; no camera capture in v1.
 */
type Props = {
  config: CameoConfig
}

export function CameoSlot({ config }: Props) {
  if (!config.enabled) return null

  return (
    <div
      className="cameo-slot"
      aria-hidden
      style={{
        left: `${config.x * 100}%`,
        top: `${config.y * 100}%`,
        width: `${config.width * 100}%`,
        height: `${config.height * 100}%`,
      }}
      data-cameo-stub="true"
      title="Cameo — coming soon"
    />
  )
}
