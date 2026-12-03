import type { Plan } from '../types'
import { it } from './planBuilder'

/** Lịch mẫu chung (dùng khi máy không có src/data/private/plan.ts). */
export function samplePlan(cycleStart: string): Plan {
  return {
    name: 'Lịch mẫu: 3 tạ + 3 chạy',
    cycleStart,
    cycleWeeks: 4,
    deloadWeek: 0,
    deloadPct: 40,
    days: [
      { weekday: 1, type: 'strength', title: 'Push (ngực, vai, tay sau)', items: [
        it('bench_press', 4, 6, 8, 'Chính'),
        it('incline_db_press', 3, 8, 10, 'Chính'),
        it('lateral_raise', 3, 12, 15, 'Chính'),
        it('triceps_pushdown', 3, 10, 12, 'Chính'),
      ] },
      { weekday: 2, type: 'run', title: 'Chạy Zone 2', items: [], run: { kind: 'zone2', target: "40' Zone 2, nói chuyện được", minutes: 40 } },
      { weekday: 3, type: 'strength', title: 'Chân', items: [
        it('back_squat', 4, 5, 8, 'Chính'),
        it('rdl', 3, 8, 10, 'Chính'),
        it('leg_curl', 3, 10, 12, 'Chính'),
        it('calf_raise', 3, 12, 15, 'Chính'),
      ] },
      { weekday: 4, type: 'rest', title: 'Nghỉ', items: [], checklist: ['Đi bộ 20–30\'', 'Giãn cơ 10\''] },
      { weekday: 5, type: 'strength', title: 'Pull (lưng, tay trước)', items: [
        it('lat_pulldown', 4, 6, 10, 'Chính'),
        it('cable_row', 3, 10, 12, 'Chính'),
        it('face_pull', 3, 15, 15, 'Chính'),
        it('biceps_curl', 3, 10, 12, 'Chính'),
        it('dead_bug', 3, 10, 10, 'Core'),
      ] },
      { weekday: 6, type: 'run', title: 'Chạy dài', items: [], run: { kind: 'long', target: "60' chạy nhẹ", minutes: 60 } },
      { weekday: 0, type: 'run', title: 'Interval', items: [], run: { kind: 'interval', target: "Khởi động 10' · 4×4' nhanh / 3' chạy chậm · hạ nhiệt 10'", minutes: 45 } },
    ],
  }
}
