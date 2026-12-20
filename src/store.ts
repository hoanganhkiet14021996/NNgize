// Kho dữ liệu duy nhất (zustand, lưu localStorage). Chưa có đăng nhập / Supabase: sẽ thêm lớp sync sau.
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { findExercise } from './data/exercises'
import { racePlanOverrides } from './data/racePlan'
import { samplePlan } from './data/samplePlan'
import { copyItems, defaultTemplates } from './data/templates'
import { mondayOf, todayKey, weekdayOf } from './lib/date'
import { uid } from './lib/ids'
import { cancelRestPush, scheduleRestPush } from './lib/push'
import { isDeload, lastPerformance, prefillSets, suggest, targetSets } from './lib/training'
import type { BodyLog, Exercise, Plan, PlanDay, RunLog, Session, SessionStatus, SetLog, Settings, WorkoutTemplate } from './types'

// Lịch riêng (gitignore) nếu có trên máy này, không thì lịch mẫu.
const privateMods = import.meta.glob<{ myPlan?: (start: string) => Plan }>('./data/private/plan.ts', { eager: true })
export function defaultPlan(start = mondayOf(todayKey())): Plan {
  const mod = Object.values(privateMods)[0]
  return mod?.myPlan ? mod.myPlan(start) : samplePlan(start)
}

interface State {
  plan: Plan
  sessions: Session[]
  customExercises: Exercise[]
  /** Kho buổi tập */
  templates: WorkoutTemplate[]
  /** Buổi tập đã đổi trên máy này, chờ đẩy lên Supabase: id → lúc đổi (ms). Buổi không còn trong `sessions` = đã xoá. */
  outbox: Record<string, number>
  /** Các lần đo cơ thể (InBody…) */
  body: BodyLog[]
  settings: Settings
  /** Đồng hồ nghỉ: thời điểm kết thúc (ms) */
  restUntil?: number
  restTotal?: number
}

interface Actions {
  ex: (id: string) => Exercise | undefined
  startStrength: (date: string, day?: PlanDay) => string
  logDay: (input: { date: string; day?: PlanDay; type: Session['type']; title: string; status: SessionStatus; run?: RunLog; checklistDone?: string[]; feel?: number; pain?: number; note?: string }) => void
  /** Ghi nhanh buổi tạ đã tập (quên ghi): mỗi bài = số set × kg × rep, lưu thẳng là đã xong */
  logStrength: (input: { date: string; title: string; planWeekday?: number; rows: { exerciseId: string; planItemId?: string; sets: number; weight?: number; reps?: number }[]; feel?: number; note?: string }) => string
  updateSession: (id: string, patch: Partial<Session>) => void
  deleteSession: (id: string) => void
  finishSession: (id: string, patch: Pick<Session, 'feel' | 'pain' | 'note'>) => void
  addEntry: (sessionId: string, exerciseId: string) => void
  swapEntry: (sessionId: string, entryId: string, exerciseId: string) => void
  removeEntry: (sessionId: string, entryId: string) => void
  moveEntry: (sessionId: string, entryId: string, dir: -1 | 1) => void
  updateSet: (sessionId: string, entryId: string, setId: string, patch: Partial<SetLog>) => void
  addSet: (sessionId: string, entryId: string) => void
  removeSet: (sessionId: string, entryId: string, setId: string) => void
  startRest: (sec: number, next?: string) => void
  stopRest: (cancelPush?: boolean) => void
  setPlan: (plan: Plan) => void
  updatePlanDay: (weekday: number, patch: Partial<PlanDay>) => void
  /** Đổi buổi chỉ cho 1 ngày (undefined = về lịch hằng tuần) */
  setDayOverride: (date: string, day?: PlanDay) => void
  /** Mở lại buổi đã lưu để sửa bài/set (thành 'active') */
  reopenSession: (id: string) => boolean
  addCustomExercise: (e: Omit<Exercise, 'id' | 'custom'>) => string
  updateCustomExercise: (id: string, patch: Partial<Pick<Exercise, 'name' | 'vi' | 'primary'>>) => void
  deleteCustomExercise: (id: string) => void
  /** Thêm (không có id) hoặc sửa 1 buổi trong kho → id */
  saveTemplate: (t: Omit<WorkoutTemplate, 'id'> & { id?: string }) => string
  deleteTemplate: (id: string) => void
  /** Lưu buổi đã tập vào kho (set = số set đã làm, rep = khoảng rep đã làm) */
  templateFromSession: (sessionId: string) => string | undefined
  setSettings: (patch: Partial<Settings>) => void
  /** Thêm (không có id) hoặc sửa 1 lần đo */
  saveBody: (log: Omit<BodyLog, 'id'> & { id?: string }) => void
  deleteBody: (id: string) => void
  importAll: (data: Pick<State, 'plan' | 'sessions' | 'customExercises'> & { body?: BodyLog[]; templates?: WorkoutTemplate[] }) => void
  resetAll: () => void
}

const mapSession = (sessions: Session[], id: string, fn: (s: Session) => Session) => sessions.map((s) => (s.id === id ? fn(s) : s))
const mapEntry = (s: Session, entryId: string, fn: (e: Session['entries'][number]) => Session['entries'][number]) => ({
  ...s,
  entries: s.entries.map((e) => (e.id === entryId ? fn(e) : e)),
})

export const useStore = create<State & Actions>()(
  persist(
    (set, get) => {
      const newEntry = (sessionId: string, exerciseId: string, date: string, sets = 3, repMin = 8, repMax = 12) => {
        const ex = get().ex(exerciseId)
        const last = lastPerformance(get().sessions, exerciseId, { beforeDate: date, excludeSessionId: sessionId })
        const sug = ex ? suggest(ex, { sets, repMin, repMax }, last) : { reps: repMin, progress: 'new' as const, reason: '' }
        return { id: uid('e'), exerciseId, sets: prefillSets(sets, sug, () => uid('s')) }
      }

      return {
        plan: defaultPlan(),
        sessions: [],
        customExercises: [],
        templates: defaultTemplates(),
        outbox: {},
        body: [],
        settings: { restTimer: true, vibrate: true, sound: true },

        ex: (id) => findExercise(id, get().customExercises),

        startStrength: (date, day) => {
          const { plan, sessions } = get()
          const existing = sessions.find((s) => s.date === date && s.status === 'active')
          if (existing) return existing.id
          const id = uid('w')
          const deload = isDeload(plan, date)
          const entries = (day?.items ?? []).map((item) => {
            const ex = get().ex(item.exerciseId)
            const last = lastPerformance(sessions, item.exerciseId, { beforeDate: date })
            const sug = ex ? suggest(ex, item, last, deload) : { reps: item.repMin, progress: 'new' as const, reason: '' }
            return { id: uid('e'), exerciseId: item.exerciseId, planItemId: item.id, sets: prefillSets(targetSets(plan, item, date), sug, () => uid('s')) }
          })
          const s: Session = {
            id,
            date,
            type: day?.type ?? 'strength',
            title: day?.title ?? 'Buổi tập tự do',
            planWeekday: day?.weekday,
            status: 'active',
            startedAt: Date.now(),
            entries,
          }
          set({ sessions: [...sessions, s] })
          return id
        },

        logDay: ({ date, day, ...rest }) => {
          const s: Session = { id: uid('d'), date, planWeekday: day?.weekday, entries: [], startedAt: Date.now(), endedAt: Date.now(), ...rest }
          set({ sessions: [...get().sessions, s] })
        },

        logStrength: ({ date, title, planWeekday, rows, feel, note }) => {
          const id = uid('w')
          const entries = rows
            .filter((r) => r.sets > 0)
            .map((r) => ({
              id: uid('e'),
              exerciseId: r.exerciseId,
              planItemId: r.planItemId,
              sets: Array.from({ length: r.sets }, () => ({ id: uid('s'), weight: r.weight, reps: r.reps, done: true })),
            }))
          const s: Session = { id, date, type: 'strength', title, planWeekday, status: 'done', entries, feel, note }
          set({ sessions: [...get().sessions, s] })
          return id
        },

        updateSession: (id, patch) => set({ sessions: mapSession(get().sessions, id, (s) => ({ ...s, ...patch })) }),
        deleteSession: (id) => set({ sessions: get().sessions.filter((s) => s.id !== id) }),

        finishSession: (id, patch) =>
          set({
            restUntil: undefined,
            sessions: mapSession(get().sessions, id, (s) => {
              // Bỏ set chưa tick, bỏ bài không có set nào
              const entries = s.entries.map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })).filter((e) => e.sets.length)
              return { ...s, ...patch, entries, status: 'done', endedAt: s.endedAt ?? Date.now() }
            }),
          }),

        addEntry: (sessionId, exerciseId) => {
          const s = get().sessions.find((x) => x.id === sessionId)
          if (!s) return
          set({ sessions: mapSession(get().sessions, sessionId, (x) => ({ ...x, entries: [...x.entries, newEntry(sessionId, exerciseId, s.date)] })) })
        },

        swapEntry: (sessionId, entryId, exerciseId) => {
          const s = get().sessions.find((x) => x.id === sessionId)
          const old = s?.entries.find((e) => e.id === entryId)
          if (!s || !old) return
          const fresh = newEntry(sessionId, exerciseId, s.date, Math.max(1, old.sets.length))
          set({ sessions: mapSession(get().sessions, sessionId, (x) => mapEntry(x, entryId, (e) => ({ ...fresh, id: e.id, planItemId: e.planItemId }))) })
        },

        removeEntry: (sessionId, entryId) =>
          set({ sessions: mapSession(get().sessions, sessionId, (x) => ({ ...x, entries: x.entries.filter((e) => e.id !== entryId) })) }),

        moveEntry: (sessionId, entryId, dir) =>
          set({
            sessions: mapSession(get().sessions, sessionId, (x) => {
              const i = x.entries.findIndex((e) => e.id === entryId)
              const j = i + dir
              if (i < 0 || j < 0 || j >= x.entries.length) return x
              const entries = [...x.entries]
              ;[entries[i], entries[j]] = [entries[j], entries[i]]
              return { ...x, entries }
            }),
          }),

        updateSet: (sessionId, entryId, setId, patch) =>
          set({
            sessions: mapSession(get().sessions, sessionId, (x) =>
              mapEntry(x, entryId, (e) => {
                const idx = e.sets.findIndex((s) => s.id === setId)
                const sets = e.sets.map((s, i) => {
                  if (s.id === setId) return { ...s, ...patch }
                  // Đổi kg/rep ở 1 set → các set sau chưa tick đổi theo (đỡ phải gõ lại)
                  if (i > idx && !s.done && !patch.done && ('weight' in patch || 'reps' in patch)) {
                    return { ...s, ...('weight' in patch ? { weight: patch.weight } : {}), ...('reps' in patch ? { reps: patch.reps } : {}) }
                  }
                  return s
                })
                return { ...e, sets }
              }),
            ),
          }),

        addSet: (sessionId, entryId) =>
          set({
            sessions: mapSession(get().sessions, sessionId, (x) =>
              mapEntry(x, entryId, (e) => {
                const prev = e.sets[e.sets.length - 1]
                return { ...e, sets: [...e.sets, { id: uid('s'), weight: prev?.weight, reps: prev?.reps, done: false }] }
              }),
            ),
          }),

        removeSet: (sessionId, entryId, setId) =>
          set({ sessions: mapSession(get().sessions, sessionId, (x) => mapEntry(x, entryId, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== setId) }))) }),

        startRest: (sec, next) => {
          set({ restUntil: Date.now() + sec * 1000, restTotal: sec })
          if (get().settings.restPush) void scheduleRestPush(sec, next)
        },
        stopRest: (cancelPush = true) => {
          set({ restUntil: undefined })
          if (cancelPush) void cancelRestPush()
        },

        setPlan: (plan) => set({ plan }),
        updatePlanDay: (weekday, patch) => {
          const plan = get().plan
          const has = plan.days.some((d) => d.weekday === weekday)
          const days = has
            ? plan.days.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d))
            : [...plan.days, { weekday, type: 'rest' as const, title: 'Nghỉ', items: [], ...patch }]
          set({ plan: { ...plan, days } })
        },
        setDayOverride: (date, day) => {
          const plan = get().plan
          const overrides = { ...(plan.overrides ?? {}) }
          if (day) overrides[date] = { ...day, weekday: weekdayOf(date) }
          else delete overrides[date]
          set({ plan: { ...plan, overrides } })
        },
        reopenSession: (id) => {
          const { sessions } = get()
          if (sessions.some((s) => s.status === 'active' && s.id !== id)) return false
          set({ sessions: mapSession(sessions, id, (s) => ({ ...s, status: 'active' })) })
          return true
        },

        addCustomExercise: (e) => {
          const id = uid('cx_')
          set({ customExercises: [...get().customExercises, { ...e, id, custom: true }] })
          return id
        },
        updateCustomExercise: (id, patch) =>
          set({ customExercises: get().customExercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) }),
        deleteCustomExercise: (id) =>
          set({ customExercises: get().customExercises.filter((e) => e.id !== id) }),

        saveTemplate: (t) => {
          const list = get().templates
          if (t.id && list.some((x) => x.id === t.id)) {
            set({ templates: list.map((x) => (x.id === t.id ? { ...x, ...t, id: x.id } : x)) })
            return t.id
          }
          const id = uid('tpl')
          set({ templates: [...list, { ...t, id, items: copyItems(t.items) }] })
          return id
        },
        deleteTemplate: (id) => set({ templates: get().templates.filter((t) => t.id !== id) }),
        templateFromSession: (sessionId) => {
          const s = get().sessions.find((x) => x.id === sessionId)
          if (!s) return undefined
          const items = s.entries
            .map((e) => {
              const done = e.sets.filter((x) => x.done && !x.warmup)
              const sets = done.length ? done : e.sets.filter((x) => !x.warmup)
              const reps = sets.map((x) => x.reps ?? 0).filter((r) => r > 0)
              const ex = get().ex(e.exerciseId)
              return {
                id: uid('pi'),
                exerciseId: e.exerciseId,
                sets: Math.max(1, sets.length),
                repMin: reps.length ? Math.min(...reps) : 8,
                repMax: reps.length ? Math.max(...reps) : 12,
                rest: ex?.rest,
              }
            })
          if (!items.length) return undefined
          return get().saveTemplate({ title: s.title, items })
        },

        setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
        saveBody: (log) => {
          const body = get().body
          const next = log.id ? body.map((b) => (b.id === log.id ? { ...b, ...log, id: b.id } : b)) : [...body, { ...log, id: uid('b') }]
          set({ body: next.sort((a, b) => a.date.localeCompare(b.date)) })
        },
        deleteBody: (id) => set({ body: get().body.filter((b) => b.id !== id) }),
        importAll: (data) => set({ plan: data.plan, sessions: data.sessions, customExercises: data.customExercises ?? [], body: data.body ?? get().body, templates: data.templates ?? get().templates }),
        resetAll: () => set({ plan: defaultPlan(), sessions: [], customExercises: [], body: [], templates: defaultTemplates(), restUntil: undefined }),
      }
    },
    {
      name: 'nngize.v1',
      version: 6,
      // v2: bỏ chu kỳ giảm tải. v3: thay bằng lịch mới của người dùng (giữ nguyên các buổi đã ghi). v4: bỏ ghi chú tạm "Chi tiết bổ sung sau" ở ngày chạy. v5: áp lịch half marathon theo ngày 7/12–17/1 (buổi đã ghi giữ nguyên). v6: kho buổi tập
      migrate: (persisted, version) => {
        const s = persisted as Partial<State>
        if (version < 2 && s.plan) s.plan = { ...s.plan, deloadWeek: 0 }
        if (version < 3 && s.plan) s.plan = defaultPlan(s.plan.cycleStart)
        if (version < 4 && s.plan) {
          const clean = <T extends { run?: { target: string } }>(d: T): T =>
            d.run?.target.startsWith('Chi tiết bổ sung sau') ? { ...d, run: { ...d.run, target: '' } } : d
          s.plan = {
            ...s.plan,
            days: s.plan.days.map(clean),
            overrides: s.plan.overrides && Object.fromEntries(Object.entries(s.plan.overrides).map(([k, d]) => [k, clean(d)])),
          }
        }
        if (version < 5 && s.plan) s.plan = { ...s.plan, overrides: { ...(s.plan.overrides ?? {}), ...racePlanOverrides() } }
        if (version < 6 && !s.templates) s.templates = defaultTemplates()
        if (!s.outbox) s.outbox = {}
        return s as State & Actions
      },
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ plan: s.plan, sessions: s.sessions, customExercises: s.customExercises, templates: s.templates, outbox: s.outbox, body: s.body, settings: s.settings, restUntil: s.restUntil, restTotal: s.restTotal }),
    },
  ),
)

export const useActiveSession = () => useStore((s) => s.sessions.find((x) => x.status === 'active'))
