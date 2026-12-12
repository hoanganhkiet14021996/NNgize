import { describe, expect, it } from 'vitest'
import { figureDuration, figureFrame, figurePeakTime, hasFigure } from './figure2d'

describe('người 2D', () => {
  const ids = ['goblet_squat', 'biceps_curl', 'lateral_raise']

  it('có hình cho 3 bài, bài khác thì không', () => {
    for (const id of ids) expect(hasFigure(id)).toBe(true)
    expect(hasFigure('bench_press')).toBe(false)
  })

  it('vẽ ra SVG hợp lệ ở tư thế đầu và cuối, có tô cơ chính', () => {
    for (const id of ids) {
      for (const t of [0, figurePeakTime(id)]) {
        const svg = figureFrame(id, t, 'x')
        expect(svg).toContain('<path')
        expect(svg).toContain('var(--main)')
        expect(svg).not.toContain('NaN')
      }
      expect(figureDuration(id)).toBeGreaterThan(1)
    }
  })
})
