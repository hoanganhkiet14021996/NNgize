import type { Plan } from '../types'
import { it } from './planBuilder'
import { racePlanOverrides } from './racePlan'

/** Lịch tập của Nam (công khai được — không có ghi chú sức khoẻ). 2026-12-04. */
export function samplePlan(cycleStart: string): Plan {
  return {
    name: 'Lịch của Nam (3 tạ · 3 chạy · 1 đá banh)',
    cycleStart,
    cycleWeeks: 4,
    deloadWeek: 0,
    deloadPct: 40,
    notes: ['Mỗi tuần: 3 buổi tạ · 3 buổi chạy · 1 đá banh'],
    overrides: racePlanOverrides(),
    days: [
      { weekday: 1, type: 'strength', title: 'Push (Vai)', items: [
        it('arnold_press', 3, 8, 10),
        it('db_shoulder_press', 3, 8, 10, undefined, 'hoặc Overhead press đứng'),
        it('lateral_raise', 4, 12, 15),
        it('pec_deck', 3, 12, 15, undefined, 'hoặc Cable fly'),
        it('incline_db_press', 3, 8, 10, undefined, 'hoặc Smith incline'),
      ], run: { kind: 'easy', target: 'Tối T2 hoặc T3 · chi tiết bổ sung sau' } },
      { weekday: 2, type: 'strength', title: 'Pull + Biceps', items: [
        it('pull_up', 4, 6, 10),
        it('lat_pulldown', 3, 8, 12),
        it('cable_row', 3, 10, 12, undefined, 'kéo ngang ngồi máy'),
        it('smith_row', 3, 8, 10),
        it('hammer_curl', 3, 10, 12),
        it('biceps_curl', 3, 10, 12),
      ] },
      { weekday: 3, type: 'sport', title: 'Đá banh (20–22h)', items: [], checklist: [
        "Tối: khởi động 10–15' (chạy nhẹ, leg swing, lunge, vài lần tăng tốc)",
      ] },
      { weekday: 4, type: 'strength', title: 'Push (Ngực)', items: [
        it('incline_db_press', 4, 8, 10),
        it('smith_incline_bench', 3, 8, 10),
        it('chest_press_machine', 3, 10, 12, undefined, 'tuỳ chọn'),
        it('pec_deck', 3, 12, 15),
        it('cable_fly', 3, 12, 15),
        it('triceps_overhead', 3, 10, 12, undefined, 'cáp qua đầu'),
        it('arnold_press', 3, 8, 10, undefined, 'chỉ 1 bài vai: hoặc Shoulder press / Lateral raise'),
      ] },
      { weekday: 5, type: 'run', title: 'Chạy', items: [], run: { kind: 'easy', target: '' } },
      { weekday: 6, type: 'run', title: 'Chạy', items: [], run: { kind: 'easy', target: '' } },
      { weekday: 0, type: 'rest', title: 'Nghỉ', items: [], note: 'Nếu T7 chưa chạy → chạy sáng CN (Hôm nay → ⇄ Tập buổi khác → Chạy)' },
    ],
  }
}
