import type { PlanDay, PlanExtra, PlanItem, RunKind } from '../types'
import { weekdayOf } from '../lib/date'

/**
 * Lịch theo ngày 7/12/2026 → 17/1/2027 (chuẩn bị half marathon, mục tiêu dưới 2 tiếng).
 * Mỗi ngày là 1 buổi đổi riêng (`plan.overrides`); hết ngày 17/1 app quay về lịch lặp hằng tuần.
 * Công khai được: chỉ bài/set/rep/pace, không ghi chú sức khoẻ.
 */

export const RACE_GOAL = { date: '2027-01-17', text: 'Half marathon (21.1 km) ngày 17/1/2027, mục tiêu dưới 2 tiếng (pace trung bình 5:41/km)' }

let n = 0
/** Bài: id, set, rep min, rep max, nghỉ (giây), ghi chú, nhóm */
const r = (exerciseId: string, sets: number, repMin: number, repMax: number, rest?: number, note?: string, block?: string): PlanItem => {
  n += 1
  return { id: `hm_${exerciseId}_${n}`, exerciseId, sets, repMin, repMax, rest, note, block }
}

const balance = (sets = 3) => r('single_leg_balance', sets, 30, 30, 20, 'vịn tường khi cần', 'Thăng bằng')

export const pushA = (): PlanItem[] => [
  r('incline_db_press', 4, 6, 10, 120, 'bài chính'),
  r('chest_press_machine', 3, 8, 12, 120),
  r('cable_fly', 2, 12, 15, 90),
  r('lateral_raise', 4, 12, 20, 60),
  r('reverse_pec_deck', 3, 15, 15, 60, 'vai sau'),
  r('triceps_overhead', 3, 10, 12, 60, 'cáp'),
]

export const pushALight = (): PlanItem[] => [
  r('incline_db_press', 3, 6, 10, 120, 'chừa 2–3 rep'),
  r('chest_press_machine', 2, 8, 12, 120),
  r('cable_fly', 2, 12, 15, 90),
  r('lateral_raise', 3, 12, 20, 60),
  r('reverse_pec_deck', 2, 15, 15, 60, 'vai sau'),
  r('triceps_overhead', 2, 10, 12, 60, 'cáp'),
]

export const pushATaper = (): PlanItem[] => [
  r('incline_db_press', 2, 6, 10, 120, 'chừa 3 rep'),
  r('chest_press_machine', 2, 8, 12, 120),
  r('lateral_raise', 2, 12, 20, 60),
  r('triceps_overhead', 2, 10, 12, 60, 'cáp'),
]

export const pull = (): PlanItem[] => [
  r('pull_up', 4, 6, 10, 120, 'bài chính'),
  r('cable_row', 3, 10, 12, 90),
  r('smith_row', 3, 8, 10, 120),
  r('face_pull', 3, 15, 15, 60, 'vai sau'),
  r('hammer_curl', 3, 10, 12, 60),
  r('biceps_curl', 2, 10, 12, 60),
]

export const pullTaper = (): PlanItem[] => [
  r('pull_up', 2, 6, 10, 120, 'chừa 3 rep'),
  r('cable_row', 2, 10, 12, 90),
  r('face_pull', 2, 15, 15, 60),
  r('hammer_curl', 2, 10, 12, 60),
]

/** Push B (ngực ~35') + chân ngắn (~18', chừa 3 rep). `legSets` = 1 ở tuần giảm. */
export const pushBLegs = (legSets = 2, first = false): PlanItem[] => [
  r('smith_bench', 3, 6, 10, 120, 'hoặc Bench press'),
  r('smith_incline_bench', 3, 8, 10, 120),
  r('pec_deck', 2, 12, 15, 90),
  r('lateral_raise', 3, 12, 20, 60, 'xen kẽ Triceps pushdown'),
  r('triceps_pushdown', 3, 10, 12, 60, 'xen kẽ Lateral raise'),
  r('leg_press', legSets, 8, 10, 90, first ? 'lần đầu: tạ nhẹ, chừa 3 rep' : 'chừa 3 rep', 'Chân'),
  r('rdl', legSets, 8, 8, 90, 'chừa 3 rep', 'Chân'),
  r('calf_raise', legSets === 1 ? 2 : 3, 12, 12, 30, '1 chân, xen kẽ Copenhagen', 'Chân'),
  r('copenhagen', legSets === 1 ? 1 : 2, 20, 20, 30, 'xen kẽ Calf raise', 'Chân'),
]

export const delts = (): PlanItem[] => [
  r('lateral_raise', 4, 12, 20, 60),
  r('reverse_pec_deck', 3, 15, 15, 60),
  r('triceps_pushdown', 3, 10, 12, 60),
  r('triceps_overhead', 3, 10, 12, 60, 'cáp'),
  r('calf_raise', 2, 15, 15, 30, '2 chân, sàn phẳng', 'Thăng bằng'),
  balance(),
]

const football = (target = 'Tối · khởi động kỹ, tránh va chạm mạnh'): PlanExtra => ({ id: `hm_fb_${++n}`, type: 'sport', title: 'Đá banh', target })

const gym = (title: string, items: PlanItem[], note?: string, more: Partial<PlanDay> = {}): Omit<PlanDay, 'weekday'> => ({ type: 'strength', title, items, note, ...more })
const run = (title: string, kind: RunKind, target: string, km?: number): Omit<PlanDay, 'weekday'> => ({
  type: 'run',
  title: km ? `${title} (${km} km)` : title,
  items: [],
  run: { kind, target },
})
const rest = (note = 'Nghỉ hẳn', checklist?: string[]): Omit<PlanDay, 'weekday'> => ({ type: 'rest', title: 'Nghỉ', items: [], note, checklist })

const NO_PUSHUP = 'Bỏ 100 hít đất sáng nay'

const DAYS: Record<string, Omit<PlanDay, 'weekday'>> = {
  // Tuần 7/12
  '2026-12-07': rest('Nghỉ chạy và gym', ['Đứng 1 chân có vịn tường 3×30s']),
  '2026-12-08': gym('Pull', [...pull(), r('calf_raise', 2, 15, 15, 30, '2 chân, sàn phẳng', 'Thăng bằng'), balance()]),
  '2026-12-09': { type: 'sport', title: 'Đá banh', items: [], checklist: ['Khởi động kỹ, thấy không chắc thì nghỉ sớm'] },
  '2026-12-10': gym('Push A (nhẹ)', pushALight(), `Sáng · ${NO_PUSHUP}`, {
    run: { kind: 'easy', target: '5 km dễ, đường bằng, pace 6:45–7:15, HR ≤ 150, không strides. Đau thì đổi sang đi bộ 30\'' },
  }),
  '2026-12-11': gym('Vai giữa + tay sau', delts(), '~40\''),
  '2026-12-12': run('L10', 'long', 'Sáng sớm · 10 km chậm, pace 6:45–7:15, HR ≤ 150, chưa tăng tốc', 10),
  '2026-12-13': run('Chạy thêm', 'recovery', '5 km thật chậm, pace 7:00–7:30, HR ≤ 145 · chỉ chạy nếu sau buổi T7 không đau', 5),
  // Tuần 14/12
  '2026-12-14': run('Test 5K', 'tempo', 'Tối · 2 km dễ → 5 km hết sức nhưng đều → 1.5 km thả lỏng. Dưới 27:00: giữ sub-2 · 27:00–27:30: nhắm 2:00–2:01 · trên 27:30: nhắm 2:02–2:03', 8.5),
  '2026-12-15': gym('Push A', pushA(), NO_PUSHUP),
  '2026-12-16': gym('Pull', pull(), 'Sáng', { extras: [football()] }),
  '2026-12-17': gym('Push B + Chân', pushBLegs(2, true), NO_PUSHUP),
  '2026-12-18': run('E10 + S6', 'easy', '10 km dễ, pace 6:45–7:15, HR 120–150 + 6 strides: 100 m nhanh (~4:15–4:30), đi bộ 60s', 10.6),
  '2026-12-19': run('L15', 'long', 'Sáng sớm · 13 km pace 6:30–6:50 + 2 km cuối 5:55–6:05', 15),
  '2026-12-20': run('Chạy thêm', 'recovery', '4 km thật chậm, pace 7:00–7:30, HR ≤ 145', 4),
  // Tuần 21/12
  '2026-12-21': run('I 5×1K', 'interval', 'Tối · 2 km dễ → 5 × 1 km @ 5:10–5:20, nghỉ 2\' chạy chậm → 1.5 km dễ', 9),
  '2026-12-22': gym('Push A', pushA(), NO_PUSHUP),
  '2026-12-23': gym('Pull', pull(), 'Sáng', { extras: [football()] }),
  '2026-12-24': gym('Push B + Chân', pushBLegs(), NO_PUSHUP),
  '2026-12-25': run('E10 tăng tốc', 'easy', '8 km dễ, HR 120–150 + 2 km @ 6:00–6:10 + 6 strides: 100 m nhanh, đi bộ 60s', 10.6),
  '2026-12-26': run('L17', 'long', 'Sáng sớm · 11 km pace 6:30–6:50 + 6 km @ 5:40–5:50 · thử gel ở km 7–8', 17),
  '2026-12-27': rest(),
  // Tuần 28/12
  '2026-12-28': run('T 3×2K', 'tempo', 'Tối · 2 km dễ → 3 × 2 km @ 5:30–5:40, nghỉ 2\' chạy chậm → 1.5 km dễ', 9.5),
  '2026-12-29': gym('Push A', pushA(), NO_PUSHUP),
  '2026-12-30': gym('Pull', pull(), 'Sáng', { extras: [football()] }),
  '2026-12-31': gym('Push B + Chân', pushBLegs(), NO_PUSHUP),
  '2027-01-01': run('E10 tăng tốc', 'easy', '8 km dễ, HR 120–150 + 2 km @ 6:00–6:10 + 6 strides: 100 m nhanh, đi bộ 60s', 10.6),
  '2027-01-02': run('L20 mốc kiểm tra', 'long', 'Sáng sớm · 8 km pace 6:30–6:50 + 10 km @ 5:35–5:42 + 2 km dễ. Gel ở km 6–7 và 13–14. Đoạn 10 km pace 5:40 mà HR ≤ 172 là đủ sức sub-2', 20),
  '2027-01-03': rest(),
  // Tuần 4/1
  '2027-01-04': run('T 2×4K', 'tempo', 'Tối · 2 km dễ → 2 × 4 km @ 5:25–5:35, nghỉ 3\' chạy chậm → 1.5 km dễ', 11.5),
  '2027-01-05': gym('Push A', pushA(), NO_PUSHUP),
  '2027-01-06': gym('Pull', pull(), 'Sáng', { extras: [football('Tối · đá nhẹ hoặc nghỉ')] }),
  '2027-01-07': gym('Push B + Chân (giảm)', pushBLegs(1), `~50' · ${NO_PUSHUP}`),
  '2027-01-08': run('E8 + S4', 'easy', '8 km dễ, HR 120–150 + 4 strides: 100 m nhanh, đi bộ 60s', 8.4),
  '2027-01-09': run('Tổng duyệt 14', 'long', 'Đúng giờ race · 3 km pace 6:30–6:50 + 10 km @ 5:34–5:40 + 1 km dễ. Dùng giày, gel, bữa sáng y như ngày race', 14),
  '2027-01-10': rest(),
  // Tuần race 11/1
  '2027-01-11': run('I 4×1K', 'interval', 'Tối · 2 km dễ → 4 × 1 km @ 5:05–5:15, nghỉ 2\' chạy chậm → 1.5 km dễ', 8),
  '2027-01-12': gym('Push A (giảm)', pushATaper(), '~35\' · mỗi bài 2 set, chừa 3 rep'),
  '2027-01-13': gym('Pull (giảm)', pullTaper(), '~35\' · tuần race không đá banh'),
  '2027-01-14': rest('Nghỉ gym và chạy', ['Đứng 1 chân', 'Giãn cơ nhẹ']),
  '2027-01-15': run('E5 + race pace', 'tempo', '1 km dễ → 3 × 1 km @ 5:35–5:42, nghỉ 1\' → 1 km dễ', 5),
  '2027-01-16': run('E3 tuỳ chọn', 'recovery', 'Nghỉ, hoặc 3 km rất nhẹ HR ≤ 145 + 4 strides. Ăn nhiều tinh bột, ít chất xơ và đồ chiên', 3),
  '2027-01-17': {
    ...run('Race: Half marathon', 'long', 'Km 1–3: 5:45–5:42 · Km 4–15: 5:37 · Km 16–18: 5:35 · Km 19–21.1: hết sức. Gel ở km 6–7 và 13–14, trạm nào cũng lấy nước', 21.1),
    checklist: ['Ăn nhẹ 1.5–2 tiếng trước (bánh mì + chuối)', 'Uống 300–500 ml nước'],
  },
}

/** Mọi buổi theo ngày của lịch half marathon. */
export function racePlanOverrides(): Record<string, PlanDay> {
  return Object.fromEntries(Object.entries(DAYS).map(([date, d]) => [date, { ...d, weekday: weekdayOf(date) }]))
}
