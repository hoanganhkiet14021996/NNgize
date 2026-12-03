import { describe, expect, it } from 'vitest'
import { fmtNum, parseNum } from './format'

describe('định dạng số (chấm = thập phân, phẩy = hàng nghìn)', () => {
  it('fmtNum', () => {
    expect(fmtNum(1234.5)).toBe('1,234.5')
    expect(fmtNum(62.5)).toBe('62.5')
    expect(fmtNum(12000)).toBe('12,000')
    expect(fmtNum(1.25, 2)).toBe('1.25')
  })
  it('parseNum', () => {
    expect(parseNum('62.5')).toBe(62.5)
    expect(parseNum('1,250')).toBe(1250)
    expect(parseNum('1,250.5')).toBe(1250.5)
    expect(parseNum('62,5')).toBe(62.5)
    expect(parseNum('62,')).toBe(62)
    expect(parseNum('')).toBeUndefined()
    expect(parseNum('abc')).toBeUndefined()
  })
})
