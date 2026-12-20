import { describe, expect, it } from 'vitest'
import { applyShot, mergeShots, missingSplits, parseRunShot, shotMismatch } from './runShot'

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
  it('ảnh Splits thật của Fitness: không lấy đồng hồ máy làm thời gian, không sót km 5', () => {
    const s = parseRunShot(`20:24 :2!, 4G 0
Splits X
1 Kilometer

Pace Heart Rate Power Cadence
1 7'07"/KM 1298PM 159w 165sPM
2 6'56"/KM 1418PM 161w 161sPm
3 6'21"'/KM 148BPM 173w 148spPm
4 5'22"/kKm 1678PM 209w 168sPM
5 511" /km 172BPM 213w 169spPm
6 5'30"/kKm 1738PM 210w 164sPMm
7 5'08'"/km 1768PM 216w 169sPm
8 15'20"/km 132BPM 72w 96sPM
9 18'38"/kM 1108PM 57w 78SPM`, '2026-12-15')
    expect(s.splits?.map((x) => [x.paceSec, x.hr])).toEqual([[427, 129], [416, 141], [381, 148], [322, 167], [311, 172], [330, 173], [308, 176], [920, 132], [1118, 110]])
    expect({ ...s, splits: undefined }).toEqual({ date: undefined, splits: undefined })
    // Chỉ up 1 ảnh Splits Fitness (chưa có km/thời gian): tự cộng ra km, phút, pace TB và nhịp tim TB
    const fromSplitsOnly = applyShot({ kind: 'easy' }, s)
    expect(fromSplitsOnly).toMatchObject({ km: 9, minutes: 76, sec: 4533, paceSec: 504, hr: 140 })
    // Thêm vào buổi 8.02 km đã có: km 9 chỉ 20 m, nhịp tim cả buổi tính từ từng km
    const r = applyShot({ km: 8.02, minutes: 58, sec: 3456, paceSec: 431 }, s)
    expect(r).toMatchObject({ km: 8.02, sec: 3456, paceSec: 431, hr: 149 })
    expect(r.splits?.[8]).toMatchObject({ sec: 22, paceSec: 1118 })
    expect(missingSplits(s.splits?.filter((x) => x.n !== 5))).toEqual([5])
  })
  it('ảnh Splits thật của Strava (half 22/11): sót dấu hai chấm, dòng cuối 0.9', () => {
    const raw = `23:33 49 HR
Km Pace Elev HR
1 550 0 145
2 530 0 163
3 5:37 1 166
4 528 0 168
5 536 -1 171
6 5:38 0 173
7 557 0 172
8 616 0 169
9 552 0 174
10 6:31 0 172
11 6:00 0 172
12 6:00 0 174
13 645 0 172
14 555 0 174
15 647 0 173
16 616 0 176
17 544 0 177
18 632 0 175
19 7:06 0 172
20 711 0 173
09 545 0 181
Pace
4:00
5:00`
    const s = mergeShots([parseRunShot(raw, '2026-12-15'), parseRunShot(raw.replace('09 545', '0.9 5:45'), '2026-12-15')])
    expect(s.splits).toHaveLength(21)
    expect(s.splits?.at(-1)).toEqual({ n: 21, sec: 311, paceSec: 345, hr: 181 })
    expect(s.sec).toBeUndefined()
    // Buổi trống: cộng từng km ra đúng ~2:07:40
    const r = applyShot({ kind: 'long' }, s)
    expect(r.km).toBe(20.9)
    expect(Math.abs(r.sec! - 7660)).toBeLessThan(5)
    expect(r.hr).toBe(171)
    // Đã nhập 21.1 km: giữ số của người dùng
    expect(applyShot({ km: 21.1, minutes: 128, sec: 7660, paceSec: 363 }, s)).toMatchObject({ km: 21.1, sec: 7660, paceSec: 363 })
  })
  it('ảnh Splits có cả cột Time + Pace (km cuối lẻ): tự tính ra km lẻ, phút, pace TB và nhịp tim TB', () => {
    const raw = `Splits
1 Kilometer
Time Pace Heart Rate Power
1 06:43 6'43"/KM 126BPM 165W
2 06:33 6'33"/KM 143BPM 172W
3 06:43 6'43"/KM 144BPM 166W
4 06:35 6'35"/KM 147BPM 170W
5 07:35 7'35"/KM 145BPM 162W
6 07:09 7'09"/KM 146BPM 160W
7 06:59 6'59"/KM 146BPM 160W
8 07:39 7'39"/KM 146BPM 155W
9 07:20 10'12"/KM 134BPM 139W`
    const s = parseRunShot(raw, '2026-12-20')
    const r = applyShot({ kind: 'easy' }, s)
    expect(r).toMatchObject({ km: 8.72, minutes: 63, sec: 3796, paceSec: 435, hr: 142 })
  })
  it('ảnh thiếu số nào thì giữ số đã nhập', () => {
    expect(applyShot({ kind: 'easy', hr: 140 }, { km: 5, sec: 1830 })).toMatchObject({ kind: 'easy', hr: 140, km: 5, minutes: 31, sec: 1830 })
  })
  it('ảnh không phải buổi chạy → trống', () => {
    expect(Object.values(parseRunShot('Xin chào\nabc', '2026-12-15')).every((v) => v === undefined)).toBe(true)
  })
})
