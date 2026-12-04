import { CalendarDays, Home, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SettingsSheet } from './components/SettingsSheet'
import { cx } from './components/ui'
import { useApplyTheme } from './lib/theme'
import { Calendar } from './screens/Calendar'
import { Progress } from './screens/Progress'
import { Today } from './screens/Today'
import { Workout } from './screens/Workout'
import { useStore } from './store'

const TABS = [
  { id: 'today', label: 'Hôm nay', Icon: Home },
  { id: 'calendar', label: 'Lịch', Icon: CalendarDays },
  { id: 'progress', label: 'Tiến bộ', Icon: TrendingUp },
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
  const [settings, setSettings] = useState(false)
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

  return (
    <div className="min-h-dvh">
      <main className="pt-safe mx-auto max-w-xl px-4 pb-28">
        {tab === 'today' && <Today openWorkout={setWorkout} openSettings={() => setSettings(true)} />}
        {tab === 'calendar' && <Calendar openWorkout={setWorkout} />}
        {tab === 'progress' && <Progress />}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto grid max-w-xl grid-cols-3">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => go(id)} className={cx('flex flex-col items-center gap-1 pt-2.5 pb-1.5 text-[13px]', tab === id ? 'font-bold text-accent' : 'font-medium text-sub')}>
              <Icon size={24} strokeWidth={tab === id ? 2.4 : 1.8} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {workout && <Workout sessionId={workout} onClose={() => setWorkout(undefined)} />}
      <SettingsSheet open={settings} onClose={() => setSettings(false)} />
    </div>
  )
}
