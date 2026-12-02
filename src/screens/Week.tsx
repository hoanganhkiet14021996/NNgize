import { ChevronLeft, ChevronRight, Play, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { DayLogSheet } from '../components/DayLogSheet'
import { Button, Card, Chip, ConfirmButton, Sheet, cx } from '../components/ui'
import { MUSCLE_LABEL } from '../data/exercises'
import { addDays, formatDay, formatShort, mondayOf, todayKey, WEEKDAY_SHORT, weekdayOf } from '../lib/date'
import { cycleWeek, isDeload, weekDays, weekSummary, type DayStatus } from '../lib/training'
import { useStore } from '../store'
import type { Muscle } from '../types'
import { DoneCard, TYPE_META } from './Today'

const STATE: Record<DayStatus['state'], { label: string; cls: string }> = {
  done: { label: 'Xong', cls: 'bg-accent text-on-accent' },
  partial: { label: 'Rút ngắn', cls: 'bg-accent-soft text-accent' },
  skipped: { label: 'Bỏ', cls: 'bg-bad-soft text-bad' },
  missed: { label: 'Chưa ghi', cls: 'bg-card2 text-bad' },
  planned: { label: 'Sắp tới', cls: 'bg-card2 text-sub' },
  rest: { label: 'Nghỉ', cls: 'bg-card2 text-mute' },
  active: { label: 'Đang tập', cls: 'bg-accent-soft text-accent' },
}

export function Week({ openWorkout }: { openWorkout: (id: string) => void }) {
  const plan = useStore((s) => s.plan)
  const sessions = useStore((s) => s.sessions)
  const ex = useStore((s) => s.ex)
  const today = todayKey()
  const [monday, setMonday] = useState(mondayOf(today))
  const [open, setOpen] = useState<string>()
  const days = weekDays(plan, sessions, monday, today)
  const sum = weekSummary(days, ex)
  const muscles = (Object.entries(sum.muscleSets) as [Muscle, number][]).sort((a, b) => b[1] - a[1])
  const maxSets = Math.max(10, ...muscles.map((m) => m[1]))
  const deload = isDeload(plan, monday)

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <button onClick={() => setMonday(addDays(monday, -7))} className="grid size-10 place-items-center rounded-full bg-card text-sub" aria-label="Tuần trước">
          <ChevronLeft size={18} />
        </button>
        <div className="text-center">
          <div className="font-semibold">
            {formatShort(monday)} – {formatShort(addDays(monday, 6))}
          </div>
          <div className="text-xs text-mute">
            Tuần {cycleWeek(plan, monday)}/{plan.cycleWeeks} chu kỳ{deload ? ' · Deload' : ''}
            {monday !== mondayOf(today) && (
              <button className="ml-2 text-accent" onClick={() => setMonday(mondayOf(today))}>
                Tuần này
              </button>
            )}
          </div>
        </div>
        <button onClick={() => setMonday(addDays(monday, 7))} className="grid size-10 place-items-center rounded-full bg-card text-sub" aria-label="Tuần sau">
          <ChevronRight size={18} />
        </button>
      </header>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Tile k="Buổi tạ" v={`${sum.strengthDone}/${sum.strengthPlanned}`} />
        <Tile k="Buổi chạy" v={`${sum.runDone}/${sum.runPlanned}`} />
        <Tile k="Phút chạy" v={sum.runMinutes ? `${sum.runMinutes}'` : '–'} sub={sum.runKm ? `${sum.runKm} km` : undefined} />
      </div>

      <div className="space-y-1.5">
        {days.map((d) => {
          const meta = d.plan ? TYPE_META[d.plan.type] : TYPE_META.rest
          const st = STATE[d.state]
          return (
            <button key={d.date} onClick={() => setOpen(d.date)} className={cx('flex w-full items-center gap-3 rounded-2xl border bg-card px-3 py-3 text-left', d.date === today ? 'border-accent/60' : 'border-line')}>
              <div className="w-9 text-center">
                <div className="text-xs text-mute">{WEEKDAY_SHORT[weekdayOf(d.date)]}</div>
                <div className="font-semibold tnum">{formatShort(d.date).split('/')[0]}</div>
              </div>
              <meta.Icon size={16} className="shrink-0 text-mute" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{d.sessions[0]?.title ?? d.plan?.title ?? 'Nghỉ'}</div>
                {d.sessions.length > 0 && d.sessions[0].title !== d.plan?.title && d.plan && <div className="truncate text-xs text-mute">Kế hoạch: {d.plan.title}</div>}
              </div>
              <span className={cx('shrink-0 rounded-full px-2 py-0.5 text-xs font-medium', st.cls)}>{st.label}</span>
            </button>
          )
        })}
      </div>

      <Card>
        <div className="mb-3 flex items-baseline justify-between">
          <div className="font-semibold">Set theo nhóm cơ</div>
          <div className="text-xs text-mute">{sum.totalSets} set · {Math.round(sum.tonnage).toLocaleString('vi')}kg</div>
        </div>
        {muscles.length === 0 ? (
          <div className="text-sm text-mute">Chưa có set nào tuần này.</div>
        ) : (
          <div className="space-y-2">
            {muscles.map(([m, n]) => (
              <div key={m} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-2 text-sm">
                <span className="text-sub">{MUSCLE_LABEL[m]}</span>
                <div className="h-2 rounded-full bg-card2">
                  <div className={cx('h-full rounded-full', n >= 10 ? 'bg-accent' : 'bg-accent/50')} style={{ width: `${(n / maxSets) * 100}%` }} />
                </div>
                <span className="text-right tnum">{Math.round(n * 10) / 10}</span>
              </div>
            ))}
            <div className="pt-1 text-[11px] text-mute">Cơ chính = 1 set, cơ phụ = 0,5. Tham khảo: ~10–20 set/nhóm/tuần để tăng cơ.</div>
          </div>
        )}
      </Card>

      {open && <DaySheet date={open} onClose={() => setOpen(undefined)} openWorkout={openWorkout} />}
    </div>
  )
}

function Tile({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-3">
      <div className="text-[11px] text-mute">{k}</div>
      <div className="mt-0.5 text-lg font-bold tnum">{v}</div>
      {sub && <div className="text-[11px] text-sub">{sub}</div>}
    </div>
  )
}

function DaySheet({ date, onClose, openWorkout }: { date: string; onClose: () => void; openWorkout: (id: string) => void }) {
  const plan = useStore((s) => s.plan)
  const all = useStore((s) => s.sessions)
  const sessions = all.filter((x) => x.date === date)
  const startStrength = useStore((s) => s.startStrength)
  const deleteSession = useStore((s) => s.deleteSession)
  const day = plan.days.find((d) => d.weekday === weekdayOf(date))
  const [log, setLog] = useState(false)
  return (
    <Sheet open onClose={onClose} title={formatDay(date)}>
      <div className="space-y-3">
        {day && (
          <div className="text-sm text-sub">
            Kế hoạch: <span className="text-ink">{day.title}</span> <Chip tone={TYPE_META[day.type].tone}>{TYPE_META[day.type].label}</Chip>
          </div>
        )}
        {sessions.map((s) => (
          <div key={s.id} className="space-y-1.5">
            <DoneCard s={s} onClick={s.status === 'active' ? () => (onClose(), openWorkout(s.id)) : undefined} />
            {s.status !== 'active' && (
              <ConfirmButton variant="ghost" className="w-full text-bad" confirmText="Bấm lần nữa để xoá" onConfirm={() => deleteSession(s.id)}>
                <Trash2 size={14} /> Xoá buổi này
              </ConfirmButton>
            )}
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <Button variant={day?.type === 'strength' ? 'primary' : 'soft'} onClick={() => (onClose(), openWorkout(startStrength(date, day?.type === 'strength' ? day : undefined)))}>
            <Play size={16} /> Ghi buổi tạ
          </Button>
          <Button variant={day?.type === 'run' ? 'run' : 'soft'} onClick={() => setLog(true)}>
            Ghi chạy / khác
          </Button>
        </div>
      </div>
      {log && <DayLogSheet open onClose={() => setLog(false)} date={date} day={day && day.type !== 'strength' ? day : { weekday: weekdayOf(date), type: 'run', title: 'Chạy', items: [], run: { kind: 'easy', target: '' } }} />}
    </Sheet>
  )
}
