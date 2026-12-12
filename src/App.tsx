import { CalendarDays, Dumbbell, Home, Play, Settings2, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { TypeBadge } from './components/icons'
import { SettingsPage } from './components/SettingsSheet'
import { Sheet, cx } from './components/ui'
import { dayChoices } from './data/templates'
import { formatClock, todayKey } from './lib/date'
import { matchActivities, planDayFor } from './lib/training'
import { useApplyTheme } from './lib/theme'
import { Calendar } from './screens/Calendar'
import { Progress } from './screens/Progress'
import { Today } from './screens/Today'
import { Workout } from './screens/Workout'
import { useActiveSession, useStore } from './store'
import type { PlanDay } from './types'

/** 4 khu vực; ô giữa thanh tab là nút tròn "Tập" (không phải tab). */
const TABS = [
  { id: 'today', label: 'Hôm nay', Icon: Home },
  { id: 'calendar', label: 'Lịch', Icon: CalendarDays },
  { id: 'progress', label: 'Tiến bộ', Icon: TrendingUp },
  { id: 'settings', label: 'Cài đặt', Icon: Settings2 },
] as const
type Tab = (typeof TABS)[number]['id']

const readHash = (): Tab => {
  let h = location.hash.replace('#', '') as Tab
  if ((h as string) === 'week' || (h as string) === 'plan') h = 'calendar'
  return TABS.some((t) => t.id === h) ? h : 'today'
}

export default function App() {
  const [tab, setTab] = useState<Tab>(readHash)
  const [workout, setWorkout] = useState<string>()
  const [startOpen, setStartOpen] = useState(false)
  const active = useActiveSession()
  useApplyTheme(useStore((s) => s.settings.theme))

  useEffect(() => {
    const on = () => setTab(readHash())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const go = (t: Tab) => {
    location.hash = t
    setTab(t)
    window.scrollTo(0, 0)
  }

  const tabBtn = ({ id, label, Icon }: (typeof TABS)[number]) => (
    <button
      key={id}
      onClick={() => go(id)}
      className={cx('flex flex-col items-center gap-1 pt-2.5 pb-1.5 text-foot', tab === id ? 'font-semibold text-accent' : 'font-medium text-sub')}
    >
      <Icon size={24} strokeWidth={tab === id ? 2.3 : 1.8} />
      {label}
    </button>
  )

  return (
    <div className="min-h-dvh">
      <main className="pt-safe mx-auto max-w-xl px-4 pb-32">
        {tab === 'today' && <Today openWorkout={setWorkout} openSettings={() => go('settings')} />}
        {tab === 'calendar' && <Calendar openWorkout={setWorkout} />}
        {tab === 'progress' && <Progress />}
        {tab === 'settings' && <SettingsPage />}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="relative mx-auto grid max-w-xl grid-cols-5">
          {tabBtn(TABS[0])}
          {tabBtn(TABS[1])}
          <div />
          {tabBtn(TABS[2])}
          {tabBtn(TABS[3])}
          <CenterButton active={active?.startedAt} onClick={() => (active ? setWorkout(active.id) : setStartOpen(true))} />
        </div>
      </nav>

      {workout && <Workout sessionId={workout} onClose={() => setWorkout(undefined)} />}
      {startOpen && (
        <StartSheet
          onClose={() => setStartOpen(false)}
          onStarted={(id) => {
            setStartOpen(false)
            setWorkout(id)
          }}
        />
      )}
    </div>
  )
}

/** Nút tròn vàng nổi giữa thanh tab: chưa tập = "Tập" (mở chọn buổi), đang tập = đồng hồ (mở lại buổi). */
function CenterButton({ active, onClick }: { active?: number; onClick: () => void }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return (
    <button
      onClick={onClick}
      aria-label={active ? 'Mở buổi đang tập' : 'Bắt đầu tập'}
      className="absolute -top-5 left-1/2 grid size-[60px] -translate-x-1/2 place-items-center rounded-full border-4 border-bg bg-accent text-on-accent shadow-[0_6px_18px_rgba(0,0,0,.35)] transition active:scale-95"
    >
      {active ? (
        <span className="num text-callout leading-none">{formatClock((now - active) / 1000)}</span>
      ) : (
        <span className="flex flex-col items-center gap-0.5 leading-none">
          <Dumbbell size={22} strokeWidth={2.2} />
          <span className="text-foot font-bold">Tập</span>
        </span>
      )}
    </button>
  )
}

/** Chọn buổi tạ để bắt đầu: buổi hôm nay (nếu là tạ) → kho / buổi gần đó → tập tự do. */
function StartSheet({ onClose, onStarted }: { onClose: () => void; onStarted: (id: string) => void }) {
  const plan = useStore((s) => s.plan)
  const templates = useStore((s) => s.templates)
  const sessions = useStore((s) => s.sessions)
  const startStrength = useStore((s) => s.startStrength)
  const today = todayKey()
  const day = planDayFor(plan, today)
  const todays = sessions.filter((s) => s.date === today && s.status !== 'active')
  const todayLift = day?.type === 'strength' && day.items.length > 0 && !matchActivities(day, todays)[0]?.done ? day : undefined
  const start = (d?: PlanDay) => onStarted(startStrength(today, d))
  const choices = dayChoices(plan, templates, today, 'strength').filter((c) => !todayLift || c.day.title !== todayLift.title)

  return (
    <Sheet open onClose={onClose} title="Bắt đầu tập">
      <div className="space-y-4">
        {todayLift && (
          <div className="rounded-2xl bg-card2 p-4">
            <div className="text-foot text-sub">Buổi hôm nay</div>
            <div className="mt-0.5 text-title3 font-semibold">{todayLift.title}</div>
            <div className="text-foot text-sub">{todayLift.items.length} bài</div>
            <button
              onClick={() => start(todayLift)}
              className="mt-3 flex h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-accent text-head font-semibold text-on-accent active:scale-[0.98]"
            >
              <Play size={18} fill="currentColor" /> Bắt đầu
            </button>
          </div>
        )}
        {choices.length > 0 && (
          <div>
            <div className="mb-2 px-1 text-foot text-sub">{todayLift ? 'Hoặc chọn buổi khác' : 'Chọn buổi'}</div>
            <div className="divide-y divide-line rounded-2xl bg-card2 px-3.5">
              {choices.map(({ day: d, label, key }) => (
                <button key={key} onClick={() => start(d)} className="flex w-full items-center gap-3 py-3 text-left">
                  <TypeBadge type="strength" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold">{d.title}</span>
                    <span className="block text-foot text-sub">
                      {d.items.length} bài, {label}
                    </span>
                  </span>
                  <Play size={18} className="text-accent" />
                </button>
              ))}
            </div>
          </div>
        )}
        <button onClick={() => start(undefined)} className="h-11 w-full rounded-xl text-body font-semibold text-accent">
          + Tập tự do (thêm bài khi tập)
        </button>
        <p className="text-center text-foot text-sub">Ghi chạy / đá banh ở tab Hôm nay.</p>
      </div>
    </Sheet>
  )
}
