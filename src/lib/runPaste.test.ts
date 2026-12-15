import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { parseRunList, planImport, runLine } from './runPaste'

const text = `Đây là danh sách:
\`\`\`
2026-11-22 | long | - | 2:07:40 | - | - | -
| 2026-11-30 | easy | 8.71 km | 1:03:16 | 7:16/km | 142 bpm | - |
2026-12-01 | easy | 6.03 km | 43:18 | - | - | 410 kcal
2026-12-02 | easy | - | - | - | - | -
2026-13-40 | easy | 5 km | 30:00 | - | - | -
\`\`\``
const sess = (id: string, date: string, run: Session['run']): Session => ({ id, date, type: 'run', title: 'Chạy', status: 'done', entries: [], run })

describe('dán danh sách buổi chạy', () => {
  it('đọc đúng từng cột, bỏ dòng trống số và ngày sai', () => {
    expect(parseRunList(text)).toEqual([
      { date: '2026-11-22', kind: 'long', sec: 7660 },
      { date: '2026-11-30', kind: 'easy', km: 8.71, sec: 3796, paceSec: 436, hr: 142 },
      { date: '2026-12-01', kind: 'easy', km: 6.03, sec: 2598, paceSec: 431, kcal: 410 },
    ])
    expect(runLine(parseRunList(text)[1])).toBe('8.71 km, 1:03:16, 7:16/km, tim 142')
  })
  it('buổi đã có cùng ngày: bổ sung, giữ số cũ; dán lại lần 2 → không đổi', () => {
    const list = parseRunList(text)
    const old = sess('a', '2026-11-30', { kind: 'zone2', minutes: 60, kcal: 500 })
    const rows = planImport(list, [old])
    expect(rows.map((r) => r.state)).toEqual(['new', 'update', 'new'])
    expect(rows[1].next).toMatchObject({ kind: 'zone2', minutes: 63, km: 8.71, hr: 142, kcal: 500 })
    const again = rows.map((r, i) => sess(String(i), r.run.date, r.next))
    expect(planImport(list, again).every((r) => r.state === 'same')).toBe(true)
  })
  it('2 buổi cùng ngày không ghi đè lên nhau', () => {
    const list = parseRunList('2026-12-01 | easy | 5 km | 30:00\n2026-12-01 | easy | 3 km | 20:00')
    expect(planImport(list, [sess('a', '2026-12-01', {})]).map((r) => r.state)).toEqual(['update', 'new'])
  })
})
