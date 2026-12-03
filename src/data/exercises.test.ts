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
