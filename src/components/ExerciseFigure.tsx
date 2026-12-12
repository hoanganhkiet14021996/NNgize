import { useEffect, useId, useRef } from 'react'
import { figureDuration, figureFrame, figurePeakTime } from '../lib/figure2d'

/** Người 2D chuyển động lặp lại cho 1 bài (xem lib/figure2d.ts). Vẽ thẳng bằng SVG, không tải file. */
export default function ExerciseFigure({ exId }: { exId: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const uid = 'fg' + useId().replace(/[^a-zA-Z0-9]/g, '')

  useEffect(() => {
    const svg = ref.current
    if (!svg) return
    // Người dùng tắt chuyển động trong máy → hiện tư thế cuối, đứng yên
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      svg.innerHTML = figureFrame(exId, figurePeakTime(exId), uid)
      return
    }
    const dur = figureDuration(exId)
    const t0 = performance.now()
    let raf = 0
    const loop = (now: number) => {
      svg.innerHTML = figureFrame(exId, ((now - t0) / 1000) % dur, uid)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [exId, uid])

  return (
    <div className="aspect-square overflow-hidden rounded-2xl" style={{ background: 'radial-gradient(120% 90% at 50% 40%, #2c2c31 0%, #1d1d21 100%)' }}>
      <svg
        ref={ref}
        viewBox="12 2 176 194"
        className="block h-full w-full"
        style={{ ['--main' as string]: '#ff453a', ['--sub' as string]: '#ff9f0a' }}
        role="img"
        aria-label="Hình người minh hoạ động tác"
      />
    </div>
  )
}
