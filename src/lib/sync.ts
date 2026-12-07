import type { Session as AuthSession } from '@supabase/supabase-js'
import { create } from 'zustand'
import { useStore } from '../store'
import { supabase } from './supabase'
import { mergeRemote, sessionTime, type Row } from './syncMerge'

/**
 * Đồng bộ BUỔI ĐÃ TẬP giữa các máy (lịch tập, kho buổi… vẫn chỉ nằm trên máy).
 *  - Mọi thay đổi buổi tập ghi vào store ngay + đánh dấu trong `outbox` → offline vẫn chạy.
 *  - Đã đăng nhập & có mạng: kéo hết bảng `trn_sessions` của tài khoản, gộp, rồi đẩy outbox.
 *  - Xung đột: bản đổi sau thắng. Xoá = dòng `deleted = true` (để máy khác cũng xoá).
 */

export type SyncStatus = 'disabled' | 'signed-out' | 'idle' | 'syncing' | 'offline' | 'error'

interface SyncState {
  status: SyncStatus
  auth: AuthSession | null
  lastSyncedAt: number | null
  error: string | null
}

export const useSync = create<SyncState>(() => ({
  status: supabase ? 'signed-out' : 'disabled',
  auth: null,
  lastSyncedAt: null,
  error: null,
}))

const TABLE = 'trn_sessions'


// Thay đổi do chính sync kéo về → không đánh dấu outbox
let applying = false

/** Theo dõi store: buổi nào đổi (khác object) hoặc bị xoá → vào outbox. */
function watchSessions() {
  useStore.subscribe((s, prev) => {
    if (applying || s.sessions === prev.sessions || !useStore.persist.hasHydrated()) return
    const before = new Map(prev.sessions.map((x) => [x.id, x]))
    const now = Date.now()
    const outbox = { ...s.outbox }
    let changed = false
    for (const x of s.sessions) {
      if (before.get(x.id) !== x) ((outbox[x.id] = now), (changed = true))
      before.delete(x.id)
    }
    for (const id of before.keys()) ((outbox[id] = now), (changed = true))
    if (changed) {
      useStore.setState({ outbox })
      schedule()
    }
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
function schedule(ms = 2000) {
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), ms)
}

let running: Promise<void> | null = null

/** Đồng bộ ngay (gọi nhiều lần cùng lúc chỉ chạy 1). */
export function syncNow(): Promise<void> {
  if (!running) running = run().finally(() => (running = null))
  return running
}

async function run() {
  const userId = useSync.getState().auth?.user.id
  if (!supabase || !userId) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    useSync.setState({ status: 'offline' })
    return
  }
  useSync.setState({ status: 'syncing', error: null })
  try {
    // 1. Kéo về
    const { data, error } = await supabase.from(TABLE).select('id,date,data,deleted,updated_at').eq('user_id', userId)
    if (error) throw error
    const rows = (data ?? []) as Omit<Row, 'user_id'>[]

    // 2. Gộp: bản đổi sau thắng
    const st = useStore.getState()
    const merged = mergeRemote(st.sessions, st.outbox, rows)
    const outbox = merged.outbox
    applying = true
    try {
      useStore.setState({
        outbox,
        ...(merged.sessions ? { sessions: merged.sessions } : {}),
      })
    } finally {
      applying = false
    }

    // 3. Đẩy lên
    const pending = Object.entries(outbox)
    if (pending.length) {
      const sessions = new Map(useStore.getState().sessions.map((s) => [s.id, s]))
      const upload: Row[] = pending.map(([id, at]) => {
        const s = sessions.get(id)
        return { id, user_id: userId, date: s?.date ?? '', data: s ?? null, deleted: !s, updated_at: new Date(at).toISOString() }
      })
      for (let i = 0; i < upload.length; i += 500) {
        const { error: e } = await supabase.from(TABLE).upsert(upload.slice(i, i + 500), { onConflict: 'user_id,id' })
        if (e) throw e
      }
      // Bỏ khỏi outbox những buổi không bị sửa thêm trong lúc đẩy
      const cur = { ...useStore.getState().outbox }
      for (const [id, at] of pending) if (cur[id] === at) delete cur[id]
      useStore.setState({ outbox: cur })
    }
    useSync.setState({ status: 'idle', lastSyncedAt: Date.now() })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)
    useSync.setState({
      status: 'error',
      error: /could not find the table|does not exist|PGRST205/i.test(msg) ? 'Chưa tạo bảng trn_sessions trên Supabase' : msg,
    })
  }
}

/** Lần đầu đăng nhập trên máy này với tài khoản này: đưa mọi buổi đã có vào outbox (giữ mốc thời gian thật của buổi). */
function enqueueAllFor(userId: string) {
  const key = 'nngize.syncUser'
  if (localStorage.getItem(key) === userId) return
  const st = useStore.getState()
  const outbox = { ...st.outbox }
  for (const s of st.sessions) outbox[s.id] = Math.max(outbox[s.id] ?? 0, sessionTime(s))
  useStore.setState({ outbox })
  localStorage.setItem(key, userId)
}

let started = false
/** Gọi 1 lần khi mở app. */
export function initSync() {
  if (started || !supabase) return
  started = true
  watchSessions()
  const onAuth = (auth: AuthSession | null) => {
    useSync.setState({ auth, status: auth ? 'idle' : 'signed-out', error: null })
    if (auth) {
      enqueueAllFor(auth.user.id)
      void syncNow()
    }
  }
  void supabase.auth.getSession().then(({ data }) => onAuth(data.session))
  supabase.auth.onAuthStateChange((event, auth) => {
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') onAuth(auth)
    else if (auth) useSync.setState({ auth })
  })
  window.addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
  })
}
