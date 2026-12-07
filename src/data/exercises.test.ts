import { describe, expect, it } from 'vitest'
import { EXERCISES } from './exercises'

describe('thư viện bài', () => {
  it('id không trùng', () => {
    const ids = EXERCISES.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('có bài máy Smith', () => {
    expect(EXERCISES.filter((e) => e.equipment === 'Máy Smith').length).toBeGreaterThan(5)
  })
})

describe('lịch half marathon theo ngày', async () => {
  const { racePlanOverrides } = await import('./racePlan')
  const days = racePlanOverrides()
  it('đủ 42 ngày 7/12 → 17/1, bài nào cũng có trong thư viện', () => {
    expect(Object.keys(days)).toHaveLength(42)
    const ids = new Set(EXERCISES.map((e) => e.id))
    for (const d of Object.values(days)) for (const x of d.items) expect(ids.has(x.exerciseId)).toBe(true)
    expect(days['2027-01-17'].weekday).toBe(0)
  })
})
