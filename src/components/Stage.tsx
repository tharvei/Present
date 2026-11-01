import { CameoSlot, DEFAULT_CAMEO } from './CameoSlot'
import { SlideView } from './SlideView'
import type { Presentation } from '@/lib/pptx/types'

type Props = {
  presentation: Presentation
  currentIndex: number
}

export function Stage({ presentation, currentIndex }: Props) {
  const slide = presentation.slides[currentIndex]
  if (!slide) return null

  const aspect = presentation.size.width / presentation.size.height

  return (
    <div className="stage" aria-label={`Stage — ${slide.name}`}>
      <div className="stage-frame" style={{ aspectRatio: `${aspect}` }}>
        <SlideView slide={slide} size={presentation.size} />
        {/* Cameo hook: enable via DEFAULT_CAMEO.enabled when camera work lands. */}
        <CameoSlot config={DEFAULT_CAMEO} />
      </div>
    </div>
  )
}
