import { describe, expect, it } from 'vitest'
import { applyShot, mergeShots, parseRunShot, shotMismatch } from './runShot'

const fitness = `9:41
Sat, Dec 12
Outdoor Run
Open Goal
6:05-7:13AM
Workout Time Distance
1:07:30 10.02KM
Active Calories Total Calories
612CAL 701CAL
Elevation Gain Avg. Pace
24M 6'44"/KM
Avg. Power Avg. Cadence
221W 164SPM
Avg. Heart Rate
148BPM`

describe('đọc ảnh buổi chạy', () => {
  it('Apple Fitness tiếng Anh', () => {
    expect(parseRunShot(fitness, '2026-12-15')).toEqual({ date: '2026-12-12', km: 10.02, sec: 4050, paceSec: 404, hr: 148, kcal: 612, splits: undefined })
  })
  it('dấu phẩy, tiếng Việt, ngày năm trước', () => {
    const s = parseRunShot(`7,02KM 0:45:12\n6’26”/KM 156BPM\n28 thg 12`, '2026-01-05')
    expect(s).toMatchObject({ km: 7.02, sec: 2712, paceSec: 386, hr: 156, date: '2025-12-28' })
  })
  it('Strava: phút:giây, giờ trên thanh trạng thái không bị nhầm', () => {
    const s = parseRunShot(`22:41\nDistance Avg Pace\n7.02 km 6:26 /km\nMoving Time Elevation Gain\n45:12 12 m\nCalories Avg Heart Rate\n590 Cal 156 bpm\nMax Heart Rate\n172 bpm`, '2026-12-15')
    expect(s).toMatchObject({ km: 7.02, sec: 2712, paceSec: 386, hr: 156, kcal: 590 })
  })
  it('từng km, gộp với ảnh tổng', () => {
    const t = parseRunShot(`Splits\nTime Pace Heart Rate Power\n1 06:30 6'30"/KM 141BPM 210W\n2 06:41 6'41"/KM 148BPM 214W\n3 00:30 6'20"/KM 151BPM 220W`, '2026-12-15')
    expect(t.splits).toEqual([
      { n: 1, sec: 390, paceSec: 390, hr: 141 },
      { n: 2, sec: 401, paceSec: 401, hr: 148 },
      { n: 3, sec: 30, paceSec: 380, hr: 151 },
    ])
    expect(t.hr).toBeUndefined()
    const m = mergeShots([parseRunShot(fitness, '2026-12-15'), t])
    expect(m.hr).toBe(148)
    expect(m.splits).toHaveLength(3)
  })
  it('chịu được lỗi đọc chữ nhỏ', () => {
    const t = parseRunShot(`1 06:41 6'41"kmM  1398PM  211w\n6 06:37  637"kM 144BPM  216wW\n9 06:45  645"xkM 147M 219w\n10 06:39  6'39"kM  148sPM ~~ 210W`, '2026-12-15')
    expect(t.splits).toEqual([
      { n: 1, sec: 401, paceSec: 401, hr: 139 },
      { n: 6, sec: 397, paceSec: 397, hr: 144 },
      { n: 9, sec: 405, paceSec: 405, hr: 147 },
      { n: 10, sec: 399, paceSec: 399, hr: 148 },
    ])
    expect(parseRunShot(`1:07:30 10.02km\n164spm 6'44" Km\n148BPM`, '2026-12-15')).toMatchObject({ km: 10.02, sec: 4050, paceSec: 404, hr: 148 })
  })
  it('mất dấu chấm và cảnh báo số không khớp', () => {
    expect(parseRunShot(`1002KM 1:07:30 6'44"/KM`, '2026-12-15').km).toBe(10.02)
    expect(shotMismatch({ km: 10, sec: 4050, paceSec: 404 })).toBe(false)
    expect(shotMismatch({ km: 16, sec: 4050, paceSec: 404 })).toBe(true)
  })
  it('ảnh thiếu số nào thì giữ số đã nhập', () => {
    expect(applyShot({ kind: 'easy', hr: 140 }, { km: 5, sec: 1830 })).toMatchObject({ kind: 'easy', hr: 140, km: 5, minutes: 31, sec: 1830 })
  })
  it('ảnh không phải buổi chạy → trống', () => {
    expect(Object.values(parseRunShot('Xin chào\nabc', '2026-12-15')).every((v) => v === undefined)).toBe(true)
  })
})
