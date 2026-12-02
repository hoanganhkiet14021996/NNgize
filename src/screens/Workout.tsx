import { ArrowDown, ArrowUp, Check, ChevronLeft, Info, MoreHorizontal, Plus, Repeat, Timer, Trash2, Trophy, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ExerciseInfo, ExercisePicker } from '../components/ExerciseUI'
import { Button, Card, Chip, ConfirmButton, Label, NumInput, Scale, Sheet, cx } from '../components/ui'
import { formatClock, formatDay, formatDuration } from '../lib/date'
import { beep, keepAwake, unlockAudio, vibrate } from '../lib/device'
import { isDeload, lastPerformance, sessionPRs, suggest, workingSets } from '../lib/training'
import { useStore } from '../store'
import type { Exercise, Session, SessionEntry } from '../types'

export function Workout({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const session = useStore((s) => s.sessions.find((x) => x.id === sessionId))
  const addEntry = useStore((s) => s.addEntry)
  const [picker, setPicker] = useState(false)
  const [finish, setFinish] = useState(false)
  const now = useNow(1000)

  // Giữ màn hình sáng trong lúc tập
  useEffect(() => {
    void keepAwake(true)
    return () => void keepAwake(false)
  }, [])

  if (!session) return null
  const done = session.entries.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0)
  const total = session.entries.reduce((a, e) => a + e.sets.length, 0)

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-bg">
      <header className="pt-safe sticky top-0 z-10 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-3 pb-3">
          <button onClick={onClose} className="grid size-10 place-items-center rounded-full text-sub" aria-label="Thu nhỏ">
            <ChevronLeft />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{session.title}</div>
            <div className="text-xs text-mute tnum">
              {formatClock((now - (session.startedAt ?? now)) / 1000)} · {done}/{total} set
            </div>
          </div>
          <Button variant="primary" onClick={() => setFinish(true)}>
            Xong
          </Button>
        </div>
        <div className="h-0.5 bg-line">
          <div className="h-full bg-accent transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-3 px-3 pt-3 pb-40">
        <DeloadNote date={session.date} />
        {session.entries.map((e, i) => (
          <EntryCard key={e.id} session={session} entry={e} index={i} />
        ))}
        <Button className="w-full" onClick={() => setPicker(true)}>
          <Plus size={18} /> Thêm bài
        </Button>
      </main>

      <RestBar />
      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={(id) => addEntry(session.id, id)} />
      <FinishSheet open={finish} onClose={() => setFinish(false)} session={session} onDone={onClose} />
    </div>
  )
}

function DeloadNote({ date }: { date: string }) {
  const plan = useStore((s) => s.plan)
  if (!isDeload(plan, date)) return null
  return <div className="rounded-xl bg-run-soft px-3 py-2 text-sm text-run">Tuần deload: bớt ~{plan.deloadPct}% set, tạ nhẹ hơn, còn nhiều rep dự trữ.</div>
}

function EntryCard({ session, entry, index }: { session: Session; entry: SessionEntry; index: number }) {
  const s = useStore()
  const ex = s.ex(entry.exerciseId)
  const planItem = useMemo(() => s.plan.days.flatMap((d) => d.items).find((it) => it.id === entry.planItemId), [s.plan, entry.planItemId])
  const last = useMemo(() => lastPerformance(s.sessions, entry.exerciseId, { beforeDate: session.date, excludeSessionId: session.id }), [s.sessions, entry.exerciseId, session])
  const sug = ex ? suggest(ex, planItem ?? { sets: entry.sets.length, repMin: 8, repMax: 12 }, last, isDeload(s.plan, session.date)) : undefined
  const [info, setInfo] = useState(false)
  const [menu, setMenu] = useState(false)
  const [swap, setSwap] = useState(false)
  const allDone = entry.sets.length > 0 && entry.sets.every((x) => x.done)
  const unit = ex?.mode === 'time' ? 'giây' : 'rep'
  const target = planItem ? (planItem.repMax === 0 ? 'tối đa' : planItem.repMin === planItem.repMax ? `${planItem.repMin}` : `${planItem.repMin}–${planItem.repMax}`) : undefined

  return (
    <Card className={cx('p-3', allDone && 'opacity-60')}>
      <div className="flex items-start gap-2">
        <button onClick={() => setInfo(true)} className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-1.5">
            {planItem?.block && planItem.block !== 'Chính' && <Chip tone="sport">{planItem.block}</Chip>}
            <span className="truncate font-semibold">{ex?.name ?? entry.exerciseId}</span>
            <Info size={14} className="shrink-0 text-mute" />
          </div>
          <div className="mt-0.5 text-xs text-mute">
            {target && (
              <>
                Mục tiêu {entry.sets.length} × {target} {unit}
                {planItem?.note ? ` · ${planItem.note}` : ''}
              </>
            )}
          </div>
        </button>
        <button onClick={() => setMenu(true)} className="grid size-9 place-items-center rounded-full text-sub" aria-label="Tuỳ chọn">
          <MoreHorizontal size={18} />
        </button>
      </div>

      {(last || sug) && (
        <div className="mt-2 rounded-xl bg-bg px-3 py-2 text-xs">
          {last && (
            <div className="text-sub">
              Lần trước ({last.date.slice(5).split('-').reverse().join('/')}): <span className="text-ink tnum">{last.sets.map((x) => (ex?.mode === 'weight' ? `${x.weight ?? 0}×${x.reps}` : `${x.reps}`)).join(' · ')}</span>
            </div>
          )}
          {sug && (
            <div className={cx('mt-0.5', sug.progress === 'up' ? 'text-accent' : 'text-mute')}>
              {sug.progress === 'up' ? '↑ ' : ''}
              {sug.reason}
            </div>
          )}
        </div>
      )}

      <div className="mt-2 grid grid-cols-[2rem_1fr_1fr_3rem] items-center gap-2 text-[11px] text-mute uppercase">
        <span className="text-center">Set</span>
        <span className="text-center">{ex?.mode === 'weight' ? 'kg' : ex?.mode === 'bodyweight' ? '+kg' : ''}</span>
        <span className="text-center">{unit}</span>
        <span />
      </div>
      <div className="mt-1 space-y-1.5">
        {entry.sets.map((set, i) => (
          <SetRow key={set.id} ex={ex} session={session} entry={entry} setId={set.id} index={i} />
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={() => s.addSet(session.id, entry.id)}>
          <Plus size={16} /> Thêm set
        </Button>
      </div>

      <ExerciseInfo ex={ex} open={info} onClose={() => setInfo(false)} />
      <Sheet open={menu} onClose={() => setMenu(false)} title={ex?.name}>
        <div className="grid gap-2">
          <Button onClick={() => (setMenu(false), setSwap(true))}>
            <Repeat size={16} /> Đổi bài khác (máy bận…)
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={index === 0} onClick={() => s.moveEntry(session.id, entry.id, -1)}>
              <ArrowUp size={16} /> Lên
            </Button>
            <Button disabled={index === session.entries.length - 1} onClick={() => s.moveEntry(session.id, entry.id, 1)}>
              <ArrowDown size={16} /> Xuống
            </Button>
          </div>
          <ConfirmButton onConfirm={() => (setMenu(false), s.removeEntry(session.id, entry.id))}>
            <Trash2 size={16} /> Bỏ bài này
          </ConfirmButton>
        </div>
      </Sheet>
      <ExercisePicker open={swap} title="Đổi sang bài" onClose={() => setSwap(false)} onPick={(id) => s.swapEntry(session.id, entry.id, id)} />
    </Card>
  )
}

function SetRow({ ex, session, entry, setId, index }: { ex?: Exercise; session: Session; entry: SessionEntry; setId: string; index: number }) {
  const set = entry.sets.find((x) => x.id === setId)!
  const updateSet = useStore((s) => s.updateSet)
  const removeSet = useStore((s) => s.removeSet)
  const startRest = useStore((s) => s.startRest)
  const settings = useStore((s) => s.settings)
  const toggle = () => {
    unlockAudio()
    const done = !set.done
    updateSet(session.id, entry.id, set.id, { done })
    if (done) {
      if (settings.vibrate) vibrate(30)
      if (settings.restTimer && ex) startRest(ex.rest)
    }
  }
  return (
    <div className="grid grid-cols-[2rem_1fr_1fr_3rem] items-center gap-2">
      <button
        onClick={() => updateSet(session.id, entry.id, set.id, { warmup: !set.warmup })}
        onDoubleClick={() => removeSet(session.id, entry.id, set.id)}
        title="Bấm: đánh dấu khởi động · bấm đúp: xoá set"
        className={cx('h-11 rounded-lg text-sm font-semibold tnum', set.warmup ? 'text-sport' : 'text-sub')}
      >
        {set.warmup ? 'K' : index + 1}
      </button>
      {ex?.mode === 'time' ? (
        <div className="text-center text-xs text-mute">{ex.perSide ? 'mỗi bên' : ''}</div>
      ) : (
        <NumInput value={set.weight} placeholder="–" onChange={(v) => updateSet(session.id, entry.id, set.id, { weight: v })} className={cx(set.done && 'border-transparent bg-accent-soft')} />
      )}
      <NumInput value={set.reps} placeholder="–" onChange={(v) => updateSet(session.id, entry.id, set.id, { reps: v })} className={cx(set.done && 'border-transparent bg-accent-soft')} />
      <button
        onClick={toggle}
        aria-label={set.done ? 'Bỏ tick' : 'Xong set'}
        className={cx('grid h-11 place-items-center rounded-xl', set.done ? 'bg-accent text-on-accent' : 'border border-line bg-card2 text-mute')}
      >
        <Check size={20} strokeWidth={3} />
      </button>
    </div>
  )
}

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

function RestBar() {
  const until = useStore((s) => s.restUntil)
  const total = useStore((s) => s.restTotal ?? 90)
  const startRest = useStore((s) => s.startRest)
  const stop = useStore((s) => s.stopRest)
  const settings = useStore((s) => s.settings)
  const now = useNow(250)
  const left = until ? Math.ceil((until - now) / 1000) : 0
  useEffect(() => {
    if (until && left <= 0) {
      if (settings.vibrate) vibrate([200, 100, 200])
      if (settings.sound !== false) beep(3)
      stop()
    }
  }, [left, until, stop, settings])
  if (!until || left <= 0) return null
  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-xl items-center gap-3 px-4 pt-3">
        <Timer className="text-accent" size={20} />
        <div className="flex-1">
          <div className="text-xs text-mute">Nghỉ</div>
          <div className="text-2xl font-bold tnum">{formatClock(left)}</div>
        </div>
        <Button onClick={() => startRest(Math.max(0, left - 15) || 1)}>−15s</Button>
        <Button onClick={() => startRest(left + 30)}>+30s</Button>
        <button onClick={stop} className="grid size-11 place-items-center rounded-xl bg-card2 text-sub" aria-label="Bỏ qua nghỉ">
          <X size={18} />
        </button>
      </div>
      <div className="mx-auto mt-3 h-1 max-w-xl bg-line">
        <div className="h-full bg-accent" style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
      </div>
    </div>
  )
}

function FinishSheet({ open, onClose, session, onDone }: { open: boolean; onClose: () => void; session: Session; onDone: () => void }) {
  const s = useStore()
  const [feel, setFeel] = useState<number | undefined>(session.feel)
  const [pain, setPain] = useState<number | undefined>(session.pain)
  const [note, setNote] = useState(session.note ?? '')
  const doneSets = session.entries.reduce((a, e) => a + workingSets(e.sets).length, 0)
  const preview: Session = { ...session, entries: session.entries.map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })) }
  const prs = sessionPRs(s.sessions, preview, s.ex)
  const tonnage = session.entries.reduce((a, e) => a + workingSets(e.sets).reduce((b, x) => b + (x.weight ?? 0) * (x.reps ?? 0), 0), 0)

  return (
    <Sheet open={open} onClose={onClose} title="Kết thúc buổi tập" dismissOnBackdrop={false}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat k="Thời gian" v={formatDuration(Date.now() - (session.startedAt ?? Date.now()))} />
          <Stat k="Set xong" v={String(doneSets)} />
          <Stat k="Khối lượng" v={`${Math.round(tonnage).toLocaleString('vi')}kg`} />
        </div>
        {prs.length > 0 && (
          <div className="rounded-xl bg-accent-soft p-3 text-sm text-accent">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <Trophy size={16} /> Kỷ lục mới
            </div>
            {prs.map((p) => (
              <div key={p}>{p}</div>
            ))}
          </div>
        )}
        <div>
          <Label>Cảm giác buổi tập</Label>
          <Scale from={1} to={5} value={feel} onChange={setFeel} labels={['Rất mệt', 'Rất khoẻ']} />
        </div>
        <div>
          <Label>Đau háng / chấn thương (0 = không đau)</Label>
          <Scale from={0} to={10} value={pain} onChange={setPain} />
        </div>
        <div>
          <Label>Ghi chú</Label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="w-full rounded-xl border border-line bg-bg p-3 outline-none focus:border-accent" placeholder="Máy bận, ngủ ít, cảm giác vai…" />
        </div>
        <p className="text-xs text-mute">Set chưa tick sẽ không được lưu. {formatDay(session.date)}</p>
        <Button variant="primary" className="w-full" onClick={() => (s.finishSession(session.id, { feel, pain, note: note.trim() || undefined }), onDone())}>
          Lưu buổi tập
        </Button>
        <ConfirmButton className="w-full" confirmText="Bấm lần nữa: xoá cả buổi" onConfirm={() => (s.deleteSession(session.id), s.stopRest(), onDone())}>
          Huỷ buổi này (không lưu)
        </ConfirmButton>
      </div>
    </Sheet>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-card2 p-2">
      <div className="text-[11px] text-mute">{k}</div>
      <div className="mt-0.5 font-semibold tnum">{v}</div>
    </div>
  )
}
