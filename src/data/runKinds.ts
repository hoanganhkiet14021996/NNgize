import type { RunKind } from '../types'

/** Loại buổi chạy (chọn khi ghi buổi chạy). */
export const RUN_KINDS: { v: RunKind; label: string }[] = [
  { v: 'easy', label: 'Easy' },
  { v: 'zone2', label: 'Zone 2' },
  { v: 'long', label: 'Long run' },
  { v: 'interval', label: 'Interval' },
  { v: 'tempo', label: 'Tempo' },
  { v: 'recovery', label: 'Hồi phục' },
]

export const runKindLabel = (k?: RunKind) => RUN_KINDS.find((x) => x.v === k)?.label
