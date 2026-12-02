// Theme sáng/tối: đặt html[data-theme] + màu thanh trạng thái. 'auto' theo cài đặt máy.
import { useEffect } from 'react'
import type { ThemePref } from '../types'

const META = { light: '#f2f5f8', dark: '#0b1320' }

export function resolveTheme(pref: ThemePref | undefined, systemLight: boolean): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref
  return systemLight ? 'light' : 'dark'
}

export function useApplyTheme(pref: ThemePref | undefined) {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const t = resolveTheme(pref, mq.matches)
      document.documentElement.dataset.theme = t
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', META[t])
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [pref])
}
