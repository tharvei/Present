import JSZip from 'jszip'
import { assertSafePptxZip } from '@/lib/pptx-zip-guard'
import type { ResolvedStageEngine } from '@/lib/stage-engine'

export type ConnectorHeaviness = {
  slideCount: number
  connectorShapes: number
  slidesWithConnectors: number
  maxConnectorsOnSlide: number
  recommendHiFi: boolean
  reason: string
}

/** Thresholds: title slides stay on Extend; architecture decks tip to Hi‑fi. */
export const HI_FI_CONNECTOR_TOTAL = 8
export const HI_FI_CONNECTORS_ON_ONE_SLIDE = 5
export const HI_FI_SLIDES_WITH_CONNECTORS = 3

/**
 * One-shot PPTX scan for DrawingML connectors (`p:cxnSp`) and bent/curved
 * connector presets. Per-deck — avoids mid-talk engine thrashing.
 */
export async function analyzeConnectorHeaviness(
  source: ArrayBuffer,
): Promise<ConnectorHeaviness> {
  assertSafePptxZip(source)
  const zip = await JSZip.loadAsync(source.slice(0))
  const slideNames = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => slideIndex(a) - slideIndex(b))

  let connectorShapes = 0
  let slidesWithConnectors = 0
  let maxConnectorsOnSlide = 0

  for (const name of slideNames) {
    const file = zip.file(name)
    if (!file) continue
    const xml = await file.async('string')
    const cxnSp = countMatches(xml, /<p:cxnSp\b/g)
    const connectorPresets = countMatches(
      xml,
      /prst="(?:bentConnector\d*|curvedConnector\d*)"/g,
    )
    // cxnSp already embeds presets; take the stronger signal per slide.
    const combined = Math.max(cxnSp, connectorPresets)

    if (combined > 0) {
      slidesWithConnectors += 1
      connectorShapes += combined
      if (combined > maxConnectorsOnSlide) maxConnectorsOnSlide = combined
    }
  }

  const recommendHiFi =
    connectorShapes >= HI_FI_CONNECTOR_TOTAL ||
    maxConnectorsOnSlide >= HI_FI_CONNECTORS_ON_ONE_SLIDE ||
    slidesWithConnectors >= HI_FI_SLIDES_WITH_CONNECTORS

  const reason = recommendHiFi
    ? `connectors=${connectorShapes}, max/slide=${maxConnectorsOnSlide}, slides-with=${slidesWithConnectors}`
    : `light connectors (total=${connectorShapes})`

  return {
    slideCount: slideNames.length,
    connectorShapes,
    slidesWithConnectors,
    maxConnectorsOnSlide,
    recommendHiFi,
    reason,
  }
}

export function autoPickFromHeaviness(report: ConnectorHeaviness): ResolvedStageEngine {
  return report.recommendHiFi ? 'hifi' : 'extend'
}

function countMatches(text: string, re: RegExp): number {
  return text.match(re)?.length ?? 0
}

function slideIndex(name: string): number {
  const m = name.match(/slide(\d+)\.xml$/i)
  return m ? Number(m[1]) : 0
}
