// Ngày dạng 'YYYY-MM-DD' theo GIỜ ĐỊA PHƯƠNG. Không dùng toISOString (lệch ngày ở VN, UTC+7).

import { parseNum } from './format'

const pad = (n: number) => String(n).padStart(2, '0')

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayKey = () => toKey(new Date())

export function addDays(key: string, days: number): string {
  const d = fromKey(key)
  d.setDate(d.getDate() + days)
  return toKey(d)
}

/** Số ngày từ a tới b (b − a) */
export function diffDays(a: string, b: string): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000)
}

/** Thứ Hai của tuần chứa ngày `key` (tuần bắt đầu Thứ Hai) */
export function mondayOf(key: string): string {
  const wd = fromKey(key).getDay() // 0 = CN
  return addDays(key, wd === 0 ? -6 : 1 - wd)
}

export const weekdayOf = (key: string) => fromKey(key).getDay()

export const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
export const WEEKDAY_LONG = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
/** Thứ tự hiển thị trong tuần: T2 → CN */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

export function formatDay(key: string): string {
  const d = fromKey(key)
  return `${WEEKDAY_LONG[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`
}

export function formatShort(key: string): string {
  const d = fromKey(key)
  return `${d.getDate()}/${d.getMonth() + 1}`
}

export function formatDuration(ms: number): string {
  const min = Math.round(ms / 60000)
  if (min < 60) return `${min}'`
  return `${Math.floor(min / 60)}h${pad(min % 60)}`
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${pad(s % 60)}`
}

/** 330 → "5:30/km" */
export function formatPace(secPerKm?: number): string {
  if (!secPerKm || !isFinite(secPerKm)) return '–'
  return `${formatClock(secPerKm)}/km`
}

/** "5:30" hoặc "5.5" → giây/km */
export function parsePace(text: string): number | undefined {
  const t = text.trim()
  if (!t) return undefined
  if (t.includes(':')) {
    const [m, s] = t.split(':').map(Number)
    if (isNaN(m) || isNaN(s)) return undefined
    return m * 60 + s
  }
  const v = parseNum(t) ?? NaN
  return isNaN(v) ? undefined : Math.round(v * 60)
}
