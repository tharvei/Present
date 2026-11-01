/** EMU = English Metric Unit; 914400 EMUs = 1 inch. */
export type Emu = number

export type Rgb = { r: number; g: number; b: number; a?: number }

export type SlideSize = {
  width: Emu
  height: Emu
}

export type TextRun = {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  sizePt?: number
  color?: Rgb
  fontFamily?: string
}

export type Paragraph = {
  runs: TextRun[]
  align?: 'l' | 'ctr' | 'r' | 'just'
}

export type ShapeBase = {
  id: string
  x: Emu
  y: Emu
  w: Emu
  h: Emu
  fill?: Rgb
  rotation?: number
}

export type TextShape = ShapeBase & {
  kind: 'text'
  paragraphs: Paragraph[]
  verticalAlign?: 't' | 'ctr' | 'b'
}

export type ImageShape = ShapeBase & {
  kind: 'image'
  /** data URL */
  src: string
}

export type RectShape = ShapeBase & {
  kind: 'rect'
}

export type SlideShape = TextShape | ImageShape | RectShape

export type Slide = {
  id: string
  index: number
  name: string
  background?: Rgb
  shapes: SlideShape[]
}

export type Presentation = {
  fileName: string
  filePath: string
  size: SlideSize
  slides: Slide[]
}

/** Hook point for Cameo (camera overlay) — not implemented in v1. */
export type CameoConfig = {
  enabled: boolean
  /** Normalized position of the overlay within the stage (0–1). */
  x: number
  y: number
  width: number
  height: number
  mirror: boolean
}
