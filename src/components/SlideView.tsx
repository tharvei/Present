import type { CSSProperties } from 'react'
import { rgbCss } from '@/lib/pptx/parse'
import type { Slide, SlideShape, SlideSize, TextShape } from '@/lib/pptx/types'

type Props = {
  slide: Slide
  size: SlideSize
  /** When true, shrink typography slightly for filmstrip readability. */
  thumbnail?: boolean
}

function emuPct(value: number, total: number): string {
  return `${(value / total) * 100}%`
}

function alignCss(align: TextShape['paragraphs'][number]['align']): CSSProperties['textAlign'] {
  switch (align) {
    case 'ctr':
      return 'center'
    case 'r':
      return 'right'
    case 'just':
      return 'justify'
    default:
      return 'left'
  }
}

function ShapeNode({ shape, size, thumbnail }: { shape: SlideShape; size: SlideSize; thumbnail?: boolean }) {
  const style: CSSProperties = {
    position: 'absolute',
    left: emuPct(shape.x, size.width),
    top: emuPct(shape.y, size.height),
    width: emuPct(shape.w, size.width),
    height: emuPct(shape.h, size.height),
    transform: shape.rotation ? `rotate(${shape.rotation}deg)` : undefined,
    boxSizing: 'border-box',
    overflow: 'hidden',
  }

  if (shape.kind === 'rect') {
    return <div style={{ ...style, background: rgbCss(shape.fill) }} />
  }

  if (shape.kind === 'image') {
    return (
      <img
        src={shape.src}
        alt=""
        draggable={false}
        style={{ ...style, objectFit: 'contain', pointerEvents: 'none' }}
      />
    )
  }

  const vAlign =
    shape.verticalAlign === 'ctr' ? 'center' : shape.verticalAlign === 'b' ? 'flex-end' : 'flex-start'

  return (
    <div
      style={{
        ...style,
        background: rgbCss(shape.fill, 'transparent'),
        display: 'flex',
        flexDirection: 'column',
        justifyContent: vAlign,
        padding: thumbnail ? '1%' : '2%',
      }}
    >
      {shape.paragraphs.map((p, i) => (
        <p
          key={i}
          style={{
            margin: 0,
            textAlign: alignCss(p.align),
            lineHeight: 1.25,
            whiteSpace: 'pre-wrap',
          }}
        >
          {p.runs.map((run, j) => (
            <span
              key={j}
              style={{
                fontWeight: run.bold ? 700 : 400,
                fontStyle: run.italic ? 'italic' : 'normal',
                textDecoration: run.underline ? 'underline' : 'none',
                fontSize: run.sizePt
                  ? thumbnail
                    ? `${Math.max(6, run.sizePt * 0.35)}px`
                    : `${run.sizePt}pt`
                  : thumbnail
                    ? '8px'
                    : '18pt',
                color: rgbCss(run.color, '#222'),
                fontFamily: run.fontFamily
                  ? `"${run.fontFamily}", "Iowan Old Style", "Palatino Linotype", Palatino, serif`
                  : '"Iowan Old Style", "Palatino Linotype", Palatino, "Source Serif 4", serif',
              }}
            >
              {run.text}
            </span>
          ))}
        </p>
      ))}
    </div>
  )
}

export function SlideView({ slide, size, thumbnail }: Props) {
  const aspect = size.width / size.height
  return (
    <div
      className="slide-view"
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: `${aspect}`,
        background: rgbCss(slide.background, '#fff'),
        overflow: 'hidden',
        contain: 'layout paint',
      }}
    >
      {slide.shapes.map((shape) => (
        <ShapeNode key={shape.id} shape={shape} size={size} thumbnail={thumbnail} />
      ))}
    </div>
  )
}
