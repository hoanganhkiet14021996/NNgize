import type { Exercise, Muscle } from '../types'

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Ngực',
  back: 'Lưng giữa',
  lats: 'Xô',
  shoulders: 'Vai',
  rear_delts: 'Vai sau',
  biceps: 'Tay trước',
  triceps: 'Tay sau',
  forearms: 'Cẳng tay',
  quads: 'Đùi trước',
  hamstrings: 'Đùi sau',
  glutes: 'Mông',
  adductors: 'Háng trong',
  abductors: 'Hông ngoài',
  calves: 'Bắp chân',
  core: 'Core',
}

type Def = Omit<Exercise, 'id'> & { id: string }

const W = (
  id: string,
  name: string,
  vi: string,
  primary: Muscle[],
  secondary: Muscle[],
  equipment: string,
  increment: number,
  rest: number,
  cues: string[] = [],
): Def => ({ id, name, vi, primary, secondary, equipment, mode: 'weight', increment, rest, cues })

const B = (
  id: string,
  name: string,
  vi: string,
  primary: Muscle[],
  secondary: Muscle[],
  equipment: string,
  rest: number,
  cues: string[] = [],
  perSide = false,
): Def => ({ id, name, vi, primary, secondary, equipment, mode: 'bodyweight', increment: 0, rest, cues, perSide })

const T = (
  id: string,
  name: string,
  vi: string,
  primary: Muscle[],
  secondary: Muscle[],
  equipment: string,
  rest: number,
  cues: string[] = [],
  perSide = false,
): Def => ({ id, name, vi, primary, secondary, equipment, mode: 'time', increment: 0, rest, cues, perSide })

/** Thư viện bài có sẵn. id cố định — đừng đổi (dữ liệu đã ghi trỏ vào id). */
export const EXERCISES: Exercise[] = [
  // ── Ngực
  W('bench_press', 'Bench press', 'Đẩy ngực đòn nằm ghế phẳng', ['chest'], ['triceps', 'shoulders'], 'Đòn tạ', 2.5, 150, [
    'Kẹp hai bả vai ra sau và xuống, giữ suốt set',
    'Hạ đòn chạm ngực dưới, khuỷu tay ~45–70° so với thân',
    'Bàn chân đạp chắc xuống sàn, mông không nhấc khỏi ghế',
  ]),
  W('incline_db_press', 'Incline dumbbell press', 'Đẩy ngực tạ đơn ghế dốc', ['chest'], ['shoulders', 'triceps'], 'Tạ đơn', 2, 120, [
    'Ghế dốc 30–45°',
    'Hạ tạ ngang ngực trên, cảm giác giãn ngực',
  ]),
  W('incline_bench', 'Incline bench press', 'Đẩy ngực đòn ghế dốc', ['chest'], ['shoulders', 'triceps'], 'Đòn tạ', 2.5, 120),
  W('db_bench', 'Dumbbell bench press', 'Đẩy ngực tạ đơn ghế phẳng', ['chest'], ['triceps', 'shoulders'], 'Tạ đơn', 2, 120),
  W('cable_fly', 'Cable fly / Pec deck', 'Ép ngực cáp hoặc máy', ['chest'], ['shoulders'], 'Cáp / máy', 2.5, 75, [
    'Khuỷu hơi cong cố định, ôm như ôm thân cây',
    'Dừng 1 giây khi hai tay chụm lại',
  ]),
  B('dip', 'Dip', 'Chống xà kép', ['chest', 'triceps'], ['shoulders'], 'Xà kép', 120, ['Ngả người trước nhẹ để vào ngực', 'Xuống tới khi vai ngang khuỷu, không sâu hơn nếu đau vai']),
  B('push_up', 'Push-up', 'Hít đất', ['chest'], ['triceps', 'shoulders', 'core'], 'Không dụng cụ', 60, ['Thân thẳng một đường từ đầu tới gót', 'Ngực chạm gần sàn']),
  // ── Vai
  W('ohp', 'Overhead press', 'Đẩy đòn qua đầu (đứng)', ['shoulders'], ['triceps', 'core'], 'Đòn tạ', 2.5, 150, [
    'Siết mông + bụng, không ưỡn lưng',
    'Đầu lùi ra sau cho đòn đi thẳng, đòn qua đỉnh đầu thì đưa đầu về trước',
  ]),
  W('db_shoulder_press', 'Dumbbell shoulder press', 'Đẩy vai tạ đơn', ['shoulders'], ['triceps'], 'Tạ đơn', 2, 120),
  W('lateral_raise', 'Lateral raise', 'Dang tay ngang', ['shoulders'], [], 'Tạ đơn / cáp', 1, 60, [
    'Nâng tới ngang vai, khuỷu dẫn đầu',
    'Không đung đưa thân, hạ chậm 2–3 giây',
  ]),
  W('rear_delt_fly', 'Rear delt fly', 'Bay vai sau', ['rear_delts'], ['back'], 'Tạ đơn / máy', 1, 60),
  W('face_pull', 'Face pull', 'Kéo dây về mặt', ['rear_delts'], ['back', 'shoulders'], 'Cáp', 2.5, 60, ['Kéo dây về ngang trán, tách hai tay ra', 'Xoay ngoài vai ở cuối động tác']),
  // ── Tay sau / trước
  W('triceps_pushdown', 'Triceps pushdown', 'Đẩy cáp tay sau', ['triceps'], [], 'Cáp', 2.5, 60, ['Khuỷu tay ghim sát hông']),
  W('triceps_overhead', 'Triceps overhead extension', 'Duỗi tay sau qua đầu', ['triceps'], [], 'Cáp / tạ đơn', 2.5, 60),
  W('biceps_curl', 'Biceps curl', 'Cuốn tay trước', ['biceps'], ['forearms'], 'Tạ đơn / đòn', 1, 60, ['Khuỷu cố định, không đung đưa']),
  W('hammer_curl', 'Hammer curl', 'Cuốn búa', ['biceps', 'forearms'], [], 'Tạ đơn', 1, 60),
  // ── Lưng
  B('pull_up', 'Pull-up / Chin-up', 'Hít xà đơn', ['lats'], ['biceps', 'back'], 'Xà đơn', 120, ['Bắt đầu bằng kéo bả vai xuống', 'Cằm qua xà, hạ hết tầm']),
  W('lat_pulldown', 'Lat pulldown', 'Kéo xô máy', ['lats'], ['biceps', 'back'], 'Máy', 2.5, 90, ['Kéo thanh về ngực trên, ngực hướng lên', 'Không ngả người quá 15°']),
  W('chest_supported_row', 'Chest-supported row', 'Chèo tạ tựa ngực', ['back'], ['lats', 'rear_delts', 'biceps'], 'Tạ đơn / máy', 2, 90),
  W('cable_row', 'Seated cable row', 'Chèo cáp ngồi', ['back'], ['lats', 'biceps'], 'Cáp', 2.5, 90),
  W('barbell_row', 'Barbell row', 'Chèo đòn cúi người', ['back'], ['lats', 'biceps', 'hamstrings'], 'Đòn tạ', 2.5, 120),
  W('deadlift', 'Deadlift', 'Kéo đất', ['hamstrings', 'glutes', 'back'], ['quads', 'forearms', 'core'], 'Đòn tạ', 5, 180, ['Đòn sát ống chân suốt động tác', 'Lưng trung tính, đẩy sàn đi thay vì kéo']),
  // ── Chân
  W('back_squat', 'Back squat', 'Gánh đòn ngồi xổm', ['quads', 'glutes'], ['adductors', 'core'], 'Đòn tạ', 5, 180, ['Gối đi theo hướng mũi chân', 'Xuống tới khi đùi song song sàn hoặc sâu hơn nếu giữ được lưng']),
  W('goblet_squat', 'Goblet squat', 'Ngồi xổm ôm tạ trước ngực', ['quads', 'glutes'], ['adductors', 'core'], 'Tạ đơn / kettlebell', 2, 120, [
    'Ôm tạ sát ngực, khuỷu tay đi vào giữa hai gối',
    'Gối hướng theo mũi chân, ngực mở',
  ]),
  W('rdl', 'Romanian deadlift', 'Gập hông kéo đòn (RDL)', ['hamstrings', 'glutes'], ['back'], 'Đòn tạ / tạ đơn', 2.5, 120, [
    'Đẩy hông ra sau, gối hơi chùng cố định',
    'Hạ tới khi đùi sau căng (thường giữa ống chân), lưng thẳng',
  ]),
  W('leg_press', 'Leg press', 'Đạp đùi máy', ['quads', 'glutes'], ['adductors'], 'Máy', 5, 120),
  W('bulgarian_split_squat', 'Bulgarian split squat', 'Chùng chân sau gác ghế', ['quads', 'glutes'], ['adductors'], 'Tạ đơn', 2, 90, [], ),
  W('leg_curl', 'Leg curl', 'Cuốn đùi sau máy', ['hamstrings'], [], 'Máy', 2.5, 75),
  W('leg_extension', 'Leg extension', 'Đá đùi trước máy', ['quads'], [], 'Máy', 2.5, 75),
  W('calf_raise', 'Calf raise', 'Nhón bắp chân', ['calves'], [], 'Máy / tạ', 2.5, 60),
  B('nordic', 'Nordic hamstring curl', 'Ngã người về trước giữ bằng đùi sau', ['hamstrings'], [], 'Ghế / người giữ chân', 120, [
    'Thân thẳng từ gối tới đầu, hạ càng chậm càng tốt',
    'Chống tay khi không giữ được nữa, đẩy lên nhẹ',
  ]),
  // ── Core
  B('dead_bug', 'Dead bug', 'Bọ chết', ['core'], [], 'Không dụng cụ', 45, ['Lưng dưới ép sát sàn suốt động tác', 'Thở ra khi duỗi tay chân đối diện']),
  T('side_plank', 'Side plank', 'Plank nghiêng', ['core'], ['abductors'], 'Không dụng cụ', 45, ['Hông cao, thân thẳng'], true),
  T('plank', 'Plank', 'Plank', ['core'], ['shoulders'], 'Không dụng cụ', 45),
  B('hanging_leg_raise', 'Hanging leg raise', 'Treo xà nâng chân', ['core'], [], 'Xà đơn', 60),
  // ── Prehab / háng
  T('copenhagen', 'Copenhagen plank', 'Plank nghiêng gác chân lên ghế (háng trong)', ['adductors'], ['core'], 'Ghế', 45, [
    'Gối trên ghế = bản dễ (khi háng còn đau); bàn chân trên ghế = bản đầy đủ',
    'Thân thẳng, không để hông rơi',
  ], true),
  T('adductor_squeeze', 'Adductor squeeze', 'Kẹp gối (bóng/gối kẹp giữa hai đùi)', ['adductors'], [], 'Bóng / gối', 30, ['Kẹp 60–80% sức, không gây đau']),
  B('single_leg_glute_bridge', 'Single-leg glute bridge', 'Nâng hông 1 chân', ['glutes'], ['hamstrings', 'core'], 'Không dụng cụ', 45, ['Đẩy gót, siết mông ở đỉnh 1–2 giây', 'Hông ngang, không xoay'], true),
  B('band_walk', 'Lateral band walk', 'Bước ngang dây kháng lực', ['abductors', 'glutes'], [], 'Dây mini band', 45, ['Gối hơi chùng, bước nhỏ, giữ căng dây'], true),
  B('clamshell', 'Clamshell', 'Mở gối nằm nghiêng (vỏ sò)', ['abductors', 'glutes'], [], 'Dây mini band', 30, ['Hai bàn chân chạm nhau, chỉ gối mở ra', 'Không lăn hông ra sau'], true),
  B('hip_90_90', 'Hip 90/90', 'Xoay hông 90/90 (mobility)', ['glutes', 'adductors'], [], 'Không dụng cụ', 30, [], true),
]

const byId = new Map(EXERCISES.map((e) => [e.id, e]))

/** Tìm bài: bài tự thêm (custom) ưu tiên, rồi tới thư viện có sẵn. */
export function findExercise(id: string, custom: Exercise[] = []): Exercise | undefined {
  return custom.find((e) => e.id === id) ?? byId.get(id)
}
