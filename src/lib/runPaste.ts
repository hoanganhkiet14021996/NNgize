import type { RunKind, RunLog, Session } from '../types'
import { formatClock } from './date'
import { parseNum } from './format'
import { applyShot, type RunShot } from './runShot'

/** Câu nhờ Claude liệt kê buổi chạy (đã gửi ảnh trong chat) theo mẫu app đọc được. */
export const PASTE_PROMPT = `Liệt kê tất cả buổi chạy tôi đã gửi trong project này, mỗi buổi 1 dòng, đúng mẫu sau, không thêm chữ nào khác:
2026-12-12 | long | 10.02 km | 1:07:30 | 6:44/km | 148 bpm | 612 kcal
Loại chạy là một trong: easy, zone2, long, interval, tempo, recovery. Kcal là calo vận động (Active). Số nào không có thì ghi "-", không được đoán.`

export interface PastedRun extends RunShot {
  date: string
  kind?: RunKind
}

const KINDS: RunKind[] = ['zone2', 'long', 'interval', 'easy', 'tempo', 'recovery']

/** Đọc danh sách "ngày | loại | km | thời gian | pace | nhịp tim | kcal". Dòng không có ngày hợp lệ thì bỏ qua. */
export function parseRunList(text: string): PastedRun[] {
  const out: PastedRun[] = []
  for (const line of text.split('\n')) {
    const cells = line.split('|').map((c) => c.replace(/[`*]/g, '').trim()).filter(Boolean)
    const date = cells.shift()?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (!date || +date[2] < 1 || +date[2] > 12 || +date[3] < 1 || +date[3] > 31) continue
    const r: PastedRun = { date: date[0] }
    for (const c of cells) {
      const num = parseNum(c.match(/^[\d.,]+/)?.[0] ?? '')
      const t = c.match(/^(?:(\d+):)?(\d{1,3}):(\d{2})/)
      const sec = t ? Number(t[1] ?? 0) * 3600 + Number(t[2]) * 60 + Number(t[3]) : undefined
      const kind = KINDS.find((k) => k === c.toLowerCase().replace(/\s/g, ''))
      if (kind) r.kind = kind
      else if (sec && /\/\s*km/i.test(c)) r.paceSec = sec
      else if (sec) r.sec = sec
      else if (/bpm/i.test(c)) r.hr = num
      else if (/cal/i.test(c)) r.kcal = num
      else if (/km/i.test(c)) r.km = num
    }
    if (!r.km && !r.sec) continue
    if (!r.paceSec && r.km && r.sec) r.paceSec = Math.round(r.sec / r.km)
    out.push(r)
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export interface ImportRow {
  run: PastedRun
  /** Buổi đã có cùng ngày → bổ sung số vào đó thay vì tạo buổi trùng */
  session?: Session
  next: RunLog
  state: 'new' | 'update' | 'same'
}

export function planImport(list: PastedRun[], sessions: Session[]): ImportRow[] {
  const used = new Set<string>()
  return list.map((run) => {
    const session = sessions.find((s) => s.type === 'run' && s.date === run.date && (s.status === 'done' || s.status === 'partial') && !used.has(s.id))
    if (session) used.add(session.id)
    const old = session?.run ?? {}
    const next: RunLog = { ...applyShot(old, run), kind: old.kind ?? run.kind }
    const same = (['km', 'minutes', 'sec', 'paceSec', 'hr', 'kcal', 'kind'] as const).every((k) => old[k] === next[k])
    return { run, session, next, state: !session ? 'new' : same ? 'same' : 'update' }
  })
}

/** "8.71 km, 1:03:16, 7:16/km, tim 142" */
export const runLine = (r: RunShot) =>
  [
    r.km && `${r.km} km`,
    r.sec && (r.sec >= 3600 ? `${Math.floor(r.sec / 3600)}:${String(Math.floor(r.sec / 60) % 60).padStart(2, '0')}:${String(r.sec % 60).padStart(2, '0')}` : formatClock(r.sec)),
    r.paceSec && `${formatClock(r.paceSec)}/km`,
    r.hr && `tim ${r.hr}`,
    r.kcal && `${r.kcal} kcal`,
  ]
    .filter(Boolean)
    .join(', ')
