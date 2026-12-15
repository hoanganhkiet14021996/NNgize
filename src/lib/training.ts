// Toàn bộ phép tính tập luyện (thuần, có test). Component không tự tính lại.
import type { DayType, Exercise, Muscle, Plan, PlanDay, PlanItem, Session, SessionEntry, SetLog, RunLog } from '../types'
import { addDays, diffDays, formatShort, mondayOf, weekdayOf, WEEKDAY_LONG } from './date'

// ── Chu kỳ & deload ─────────────────────────────────────────────

/** Tuần thứ mấy trong chu kỳ (1..cycleWeeks). Trước ngày bắt đầu → 1. */
export function cycleWeek(plan: Plan, date: string): number {
  const start = mondayOf(plan.cycleStart)
  const d = diffDays(start, mondayOf(date))
  if (d < 0 || plan.cycleWeeks <= 0) return 1
  return (Math.floor(d / 7) % plan.cycleWeeks) + 1
}

/** Có dùng chu kỳ giảm tải (deload) không. Mặc định tắt (deloadWeek = 0). */
export function hasCycle(plan: Plan): boolean {
  return plan.deloadWeek > 0
}

export function isDeload(plan: Plan, date: string): boolean {
  return plan.deloadWeek > 0 && cycleWeek(plan, date) === plan.deloadWeek
}

/** Số set khi deload: giảm deloadPct %, tối thiểu 1. */
export function deloadSets(sets: number, pct: number): number {
  return Math.max(1, Math.round(sets * (1 - pct / 100)))
}

/** Buổi kế hoạch của 1 ngày: ưu tiên bản đã đổi riêng cho ngày đó, không thì lịch hằng tuần. */
export function planDayFor(plan: Plan, date: string): PlanDay | undefined {
  return plan.overrides?.[date] ?? weeklyDay(plan, date)
}

/** Buổi theo lịch lặp hằng tuần (bỏ qua đổi riêng). */
export function weeklyDay(plan: Plan, date: string): PlanDay | undefined {
  return plan.days.find((d) => d.weekday === weekdayOf(date))
}

export interface Activity {
  type: Exclude<DayType, 'rest'>
  title: string
  target?: string
  /** id hoạt động thêm (không có = buổi chính / chạy tối) */
  extraId?: string
}

/** Mọi hoạt động dự định trong 1 ngày: buổi chính + chạy tối (ngày tạ có run) + hoạt động thêm. */
export function dayActivities(day?: PlanDay): Activity[] {
  if (!day) return []
  const out: Activity[] = []
  if (day.type !== 'rest') out.push({ type: day.type, title: day.title })
  if (day.type === 'strength' && day.run) out.push({ type: 'run', title: 'Chạy tối', target: day.run.target })
  for (const x of day.extras ?? []) out.push({ type: x.type, title: x.title, target: x.target, extraId: x.id })
  return out
}

/** Ghép hoạt động dự định với buổi đã lưu (theo loại). Buổi lưu ngoài kế hoạch được thêm vào cuối. */
export function matchActivities(day: PlanDay | undefined, sessions: Session[]): { type: DayType; title: string; done: boolean; partial?: boolean }[] {
  const saved = sessions.filter((s) => s.status === 'done' || s.status === 'partial')
  const used = new Set<string>()
  const out = dayActivities(day).map((a) => {
    const s = saved.find((x) => !used.has(x.id) && x.type === a.type)
    if (s) used.add(s.id)
    return { type: a.type as DayType, title: s?.title ?? a.title, done: !!s, partial: s?.status === 'partial' }
  })
  for (const s of saved) if (!used.has(s.id)) out.push({ type: s.type, title: s.title, done: true, partial: s.status === 'partial' })
  return out
}

/** Buổi có thể chép sang ngày `date`: buổi theo ngày quanh đó (7 ngày trước → 14 ngày sau, mỗi tên 1 lần, gần nhất trước) rồi lịch lặp hằng tuần. Bỏ chạy tối / hoạt động thêm của ngày gốc. */
export function pickableDays(plan: Plan, date: string, type?: DayType): { day: PlanDay; label: string; key: string }[] {
  const ok = (d: PlanDay) => d.type !== 'rest' && (!type || d.type === type)
  const strip = (d: PlanDay): PlanDay => ({ ...d, items: [...d.items], run: d.type === 'strength' ? undefined : d.run, extras: undefined })
  const lo = addDays(date, -7)
  const hi = addDays(date, 14)
  const dist = (k: string) => Math.abs(diffDays(date, k))
  const near = Object.entries(plan.overrides ?? {})
    .filter(([k, d]) => k !== date && k >= lo && k <= hi && ok(d))
    .sort(([a], [b]) => dist(a) - dist(b) || a.localeCompare(b))
  const seen = new Set<string>()
  const out: { day: PlanDay; label: string; key: string }[] = []
  for (const [k, d] of near) {
    if (seen.has(d.title)) continue
    seen.add(d.title)
    out.push({ day: strip(d), label: formatShort(k), key: k })
  }
  for (const d of plan.days) {
    if (!ok(d) || seen.has(d.title)) continue
    seen.add(d.title)
    out.push({ day: strip(d), label: `Mọi ${WEEKDAY_LONG[d.weekday]}`, key: `w${d.weekday}` })
  }
  return out
}

export const isOverridden = (plan: Plan, date: string) => !!plan.overrides?.[date]

export function runTargetFor(plan: Plan, day: PlanDay, date: string): string | undefined {
  if (!day.run) return undefined
  const w = cycleWeek(plan, date)
  return day.run.byWeek?.[w - 1] || day.run.target
}

/** Số set mục tiêu của 1 bài trong ngày `date` (đã tính deload). */
export function targetSets(plan: Plan, item: PlanItem, date: string): number {
  return isDeload(plan, date) ? deloadSets(item.sets, plan.deloadPct) : item.sets
}

/** Thời gian nghỉ (giây): cài đặt cố định nếu có, rồi theo kế hoạch của bài, không thì theo bài. */
export function restFor(ex: Pick<Exercise, 'rest'>, fixed?: number, planned?: number): number {
  return fixed && fixed > 0 ? fixed : planned && planned > 0 ? planned : ex.rest
}

// ── Set & lần tập trước ─────────────────────────────────────────

export const workingSets = (sets: SetLog[]) => sets.filter((s) => s.done && !s.warmup)

export interface LastPerformance {
  date: string
  sessionId: string
  sets: SetLog[]
}

/** Lần gần nhất (trước `beforeDate`, hoặc cùng ngày nhưng buổi khác) đã làm bài này. */
export function lastPerformance(
  sessions: Session[],
  exerciseId: string,
  opts: { beforeDate?: string; excludeSessionId?: string } = {},
): LastPerformance | undefined {
  let best: LastPerformance | undefined
  let bestKey = ''
  for (const s of sessions) {
    if (s.id === opts.excludeSessionId) continue
    if (s.status === 'skipped') continue
    if (opts.beforeDate && s.date > opts.beforeDate) continue
    for (const e of s.entries) {
      if (e.exerciseId !== exerciseId) continue
      const ws = workingSets(e.sets)
      if (!ws.length) continue
      const key = `${s.date}|${String(s.startedAt ?? 0).padStart(15, '0')}`
      if (key > bestKey) {
        bestKey = key
        best = { date: s.date, sessionId: s.id, sets: ws }
      }
    }
  }
  return best
}

/** Ghi nhanh buổi cũ: kg + rep điền sẵn = set nặng nhất của lần tập gần nhất (tới ngày `date`). Chưa tập lần nào → rep = rep tối đa của kế hoạch. */
export function quickPrefill(sessions: Session[], item: Pick<PlanItem, 'exerciseId' | 'repMin' | 'repMax'>, date: string): { weight?: number; reps?: number; from?: string } {
  const last = lastPerformance(sessions, item.exerciseId, { beforeDate: date })
  if (!last) return { reps: item.repMax || item.repMin || undefined }
  const top = last.sets.reduce((a, b) => ((b.weight ?? 0) > (a.weight ?? 0) || ((b.weight ?? 0) === (a.weight ?? 0) && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a))
  return { weight: top.weight, reps: top.reps, from: last.date }
}

// ── Gợi ý tăng tạ (double progression) ──────────────────────────

export interface Suggestion {
  weight?: number
  reps: number
  /** Có tăng tạ / tăng rep so với lần trước không */
  progress: 'up' | 'same' | 'new'
  reason: string
}

const round = (v: number, step = 0.5) => Math.round(v / step) * step

export function suggest(ex: Exercise, item: Pick<PlanItem, 'sets' | 'repMin' | 'repMax'>, last: LastPerformance | undefined, deload = false): Suggestion {
  const repMax = item.repMax || item.repMin
  const unit = ex.mode === 'time' ? 's' : ' rep'
  if (!last) {
    return { reps: item.repMin || repMax, progress: 'new', reason: 'Lần đầu: chọn mức tạ làm được đủ rep, còn 2–3 rep dự trữ' }
  }
  if (ex.mode !== 'weight' || ex.increment <= 0) {
    const bestReps = Math.max(...last.sets.map((s) => s.reps ?? 0))
    const w = Math.max(...last.sets.map((s) => s.weight ?? 0)) || undefined
    if (deload) return { weight: w, reps: Math.max(item.repMin, bestReps - 2), progress: 'same', reason: 'Deload: nhẹ nhàng, bớt set' }
    if (repMax > 0 && bestReps >= repMax) return { weight: w, reps: repMax, progress: 'same', reason: `Đã đạt ${repMax}${unit}: giữ, làm chậm và chuẩn hơn` }
    return { weight: w, reps: bestReps + 1, progress: 'up', reason: `Lần trước tốt nhất ${bestReps}${unit} → thử ${bestReps + 1}` }
  }

  const top = Math.max(...last.sets.map((s) => s.weight ?? 0))
  const atTop = last.sets.filter((s) => (s.weight ?? 0) === top)
  const minReps = Math.min(...atTop.map((s) => s.reps ?? 0))
  if (deload) {
    return { weight: round(top * 0.9, ex.increment >= 2.5 ? 2.5 : 1), reps: item.repMin || repMax, progress: 'same', reason: 'Deload: ~90% tạ, bớt set, còn nhiều rep dự trữ' }
  }
  const enoughSets = atTop.length >= item.sets
  if (repMax > 0 && enoughSets && minReps >= repMax) {
    return {
      weight: top + ex.increment,
      reps: item.repMin || repMax,
      progress: 'up',
      reason: `Lần trước đủ ${repMax} rep mọi set ở ${top}kg → tăng ${ex.increment}kg`,
    }
  }
  return {
    weight: top,
    reps: Math.min(repMax || minReps + 1, minReps + 1),
    progress: 'same',
    reason: `Giữ ${top}kg, cố thêm rep (lần trước ${atTop.map((s) => s.reps).join('-')})`,
  }
}

/** Các set điền sẵn khi bắt đầu một bài. */
export function prefillSets(count: number, s: Suggestion, makeId: () => string): SetLog[] {
  return Array.from({ length: count }, () => ({ id: makeId(), weight: s.weight, reps: s.reps, done: false }))
}

// ── Chỉ số ──────────────────────────────────────────────────────

/** 1RM ước tính (Epley). Chỉ tin được với ≤ 12 rep. */
export function e1rm(weight: number, reps: number): number {
  if (!weight || !reps) return 0
  if (reps === 1) return weight
  return Math.round(weight * (1 + reps / 30) * 10) / 10
}

export const volume = (sets: SetLog[]) => workingSets(sets).reduce((a, s) => a + (s.weight ?? 0) * (s.reps ?? 0), 0)

export interface HistoryPoint {
  date: string
  topWeight: number
  bestE1rm: number
  bestReps: number
  volume: number
  sets: SetLog[]
}

export function exerciseHistory(sessions: Session[], exerciseId: string): HistoryPoint[] {
  const out: HistoryPoint[] = []
  for (const s of sessions) {
    if (s.status === 'skipped') continue
    const ws = s.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => workingSets(e.sets))
    if (!ws.length) continue
    out.push({
      date: s.date,
      topWeight: Math.max(...ws.map((x) => x.weight ?? 0)),
      bestE1rm: Math.max(...ws.map((x) => e1rm(x.weight ?? 0, x.reps ?? 0))),
      bestReps: Math.max(...ws.map((x) => x.reps ?? 0)),
      volume: volume(ws),
      sets: ws,
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export interface Records {
  topWeight?: { value: number; reps: number; date: string }
  bestE1rm?: { value: number; date: string }
  bestReps?: { value: number; date: string }
}

export function records(history: HistoryPoint[]): Records {
  const r: Records = {}
  for (const h of history) {
    for (const s of h.sets) {
      const w = s.weight ?? 0
      const reps = s.reps ?? 0
      if (w > 0 && (!r.topWeight || w > r.topWeight.value || (w === r.topWeight.value && reps > r.topWeight.reps))) r.topWeight = { value: w, reps, date: h.date }
      const e = e1rm(w, reps)
      if (e > 0 && (!r.bestE1rm || e > r.bestE1rm.value)) r.bestE1rm = { value: e, date: h.date }
      if (reps > 0 && (!r.bestReps || reps > r.bestReps.value)) r.bestReps = { value: reps, date: h.date }
    }
  }
  return r
}

/** Kỷ lục mới trong buổi `session` so với mọi buổi trước đó. */
export function sessionPRs(sessions: Session[], session: Session, find: (id: string) => Exercise | undefined): string[] {
  return sessionRecords(sessions, session, find).map((r) => {
    const name = find(r.exerciseId)?.name ?? r.exerciseId
    return r.kind === 'weight' ? `${name}: tạ nặng nhất ${r.weight}kg` : `${name}: 1RM ước tính ${e1rm(r.weight, r.reps)}kg`
  })
}

// ── Tuần ────────────────────────────────────────────────────────

export interface DayStatus {
  date: string
  plan?: PlanDay
  sessions: Session[]
  state: 'done' | 'partial' | 'skipped' | 'planned' | 'missed' | 'rest' | 'active'
}

/** Trạng thái 1 ngày: kế hoạch + buổi đã ghi. */
export function dayStatus(plan: Plan, sessions: Session[], date: string, today: string): DayStatus {
  const day = planDayFor(plan, date)
  const ss = sessions.filter((s) => s.date === date)
  let state: DayStatus['state']
  if (ss.some((s) => s.status === 'active')) state = 'active'
  else if (ss.some((s) => s.status === 'done')) state = 'done'
  else if (ss.some((s) => s.status === 'partial')) state = 'partial'
  else if (ss.some((s) => s.status === 'skipped')) state = 'skipped'
  else if (!day || day.type === 'rest') state = 'rest'
  else state = date < today ? 'missed' : 'planned'
  return { date, plan: day, sessions: ss, state }
}

export function weekDays(plan: Plan, sessions: Session[], monday: string, today: string): DayStatus[] {
  return Array.from({ length: 7 }, (_, i) => dayStatus(plan, sessions, addDays(monday, i), today))
}

/** Độ "nặng" từng nhóm cơ (0..1) cho hình người: cơ chính = số set, cơ phụ = nửa. */
export function muscleLoad(list: { exerciseId: string; sets: number }[], find: (id: string) => Exercise | undefined): Partial<Record<Muscle, number>> {
  const raw: Partial<Record<Muscle, number>> = {}
  for (const { exerciseId, sets } of list) {
    const ex = find(exerciseId)
    if (!ex || sets <= 0) continue
    for (const m of ex.primary) raw[m] = (raw[m] ?? 0) + sets
    for (const m of ex.secondary) raw[m] = (raw[m] ?? 0) + sets * 0.5
  }
  const max = Math.max(0, ...Object.values(raw))
  const out: Partial<Record<Muscle, number>> = {}
  for (const [m, v] of Object.entries(raw) as [Muscle, number][]) out[m] = max ? v / max : 0
  return out
}

/** Ước lượng thời gian buổi (phút). Tạ: mỗi set ~40s + thời gian nghỉ của bài. Chạy: theo kế hoạch. */
export function estimateMinutes(plan: Plan, day: PlanDay, date: string, find: (id: string) => Exercise | undefined): number | undefined {
  if (day.type === 'run' || day.type === 'sport') return day.run?.minutes
  if (!day.items.length) return undefined
  const sec = day.items.reduce((a, it) => a + targetSets(plan, it, date) * (40 + (it.rest ?? find(it.exerciseId)?.rest ?? 90)), 0)
  return Math.round(sec / 60 / 5) * 5
}

/** Phút chạy mỗi tuần, `weeks` tuần gần nhất (cũ → mới). */
export function weeklyRunMinutes(sessions: Session[], today: string, weeks: number): number[] {
  const mon = mondayOf(today)
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(mon, -7 * (weeks - 1 - i))
    const end = addDays(start, 6)
    return sessions.filter((s) => s.type === 'run' && s.status !== 'skipped' && s.status !== 'active' && s.date >= start && s.date <= end).reduce((a, s) => a + (s.run?.minutes ?? 0), 0)
  })
}

export interface WeekSummary {
  strengthDone: number
  strengthPlanned: number
  runDone: number
  runPlanned: number
  runMinutes: number
  runKm: number
  totalSets: number
  /** Số set "hiệu quả" theo nhóm cơ: cơ chính = 1, cơ phụ = 0,5 */
  muscleSets: Partial<Record<Muscle, number>>
  tonnage: number
}

export function weekSummary(days: DayStatus[], find: (id: string) => Exercise | undefined): WeekSummary {
  const sum: WeekSummary = { strengthDone: 0, strengthPlanned: 0, runDone: 0, runPlanned: 0, runMinutes: 0, runKm: 0, totalSets: 0, muscleSets: {}, tonnage: 0 }
  for (const d of days) {
    if (d.plan?.type === 'strength') sum.strengthPlanned++
    // Ngày chạy, hoặc ngày tạ có chạy tối (plan.run)
    if (d.plan?.type === 'run' || (d.plan?.type === 'strength' && d.plan.run)) sum.runPlanned++
    for (const x of d.plan?.extras ?? []) {
      if (x.type === 'strength') sum.strengthPlanned++
      if (x.type === 'run') sum.runPlanned++
    }
    for (const s of d.sessions) {
      if (s.status === 'skipped' || s.status === 'active') continue
      if (s.type === 'strength') sum.strengthDone++
      if (s.type === 'run') {
        sum.runDone++
        sum.runMinutes += s.run?.minutes ?? 0
        sum.runKm += s.run?.km ?? 0
      }
      for (const e of s.entries) addEntry(sum, e, find)
    }
  }
  sum.runKm = Math.round(sum.runKm * 10) / 10
  return sum
}

function addEntry(sum: WeekSummary, e: SessionEntry, find: (id: string) => Exercise | undefined) {
  const ex = find(e.exerciseId)
  const n = workingSets(e.sets).length
  if (!ex || !n) return
  sum.totalSets += n
  sum.tonnage += volume(e.sets)
  for (const m of ex.primary) sum.muscleSets[m] = (sum.muscleSets[m] ?? 0) + n
  for (const m of ex.secondary) sum.muscleSets[m] = (sum.muscleSets[m] ?? 0) + n * 0.5
}

// ── Tab Tiến bộ ─────────────────────────────────────────────────

/** Chỉ số so sánh tiến bộ của 1 buổi: bài tạ = 1RM ước tính, bài khác = rep/giây tốt nhất. */
export const progressMetric = (h: HistoryPoint, mode: Exercise['mode']) => (mode === 'weight' ? h.bestE1rm : h.bestReps)

export interface ExerciseTrend {
  /** 'pr' = buổi gần nhất lập kỷ lục · 'stalled' = ≥3 buổi liền không vượt kỷ lục · 'steady' = 1–2 buổi · 'new' = mới 1 buổi */
  status: 'pr' | 'stalled' | 'steady' | 'new'
  /** Số buổi gần nhất liên tiếp không vượt kỷ lục trước đó */
  flat: number
}

export function exerciseTrend(history: HistoryPoint[], mode: Exercise['mode']): ExerciseTrend {
  if (history.length < 2) return { status: 'new', flat: 0 }
  let best = progressMetric(history[0], mode)
  let flat = 0
  for (const h of history.slice(1)) {
    const v = progressMetric(h, mode)
    if (v > best) {
      best = v
      flat = 0
    } else flat++
  }
  return { status: flat === 0 ? 'pr' : flat >= 3 ? 'stalled' : 'steady', flat }
}

export interface SessionRecord {
  exerciseId: string
  kind: 'weight' | 'e1rm'
  weight: number
  reps: number
  /** Tạ nặng nhất trước buổi này */
  prevWeight: number
}

/** Kỷ lục mới trong 1 buổi (dạng dữ liệu). Lần đầu tập bài không tính. */
export function sessionRecords(sessions: Session[], session: Session, find: (id: string) => Exercise | undefined): SessionRecord[] {
  const out: SessionRecord[] = []
  const before = sessions.filter((s) => s.id !== session.id && s.date <= session.date && s.status !== 'skipped')
  for (const e of session.entries) {
    const ex = find(e.exerciseId)
    if (!ex || ex.mode !== 'weight') continue
    const ws = workingSets(e.sets)
    if (!ws.length) continue
    const prev = records(exerciseHistory(before, e.exerciseId))
    if (!prev.bestE1rm) continue
    const topSet = ws.reduce((a, s) => ((s.weight ?? 0) > (a.weight ?? 0) || ((s.weight ?? 0) === (a.weight ?? 0) && (s.reps ?? 0) > (a.reps ?? 0)) ? s : a))
    const bestSet = ws.reduce((a, s) => (e1rm(s.weight ?? 0, s.reps ?? 0) > e1rm(a.weight ?? 0, a.reps ?? 0) ? s : a))
    const top = topSet.weight ?? 0
    const prevWeight = prev.topWeight?.value ?? 0
    if (top > prevWeight) out.push({ exerciseId: e.exerciseId, kind: 'weight', weight: top, reps: topSet.reps ?? 0, prevWeight })
    else if (e1rm(bestSet.weight ?? 0, bestSet.reps ?? 0) > prev.bestE1rm.value)
      out.push({ exerciseId: e.exerciseId, kind: 'e1rm', weight: bestSet.weight ?? 0, reps: bestSet.reps ?? 0, prevWeight })
  }
  return out
}

/** Nhóm cơ hiển thị ở "Số set / nhóm cơ" */
export const MUSCLE_GROUPS: { label: string; muscles: Muscle[] }[] = [
  { label: 'Ngực', muscles: ['chest'] },
  { label: 'Vai', muscles: ['shoulders', 'rear_delts'] },
  { label: 'Lưng / Xô', muscles: ['back', 'lats'] },
  { label: 'Tay trước', muscles: ['biceps'] },
  { label: 'Tay sau', muscles: ['triceps'] },
  { label: 'Chân', muscles: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'] },
  { label: 'Core', muscles: ['core'] },
]

/** Số set mỗi nhóm cơ: bài có cơ chính thuộc nhóm = 1 set, chỉ cơ phụ = 0,5. Mỗi bài tính 1 lần / nhóm. */
export function groupSets(sessions: Session[], find: (id: string) => Exercise | undefined): number[] {
  const out = MUSCLE_GROUPS.map(() => 0)
  for (const s of sessions) {
    if (s.status === 'skipped' || s.status === 'active') continue
    for (const e of s.entries) {
      const ex = find(e.exerciseId)
      const n = workingSets(e.sets).length
      if (!ex || !n) continue
      MUSCLE_GROUPS.forEach((g, i) => {
        if (ex.primary.some((m) => g.muscles.includes(m))) out[i] += n
        else if (ex.secondary.some((m) => g.muscles.includes(m))) out[i] += n * 0.5
      })
    }
  }
  return out
}

/** Phút + km chạy mỗi tuần, `weeks` tuần gần nhất (cũ → mới). */
export function weeklyRun(sessions: Session[], today: string, weeks: number): { start: string; minutes: number; km: number; count: number }[] {
  const mon = mondayOf(today)
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(mon, -7 * (weeks - 1 - i))
    const end = addDays(start, 6)
    const ss = sessions.filter((s) => s.type === 'run' && s.status !== 'skipped' && s.status !== 'active' && s.date >= start && s.date <= end)
    return {
      start,
      minutes: ss.reduce((a, s) => a + (s.run?.minutes ?? 0), 0),
      km: Math.round(ss.reduce((a, s) => a + (s.run?.km ?? 0), 0) * 10) / 10,
      count: ss.length,
    }
  })
}

export interface RangeStats {
  /** Số buổi đã tập (xong / rút ngắn), mọi loại */
  done: number
  /** Số buổi theo kế hoạch tới hôm nay */
  planned: number
  prs: number
  runMinutes: number
  runKm: number
}

/** Tổng kết từ `start` tới `today`. */
export function rangeStats(plan: Plan, sessions: Session[], start: string, today: string, find: (id: string) => Exercise | undefined): RangeStats {
  const r: RangeStats = { done: 0, planned: 0, prs: 0, runMinutes: 0, runKm: 0 }
  for (let d = start; d <= today; d = addDays(d, 1)) r.planned += dayActivities(planDayFor(plan, d)).length
  for (const s of sessions) {
    if (s.date < start || s.date > today || (s.status !== 'done' && s.status !== 'partial')) continue
    r.done++
    if (s.type === 'run') {
      r.runMinutes += s.run?.minutes ?? 0
      r.runKm += s.run?.km ?? 0
    }
    if (s.type === 'strength') r.prs += sessionRecords(sessions, s, find).length
  }
  r.runKm = Math.round(r.runKm * 10) / 10
  return r
}

/** Số tuần liền (tính lùi từ tuần này) không bỏ buổi nào theo kế hoạch. Tuần này chỉ tính khi đã có buổi. */
export function fullWeekStreak(plan: Plan, sessions: Session[], today: string, since: string): number {
  let n = 0
  for (let mon = mondayOf(today); mon >= mondayOf(since); mon = addDays(mon, -7)) {
    const days = weekDays(plan, sessions, mon, today)
    if (days.some((d) => d.state === 'missed' || d.state === 'skipped')) break
    if (days.some((d) => d.state === 'done' || d.state === 'partial')) n++
    else if (mon !== mondayOf(today)) break
  }
  return n
}

/** BMI = kg / m² */
export function bmi(weight?: number, heightCm?: number): number | undefined {
  if (!weight || !heightCm) return undefined
  return Math.round((weight / (heightCm / 100) ** 2) * 10) / 10
}

/** Nhóm động tác để gom bài ở tab Tiến bộ (theo cơ chính đầu tiên). */
export const MOVE_GROUPS = [
  { key: 'push', label: 'Push', hint: 'ngực, vai, tay sau', muscles: ['chest', 'shoulders', 'triceps'] },
  { key: 'pull', label: 'Pull', hint: 'lưng, xô, tay trước', muscles: ['back', 'lats', 'biceps', 'rear_delts', 'forearms'] },
  { key: 'legs', label: 'Chân', hint: 'đùi, mông, bắp chân', muscles: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'] },
  { key: 'core', label: 'Core', hint: 'bụng, lưng dưới', muscles: ['core'] },
] as const satisfies readonly { key: string; label: string; hint: string; muscles: readonly Muscle[] }[]

export function moveGroup(ex: Pick<Exercise, 'primary'>): string {
  const m = ex.primary[0]
  return MOVE_GROUPS.find((g) => (g.muscles as readonly Muscle[]).includes(m))?.key ?? 'other'
}

// ── Tổng kết theo khoảng (tuần / tháng) ─────────────────────────

export interface PeriodSummary {
  /** Mỗi hoạt động (kế hoạch + buổi ngoài kế hoạch) trong khoảng, theo thứ tự ngày. */
  acts: { date: string; type: DayType; done: boolean }[]
  strengthDays: number
  runKm: number
  runMinutes: number
}

/** Tổng kết từ `from` tới `to` (gồm cả 2 đầu): số ngày tạ, km/phút chạy, các hoạt động. */
export function periodSummary(plan: Plan, sessions: Session[], from: string, to: string, today: string): PeriodSummary {
  const acts: PeriodSummary['acts'] = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const st = dayStatus(plan, sessions, d, today)
    for (const a of matchActivities(st.plan, st.sessions)) acts.push({ date: d, type: a.type, done: a.done })
  }
  const ok = sessions.filter((s) => s.date >= from && s.date <= to && (s.status === 'done' || s.status === 'partial'))
  const runs = ok.filter((s) => s.type === 'run')
  return {
    acts,
    strengthDays: new Set(ok.filter((s) => s.type === 'strength').map((s) => s.date)).size,
    runKm: Math.round(runs.reduce((a, s) => a + (s.run?.km ?? 0), 0) * 10) / 10,
    runMinutes: runs.reduce((a, s) => a + (s.run?.minutes ?? 0), 0),
  }
}

/** Độ đều đặn: `weeks` tuần gần nhất (cũ → mới), không tính tuần trước buổi đầu tiên.
 *  Mỗi tuần: số buổi đã tập theo loại, số buổi tạ theo kế hoạch, km/phút chạy, buổi bỏ (ngày đã qua) / còn lại. */
export function weeklyConsistency(plan: Plan, sessions: Session[], today: string, weeks: number) {
  const first = sessions.reduce<string | undefined>((a, s) => (!a || s.date < a ? s.date : a), undefined)
  const mon = mondayOf(today)
  const out: { start: string; lift: number; liftPlan: number; run: number; km: number; minutes: number; missed: number; left: number }[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(mon, -7 * i)
    if (!first || addDays(start, 6) < first) continue
    const w = { start, lift: 0, liftPlan: 0, run: 0, km: 0, minutes: 0, missed: 0, left: 0 }
    for (const d of weekDays(plan, sessions, start, today)) {
      w.liftPlan += dayActivities(d.plan).filter((a) => a.type === 'strength').length
      for (const s of d.sessions)
        if (s.type === 'run' && (s.status === 'done' || s.status === 'partial')) {
          w.km += s.run?.km ?? 0
          w.minutes += s.run?.minutes ?? 0
        }
      for (const a of matchActivities(d.plan, d.sessions)) {
        if (a.done) a.type === 'strength' ? w.lift++ : w.run++
        else if (d.date < today && d.date >= first) w.missed++
        else if (d.date >= today) w.left++
      }
    }
    w.km = Math.round(w.km * 10) / 10
    out.push(w)
  }
  return out
}

/** Chuỗi số cho biểu đồ 1 bài: theo buổi hoặc theo tuần (lấy buổi tốt nhất trong tuần).
 *  kg = tạ nặng nhất; reps = số rep ở set nặng nhất (bài không tạ: rep/giây tốt nhất). */
export function exerciseSeries(hist: HistoryPoint[], by: 'session' | 'week', metric: 'kg' | 'reps'): { date: string; kg: number; reps: number }[] {
  const pts = hist.map((h) => {
    const top = h.sets.filter((s) => (s.weight ?? 0) === h.topWeight)
    return { date: h.date, kg: h.topWeight, reps: h.topWeight > 0 ? Math.max(0, ...top.map((s) => s.reps ?? 0)) : h.bestReps }
  })
  if (by === 'session') return pts
  const weeks = new Map<string, { date: string; kg: number; reps: number }>()
  for (const p of pts) {
    const k = mondayOf(p.date)
    const cur = weeks.get(k)
    const better = !cur || (metric === 'kg' ? p.kg > cur.kg || (p.kg === cur.kg && p.reps > cur.reps) : p.reps > cur.reps)
    if (better) weeks.set(k, { ...p, date: k })
  }
  return [...weeks.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export interface MonthStat {
  first: string
  /** Số tuần đã qua trong tháng (tháng này: tới hôm nay), để tính trung bình mỗi tuần. */
  weeks: number
  strengthDays: number
  runKm: number
  runMinutes: number
  /** Buổi đã tập / buổi theo kế hoạch tới hôm nay. */
  done: number
  planned: number
}

/** Tháng chứa `date` (tới `today` nếu là tháng này). */
export function monthStat(plan: Plan, sessions: Session[], date: string, today: string): MonthStat {
  const first = date.slice(0, 8) + '01'
  const [y, m] = first.split('-').map(Number)
  const nextFirst = `${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, '0')}-01`
  const last = addDays(nextFirst, -1)
  const end = last < today ? last : today
  const p = periodSummary(plan, sessions, first, end, today)
  const firstUse = sessions.reduce<string | undefined>((a, s) => (!a || s.date < a ? s.date : a), undefined)
  // Không tính kế hoạch trước ngày bắt đầu dùng app
  const acts = p.acts.filter((a) => a.done || (!!firstUse && a.date >= firstUse))
  const from = firstUse && firstUse > first ? firstUse : first
  const days = Math.max(1, diffDays(from, end) + 1)
  return {
    first,
    weeks: days / 7,
    strengthDays: p.strengthDays,
    runKm: p.runKm,
    runMinutes: p.runMinutes,
    done: acts.filter((a) => a.done).length,
    planned: acts.length,
  }
}

/** Tiến độ buổi đang tập: bài / set đã xong, %, ước tính phút còn lại (mỗi set còn lại ~40s + nghỉ của bài). */
export function sessionProgress(s: Session, find: (id: string) => Exercise | undefined) {
  let doneSets = 0
  let totalSets = 0
  let doneEx = 0
  let sec = 0
  for (const e of s.entries) {
    const d = e.sets.filter((x) => x.done).length
    doneSets += d
    totalSets += e.sets.length
    if (e.sets.length && d === e.sets.length) doneEx++
    sec += (e.sets.length - d) * (40 + (find(e.exerciseId)?.rest ?? 90))
  }
  return {
    doneSets,
    totalSets,
    doneEx,
    totalEx: s.entries.length,
    pct: totalSets ? Math.round((doneSets / totalSets) * 100) : 0,
    minsLeft: Math.round(sec / 60),
  }
}

// ── Chạy: so với mục tiêu ───────────────────────────────────────

/** Mục tiêu chạy theo lịch của ngày đó (chữ), nếu ngày đó có kế hoạch chạy. */
export function runTargetOn(plan: Plan, date: string): string | undefined {
  const day = planDayFor(plan, date)
  if (!day) return undefined
  return (day.run && runTargetFor(plan, day, date)) || day.extras?.find((x) => x.type === 'run')?.target || undefined
}

export interface RunCheck {
  ok: boolean
  text: string
}

/**
 * So buổi chạy với mục tiêu: trần nhịp tim ("HR ≤ 150", "HR 120–150") và khoảng pace ("pace 6:45–7:15").
 * Buổi có đoạn nhanh ("@ 5:40", "+ …") thì số trung bình cả buổi không nói lên gì → không chấm phần đó.
 */
export function checkRun(target: string | undefined, run: RunLog | undefined): RunCheck | undefined {
  if (!target || !run || target.includes('@')) return undefined
  const cap = Number(target.match(/HR\s*(?:≤|<=?)\s*(\d{2,3})/)?.[1] ?? target.match(/HR\s*\d{2,3}\s*[–-]\s*(\d{2,3})/)?.[1])
  if (cap && run.hr && run.hr > cap) return { ok: false, text: `Nhịp tim cao hơn mức ${cap}` }
  const p = target.includes('+') ? null : target.match(/pace\s*(\d+):(\d\d)\s*[–-]\s*(\d+):(\d\d)/)
  if (p && run.paceSec) {
    if (run.paceSec < Number(p[1]) * 60 + Number(p[2]) - 5) return { ok: false, text: 'Nhanh hơn mục tiêu' }
    if (run.paceSec > Number(p[3]) * 60 + Number(p[4]) + 5) return { ok: false, text: 'Chậm hơn mục tiêu' }
    return { ok: true, text: 'Đúng mục tiêu' }
  }
  return cap && run.hr ? { ok: true, text: 'Đúng mức nhịp tim' } : undefined
}
