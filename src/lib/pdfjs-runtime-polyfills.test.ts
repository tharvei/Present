import { describe, expect, it } from 'vitest'
import { ensurePdfjsRuntimePolyfills } from './pdfjs-runtime-polyfills'

describe('pdfjs-runtime-polyfills', () => {
  it('provides Math.sumPrecise when the host runtime lacks it', () => {
    const math = Math as Math & { sumPrecise?: (values: ArrayLike<number>) => number }
    const previous = math.sumPrecise
    // Force the polyfill path even if the host already implements it.
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete (math as { sumPrecise?: unknown }).sumPrecise
    ensurePdfjsRuntimePolyfills()
    expect(typeof math.sumPrecise).toBe('function')
    expect(math.sumPrecise!([1, 2, 3.5])).toBe(6.5)
    if (previous) math.sumPrecise = previous
    else ensurePdfjsRuntimePolyfills()
  })
})
