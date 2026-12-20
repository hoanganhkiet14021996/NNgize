import { Box, Check, Pencil, Search, Trash2, X } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { EXERCISES, MUSCLE_LABEL } from '../data/exercises'
import { animUrl } from '../data/models'
import { hasFigure } from '../lib/figure2d'
import ExerciseFigure from './ExerciseFigure'
import { useStore } from '../store'
import type { Exercise, Muscle } from '../types'
import { Button, Chip, Label, Sheet } from './ui'

const ExerciseModel = lazy(() => import('./ExerciseModel'))

function norm(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
}

/** Chọn bài: tìm không dấu, lọc theo nhóm cơ, thêm bài riêng. */
export function ExercisePicker({ open, onClose, onPick, title = 'Chọn bài' }: { open: boolean; onClose: () => void; onPick: (id: string) => void; title?: string }) {
  const custom = useStore((s) => s.customExercises)
  const addCustom = useStore((s) => s.addCustomExercise)
  const updateCustom = useStore((s) => s.updateCustomExercise)
  const deleteCustom = useStore((s) => s.deleteCustomExercise)
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<Muscle | ''>('')
  const [editing, setEditing] = useState<string>()
  const [editName, setEditName] = useState('')
  const [confirmDel, setConfirmDel] = useState<string>()
  const all = useMemo(() => [...custom, ...EXERCISES], [custom])
  const words = norm(q).split(/\s+/).filter(Boolean)
  const list = all.filter((e) => (!muscle || e.primary.includes(muscle)) && (!words.length || words.every((w) => norm(`${e.name} ${e.vi ?? ''} ${e.equipment}`).includes(w))))

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {/* Luôn cao gần full màn hình: ô tìm + kết quả nằm phía trên, không bị bàn phím che khi còn ít bài */}
      <div className="min-h-[80dvh]">
      <div className="sticky top-0 z-10 -mx-4 bg-card px-4 pb-2">
        <div className="flex items-center gap-2 rounded-xl bg-bg px-3">
          <Search size={16} className="text-mute" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm bài (vd: squat, đẩy ngực)" className="h-11 flex-1 bg-transparent outline-none" />
        </div>
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
          <button onClick={() => setMuscle('')} className={`shrink-0 rounded-full px-3 py-1 text-foot ${!muscle ? 'bg-seg-on font-semibold text-seg-on-ink' : 'bg-card2 text-sub'}`}>
            Tất cả
          </button>
          {(Object.keys(MUSCLE_LABEL) as Muscle[]).map((m) => (
            <button key={m} onClick={() => setMuscle(m)} className={`shrink-0 rounded-full px-3 py-1 text-foot ${muscle === m ? 'bg-seg-on font-semibold text-seg-on-ink' : 'bg-card2 text-sub'}`}>
              {MUSCLE_LABEL[m]}
            </button>
          ))}
        </div>
      </div>
      <div className="divide-y divide-line">
        {list.map((e) =>
          editing === e.id ? (
            <div key={e.id} className="flex items-center gap-2 py-2.5">
              <input
                value={editName}
                onChange={(ev) => setEditName(ev.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' && editName.trim()) {
                    updateCustom(e.id, { name: editName.trim() })
                    setEditing(undefined)
                  }
                }}
                autoFocus
                className="h-10 min-w-0 flex-1 rounded-xl bg-bg px-3 text-body outline-none focus:ring-2 focus:ring-accent"
              />
              <button
                type="button"
                aria-label="Lưu tên bài"
                onClick={() => {
                  if (editName.trim()) updateCustom(e.id, { name: editName.trim() })
                  setEditing(undefined)
                }}
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent"
              >
                <Check size={16} />
              </button>
              <button
                type="button"
                aria-label="Huỷ"
                onClick={() => setEditing(undefined)}
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-card2 text-sub"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <div key={e.id} className="flex items-center gap-2">
              <button
                onClick={() => {
                  onPick(e.id)
                  onClose()
                }}
                className="min-w-0 flex-1 py-3 text-left"
              >
                <div className="truncate font-medium">{e.name}</div>
                <div className="truncate text-foot text-mute">
                  {[e.vi, e.primary.map((m) => MUSCLE_LABEL[m]).join(', ')].filter(Boolean).join(' · ') || 'Bài tự tạo'}
                </div>
              </button>
              {e.custom && (
                <div className="flex shrink-0 items-center gap-1">
                  <Chip>Của bạn</Chip>
                  <button
                    type="button"
                    aria-label="Sửa bài"
                    onClick={() => {
                      setConfirmDel(undefined)
                      setEditing(e.id)
                      setEditName(e.name)
                    }}
                    className="grid size-9 place-items-center rounded-lg text-sub hover:bg-card2"
                  >
                    <Pencil size={15} />
                  </button>
                  {confirmDel === e.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteCustom(e.id)
                        setConfirmDel(undefined)
                      }}
                      className="h-9 rounded-lg bg-bad px-2.5 text-foot font-semibold text-on-accent"
                    >
                      Xoá
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label="Xoá bài"
                      onClick={() => setConfirmDel(e.id)}
                      className="grid size-9 place-items-center rounded-lg text-bad hover:bg-card2"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              )}
            </div>
          ),
        )}
      </div>
      {q.trim() && (
        <Button
          className="mt-3 w-full"
          onClick={() => {
            const id = addCustom({ name: q.trim(), primary: muscle ? [muscle] : [], secondary: [], equipment: '', mode: 'weight', increment: 2.5, rest: 90 })
            onPick(id)
            setQ('')
            onClose()
          }}
        >
          + Tạo bài mới "{q.trim()}"
        </Button>
      )}
      </div>
    </Sheet>
  )
}

/** Thông tin bài: hình minh hoạ (người 2D nếu có, không thì 3D), nhóm cơ, mẹo kỹ thuật. */
export function ExerciseInfo({ ex, open, onClose }: { ex?: Exercise; open: boolean; onClose: () => void }) {
  if (!ex) return null
  const url = animUrl(ex.id)
  return (
    <Sheet open={open} onClose={onClose} title={ex.name}>
      <div className="space-y-4">
        {hasFigure(ex.id) ? (
          open && <ExerciseFigure exId={ex.id} />
        ) : url && open ? (
          <Suspense fallback={<div className="grid aspect-[4/5] place-items-center rounded-2xl bg-[#1b1e1d] text-foot text-mute">Đang tải 3D…</div>}>
            <ExerciseModel url={url} ex={ex} />
          </Suspense>
        ) : (
          <div className="grid aspect-video place-items-center rounded-2xl border border-dashed border-line bg-bg text-center text-foot text-mute">
            <div>
              <Box className="mx-auto mb-2" />
              Mô hình 3D chuyển động
              <div className="text-foot">sắp có</div>
            </div>
          </div>
        )}
        {ex.vi && <p className="text-sub">{ex.vi}</p>}
        <div>
          <Label>Nhóm cơ</Label>
          <div className="flex flex-wrap gap-1.5">
            {ex.primary.map((m) => (
              <Chip key={m} tone="accent">
                {MUSCLE_LABEL[m]}
              </Chip>
            ))}
            {ex.secondary.map((m) => (
              <Chip key={m}>{MUSCLE_LABEL[m]}</Chip>
            ))}
          </div>
        </div>
        {!!ex.cues?.length && (
          <div>
            <Label>Kỹ thuật</Label>
            <ul className="space-y-1.5 text-foot">
              {ex.cues.map((c) => (
                <li key={c} className="flex gap-2">
                  <span className="text-accent">•</span>
                  {c}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 text-center text-foot">
          <Info k="Dụng cụ" v={ex.equipment || '–'} />
          <Info k="Nghỉ" v={`${Math.round(ex.rest / 60 * 10) / 10}'`} />
          <Info k="Bước tạ" v={ex.increment ? `+${ex.increment}kg` : '–'} />
        </div>
      </div>
    </Sheet>
  )
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-card2 p-2">
      <div className="text-mute">{k}</div>
      <div className="mt-0.5 font-medium">{v}</div>
    </div>
  )
}
