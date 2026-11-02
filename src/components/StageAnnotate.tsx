import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import {
  inkWidthForSlide,
  newStrokeId,
  resolveSlideContentRect,
  slideNormToStagePoint,
  stagePointToSlideNorm,
  type AnnotateMode,
  type AnnotatePoint,
  type AnnotateStroke,
  type SlideContentRect,
} from '@/lib/annotate'

type Props = {
  mode: AnnotateMode
  color: string
  width: number
  /** Current slide — used to drop ephemeral laser/draft when navigating. */
  slideIndex: number
  /** Draw strokes for this slide only (laser is never stored here). */
  strokes: AnnotateStroke[]
  onStrokesChange: (strokes: AnnotateStroke[]) => void
}

type TrailPoint = AnnotatePoint & { t: number }

/**
 * Full-bleed canvas over the stage. Ink is stored in slide-normalized coords and
 * mapped through the contain-fitted slide rect so drawings track resize.
 */
export function StageAnnotate({ mode, color, width, slideIndex, strokes, onStrokesChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strokesRef = useRef(strokes)
  const draftRef = useRef<AnnotateStroke | null>(null)
  const laserTrailRef = useRef<TrailPoint[]>([])
  const colorRef = useRef(color)
  const widthRef = useRef(width)
  const modeRef = useRef(mode)
  const activePointer = useRef<number | null>(null)
  const rafRef = useRef(0)
  const slideRectRef = useRef<SlideContentRect | null>(null)
  const slideIndexRef = useRef(slideIndex)
  /** Slide the in-progress stroke belongs to — commit even if index races. */
  const draftSlideRef = useRef<number | null>(null)

  strokesRef.current = strokes
  colorRef.current = color
  widthRef.current = width
  modeRef.current = mode
  slideIndexRef.current = slideIndex

  // Laser is ephemeral; abandon in-progress draw when the slide changes.
  useEffect(() => {
    laserTrailRef.current = []
    draftRef.current = null
    draftSlideRef.current = null
    activePointer.current = null
  }, [slideIndex])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return

    const measureSlide = () => {
      slideRectRef.current = resolveSlideContentRect(parent)
      return slideRectRef.current
    }

    const paint = () => {
      // Explicit alpha so the overlay clears to transparent over PDF/PPTX bitmaps.
      const ctx = canvas.getContext('2d', { alpha: true })
      if (!ctx) return
      const dpr = window.devicePixelRatio || 1
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const cssW = canvas.clientWidth
      const cssH = canvas.clientHeight
      ctx.clearRect(0, 0, cssW, cssH)

      const slide = measureSlide()

      const all = [...strokesRef.current]
      if (draftRef.current) all.push(draftRef.current)
      for (const stroke of all) {
        drawStroke(ctx, stroke, slide, cssW, cssH, 1)
      }

      const trail = laserTrailRef.current
      if (trail.length > 0) {
        const c = colorRef.current
        const w = inkWidthForSlide(widthRef.current, slide, cssW, cssH)
        ctx.save()
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        for (let i = 1; i < trail.length; i++) {
          const a = slideNormToStagePoint(trail[i - 1], slide)
          const b = slideNormToStagePoint(trail[i], slide)
          const age = i / Math.max(1, trail.length - 1)
          ctx.strokeStyle = withAlpha(c, 0.12 + age * 0.8)
          ctx.lineWidth = w * (0.35 + age * 0.85)
          ctx.shadowColor = c
          ctx.shadowBlur = 10 * age
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(b.x, b.y)
          ctx.stroke()
        }
        const tip = slideNormToStagePoint(trail[trail.length - 1], slide)
        ctx.fillStyle = c
        ctx.shadowBlur = 16
        ctx.beginPath()
        ctx.arc(tip.x, tip.y, Math.max(3.5, w * 0.75), 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }

    const resize = () => {
      const rect = parent.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const w = Math.max(1, Math.floor(rect.width))
      const h = Math.max(1, Math.floor(rect.height))
      const nextW = Math.floor(w * dpr)
      const nextH = Math.floor(h * dpr)
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW
        canvas.height = nextH
        canvas.style.width = `${w}px`
        canvas.style.height = `${h}px`
      }
      measureSlide()
      paint()
    }

    const loop = () => {
      const now = performance.now()
      laserTrailRef.current = laserTrailRef.current.filter((p) => now - p.t < 420)
      paint()
      rafRef.current = requestAnimationFrame(loop)
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(parent)
    rafRef.current = requestAnimationFrame(loop)

    return () => {
      ro.disconnect()
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  useEffect(() => {
    // Ensure committed strokes repaint immediately when the array identity changes.
    draftRef.current = draftRef.current
  }, [strokes])

  function normFromEvent(e: ReactPointerEvent<HTMLCanvasElement>): AnnotatePoint | null {
    const canvas = canvasRef.current
    if (!canvas) return null
    const parent = canvas.parentElement
    if (!parent) return null
    const rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    const slide = resolveSlideContentRect(parent)
    slideRectRef.current = slide
    if (slide.width < 2 || slide.height < 2) return null
    const stageX = e.clientX - rect.left
    const stageY = e.clientY - rect.top
    return stagePointToSlideNorm(stageX, stageY, slide)
  }

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (mode !== 'draw' || e.button !== 0) return
    const pt = normFromEvent(e)
    if (!pt) return
    e.currentTarget.setPointerCapture(e.pointerId)
    activePointer.current = e.pointerId
    draftSlideRef.current = slideIndexRef.current
    draftRef.current = {
      id: newStrokeId(),
      points: [pt],
      color,
      width,
      kind: 'draw',
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const pt = normFromEvent(e)
    if (!pt) return

    if (modeRef.current === 'laser') {
      laserTrailRef.current.push({ ...pt, t: performance.now() })
      if (laserTrailRef.current.length > 56) laserTrailRef.current.shift()
      return
    }

    if (mode !== 'draw' || activePointer.current !== e.pointerId || !draftRef.current) return
    draftRef.current.points.push(pt)
  }

  function endStroke(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (mode !== 'draw' || activePointer.current !== e.pointerId) return
    activePointer.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    const draft = draftRef.current
    const draftSlide = draftSlideRef.current
    draftRef.current = null
    draftSlideRef.current = null
    // Drop the stroke if the slide moved mid-drag (nav during draw).
    if (draft && draft.points.length > 0 && draftSlide === slideIndexRef.current) {
      onStrokesChange([...strokesRef.current, draft])
    }
  }

  function onPointerLeave() {
    if (modeRef.current === 'laser') {
      // trail continues to fade via rAF
    }
  }

  const interactive = mode === 'draw' || mode === 'laser'

  return (
    <canvas
      ref={canvasRef}
      className={`stage-annotate ${mode !== 'off' ? `is-${mode}` : 'is-off'}`}
      aria-hidden={mode === 'off'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endStroke}
      onPointerCancel={endStroke}
      onPointerLeave={onPointerLeave}
      style={{ pointerEvents: interactive ? 'auto' : 'none' }}
    />
  )
}

function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: AnnotateStroke,
  slide: SlideContentRect,
  cssW: number,
  cssH: number,
  alpha: number,
) {
  if (stroke.points.length === 0) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = withAlpha(stroke.color, alpha)
  ctx.lineWidth = inkWidthForSlide(stroke.width, slide, cssW, cssH)
  ctx.beginPath()
  stroke.points.forEach((p, i) => {
    const { x, y } = slideNormToStagePoint(p, slide)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.stroke()
  ctx.restore()
}

function withAlpha(hex: string, alpha: number): string {
  const raw = hex.replace('#', '')
  if (raw.length !== 6) return hex
  const r = Number.parseInt(raw.slice(0, 2), 16)
  const g = Number.parseInt(raw.slice(2, 4), 16)
  const b = Number.parseInt(raw.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
