import { describe, expect, it, test } from 'vitest'
import { findExercise } from '../data/exercises'
import { samplePlan } from '../data/samplePlan'
import type { Session } from '../types'
import { mondayOf, parsePace } from './date'
import { checkRun, pickableDays, cycleWeek, deloadSets, e1rm, estimateMinutes, muscleLoad, exerciseHistory, isDeload, lastPerformance, planDayFor, dayActivities, matchActivities, records, sessionPRs, suggest, weekDays, weekSummary, exerciseSeries, periodSummary, monthStat, sessionProgress } from './training'

const bench = findExercise('bench_press')!
const pushup = findExercise('push_up')!
const item = { sets: 3, repMin: 6, repMax: 8 }

const sess = (id: string, date: string, sets: [number, number][], ex = 'bench_press'): Session => ({
  id,
  date,
  type: 'strength',
  title: 't',
  status: 'done',
  startedAt: 1,
  entries: [{ id: 'e' + id, exerciseId: ex, sets: sets.map(([w, r], i) => ({ id: `${id}${i}`, weight: w, reps: r, done: true })) }],
})

describe('chu kỳ', () => {
  const plan = { ...samplePlan('2026-11-30'), deloadWeek: 4 } // Thứ 2; bật chu kỳ để thử
  test('tuần 1..4 rồi quay lại', () => {
    expect(cycleWeek(plan, '2026-11-30')).toBe(1)
    expect(cycleWeek(plan, '2026-12-06')).toBe(1) // CN cùng tuần
    expect(cycleWeek(plan, '2026-12-07')).toBe(2)
    expect(cycleWeek(plan, '2026-12-21')).toBe(4)
    expect(isDeload(plan, '2026-12-21')).toBe(true)
    expect(cycleWeek(plan, '2026-12-28')).toBe(1)
    expect(cycleWeek(plan, '2026-11-01')).toBe(1) // trước ngày bắt đầu
  })
  test('deload giảm 40% set', () => {
    expect(deloadSets(4, 40)).toBe(2)
    expect(deloadSets(3, 40)).toBe(2)
    expect(deloadSets(1, 40)).toBe(1)
  })
  test('mondayOf', () => {
    expect(mondayOf('2026-12-06')).toBe('2026-11-30')
    expect(mondayOf('2026-12-01')).toBe('2026-11-30')
  })
})

describe('gợi ý tạ', () => {
  test('lần đầu', () => {
    expect(suggest(bench, item, undefined).progress).toBe('new')
  })
  test('đủ rep mọi set → tăng tạ', () => {
    const last = lastPerformance([sess('a', '2026-11-01', [[60, 8], [60, 8], [60, 8]])], 'bench_press')
    const s = suggest(bench, item, last)
    expect(s.weight).toBe(62.5)
    expect(s.reps).toBe(6)
    expect(s.progress).toBe('up')
  })
  test('chưa đủ rep → giữ tạ, +1 rep', () => {
    const last = lastPerformance([sess('a', '2026-11-01', [[60, 8], [60, 7], [60, 6]])], 'bench_press')
    const s = suggest(bench, item, last)
    expect(s.weight).toBe(60)
    expect(s.reps).toBe(7)
  })
  test('thiếu set → không tăng', () => {
    const last = lastPerformance([sess('a', '2026-11-01', [[60, 8], [60, 8]])], 'bench_press')
    expect(suggest(bench, item, last).weight).toBe(60)
  })
  test('deload ~90%', () => {
    const last = lastPerformance([sess('a', '2026-11-01', [[60, 8]])], 'bench_press')
    expect(suggest(bench, item, last, true).weight).toBe(55)
  })
  test('bài không tạ → +1 rep', () => {
    const last = lastPerformance([sess('a', '2026-11-01', [[0, 12]], 'push_up')], 'push_up')
    expect(suggest(pushup, { sets: 2, repMin: 0, repMax: 0 }, last).reps).toBe(13)
  })
  test('lấy buổi mới nhất, bỏ buổi đang tập', () => {
    const ss = [sess('a', '2026-11-01', [[50, 8]]), sess('b', '2026-11-08', [[55, 8]]), sess('c', '2026-11-15', [[57.5, 8]])]
    expect(lastPerformance(ss, 'bench_press', { excludeSessionId: 'c' })?.sessionId).toBe('b')
  })
})

describe('chỉ số', () => {
  test('e1rm Epley', () => {
    expect(e1rm(100, 1)).toBe(100)
    expect(e1rm(60, 8)).toBe(76)
  })
  test('kỷ lục và PR', () => {
    const ss = [sess('a', '2026-11-01', [[60, 8]]), sess('b', '2026-11-08', [[62.5, 6]])]
    const r = records(exerciseHistory(ss, 'bench_press'))
    expect(r.topWeight?.value).toBe(62.5)
    expect(sessionPRs(ss, ss[1], (id) => findExercise(id))).toEqual(['Bench press: tạ nặng nhất 62.5kg'])
  })
  test('tuần: đếm buổi + set theo nhóm cơ', () => {
    const plan = samplePlan('2026-11-30')
    const run: Session = { id: 'r', date: '2026-12-01', type: 'run', title: 'z2', status: 'done', entries: [], run: { minutes: 40, km: 6.5 } }
    const days = weekDays(plan, [sess('a', '2026-11-30', [[60, 8], [60, 8]]), run], '2026-11-30', '2026-12-03')
    expect(days[0].state).toBe('done')
    expect(days[2].state).toBe('missed') // T4 chân, chưa tập
    const w = weekSummary(days, (id) => findExercise(id))
    expect(w.strengthDone).toBe(1)
    expect(w.runMinutes).toBe(40)
    expect(w.muscleSets.chest).toBe(2)
    expect(w.muscleSets.triceps).toBe(1)
  })
  test('parsePace', () => {
    expect(parsePace('5:30')).toBe(330)
    expect(parsePace('6')).toBe(360)
    expect(parsePace('')).toBeUndefined()
  })
})

describe('muscleLoad & estimateMinutes', () => {
  const find = (id: string) => findExercise(id)
  it('nhóm cơ chính nặng nhất = 1, cơ phụ nhỏ hơn', () => {
    const m = muscleLoad([{ exerciseId: 'bench_press', sets: 3 }], find)
    expect(m.chest).toBe(1)
    expect(m.triceps).toBeLessThan(1)
  })
  it('ước lượng phút buổi tạ > 0', () => {
    const plan = samplePlan('2026-11-30')
    const day = plan.days.find((d) => d.type === 'strength')!
    expect(estimateMinutes(plan, day, '2026-11-30', find)).toBeGreaterThan(10)
  })
})

describe('đổi riêng 1 ngày', () => {
  test('ngày có override dùng buổi đổi riêng, các tuần khác vẫn theo lịch', () => {
    const plan = samplePlan('2026-11-30')
    const thu = planDayFor(plan, '2026-12-03')!
    const other = plan.days.find((d) => d.type === 'run')!
    const p2 = { ...plan, overrides: { '2026-12-03': { ...other, weekday: 4, title: 'Push đổi tên' } } }
    expect(planDayFor(p2, '2026-12-03')!.title).toBe('Push đổi tên')
    expect(planDayFor(p2, '2026-12-10')!.title).toBe(thu.title)
    expect(weekDays(p2, [], '2026-11-30', '2026-12-03')[3].plan!.title).toBe('Push đổi tên')
  })
})

describe('nhiều hoạt động 1 ngày', () => {
  test('sáng tạ + tối đá banh: ghép với buổi đã lưu theo loại', () => {
    const day = { weekday: 4, type: 'strength' as const, title: 'Push', items: [], extras: [{ id: 'x', type: 'sport' as const, title: 'Đá banh' }] }
    expect(dayActivities(day).map((a) => a.type)).toEqual(['strength', 'sport'])
    const m = matchActivities(day, [{ ...sess('1', '2026-12-03', [[60, 8]]), type: 'sport', title: 'Đá banh tối' }])
    expect(m.map((a) => [a.type, a.done])).toEqual([['strength', false], ['sport', true]])
    expect(m[1].title).toBe('Đá banh tối')
  })
})

describe('tab Tiến bộ', () => {
  const t = async () => await import('./training')
  test('kỷ lục / đứng yên', async () => {
    const { exerciseTrend } = await t()
    const h = (vals: number[]) => exerciseHistory(vals.map((w, i) => sess('x' + i, `2026-11-0${i + 1}`, [[w, 8]])), 'bench_press')
    expect(exerciseTrend(h([60]), 'weight').status).toBe('new')
    expect(exerciseTrend(h([60, 62.5]), 'weight').status).toBe('pr')
    expect(exerciseTrend(h([60, 62.5, 62.5]), 'weight').status).toBe('steady')
    expect(exerciseTrend(h([60, 62.5, 60, 62.5, 62.5]), 'weight')).toEqual({ status: 'stalled', flat: 3 })
  })
  test('kỷ lục của buổi (dữ liệu)', async () => {
    const { sessionRecords } = await t()
    const ss = [sess('a', '2026-11-01', [[60, 8]]), sess('b', '2026-11-08', [[62.5, 6], [62.5, 8]])]
    expect(sessionRecords(ss, ss[1], (id) => findExercise(id))).toEqual([{ exerciseId: 'bench_press', kind: 'weight', weight: 62.5, reps: 8, prevWeight: 60 }])
    expect(sessionRecords(ss, ss[0], (id) => findExercise(id))).toEqual([])
  })
  test('set theo nhóm cơ: cơ phụ = nửa, mỗi bài 1 lần', async () => {
    const { groupSets, MUSCLE_GROUPS } = await t()
    const g = groupSets([sess('a', '2026-11-01', [[60, 8], [60, 8], [60, 8]])], (id) => findExercise(id))
    const i = (l: string) => MUSCLE_GROUPS.findIndex((x) => x.label === l)
    expect(g[i('Ngực')]).toBe(3)
    expect(g[i('Chân')]).toBe(0)
    expect(g[i('Tay sau')]).toBe(bench.secondary.includes('triceps') ? 1.5 : 0)
  })
  test('BMI', async () => {
    const { bmi } = await t()
    expect(bmi(70, 175)).toBe(22.9)
    expect(bmi(70)).toBeUndefined()
  })
})

test('nhóm động tác', async () => {
  const { moveGroup } = await import('./training')
  expect(moveGroup(findExercise('bench_press')!)).toBe('push')
  expect(moveGroup(findExercise('lat_pulldown')!)).toBe('pull')
  expect(moveGroup(findExercise('back_squat')!)).toBe('legs')
  expect(moveGroup(findExercise('dead_bug')!)).toBe('core')
})

describe('pickableDays', async () => {
  const { samplePlan } = await import('../data/samplePlan')
  it('hôm nay 7/12 chọn được Push A từ lịch theo ngày, không kèm đá banh', () => {
    const list = pickableDays(samplePlan('2026-11-30'), '2026-12-07', 'strength')
    expect(list[0].day.title).toBe('Pull')
    expect(list.some((x) => x.day.title === 'Push A' && x.label === '15/12')).toBe(true)
    expect(list.every((x) => !x.day.extras && !x.day.run)).toBe(true)
  })
})

describe('kho buổi tập', async () => {
  const { defaultTemplates, dayChoices } = await import('../data/templates')
  const { samplePlan } = await import('../data/samplePlan')
  it('kho trước, không trùng tên với lịch', () => {
    const list = dayChoices(samplePlan('2026-11-30'), defaultTemplates(), '2026-12-07')
    expect(list[0].label).toBe('Kho')
    const titles = list.map((x) => x.day.title)
    expect(new Set(titles).size).toBe(titles.length)
    expect(titles).toContain('Đá banh')
  })
})

describe('quickPrefill (ghi nhanh buổi cũ)', async () => {
  const { quickPrefill } = await import('./training')
  const mk = (date: string, w: number, r: number): Session => ({ id: date, date, type: 'strength', title: 'x', status: 'done', entries: [{ id: 'e', exerciseId: 'bench_press', sets: [{ id: 'a', weight: w - 10, reps: 12, done: true }, { id: 'b', weight: w, reps: r, done: true }] }] })
  it('lấy set nặng nhất của lần gần nhất trước ngày đó', () => {
    const ss = [mk('2026-12-01', 60, 8), mk('2026-12-05', 65, 7), mk('2026-12-09', 70, 6)]
    expect(quickPrefill(ss, { exerciseId: 'bench_press', repMin: 6, repMax: 10 }, '2026-12-07')).toEqual({ weight: 65, reps: 7, from: '2026-12-05' })
  })
  it('chưa tập lần nào → chỉ rep', () => {
    expect(quickPrefill([], { exerciseId: 'bench_press', repMin: 6, repMax: 10 }, '2026-12-07')).toEqual({ reps: 10 })
  })
})

describe('biểu đồ bài & tổng kết khoảng', () => {
  const ss = [
    sess('a', '2026-11-30', [[60, 8], [60, 6], [50, 10]]),
    sess('b', '2026-12-03', [[62.5, 5]]),
    sess('c', '2026-12-08', [[62.5, 8]]),
  ]
  const h = exerciseHistory(ss, 'bench_press')
  test('theo buổi: kg nặng nhất + rep ở set nặng nhất', () => {
    expect(exerciseSeries(h, 'session', 'kg')).toEqual([
      { date: '2026-11-30', kg: 60, reps: 8 },
      { date: '2026-12-03', kg: 62.5, reps: 5 },
      { date: '2026-12-08', kg: 62.5, reps: 8 },
    ])
  })
  test('theo tuần: lấy buổi tốt nhất trong tuần, ngày = thứ 2', () => {
    expect(exerciseSeries(h, 'week', 'kg')).toEqual([
      { date: '2026-11-30', kg: 62.5, reps: 5 },
      { date: '2026-12-07', kg: 62.5, reps: 8 },
    ])
    expect(exerciseSeries(h, 'week', 'reps')[0].reps).toBe(8)
  })
  test('tổng kết khoảng: ngày tạ + km', () => {
    const run: Session = { id: 'r', date: '2026-12-01', type: 'run', title: 'Chạy', status: 'done', entries: [], run: { minutes: 30, km: 5.2 } } as Session
    const p = periodSummary(samplePlan('2026-11-30'), [...ss, run], '2026-11-30', '2026-12-06', '2026-12-06')
    expect(p.strengthDays).toBe(2)
    expect(p.runKm).toBe(5.2)
    expect(p.runMinutes).toBe(30)
  })
})

test('thống kê tháng: tới hôm nay, trung bình theo tuần', () => {
  const ss = [sess('a', '2026-12-01', [[60, 8]]), sess('b', '2026-12-03', [[60, 8]])]
  const m = monthStat(samplePlan('2026-11-30'), ss, '2026-12-07', '2026-12-07')
  expect(m.first).toBe('2026-12-01')
  expect(m.strengthDays).toBe(2)
  expect(m.weeks).toBeCloseTo(1)
  const prev = monthStat(samplePlan('2026-11-30'), ss, '2026-11-30', '2026-12-07')
  expect(prev.done).toBe(0)
  expect(prev.planned).toBe(0) // trước buổi đầu tiên không tính kế hoạch
})

test('tiến độ buổi đang tập', () => {
  const s = sess('a', '2026-12-07', [[60, 8], [60, 8], [60, 8]])
  s.entries[0].sets[2].done = false
  s.entries.push({ id: 'x', exerciseId: 'push_up', sets: [{ id: 'y', reps: 10, done: true }] })
  const p = sessionProgress(s, findExercise)
  expect([p.doneSets, p.totalSets, p.doneEx, p.totalEx, p.pct]).toEqual([3, 4, 1, 2, 75])
  expect(p.minsLeft).toBe(Math.round((40 + bench.rest) / 60))
})

describe('checkRun: so buổi chạy với mục tiêu', () => {
  const easy = 'Sáng sớm · 10 km chậm, pace 6:45–7:15, HR ≤ 150, chưa tăng tốc'
  it('nhịp tim và pace', () => {
    expect(checkRun(easy, { hr: 156, paceSec: 410 })).toEqual({ ok: false, text: 'Nhịp tim cao hơn mức 150' })
    expect(checkRun(easy, { hr: 148, paceSec: 380 })?.text).toBe('Nhanh hơn mục tiêu')
    expect(checkRun(easy, { hr: 148, paceSec: 420 })?.ok).toBe(true)
  })
  it('có đoạn nhanh hoặc thiếu số → không chấm pace', () => {
    expect(checkRun('8 km dễ, HR 120–150 + 2 km @ 6:00–6:10', { hr: 160, paceSec: 380 })).toBeUndefined()
    expect(checkRun('10 km dễ, pace 6:45–7:15, HR 120–150 + 6 strides', { hr: 145, paceSec: 380 })?.text).toBe('Đúng mức nhịp tim')
    expect(checkRun(easy, {})).toBeUndefined()
  })
})
