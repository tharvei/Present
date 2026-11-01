import JSZip from 'jszip'
import { XMLParser } from 'fast-xml-parser'
import type {
  ImageShape,
  Paragraph,
  Presentation,
  Rgb,
  Slide,
  SlideShape,
  SlideSize,
  TextRun,
  TextShape,
} from './types'

type XmlNode = Record<string, unknown>

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  isArray: (name) =>
    ['sldId', 'sp', 'pic', 'p', 'r', 'br', 'Relationship', 'solidFill', 'srgbClr', 'schemeClr'].includes(
      name,
    ),
})

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return []
  return Array.isArray(value) ? value : [value]
}

function asNode(value: unknown): XmlNode {
  return value && typeof value === 'object' ? (value as XmlNode) : {}
}

function attr(node: XmlNode, key: string): string {
  const value = node[key]
  return value == null ? '' : String(value)
}

function num(value: unknown, fallback = 0): number {
  if (value == null || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function schemeToRgb(scheme: string | undefined): Rgb | undefined {
  // Minimal theme fallback — enough for readable slides without full theme parse.
  switch (scheme) {
    case 'dk1':
    case 'tx1':
      return { r: 33, g: 33, b: 33 }
    case 'lt1':
    case 'bg1':
      return { r: 255, g: 255, b: 255 }
    case 'dk2':
    case 'tx2':
      return { r: 68, g: 68, b: 68 }
    case 'lt2':
    case 'bg2':
      return { r: 242, g: 242, b: 242 }
    case 'accent1':
      return { r: 68, g: 114, b: 196 }
    case 'accent2':
      return { r: 237, g: 125, b: 49 }
    case 'accent3':
      return { r: 165, g: 165, b: 165 }
    case 'accent4':
      return { r: 255, g: 192, b: 0 }
    case 'accent5':
      return { r: 91, g: 155, b: 213 }
    case 'accent6':
      return { r: 112, g: 173, b: 71 }
    default:
      return undefined
  }
}

function parseColor(node: unknown): Rgb | undefined {
  const n = asNode(node)
  const srgb = asArray(n.srgbClr)[0]
  if (srgb) {
    const hex = attr(asNode(srgb), '@_val')
    if (/^[0-9a-fA-F]{6}$/.test(hex)) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
      }
    }
  }
  const scheme = asArray(n.schemeClr)[0]
  if (scheme) {
    return schemeToRgb(attr(asNode(scheme), '@_val'))
  }
  return undefined
}

function parseSolidFill(parent: unknown): Rgb | undefined {
  const solid = asArray(asNode(parent).solidFill)[0]
  return parseColor(solid)
}

function parseXfrm(spPr: unknown) {
  const xfrm = asNode(asNode(spPr).xfrm)
  const off = asNode(xfrm.off)
  const ext = asNode(xfrm.ext)
  return {
    x: num(off['@_x']),
    y: num(off['@_y']),
    w: num(ext['@_cx'], 1),
    h: num(ext['@_cy'], 1),
    rotation: num(xfrm['@_rot']) / 60000,
  }
}

function parseParagraphs(txBody: unknown): Paragraph[] {
  const body = asNode(txBody)
  if (!txBody) return []
  return asArray(body.p).map((raw) => {
    const p = asNode(raw)
    const pPr = asNode(p.pPr)
    const align = (attr(pPr, '@_algn') as Paragraph['align']) || 'l'
    const runs: TextRun[] = []

    for (const childRaw of asArray(p.r)) {
      const child = asNode(childRaw)
      const rPr = asNode(child.rPr)
      const text = String(child.t ?? '')
      if (!text) continue
      const sz = num(rPr['@_sz'])
      runs.push({
        text,
        bold: rPr['@_b'] === '1' || rPr['@_b'] === true,
        italic: rPr['@_i'] === '1' || rPr['@_i'] === true,
        underline: Boolean(rPr.u),
        sizePt: sz ? sz / 100 : undefined,
        color: parseSolidFill(rPr) ?? parseColor(rPr),
        fontFamily: attr(asNode(rPr.latin), '@_typeface') || undefined,
      })
    }

    if (runs.length === 0 && asArray(p.br).length > 0) {
      runs.push({ text: '\n' })
    }

    return { runs, align }
  })
}

function mimeFromPath(partPath: string): string {
  const lower = partPath.toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.gif')) return 'image/gif'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.emf') || lower.endsWith('.wmf')) return 'application/octet-stream'
  return 'application/octet-stream'
}

async function loadRelationships(zip: JSZip, relsPath: string): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  const file = zip.file(relsPath)
  if (!file) return map
  const xml = asNode(parser.parse(await file.async('text')))
  const relationships = asNode(xml.Relationships)
  for (const relRaw of asArray(relationships.Relationship)) {
    const rel = asNode(relRaw)
    const id = attr(rel, '@_Id')
    const target = attr(rel, '@_Target')
    if (id && target) map.set(id, target)
  }
  return map
}

function resolvePart(slidePath: string, target: string): string {
  if (target.startsWith('/')) return target.replace(/^\//, '')
  const base = slidePath.split('/').slice(0, -1).join('/')
  const parts = `${base}/${target}`.split('/')
  const out: string[] = []
  for (const part of parts) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

async function parseSlide(zip: JSZip, slidePath: string, index: number): Promise<Slide> {
  const file = zip.file(slidePath)
  if (!file) {
    return { id: `slide-${index}`, index, name: `Slide ${index + 1}`, shapes: [] }
  }

  const xml = asNode(parser.parse(await file.async('text')))
  const sldRoot = asNode(xml.sld)
  const sld = asNode(xml.cSld ?? sldRoot.cSld ?? xml)
  const bgNode = asNode(sld.bg)
  const bg = parseSolidFill(bgNode.bgPr ?? bgNode)

  const relsPath = `${slidePath.replace('ppt/slides/', 'ppt/slides/_rels/')}.rels`
  const rels = await loadRelationships(zip, relsPath)

  const spTree = asNode(sld.spTree)
  const shapes: SlideShape[] = []
  let shapeSeq = 0

  for (const spRaw of asArray(spTree.sp)) {
    const sp = asNode(spRaw)
    const nvSpPr = asNode(sp.nvSpPr)
    const cNvPr = asNode(nvSpPr.cNvPr)
    const spPr = sp.spPr
    const geom = parseXfrm(spPr)
    const fill = parseSolidFill(spPr)
    const txBody = sp.txBody
    const paragraphs = parseParagraphs(txBody)
    const id = attr(cNvPr, '@_id') || `shape-${shapeSeq++}`
    const name = attr(cNvPr, '@_name') || id

    if (paragraphs.some((p) => p.runs.some((r) => r.text.trim().length > 0))) {
      const bodyPr = asNode(asNode(txBody).bodyPr)
      const textShape: TextShape = {
        kind: 'text',
        id,
        ...geom,
        fill,
        paragraphs,
        verticalAlign: (attr(bodyPr, '@_anchor') as TextShape['verticalAlign']) || 't',
      }
      shapes.push(textShape)
    } else if (fill) {
      shapes.push({
        kind: 'rect',
        id: `${id}-fill`,
        ...geom,
        fill,
      })
    } else if (name.toLowerCase().includes('title') || name.toLowerCase().includes('content')) {
      shapes.push({
        kind: 'text',
        id,
        ...geom,
        paragraphs: [{ runs: [] }],
      })
    }
  }

  for (const picRaw of asArray(spTree.pic)) {
    const pic = asNode(picRaw)
    const nvPicPr = asNode(pic.nvPicPr)
    const cNvPr = asNode(nvPicPr.cNvPr)
    const spPr = pic.spPr
    const blip = asNode(asNode(pic.blipFill).blip)
    const embed = attr(blip, '@_embed')
    const target = rels.get(embed)
    if (!target) continue
    const partPath = resolvePart(slidePath, target)
    const media = zip.file(partPath)
    if (!media) continue
    const bytes = await media.async('base64')
    const mime = mimeFromPath(partPath)
    if (mime === 'application/octet-stream') continue
    const image: ImageShape = {
      kind: 'image',
      id: attr(cNvPr, '@_id') || `img-${shapeSeq++}`,
      ...parseXfrm(spPr),
      src: `data:${mime};base64,${bytes}`,
    }
    shapes.push(image)
  }

  return {
    id: `slide-${index}`,
    index,
    name: `Slide ${index + 1}`,
    background: bg ?? { r: 255, g: 255, b: 255 },
    shapes,
  }
}

async function readSlideSize(zip: JSZip): Promise<SlideSize> {
  const presentation = zip.file('ppt/presentation.xml')
  if (!presentation) return { width: 12192000, height: 6858000 }
  const xml = asNode(parser.parse(await presentation.async('text')))
  const sldSz = asNode(asNode(xml.presentation).sldSz)
  return {
    width: num(sldSz['@_cx'], 12192000),
    height: num(sldSz['@_cy'], 6858000),
  }
}

function relationshipIdFromSlideRef(sld: XmlNode): string {
  for (const [key, value] of Object.entries(sld)) {
    if (typeof value === 'string' && /^rId\d+$/i.test(value)) return value
    if (key.toLowerCase().includes('id') && typeof value === 'string' && /^rId\d+$/i.test(value)) {
      return value
    }
  }
  return attr(sld, '@_id')
}

async function listSlidePaths(zip: JSZip): Promise<string[]> {
  const presentation = zip.file('ppt/presentation.xml')
  const fallback = () =>
    Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)/i)?.[1] ?? 0)
        const nb = Number(b.match(/slide(\d+)/i)?.[1] ?? 0)
        return na - nb
      })

  if (!presentation) return fallback()

  const xml = asNode(parser.parse(await presentation.async('text')))
  const sldIdLst = asNode(asNode(xml.presentation).sldIdLst)
  const sldIds = asArray(sldIdLst.sldId)
  const rels = await loadRelationships(zip, 'ppt/_rels/presentation.xml.rels')

  const paths: string[] = []
  for (const sldRaw of sldIds) {
    const sld = asNode(sldRaw)
    const rid = relationshipIdFromSlideRef(sld)
    const found = rels.get(rid)
    if (found) paths.push(resolvePart('ppt/presentation.xml', found))
  }

  return paths.length > 0 ? paths : fallback()
}

export async function parsePptx(
  data: ArrayBuffer,
  meta: { filePath: string; fileName: string },
): Promise<Presentation> {
  const zip = await JSZip.loadAsync(data)
  const size = await readSlideSize(zip)
  const slidePaths = await listSlidePaths(zip)
  const slides: Slide[] = []
  for (let i = 0; i < slidePaths.length; i++) {
    slides.push(await parseSlide(zip, slidePaths[i], i))
  }
  return {
    fileName: meta.fileName,
    filePath: meta.filePath,
    size,
    slides,
  }
}

export function rgbCss(color: Rgb | undefined, fallback = 'transparent'): string {
  if (!color) return fallback
  if (color.a != null) return `rgba(${color.r}, ${color.g}, ${color.b}, ${color.a})`
  return `rgb(${color.r}, ${color.g}, ${color.b})`
}
