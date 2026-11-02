import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  cameoBottomLeft,
  cameoBottomRight,
  clampCameoPosition,
  readCameoLayout,
  storeCameoLayout,
  type CameoConfig,
} from '@/lib/cameo'

type Props = {
  enabled: boolean
  onDenied?: (message: string) => void
}

/**
 * Presenter camera PiP on the stage. Absolute overlay only — does not change
 * fit-page / stage fill, and never moves the window to another display.
 */
export function CameoSlot({ enabled, onDenied }: Props) {
  const [config, setConfig] = useState<CameoConfig>(() => ({
    ...readCameoLayout(),
    enabled: false,
  }))
  const videoRef = useRef<HTMLVideoElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)
  const onDeniedRef = useRef(onDenied)
  onDeniedRef.current = onDenied

  useEffect(() => {
    if (!enabled) {
      stopStream(streamRef)
      if (videoRef.current) videoRef.current.srcObject = null
      setConfig((c) => ({ ...c, enabled: false }))
      return
    }

    let cancelled = false

    async function start() {
      try {
        if (window.present?.requestCameraAccess) {
          const allowed = await window.present.requestCameraAccess()
          if (!allowed) {
            throw new Error('Camera permission denied.')
          }
        }
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API unavailable.')
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
        })
        if (cancelled) {
          stopTracks(stream)
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play().catch(() => undefined)
        }
        setConfig((c) => ({ ...c, enabled: true }))
      } catch (err) {
        stopStream(streamRef)
        if (videoRef.current) videoRef.current.srcObject = null
        setConfig((c) => ({ ...c, enabled: false }))
        const message =
          err instanceof Error ? err.message : 'Camera unavailable. Cameo turned off.'
        onDeniedRef.current?.(message)
      }
    }

    void start()
    return () => {
      cancelled = true
      stopStream(streamRef)
    }
  }, [enabled])

  useEffect(() => {
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream || !config.enabled) return
    if (video.srcObject !== stream) {
      video.srcObject = stream
      void video.play().catch(() => undefined)
    }
  }, [config.enabled])

  // `<` → bottom-left, `>` → default bottom-right (only while Cameo is showing).
  useEffect(() => {
    if (!enabled) return

    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false
      if (target.isContentEditable) return true
      const tag = target.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
    }

    function onKey(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key !== '<' && e.key !== '>') return
      e.preventDefault()
      setConfig((c) => {
        const next = e.key === '<' ? cameoBottomLeft(c.size) : cameoBottomRight(c.size)
        const layout = { x: next.x, y: next.y, size: c.size, mirror: c.mirror }
        storeCameoLayout(layout)
        return { ...c, ...next }
      })
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    const node = rootRef.current
    if (!node) return
    e.preventDefault()
    e.stopPropagation()
    node.setPointerCapture(e.pointerId)
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: config.x,
      originY: config.y,
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    const stage = rootRef.current?.offsetParent as HTMLElement | null
    if (!drag || drag.pointerId !== e.pointerId || !stage) return
    e.preventDefault()
    e.stopPropagation()
    const rect = stage.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const dx = (e.clientX - drag.startX) / rect.width
    const dy = (e.clientY - drag.startY) / rect.height
    const next = clampCameoPosition(drag.originX + dx, drag.originY + dy, config.size)
    setConfig((c) => ({ ...c, ...next }))
  }

  function endDrag(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null
    try {
      rootRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      // already released
    }
    setConfig((c) => {
      storeCameoLayout({ x: c.x, y: c.y, size: c.size, mirror: c.mirror })
      return c
    })
  }

  if (!enabled) return null

  return (
    <div
      ref={rootRef}
      className={`cameo-slot ${config.mirror ? 'is-mirrored' : ''} ${config.enabled ? 'is-live' : 'is-pending'}`}
      style={{
        left: `${config.x * 100}%`,
        top: `${config.y * 100}%`,
        width: `${config.size * 100}%`,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      title="Drag to reposition · < bottom-left · > bottom-right"
      role="group"
      aria-label="Cameo camera"
    >
      <video ref={videoRef} className="cameo-video" playsInline muted autoPlay />
    </div>
  )
}

function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop()
}

function stopStream(ref: { current: MediaStream | null }) {
  if (ref.current) {
    stopTracks(ref.current)
    ref.current = null
  }
}
