import { Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Empty, Label } from '../components/ui'
import { formatShort } from '../lib/date'
import { exerciseHistory, records } from '../lib/training'
import { useStore } from '../store'
import { DoneCard } from './Today'

export function Progress() {
  const sessions = useStore((s) => s.sessions)
  const ex = useStore((s) => s.ex)
  const used = useMemo(() => {
    const count = new Map<string, number>()
    for (const s of sessions) for (const e of s.entries) if (e.sets.some((x) => x.done)) count.set(e.exerciseId, (count.get(e.exerciseId) ?? 0) + 1)
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  }, [sessions])
  const [sel, setSel] = useState<string>()
  const id = sel ?? used[0]
  const e = id ? ex(id) : undefined
  const hist = useMemo(() => (id ? exerciseHistory(sessions, id) : []), [sessions, id])
  const rec = records(hist)
  const isWeight = e?.mode === 'weight'
  const data = hist.map((h) => ({ d: formatShort(h.date), top: h.topWeight, e1rm: h.bestE1rm, reps: h.bestReps }))
  const recent = [...sessions].filter((s) => s.status !== 'active').sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? 0) - (a.startedAt ?? 0)).slice(0, 15)

  return (
    <div className="space-y-4">
      <header className="text-xl font-bold">Tiến bộ</header>
      {!used.length ? (
        <Empty>Chưa có dữ liệu. Tập buổi đầu tiên ở tab Hôm nay, biểu đồ sẽ hiện ở đây.</Empty>
      ) : (
        <>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {used.map((u) => (
              <button key={u} onClick={() => setSel(u)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${u === id ? 'bg-accent font-semibold text-on-accent' : 'bg-card text-sub'}`}>
                {ex(u)?.name ?? u}
              </button>
            ))}
          </div>
          <Card>
            <div className="mb-1 font-semibold">{e?.name}</div>
            <div className="mb-3 text-xs text-mute">{isWeight ? 'Tạ nặng nhất & 1RM ước tính (kg)' : e?.mode === 'time' ? 'Giây tốt nhất' : 'Rep tốt nhất'}</div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ left: -20, right: 8, top: 4 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="d" tick={{ fill: 'var(--mute)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--mute)', fontSize: 11 }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={{ background: 'var(--card2)', border: '1px solid var(--line)', borderRadius: 12 }} labelStyle={{ color: 'var(--sub)' }} />
                  {isWeight ? (
                    <>
                      <Line type="monotone" dataKey="e1rm" name="1RM ước tính" stroke="var(--sub)" strokeDasharray="4 4" dot={false} strokeWidth={1.5} />
                      <Line type="monotone" dataKey="top" name="Nặng nhất" stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--accent)' }} />
                    </>
                  ) : (
                    <Line type="monotone" dataKey="reps" name="Tốt nhất" stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--accent)' }} />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {isWeight ? (
                <>
                  <Rec k="Nặng nhất" v={rec.topWeight ? `${rec.topWeight.value}×${rec.topWeight.reps}` : '–'} />
                  <Rec k="1RM ước tính" v={rec.bestE1rm ? `${rec.bestE1rm.value}kg` : '–'} />
                  <Rec k="Số buổi" v={String(hist.length)} />
                </>
              ) : (
                <>
                  <Rec k="Tốt nhất" v={rec.bestReps ? String(rec.bestReps.value) : '–'} />
                  <Rec k="Số buổi" v={String(hist.length)} />
                  <Rec k="Gần nhất" v={hist.length ? formatShort(hist[hist.length - 1].date) : '–'} />
                </>
              )}
            </div>
          </Card>
          <Card>
            <Label>Lịch sử {e?.name}</Label>
            <div className="divide-y divide-line">
              {[...hist].reverse().slice(0, 12).map((h) => (
                <div key={h.date + h.volume} className="flex justify-between gap-3 py-2 text-sm">
                  <span className="text-sub">{formatShort(h.date)}</span>
                  <span className="text-right tnum">{h.sets.map((x) => (isWeight ? `${x.weight}×${x.reps}` : x.reps)).join(' · ')}</span>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
      {recent.length > 0 && (
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-mute uppercase">
            <Trophy size={13} /> Buổi gần đây
          </div>
          <div className="space-y-2">
            {recent.map((s) => (
              <div key={s.id}>
                <div className="mb-1 text-xs text-mute">{formatShort(s.date)}</div>
                <DoneCard s={s} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Rec({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-card2 p-2">
      <div className="text-[11px] text-mute">{k}</div>
      <div className="mt-0.5 font-semibold tnum">{v}</div>
    </div>
  )
}
