import { Dumbbell, Footprints, Moon, Play, Settings2, Trophy } from 'lucide-react'
import { useState } from 'react'
import { DayLogSheet } from '../components/DayLogSheet'
import { Button, Card, Chip, cx } from '../components/ui'
import { addDays, formatDay, formatDuration, formatPace, todayKey, WEEKDAY_LONG } from '../lib/date'
import { cycleWeek, isDeload, planDayFor, runTargetFor, targetSets, workingSets } from '../lib/training'
import { useActiveSession, useStore } from '../store'
import type { DayType, PlanDay, Session } from '../types'

export const TYPE_META: Record<DayType, { label: string; tone: 'accent' | 'run' | 'sport' | 'mute'; Icon: typeof Dumbbell }> = {
  strength: { label: 'Tạ', tone: 'accent', Icon: Dumbbell },
  run: { label: 'Chạy', tone: 'run', Icon: Footprints },
  sport: { label: 'Thể thao', tone: 'sport', Icon: Trophy },
  rest: { label: 'Nghỉ', tone: 'mute', Icon: Moon },
}

export function Today({ openWorkout, openSettings }: { openWorkout: (id: string) => void; openSettings: () => void }) {
  const plan = useStore((s) => s.plan)
  const sessions = useStore((s) => s.sessions)
  const startStrength = useStore((s) => s.startStrength)
  const active = useActiveSession()
  const today = todayKey()
  const day = planDayFor(plan, today)
  const todays = sessions.filter((s) => s.date === today && s.status !== 'active')
  const [log, setLog] = useState<PlanDay | undefined | null>(null)
  const [pickOther, setPickOther] = useState(false)
  const week = cycleWeek(plan, today)
  const deload = isDeload(plan, today)

  const start = (d?: PlanDay) => openWorkout(startStrength(today, d))

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-black tracking-tight">
            <span className="text-accent">NN</span>gize
          </div>
          <div className="text-sm text-sub">{formatDay(today)}</div>
        </div>
        <div className="flex items-center gap-2">
          <Chip tone={deload ? 'run' : 'mute'}>
            Tuần {week}/{plan.cycleWeeks}
            {deload ? ' · Deload' : ''}
          </Chip>
          <button onClick={openSettings} className="grid size-10 place-items-center rounded-full bg-card text-sub" aria-label="Cài đặt">
            <Settings2 size={18} />
          </button>
        </div>
      </header>

      <BackupNudge onOpen={openSettings} />

      {active && (
        <Card className="border-accent bg-accent-soft" onClick={() => openWorkout(active.id)}>
          <div className="flex items-center gap-3">
            <Play className="text-accent" />
            <div className="flex-1">
              <div className="font-semibold">Đang tập: {active.title}</div>
              <div className="text-xs text-sub">Bấm để tiếp tục</div>
            </div>
          </div>
        </Card>
      )}

      {todays.map((s) => (
        <DoneCard key={s.id} s={s} />
      ))}

      {!active && day && !todays.length && <PlanCard date={today} day={day} onStart={() => start(day)} onLog={() => setLog(day)} />}
      {!day && !active && !todays.length && <Card className="text-sub">Hôm nay chưa có kế hoạch. Thêm ở tab Kế hoạch, hoặc tập tự do.</Card>}

      {!active && (
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => start(undefined)}>
            <Dumbbell size={16} /> Tập tự do
          </Button>
          <Button onClick={() => setPickOther(true)}>Tập buổi khác…</Button>
        </div>
      )}

      {pickOther && (
        <Card>
          <div className="mb-2 text-sm text-sub">Dời buổi: hôm nay tập theo kế hoạch của ngày</div>
          <div className="grid gap-1.5">
            {plan.days
              .filter((d) => d.type !== 'rest')
              .map((d) => (
                <button
                  key={d.weekday}
                  onClick={() => {
                    setPickOther(false)
                    if (d.type === 'strength') start(d)
                    else setLog(d)
                  }}
                  className="flex items-center justify-between rounded-xl bg-card2 px-3 py-2.5 text-left text-sm"
                >
                  <span>
                    <span className="text-mute">{WEEKDAY_LONG[d.weekday]} · </span>
                    {d.title}
                  </span>
                  <Chip tone={TYPE_META[d.type].tone}>{TYPE_META[d.type].label}</Chip>
                </button>
              ))}
          </div>
        </Card>
      )}

      <Upcoming />
      {log !== null && <DayLogSheet open onClose={() => setLog(null)} date={today} day={log} />}
    </div>
  )
}

function PlanCard({ date, day, onStart, onLog }: { date: string; day: PlanDay; onStart: () => void; onLog: () => void }) {
  const plan = useStore((s) => s.plan)
  const ex = useStore((s) => s.ex)
  const meta = TYPE_META[day.type]
  const blocks = groupBy(day.items, (i) => i.block ?? 'Chính')
  return (
    <Card className={cx(day.type === 'strength' && 'border-accent/40', day.type === 'run' && 'border-run/40')}>
      <div className="flex items-center gap-2">
        <meta.Icon size={18} className={day.type === 'run' ? 'text-run' : day.type === 'sport' ? 'text-sport' : 'text-accent'} />
        <span className="text-xs text-mute uppercase">Hôm nay</span>
      </div>
      <div className="mt-1 text-xl font-bold">{day.title}</div>
      {day.run && <div className="mt-2 rounded-xl bg-run-soft px-3 py-2 text-sm text-run">{runTargetFor(plan, day, date)}</div>}
      {day.items.length > 0 && (
        <div className="mt-3 space-y-3">
          {Object.entries(blocks).map(([b, items]) => (
            <div key={b}>
              {Object.keys(blocks).length > 1 && <div className="mb-1 text-[11px] text-mute uppercase">{b}</div>}
              <div className="space-y-1">
                {items.map((it) => (
                  <div key={it.id} className="flex justify-between gap-3 text-sm">
                    <span className="truncate">{ex(it.exerciseId)?.name ?? it.exerciseId}</span>
                    <span className="shrink-0 text-sub tnum">
                      {targetSets(plan, it, date)} × {it.repMax === 0 ? 'max' : it.repMin === it.repMax ? it.repMin : `${it.repMin}–${it.repMax}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {day.checklist && (
        <ul className="mt-3 space-y-1 text-sm text-sub">
          {day.checklist.map((c) => (
            <li key={c}>• {c}</li>
          ))}
        </ul>
      )}
      <div className="mt-4">
        {day.type === 'strength' ? (
          <Button variant="primary" className="w-full" onClick={onStart}>
            <Play size={18} /> Bắt đầu buổi tập
          </Button>
        ) : (
          <Button variant={day.type === 'run' ? 'run' : 'primary'} className="w-full" onClick={onLog}>
            Ghi kết quả
          </Button>
        )}
      </div>
    </Card>
  )
}

export function DoneCard({ s, onClick }: { s: Session; onClick?: () => void }) {
  const ex = useStore((st) => st.ex)
  const meta = TYPE_META[s.type]
  const sets = s.entries.reduce((a, e) => a + workingSets(e.sets).length, 0)
  const status = s.status === 'done' ? 'Hoàn thành' : s.status === 'partial' ? 'Rút ngắn' : s.status === 'skipped' ? 'Đã bỏ' : 'Đang tập'
  return (
    <Card onClick={onClick}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <meta.Icon size={16} className="shrink-0 text-mute" />
          <span className="truncate font-semibold">{s.title}</span>
        </div>
        <Chip tone={s.status === 'skipped' ? 'bad' : 'accent'}>{status}</Chip>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-sub tnum">
        {s.startedAt && s.endedAt && s.type === 'strength' && <span>{formatDuration(s.endedAt - s.startedAt)}</span>}
        {sets > 0 && <span>{sets} set</span>}
        {s.run?.minutes && <span>{s.run.minutes}'</span>}
        {s.run?.km && <span>{s.run.km} km</span>}
        {s.run?.paceSec && <span>{formatPace(s.run.paceSec)}</span>}
        {s.feel && <span>Cảm giác {s.feel}/5</span>}
        {s.pain !== undefined && <span>Đau {s.pain}/10</span>}
      </div>
      {s.entries.length > 0 && (
        <div className="mt-2 text-xs text-mute">
          {s.entries
            .slice(0, 6)
            .map((e) => {
              const ws = workingSets(e.sets)
              const top = Math.max(...ws.map((x) => x.weight ?? 0))
              return `${ex(e.exerciseId)?.name ?? e.exerciseId}${top ? ` ${top}kg` : ''}`
            })
            .join(' · ')}
          {s.entries.length > 6 && ' …'}
        </div>
      )}
      {s.note && <div className="mt-1 text-xs text-sub italic">{s.note}</div>}
    </Card>
  )
}

/** Nhắc sao lưu: dữ liệu chỉ nằm trên máy này cho tới khi có đăng nhập (M2). */
function BackupNudge({ onOpen }: { onOpen: () => void }) {
  const count = useStore((s) => s.sessions.filter((x) => x.status !== 'active').length)
  const last = useStore((s) => s.settings.lastBackupAt)
  const days = last ? Math.floor((Date.now() - last) / 86_400_000) : Infinity
  if (count < 3 || days < 7) return null
  return (
    <button onClick={onOpen} className="w-full rounded-xl bg-sport-soft px-3 py-2.5 text-left text-sm text-sport">
      {last ? `Đã ${days} ngày chưa sao lưu` : 'Chưa sao lưu lần nào'} · dữ liệu đang chỉ nằm trên máy này. Bấm để sao lưu.
    </button>
  )
}

function Upcoming() {
  const plan = useStore((s) => s.plan)
  const today = todayKey()
  const next = [1, 2, 3].map((i) => addDays(today, i)).map((d) => ({ d, day: planDayFor(plan, d) }))
  return (
    <div>
      <div className="mb-2 text-xs font-medium text-mute uppercase">Sắp tới</div>
      <div className="space-y-1.5">
        {next.map(({ d, day }) => (
          <div key={d} className="flex items-center justify-between rounded-xl bg-card px-3 py-2.5 text-sm">
            <span className="text-sub">{formatDay(d)}</span>
            <span className="truncate pl-3">{day?.title ?? 'Nghỉ'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function groupBy<T>(arr: T[], key: (t: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {}
  for (const a of arr) (out[key(a)] ??= []).push(a)
  return out
}
