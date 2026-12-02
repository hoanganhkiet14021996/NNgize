import type { PlanItem } from '../types'

let n = 0
/** Tạo PlanItem gọn: it('bench_press', 4, 6, 8, 'Chính') */
export function it(exerciseId: string, sets: number, repMin: number, repMax = repMin, block?: string, note?: string): PlanItem {
  n += 1
  return { id: `pi_${exerciseId}_${n}`, exerciseId, sets, repMin, repMax, block, note }
}
