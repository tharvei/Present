import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

type Props = {
  enabled: boolean
  children: ReactNode
  className?: string
  'aria-label'?: string
}

/** High-visibility presenter pointer over the stage (not laser/drawing). */
export function StagePointer({ enabled, children, className, 'aria-label': ariaLabel }: Props) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!enabled) return
    const rect = e.currentTarget.getBoundingClientRect()
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top })
  }

  function onPointerLeave() {
    setPos(null)
  }

  return (
    <div
      className={`${className ?? ''} ${enabled ? 'stage--pointer-on' : ''}`.trim()}
      aria-label={ariaLabel}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerLeave}
    >
      {children}
      {enabled && pos && (
        <div
          className="stage-pointer"
          style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
          aria-hidden
        />
      )}
    </div>
  )
}
