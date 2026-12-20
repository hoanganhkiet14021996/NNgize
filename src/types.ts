// Mọi kiểu dữ liệu của NNgize. Ngày luôn là chuỗi 'YYYY-MM-DD' theo GIỜ ĐỊA PHƯƠNG (xem lib/date.ts).

export type Muscle =
  | 'chest'
  | 'back'
  | 'lats'
  | 'shoulders'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'abductors'
  | 'calves'
  | 'core'

/** weight = có tạ (kg × rep) · bodyweight = chỉ đếm rep (có thể thêm tạ) · time = giữ theo giây */
export type ExerciseMode = 'weight' | 'bodyweight' | 'time'

export interface Exercise {
  id: string
  name: string
  /** Tên/giải thích tiếng Việt ngắn */
  vi?: string
  primary: Muscle[]
  secondary: Muscle[]
  equipment: string
  mode: ExerciseMode
  /** Bước tăng tạ khi đủ rep (kg). 0 = không gợi ý tăng tạ */
  increment: number
  /** Thời gian nghỉ mặc định giữa các set (giây) */
  rest: number
  /** Làm 2 bên (trái/phải) → rep/giây là mỗi bên */
  perSide?: boolean
  cues?: string[]
  custom?: boolean
}

export type DayType = 'strength' | 'run' | 'sport' | 'rest'

export interface PlanItem {
  id: string
  exerciseId: string
  sets: number
  /** Khoảng rep (hoặc giây nếu bài theo thời gian). repMax = 0 → "tối đa" */
  repMin: number
  repMax: number
  /** Nhóm hiển thị trong buổi: Chính / Chân / Core / Prehab… */
  block?: string
  note?: string
  /** Nghỉ giữa set cho bài này (giây). Trống = theo bài */
  rest?: number
}

export type RunKind = 'zone2' | 'long' | 'interval' | 'easy' | 'tempo' | 'recovery'

export interface RunPlan {
  kind: RunKind
  /** Mô tả mục tiêu, vd "40' Zone 2 + 4–6 lần tăng tốc 20s" */
  target: string
  /** Mục tiêu theo tuần trong chu kỳ (index 0 = tuần 1). Trống → dùng `target` */
  byWeek?: string[]
  minutes?: number
}

/** Hoạt động thêm trong cùng ngày (vd. sáng tạ, tối đá banh) */
export interface PlanExtra {
  id: string
  type: Exclude<DayType, 'rest'>
  title: string
  /** Mục tiêu ngắn, vd "40' Zone 2" */
  target?: string
}

export interface PlanDay {
  /** 0 = Chủ nhật … 6 = Thứ 7 (giống Date.getDay) */
  weekday: number
  type: DayType
  title: string
  items: PlanItem[]
  run?: RunPlan
  /** Việc tick nhanh (mobility, khởi động…) cho ngày chạy / đá banh / nghỉ */
  checklist?: string[]
  note?: string
  /** Hoạt động thêm trong ngày, ngoài buổi chính */
  extras?: PlanExtra[]
}

export interface Plan {
  name: string
  /** Ngày bắt đầu tuần 1 của chu kỳ */
  cycleStart: string
  cycleWeeks: number
  /** Tuần deload trong chu kỳ (1-based), 0 = không có */
  deloadWeek: number
  /** % khối lượng giảm khi deload */
  deloadPct: number
  days: PlanDay[]
  /** Đổi riêng cho 1 ngày cụ thể ('YYYY-MM-DD' → buổi của ngày đó). Không đụng lịch lặp hằng tuần. */
  overrides?: Record<string, PlanDay>
  notes?: string[]
}

/** Buổi tạ lưu trong kho: bài + set/rep/nghỉ (không lưu kg — app tự điền theo lần tập gần nhất). */
export interface WorkoutTemplate {
  id: string
  title: string
  items: PlanItem[]
  note?: string
}

export interface SetLog {
  id: string
  /** kg (bài weight; với bodyweight = tạ đeo thêm) */
  weight?: number
  /** rep, hoặc giây với bài time */
  reps?: number
  done: boolean
  warmup?: boolean
}

export interface SessionEntry {
  id: string
  exerciseId: string
  planItemId?: string
  sets: SetLog[]
  note?: string
}

export type SessionStatus = 'active' | 'done' | 'skipped' | 'partial'

export interface RunLog {
  /** Loại buổi: easy / long / interval… */
  kind?: RunKind
  minutes?: number
  km?: number
  /** giây / km */
  paceSec?: number
  /** Thời gian chính xác (giây), có khi nhập từ ảnh; sửa `minutes` thì bỏ */
  sec?: number
  /** Nhịp tim trung bình */
  hr?: number
  /** Calo vận động (kcal) */
  kcal?: number
  splits?: RunSplit[]
}

/** 1 km trong buổi chạy (km cuối có thể lẻ → `sec` ngắn hơn `paceSec`) */
export interface RunSplit {
  n: number
  sec: number
  paceSec: number
  hr?: number
}

export interface Session {
  id: string
  date: string
  type: DayType
  title: string
  /** Thứ trong tuần của buổi kế hoạch được dùng (có thể khác `date` nếu dời buổi) */
  planWeekday?: number
  status: SessionStatus
  startedAt?: number
  endedAt?: number
  entries: SessionEntry[]
  run?: RunLog
  checklistDone?: string[]
  /** Cảm giác 1–5 */
  feel?: number
  /** Đau háng 0–10 */
  pain?: number
  note?: string
}

/** 1 lần đo cơ thể (vd. InBody hằng tháng). Trống = không đo mục đó. */
export interface BodyLog {
  id: string
  date: string
  /** Cân nặng (kg) */
  weight?: number
  /** Khối lượng cơ xương — SMM (kg) */
  muscle?: number
  /** Tỉ lệ mỡ — PBF (%) */
  fatPct?: number
  note?: string
}

export interface Settings {
  restTimer: boolean
  vibrate: boolean
  /** Âm báo hết giờ nghỉ (undefined = bật, cho dữ liệu cũ) */
  sound?: boolean
  /** Thông báo đẩy khi hết giờ nghỉ (Web Push) */
  restPush?: boolean
  /** Nghỉ giữa set (giây). undefined/0 = theo từng bài */
  restSec?: number
  /** Giao diện: auto = theo cài đặt máy (undefined = auto) */
  theme?: ThemePref
  /** Chiều cao (cm) để tính BMI */
  heightCm?: number
  /** Lần sao lưu gần nhất (ms) */
  lastBackupAt?: number
  /** Lúc bấm ✕ ẩn nhắc sao lưu (ẩn 7 ngày) */
  backupNudgeOffAt?: number
}

export type ThemePref = 'auto' | 'light' | 'dark'
