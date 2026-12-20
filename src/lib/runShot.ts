import type { RunLog, RunSplit } from '../types'
import { addDays, toKey, fromKey } from './date'
import { parseNum } from './format'

/**
 * Chữ đọc được từ ảnh chụp buổi chạy (Apple Fitness, Strava…) → số liệu.
 * Dựa vào ĐƠN VỊ (KM, BPM, KCAL, /KM, 0:45:12), không dựa vào tên mục → máy tiếng Anh hay tiếng Việt đều được.
 */
export interface RunShot {
  km?: number
  sec?: number
  paceSec?: number
  hr?: number
  kcal?: number
  splits?: RunSplit[]
  /** Ngày ghi trong ảnh */
  date?: string
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** Số km tạm của dòng cuối lẻ, gán lại thành km kế tiếp khi gộp xong */
const LAST = 999
const PACE_OK = (s: number) => s >= 150 && s <= 1200
const HR_OK = (n: number) => n >= 50 && n <= 220

/** "1  6'30"  148BPM 210W" / "1 06:30 6'30"/KM 148BPM" / "1 6:30 2 148" (Strava) */
function parseSplit(line: string): RunSplit | undefined {
  // Strava: "5 5:36 -1 171" (km, pace, độ cao, nhịp tim), có khi sót dấu ":"; dòng cuối lẻ ghi "0.9" / "09"
  const v = line.match(/^\W*(\d{1,2}|0[.,]\d{1,2})\s+(\d{1,2}):?(\d{2})\s+\W{0,2}\d{1,3}\s+(\d{2,3})\s*$/)
  if (v && HR_OK(Number(v[4]))) {
    const paceSec = Number(v[2]) * 60 + Number(v[3])
    const part = v[1].startsWith('0') ? Number(`0.${v[1].replace(/\D/g, '').slice(1)}`) : 1
    if (PACE_OK(paceSec) && part > 0) return { n: part < 1 ? LAST : Number(v[1]), sec: Math.round(paceSec * part), paceSec, hr: Number(v[4]) }
  }
  // Đọc sót dấu phút: 637"KM hoặc 637/KM → 6'37"KM; sót dấu ":" ở cột Time: 1 0643 6'43"/KM → 1 06:43 6'43"/KM
  const m = line
    .replace(/(?<![\d:'])(\d{1,2})(\d{2})(?=\s*(?:"|['"]*\s*\/\s*k?m\b))/gi, "$1'$2")
    .replace(/^(\W*\d{1,2}\s+)([01]?\d)([0-5]\d)(?=\s+\d{1,2}\s*[:'])/, '$1$2:$3')
    .match(/^\W*(\d{1,2})\s+(\d{1,2}\s*[:'].*)$/)
  if (!m) return undefined
  const times = [...m[2].matchAll(/(\d{1,2})\s*[:']\s*(\d{2})(?!\d)/g)].map((t) => Number(t[1]) * 60 + Number(t[2]))
  if (!times.length) return undefined
  const pace = times.length > 1 ? times[1] : times[0]
  const n = Number(m[1])
  if (!n || n > 60 || !PACE_OK(pace)) return undefined
  // Chữ "BPM" nhỏ hay bị đọc thành 8PM / sPM / BPN / M
  const hr = Number(m[2].match(/(?<![\d:'])(\d{2,3})\s*(?:[b8s]?p[mn]|m)\b/i)?.[1] ?? m[2].match(/\s(\d{2,3})\s*$/)?.[1])
  return { n, sec: times[0], paceSec: pace, hr: HR_OK(hr) ? hr : undefined }
}

function parseDate(text: string, today: string): string | undefined {
  const t = text.toLowerCase()
  let d: number | undefined
  let mo: number | undefined
  const mon = MONTHS.join('|')
  const a = t.match(new RegExp(`\\b(${mon})[a-z]*\\.?\\s+(\\d{1,2})\\b(?!:)`))
  const b = t.match(new RegExp(`\\b(\\d{1,2})\\s+(${mon})`))
  const c = t.match(/\b(\d{1,2})\s+(?:thg|thang|tháng)\s*(\d{1,2})/)
  if (a) ((mo = MONTHS.indexOf(a[1])), (d = Number(a[2])))
  else if (b) ((mo = MONTHS.indexOf(b[2])), (d = Number(b[1])))
  else if (c) ((mo = Number(c[2]) - 1), (d = Number(c[1])))
  if (mo === undefined || !d || d > 31 || mo > 11) return undefined
  // Ảnh không ghi năm → lấy lần gần nhất đã qua
  const now = fromKey(today)
  const key = toKey(new Date(now.getFullYear(), mo, d))
  return key <= addDays(today, 1) ? key : toKey(new Date(now.getFullYear() - 1, mo, d))
}

export function parseRunShot(raw: string, today: string): RunShot {
  const text = raw
    .replace(/[’‘`´′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—]/g, '-')
  const splits: RunSplit[] = []
  const rest: string[] = []
  for (const line of text.split('\n')) {
    const s = parseSplit(line)
    if (s && !splits.some((x) => x.n === s.n)) splits.push(s)
    else rest.push(line)
  }
  const body = rest.join('\n')
  const out: RunShot = { date: parseDate(body, today) }
  if (splits.length) out.splits = splits.sort((a, b) => a.n - b.n)

  const p =
    body.match(/(\d{1,2})\s*[:']\s*(\d{2})\s*["']*\s*\/\s*k?m/i) ??
    body.match(/(\d{1,2})'\s*(\d{2})\s*(?:"|'')/) ??
    body.match(/(?<![\d:])(\d)(\d{2})\s*["']+\s*\/?\s*km/i)
  if (p) {
    const v = Number(p[1]) * 60 + Number(p[2])
    if (PACE_OK(v)) out.paceSec = v
  }

  // Giờ: bỏ pace, khoảng giờ "6:05-6:50AM"
  const clean = body
    .replace(/\d{1,2}\s*[:']\s*\d{2}\s*["']*\s*\/\s*k?m/gi, ' ')
    .replace(/\d{1,2}:\d{2}\s*(?:[ap]m)?\s*-\s*\d{1,2}:\d{2}\s*(?:[ap]m)?/gi, ' ')
    .replace(/\d{1,2}:\d{2}\s*[ap]m/gi, ' ')
  const full = [...clean.matchAll(/(\d{1,2}):(\d{2}):(\d{2})/g)].map((t) => Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3]))
  const short = [...clean.matchAll(/(?<![\d:])(\d{1,3}):(\d{2})(?![\d:])/g)].map((t) => Number(t[1]) * 60 + Number(t[2]))

  const kms = [...body.matchAll(/(\d{1,4}(?:[.,]\d{1,2})?)\s*km\b(?!\s*\/\s*h)/gi)]
    .map((m) => ({ v: parseNum(m[1]) ?? 0, dec: /[.,]/.test(m[1]) }))
    .sort((a, b) => Number(b.dec) - Number(a.dec))
  let km = kms[0]?.v
  // Mất dấu chấm: "702KM" → 7.02
  if (km && !kms[0].dec && km > 60) km /= 100
  if (km && km >= 0.2 && km <= 100) out.km = km
  // Ảnh chỉ có bảng từng km: giờ / nhịp tim còn lại là đồng hồ máy hoặc dòng đọc sót, không phải số cả buổi
  if (splits.length && !out.km) return { date: out.date, splits: out.splits }

  const times = [...full, ...short]
  if (out.km && out.paceSec && times.length) {
    const want = out.km * out.paceSec
    out.sec = times.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a))
  } else out.sec = full[0] ?? (short.length ? Math.max(...short) : undefined)
  if (!out.paceSec && out.km && out.sec) {
    const v = Math.round(out.sec / out.km)
    if (PACE_OK(v)) out.paceSec = v
  }

  out.hr = [...body.matchAll(/(?<![\d:])(\d{2,3})\s*[b8]pm/gi)].map((m) => Number(m[1])).find(HR_OK)
  // Fitness ghi 2 số (vận động / tổng) → lấy vận động = số nhỏ hơn
  const cals = [...body.matchAll(/(\d{1,2},\d{3}|\d{2,4})\s*k?cal\b/gi)].map((m) => parseNum(m[1]) ?? 0).filter((n) => n >= 20 && n <= 6000)
  if (cals.length) out.kcal = Math.min(...cals)
  return out
}

/** Các km bị sót trong bảng từng km (vd đọc được 1–4, 6–9 → [5]). */
export function missingSplits(splits: RunSplit[] = []): number[] {
  if (splits.some((s) => s.n === LAST)) splits = splits.filter((s) => s.n !== LAST)
  const have = new Set(splits.map((s) => s.n))
  return Array.from({ length: Math.max(0, ...have) }, (_, i) => i + 1).filter((n) => !have.has(n))
}

/** Km cuối thường lẻ (8.02 km → km 9 chỉ 20 m): ảnh chỉ ghi pace nên tự tính số giây thật. */
function fixLast(splits: RunSplit[] | undefined, km?: number): RunSplit[] | undefined {
  if (!splits?.length || !km) return splits
  const part = km - Math.floor(km)
  return splits.map((s) => (s.n === Math.floor(km) + 1 && s.sec === s.paceSec ? { ...s, sec: Math.max(1, Math.round(s.paceSec * part)) } : s))
}

/** Nhịp tim trung bình cả buổi tính từ từng km (km lâu hơn thì nặng hơn). */
function splitHr(splits: RunSplit[] | undefined, km?: number): number | undefined {
  if (!splits?.length || !km || missingSplits(splits).length || splits.length < Math.floor(km)) return undefined
  const withHr = splits.filter((s) => s.hr)
  if (!withHr.length) return undefined
  return Math.round(withHr.reduce((a, s) => a + s.hr! * s.sec, 0) / withHr.reduce((a, s) => a + s.sec, 0))
}

/** Gộp nhiều ảnh của 1 buổi (ảnh tổng + ảnh từng km). */
export function mergeShots(list: RunShot[]): RunShot {
  const out: RunShot = {}
  for (const s of list) {
    out.km ??= s.km
    out.sec ??= s.sec
    out.paceSec ??= s.paceSec
    out.hr ??= s.hr
    out.kcal ??= s.kcal
    out.date ??= s.date
    for (const x of s.splits ?? []) {
      const old = out.splits?.find((y) => y.n === x.n)
      if (old) old.hr ??= x.hr
      else out.splits = [...(out.splits ?? []), { ...x }]
    }
  }
  out.splits?.sort((a, b) => a.n - b.n)
  const end = out.splits?.at(-1)
  if (end?.n === LAST) end.n = (out.splits!.at(-2)?.n ?? 0) + 1
  return out
}

/** km × pace lệch thời gian > 4% → có số đọc sai. */
export const shotMismatch = (s: RunShot) => !!(s.km && s.sec && s.paceSec && Math.abs(s.km * s.paceSec - s.sec) / s.sec > 0.04)

/** Điền số từ ảnh vào buổi chạy; số nào ảnh không có thì giữ nguyên. */
export function applyShot(run: RunLog, s: RunShot): RunLog {
  const rows = s.splits ?? run.splits
  // Không có ảnh tổng: đủ bảng từng km (không sót km nào) → tự cộng ra km, thời gian, pace và nhịp tim
  const complete = rows?.length && !missingSplits(rows).length ? rows : undefined
  const end = complete?.at(-1)
  const kmFromSplits = end
    ? end.sec < end.paceSec * 0.97
      ? Math.round((end.n - 1 + end.sec / end.paceSec) * 100) / 100
      : end.n
    : undefined
  const km = s.km ?? run.km ?? kmFromSplits
  const splits = fixLast(rows, km)
  const sec = s.sec ?? (run.minutes ? run.sec : complete?.reduce((a, x) => a + x.sec, 0))
  return {
    ...run,
    km,
    minutes: sec ? Math.round(sec / 60) : run.minutes,
    sec,
    paceSec: s.paceSec ?? run.paceSec ?? (sec && km ? Math.round(sec / km) : undefined),
    hr: s.hr ?? run.hr ?? splitHr(splits, km),
    kcal: s.kcal ?? run.kcal,
    splits,
  }
}
