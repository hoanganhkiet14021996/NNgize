// Mô hình 3D bài tập. Một người dùng chung (public/models/body.glb) + mỗi bài một file nhỏ
// chỉ có chuyển động + dụng cụ (public/models/anim/<id>.glb). Dựng bằng tools/blender/build_human.py.
import type { Muscle } from '../types'

/** Các bài đã có 3D (id trong exercises.ts = tên file trong public/models/anim) */
const ANIMATED = new Set(['goblet_squat'])

export const BODY_URL = `${import.meta.env.BASE_URL}models/body.glb`

export function animUrl(exerciseId: string): string | undefined {
  return ANIMATED.has(exerciseId) ? `${import.meta.env.BASE_URL}models/anim/${exerciseId}.glb` : undefined
}

/** Nhóm cơ → tên vật liệu vùng cơ trên người (mu_*). */
export const MUSCLE_MESH: Record<Muscle, string[]> = {
  chest: ['mu_chest'],
  back: ['mu_back'],
  lats: ['mu_back'],
  shoulders: ['mu_shoulders'],
  rear_delts: ['mu_shoulders'],
  biceps: ['mu_biceps'],
  triceps: ['mu_triceps'],
  forearms: ['mu_forearms'],
  quads: ['mu_quads'],
  hamstrings: ['mu_hamstrings'],
  glutes: ['mu_glutes'],
  adductors: ['mu_adductors'],
  abductors: ['mu_glutes'],
  calves: ['mu_calves'],
  core: ['mu_abs'],
}

/** Vùng nào tô màu gì: 'primary' thắng 'secondary'. */
export function meshTints(primary: Muscle[], secondary: Muscle[]): Map<string, 'primary' | 'secondary'> {
  const out = new Map<string, 'primary' | 'secondary'>()
  for (const m of secondary) for (const p of MUSCLE_MESH[m]) out.set(p, 'secondary')
  for (const m of primary) for (const p of MUSCLE_MESH[m]) out.set(p, 'primary')
  return out
}
