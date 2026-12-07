import { ArrowLeft, Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatShort } from "../lib/date";
import { planDayFor, quickPrefill } from "../lib/training";
import { useStore } from "../store";
import type { PlanItem } from "../types";
import { ExercisePicker } from "./ExerciseUI";
import { TYPE_EMOJI } from "./icons";
import { Button, NumInput, Sheet } from "./ui";

interface Row {
  key: string;
  exerciseId: string;
  planItemId?: string;
  sets: number;
  weight?: number;
  reps?: number;
  from?: string;
}

let k = 0;

/**
 * Ghi nhanh buổi tạ đã tập mà quên ghi: chọn buổi (theo lịch / kho / trống) → mỗi bài 1 dòng
 * "set × kg × rep" điền sẵn theo lần tập gần nhất → Lưu. Không cần tick từng set.
 */
export function QuickStrengthSheet({
  date,
  onClose,
  openWorkout,
}: {
  date: string;
  onClose: () => void;
  openWorkout: (id: string) => void;
}) {
  const plan = useStore((s) => s.plan);
  const templates = useStore((s) => s.templates);
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const logStrength = useStore((s) => s.logStrength);
  const startStrength = useStore((s) => s.startStrength);
  const [title, setTitle] = useState<string>();
  const [items, setItems] = useState<PlanItem[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [picker, setPicker] = useState(false);

  const planned = planDayFor(plan, date);
  const choices = [
    ...(planned?.type === "strength" && planned.items.length
      ? [{ key: "plan", title: planned.title, items: planned.items, label: "Theo lịch" }]
      : []),
    ...templates
      .filter((t) => t.items.length && t.title !== planned?.title)
      .map((t) => ({ key: t.id, title: t.title, items: t.items, label: "Kho" })),
  ];

  const toRow = (it: Pick<PlanItem, "exerciseId" | "repMin" | "repMax"> & { id?: string; sets: number }): Row => ({
    key: `q${++k}`,
    exerciseId: it.exerciseId,
    planItemId: it.id,
    sets: it.sets,
    ...quickPrefill(sessions, it, date),
  });
  const pick = (t: string, list: PlanItem[]) => {
    setTitle(t);
    setItems(list);
    setRows(list.map(toRow));
  };
  const patch = (key: string, p: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const save = () => {
    logStrength({
      date,
      title: title?.trim() || "Buổi tập",
      planWeekday: planned?.weekday,
      rows: rows.map(({ exerciseId, planItemId, sets, weight, reps }) => ({ exerciseId, planItemId, sets, weight, reps })),
    });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={`Ghi buổi tạ ${formatShort(date)}`}>
      {title === undefined ? (
        <div className="space-y-3">
          <p className="text-[14px] text-sub">
            Chọn buổi đã tập. App điền sẵn kg, rep của lần tập gần nhất, sửa nếu khác rồi bấm Lưu.
          </p>
          <div className="divide-y divide-line rounded-2xl bg-card2 px-3.5">
            {choices.map((c) => (
              <button
                key={c.key}
                onClick={() => pick(c.title, c.items)}
                className="flex w-full items-center gap-3 py-3 text-left"
              >
                <span className="text-xl leading-none">{TYPE_EMOJI.strength}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{c.title}</span>
                  <span className="block text-[13px] text-sub">{c.items.length} bài</span>
                </span>
                <span className="text-[13px] text-sub">{c.label}</span>
              </button>
            ))}
            <button onClick={() => pick("Buổi tập", [])} className="flex w-full items-center gap-3 py-3 text-left">
              <Plus size={20} className="text-sub" />
              <span className="font-bold">Buổi trống, tự chọn bài</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <button onClick={() => setTitle(undefined)} className="flex items-center gap-1 text-[14px] font-semibold text-sub">
            <ArrowLeft size={16} /> Chọn buổi khác
          </button>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 w-full rounded-xl border border-line bg-bg px-3 font-bold outline-none focus:border-accent"
          />
          <div className="space-y-2">
            {rows.map((r) => {
              const e = ex(r.exerciseId);
              const time = e?.mode === "time";
              return (
                <div key={r.key} className="rounded-xl bg-card2 p-2.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-bold">{e?.name ?? r.exerciseId}</div>
                      <div className="text-[12px] text-mute">
                        {r.from ? `Lần trước ${formatShort(r.from)}` : "Chưa tập lần nào"}
                      </div>
                    </div>
                    <button
                      onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
                      className="grid size-8 place-items-center text-mute"
                      aria-label="Bỏ bài"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    <Field label="Set">
                      <NumInput value={r.sets} onChange={(v) => patch(r.key, { sets: Math.max(0, Math.round(v ?? 0)) })} />
                    </Field>
                    <Field label="Kg">
                      <NumInput value={r.weight} onChange={(v) => patch(r.key, { weight: v })} placeholder="–" />
                    </Field>
                    <Field label={time ? "Giây" : "Rep"}>
                      <NumInput value={r.reps} onChange={(v) => patch(r.key, { reps: v === undefined ? undefined : Math.round(v) })} />
                    </Field>
                  </div>
                </div>
              );
            })}
            <Button className="w-full" onClick={() => setPicker(true)}>
              <Plus size={16} /> Thêm bài
            </Button>
          </div>
          <Button variant="primary" className="w-full" disabled={!rows.some((r) => r.sets > 0)} onClick={save}>
            Lưu buổi
          </Button>
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              onClose();
              openWorkout(
                startStrength(date, {
                  weekday: planned?.weekday ?? 0,
                  type: "strength",
                  title: title.trim() || "Buổi tập",
                  items: [
                    ...items.filter((it) => rows.some((r) => r.planItemId === it.id)),
                    ...rows
                      .filter((r) => !r.planItemId)
                      .map((r) => ({ id: r.key, exerciseId: r.exerciseId, sets: r.sets, repMin: r.reps ?? 8, repMax: r.reps ?? 12 })),
                  ],
                }),
              );
            }}
          >
            Ghi chi tiết từng set
          </Button>
          <ExercisePicker
            open={picker}
            onClose={() => setPicker(false)}
            onPick={(id) => {
              setRows([...rows, toRow({ exerciseId: id, sets: 3, repMin: 8, repMax: 12 })]);
              setPicker(false);
            }}
          />
        </div>
      )}
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] text-mute">{label}</span>
      {children}
    </label>
  );
}
