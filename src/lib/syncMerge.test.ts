import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { mergeRemote } from './syncMerge'

const s = (id: string, date: string, title = 'Push A'): Session => ({ id, date, type: 'strength', title, status: 'done', entries: [], endedAt: 1000 })
const iso = (ms: number) => new Date(ms).toISOString()

describe('mergeRemote (đồng bộ buổi tập)', () => {
  it('buổi máy khác ghi → thêm vào máy này', () => {
    const r = mergeRemote([s('a', '2026-12-07')], {}, [{ id: 'b', data: s('b', '2026-12-08'), deleted: false, updated_at: iso(5000) }])
    expect(r.sessions?.map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('máy này sửa sau → giữ bản máy này, vẫn chờ đẩy', () => {
    const r = mergeRemote([s('a', '2026-12-07', 'Mới')], { a: 9000 }, [{ id: 'a', data: s('a', '2026-12-07', 'Cũ'), deleted: false, updated_at: iso(5000) }])
    expect(r.sessions).toBeUndefined()
    expect(r.outbox.a).toBe(9000)
  })
  it('máy khác sửa sau → lấy bản máy khác, bỏ khỏi outbox', () => {
    const r = mergeRemote([s('a', '2026-12-07', 'Cũ')], { a: 1000 }, [{ id: 'a', data: s('a', '2026-12-07', 'Mới'), deleted: false, updated_at: iso(5000) }])
    expect(r.sessions?.[0].title).toBe('Mới')
    expect(r.outbox.a).toBeUndefined()
  })
  it('máy khác xoá → xoá ở máy này', () => {
    const r = mergeRemote([s('a', '2026-12-07')], {}, [{ id: 'a', data: null, deleted: true, updated_at: iso(5000) }])
    expect(r.sessions).toEqual([])
  })
  it('giống hệt → không đổi gì', () => {
    const r = mergeRemote([s('a', '2026-12-07')], {}, [{ id: 'a', data: s('a', '2026-12-07'), deleted: false, updated_at: iso(5000) }])
    expect(r.sessions).toBeUndefined()
  })
})
