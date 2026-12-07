import type { Session } from '../types'

/** 1 dòng bảng trn_sessions */
export interface Row {
  id: string
  user_id: string
  date: string
  data: Session | null
  deleted: boolean
  updated_at: string
}

/** Lúc buổi được ghi/sửa lần cuối (dùng khi đẩy dữ liệu cũ lần đầu đăng nhập). */
export const sessionTime = (s: Session) => s.endedAt ?? s.startedAt ?? 0

/** Gộp dữ liệu kéo về với máy này: bản đổi sau thắng. `sessions` = undefined khi không có gì đổi. */
export function mergeRemote(
  local: Session[],
  outbox: Record<string, number>,
  rows: Pick<Row, 'id' | 'data' | 'deleted' | 'updated_at'>[],
): { sessions?: Session[]; outbox: Record<string, number> } {
  const out = { ...outbox }
  const byId = new Map(local.map((s) => [s.id, s]))
  let touched = false
  for (const r of rows) {
    const localAt = out[r.id]
    if (localAt !== undefined && localAt >= Date.parse(r.updated_at)) continue // bản trên máy mới hơn → sẽ đẩy lên
    delete out[r.id]
    if (r.deleted || !r.data) {
      if (byId.delete(r.id)) touched = true
    } else if (JSON.stringify(byId.get(r.id)) !== JSON.stringify(r.data)) {
      byId.set(r.id, r.data)
      touched = true
    }
  }
  const sessions = touched
    ? [...byId.values()].sort((a, b) => a.date.localeCompare(b.date) || sessionTime(a) - sessionTime(b))
    : undefined
  return { sessions, outbox: out }
}
