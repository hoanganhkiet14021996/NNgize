// Mô hình 3D bài tập. Một người dùng chung (public/models/body.glb) + mỗi bài một file nhỏ
// chỉ có chuyển động + dụng cụ (public/models/anim/<id>.glb). Dựng bằng tools/blender/build_human.py.
import type { Muscle } from '../types'

/** Các bài đã có 3D (id trong exercises.ts = tên file trong public/models/anim) */
const ANIMATED = new Set(['goblet_squat', 'lateral_raise', 'biceps_curl', 'hammer_curl', 'rdl', 'triceps_overhead', 'db_triceps_overhead', 'incline_db_press', 'incline_bench', 'pec_deck'])

export const BODY_URL = `${import.meta.env.BASE_URL}models/body.glb`

export function animUrl(exerciseId: string): string | undefined {
  return ANIMATED.has(exerciseId) ? `${import.meta.env.BASE_URL}models/anim/${exerciseId}.glb` : undefined
}

/** Ảnh mặt nạ vùng cơ phủ theo UV của người: điểm ảnh = id × 16 (0 = da). Tạo bằng tools/blender/muscle_mask.py. */
export const MASK_URL = `${import.meta.env.BASE_URL}models/muscles.png`
export const NORMAL_URL = `${import.meta.env.BASE_URL}models/muscle_normal.png`
export const AO_URL = `${import.meta.env.BASE_URL}models/muscle_ao.png`

/** id vùng cơ trong ảnh mặt nạ (vị trí + 1). THỨ TỰ PHẢI GIỐNG MUSCLE_IDS trong muscle_mask.py. */
export const MUSCLE_IDS: Muscle[] = [
  'chest', 'back', 'lats', 'shoulders', 'rear_delts', 'biceps', 'triceps', 'forearms', 'quads',
  'hamstrings', 'glutes', 'adductors', 'abductors', 'calves', 'core',
]

/** Mức tô cho từng id (chỉ số mảng = id): 0 = không, 1 = cơ chính, 2 = cơ phụ. Cơ chính thắng cơ phụ. */
export function tintLevels(primary: Muscle[], secondary: Muscle[]): number[] {
  return [0, ...MUSCLE_IDS.map((m) => (primary.includes(m) ? 1 : secondary.includes(m) ? 2 : 0))]
}
