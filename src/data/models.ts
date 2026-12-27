// Mô hình 3D bài tập. Một người dùng chung (public/models/body.glb) + mỗi bài một file nhỏ
// chỉ có chuyển động + dụng cụ (public/models/anim/<id>.glb). Dựng bằng tools/blender/anim_gym.py.
import type { Muscle } from '../types'

/** Các bài đã có 3D (id trong exercises.ts = tên file trong public/models/anim) */
const ANIMATED = new Set([
  'incline_bench', 'pec_deck', // tools/blender/anim_<id>.py
  // tools/blender/anim_gym.py
  'chest_press_machine', 'cable_fly', 'reverse_pec_deck', 'pull_up', 'cable_row', 'smith_row', 'face_pull', 'smith_bench', 'triceps_pushdown', 'leg_press',
  'calf_raise', 'bench_press', 'smith_incline_bench', 'db_shoulder_press', 'copenhagen', 'single_leg_balance',
  'goblet_squat', 'lateral_raise', 'biceps_curl', 'hammer_curl', 'rdl', 'incline_db_press', 'triceps_overhead', 'db_triceps_overhead',
  'lat_pulldown', 'ohp', 'chest_supported_row', 'rear_delt_fly', 'push_up', 'arnold_press',
  'db_bench', 'dip', 'barbell_row', 'skull_crusher', 'incline_db_curl',
  'one_arm_db_row', 'straight_arm_pulldown', 'preacher_curl', 'cable_lateral_raise', 'close_grip_bench',
  'side_plank', 'dead_bug', 'single_leg_glute_bridge', 'nordic', 'adductor_squeeze',
  'smith_close_grip', 'low_cable_fly', 'db_fly', 'incline_chest_press_machine', 'shoulder_press_machine', 'machine_lateral_raise', 'smith_shoulder_press',
  't_bar_row', 'machine_row', 'close_grip_pulldown', 'assisted_pull_up', 'db_shrug', 'smith_shrug', 'ez_bar_curl', 'cable_curl', 'dip_machine',
  'back_squat', 'smith_squat', 'front_squat', 'deadlift', 'smith_rdl', 'smith_calf_raise', 'bulgarian_split_squat', 'smith_split_squat', 'walking_lunge',
  'step_up', 'leg_extension', 'seated_leg_curl', 'leg_curl', 'hack_squat', 'seated_calf_raise', 'back_extension', 'hip_thrust', 'smith_hip_thrust',
])

export const BODY_URL = `${import.meta.env.BASE_URL}models/body.glb`

export function animUrl(exerciseId: string): string | undefined {
  return ANIMATED.has(exerciseId) ? `${import.meta.env.BASE_URL}models/anim/${exerciseId}.glb` : undefined
}

type View = { position: [number, number, number]; target: [number, number, number] }
const DEFAULT_VIEW: View = { position: [1.85, 1.38, 2.75], target: [0, 0.85, 0] }
/** Góc máy lúc mở từng bài (y = cao, +z = trước mặt người): bài kéo nhìn từ sau để thấy lưng, bài có máy to thì lùi xa hơn. */
const VIEWS: Record<string, View> = {
  chest_press_machine: { position: [2.3, 1.55, 3.0], target: [0, 0.8, 0] },
  cable_fly: { position: [1.2, 1.7, 4.9], target: [0, 1.0, 0] },
  reverse_pec_deck: { position: [1.9, 1.8, -3.2], target: [0, 0.9, 0.1] },
  pull_up: { position: [1.6, 1.7, -4.1], target: [0, 1.2, 0] },
  cable_row: { position: [3.0, 1.6, -2.6], target: [0, 0.75, 0.25] },
  smith_row: { position: [3.0, 2.0, -2.8], target: [0, 0.95, 0] },
  face_pull: { position: [2.1, 1.8, -3.2], target: [0, 1.05, 0.25] },
  smith_bench: { position: [2.9, 2.0, 2.7], target: [0, 0.8, 0] },
  triceps_pushdown: { position: [3.4, 1.6, -1.8], target: [0, 1.0, 0.25] },
  leg_press: { position: [2.8, 1.75, 1.5], target: [0, 0.72, -0.05] },
  calf_raise: { position: [2.0, 1.1, -2.7], target: [0, 0.95, 0] },
  bench_press: { position: [2.7, 1.8, 2.6], target: [0, 0.65, -0.05] },
  smith_incline_bench: { position: [2.8, 1.9, 2.9], target: [0, 0.9, 0] },
  incline_db_press: { position: [2.2, 1.6, 2.7], target: [0, 0.8, 0] },
  db_shoulder_press: { position: [1.9, 1.5, 3.1], target: [0, 0.9, 0] },
  copenhagen: { position: [1.0, 1.4, 3.7], target: [0.12, 0.4, 0] },
  lateral_raise: { position: [1.2, 1.5, 3.5], target: [0, 0.95, 0] },
  rdl: { position: [3.2, 1.5, -2.1], target: [0, 0.8, 0] },
  triceps_overhead: { position: [3.7, 1.6, 0.9], target: [0, 1.0, -0.2] },
  db_triceps_overhead: { position: [2.5, 1.8, -2.5], target: [0, 1.1, 0] },
  lat_pulldown: { position: [1.9, 1.8, -3.9], target: [0, 1.1, 0.2] },
  ohp: { position: [1.9, 1.7, 4.2], target: [0, 1.15, 0] },
  chest_supported_row: { position: [2.2, 1.8, -2.4], target: [0, 0.75, -0.05] },
  rear_delt_fly: { position: [1.8, 1.9, -3.0], target: [0, 0.85, 0] },
  push_up: { position: [2.5, 1.1, 2.3], target: [0, 0.3, -0.05] },
  arnold_press: { position: [1.6, 1.5, 3.3], target: [0, 0.9, 0] },
  db_bench: { position: [2.4, 1.7, 2.5], target: [0, 0.65, -0.05] },
  dip: { position: [2.3, 1.8, 3.0], target: [0, 1.05, 0] },
  barbell_row: { position: [2.9, 1.8, -2.7], target: [0, 0.75, 0] },
  skull_crusher: { position: [3.2, 1.7, 1.4], target: [0, 0.7, -0.1] },
  incline_db_curl: { position: [2.3, 1.5, 2.5], target: [0, 0.75, 0] },
  one_arm_db_row: { position: [2.7, 1.9, -1.7], target: [0, 0.65, -0.15] },
  straight_arm_pulldown: { position: [2.8, 1.8, -3.0], target: [0, 1.0, 0.1] },
  preacher_curl: { position: [2.2, 1.8, 2.3], target: [0, 0.75, 0.05] },
  cable_lateral_raise: { position: [0.9, 1.6, 4.4], target: [-0.12, 0.95, 0] },
  close_grip_bench: { position: [3.2, 1.8, 2.0], target: [0, 0.65, -0.05] },
  side_plank: { position: [1.0, 1.4, 3.7], target: [0.25, 0.3, 0] },
  dead_bug: { position: [3.3, 2.1, 2.2], target: [0, 0.35, 0] },
  single_leg_glute_bridge: { position: [2.9, 0.9, 1.6], target: [0, 0.35, 0] },
  nordic: { position: [3.0, 1.4, -2.0], target: [0, 0.6, 0.15] },
  adductor_squeeze: { position: [0.9, 1.2, 2.5], target: [0, 0.3, 0.05] },
  smith_close_grip: { position: [3.2, 2.0, 2.4], target: [0, 0.8, 0] },
  low_cable_fly: { position: [1.2, 1.7, 4.9], target: [0, 1.0, 0] },
  db_fly: { position: [2.1, 1.9, 2.9], target: [0, 0.65, -0.05] },
  incline_chest_press_machine: { position: [2.5, 1.7, 3.2], target: [0, 0.9, 0] },
  shoulder_press_machine: { position: [2.3, 1.7, 3.6], target: [0, 0.95, -0.15] },
  machine_lateral_raise: { position: [1.5, 1.7, 3.2], target: [0, 0.85, 0] },
  smith_shoulder_press: { position: [2.1, 1.7, 3.6], target: [0, 1.0, 0] },
  t_bar_row: { position: [2.8, 1.9, -2.8], target: [0, 0.75, -0.2] },
  machine_row: { position: [2.6, 1.8, -2.9], target: [0, 0.8, 0.25] },
  close_grip_pulldown: { position: [1.9, 1.8, -3.9], target: [0, 1.1, 0.2] },
  assisted_pull_up: { position: [2.1, 1.8, -4.2], target: [-0.1, 1.15, 0] },
  db_shrug: { position: [1.7, 1.6, -3.1], target: [0, 0.95, 0] },
  smith_shrug: { position: [1.8, 1.7, -3.7], target: [0, 1.0, 0] },
  ez_bar_curl: { position: [1.8, 1.5, 3.1], target: [0, 0.95, 0] },
  cable_curl: { position: [3.1, 1.6, 2.1], target: [0, 0.95, 0.2] },
  dip_machine: { position: [3.2, 1.6, 1.8], target: [0, 0.75, -0.2] },
  back_squat: { position: [2.2, 1.5, 2.9], target: [0, 0.85, 0] },
  smith_squat: { position: [2.5, 1.6, 3.2], target: [0, 1, 0] },
  front_squat: { position: [2.2, 1.5, 2.9], target: [0, 0.85, 0] },
  deadlift: { position: [3, 1.6, -2.2], target: [0, 0.8, 0] },
  smith_rdl: { position: [3.1, 1.7, -2.6], target: [0, 0.95, 0] },
  smith_calf_raise: { position: [2, 1.4, -3.4], target: [0, 1, 0] },
  bulgarian_split_squat: { position: [3, 1.4, 1.9], target: [0, 0.8, -0.15] },
  smith_split_squat: { position: [3.2, 1.6, 2.4], target: [0, 0.95, 0] },
  walking_lunge: { position: [3, 1.4, 1.9], target: [0, 0.8, 0.25] },
  step_up: { position: [3.9, 1.8, 2.5], target: [0, 1.1, 0.2] },
  leg_extension: { position: [2.9, 1.5, 2], target: [0, 0.7, -0.05] },
  seated_leg_curl: { position: [3.3, 0.75, 1.1], target: [0, 0.65, 0] },
  leg_curl: { position: [3.6, 1.9, -2.2], target: [0, 0.6, -0.05] },
  hack_squat: { position: [3, 1.6, 2], target: [0, 0.8, -0.1] },
  seated_calf_raise: { position: [2.9, 1.1, -1.2], target: [0, 0.6, 0.1] },
  back_extension: { position: [3, 1.6, -1.8], target: [0, 0.75, 0] },
  hip_thrust: { position: [2.9, 1.2, 1.7], target: [0, 0.45, 0] },
  smith_hip_thrust: { position: [3.3, 1.3, 2.3], target: [0, 0.65, 0] },
}
export const viewFor = (exerciseId: string): View => VIEWS[exerciseId] ?? DEFAULT_VIEW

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
