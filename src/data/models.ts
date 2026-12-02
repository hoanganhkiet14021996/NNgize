// Mô hình 3D bài tập (file .glb trong public/models, dựng bằng tools/blender/build.py).
import type { Muscle } from '../types'

/** id bài → tên file trong public/models */
const MODELS: Record<string, string> = {
  goblet_squat: 'goblet_squat.glb',
}

export function modelUrl(exerciseId: string): string | undefined {
  const f = MODELS[exerciseId]
  return f ? `${import.meta.env.BASE_URL}models/${f}` : undefined
}

/**
 * Nhóm cơ → vùng trên mô hình. Người thật (build_human.py): tên VẬT LIỆU "mu_*".
 * Ma-nơ-canh cũ (build.py): tên MESH "m_*" (bỏ hậu tố _L/_R).
 */
export const MUSCLE_MESH: Record<Muscle, string[]> = {
  chest: ['mu_chest', 'm_chest'],
  back: ['mu_back', 'm_chest'],
  lats: ['mu_back', 'm_chest'],
  shoulders: ['mu_shoulders', 'm_shoulder'],
  rear_delts: ['mu_shoulders', 'm_shoulder'],
  biceps: ['mu_biceps', 'm_upperarm'],
  triceps: ['mu_triceps', 'm_upperarm'],
  forearms: ['mu_forearms', 'm_forearm'],
  quads: ['mu_quads', 'm_thigh'],
  hamstrings: ['mu_hamstrings', 'm_thigh'],
  glutes: ['mu_glutes', 'm_pelvis'],
  adductors: ['mu_adductors', 'm_thigh'],
  abductors: ['mu_glutes', 'm_pelvis'],
  calves: ['mu_calves', 'm_shin'],
  core: ['mu_abs', 'm_abs'],
}

/** Mesh nào tô màu gì: 'primary' thắng 'secondary'. */
export function meshTints(primary: Muscle[], secondary: Muscle[]): Map<string, 'primary' | 'secondary'> {
  const out = new Map<string, 'primary' | 'secondary'>()
  for (const m of secondary) for (const p of MUSCLE_MESH[m]) out.set(p, 'secondary')
  for (const m of primary) for (const p of MUSCLE_MESH[m]) out.set(p, 'primary')
  return out
}
