import { Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatShort } from "../lib/date";
import { planDayFor, quickPrefill } from "../lib/training";
import { useStore } from "../store";
import type { PlanItem } from "../types";
import { ExercisePicker } from "./ExerciseUI";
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
 * Ghi thẳng buổi tạ cho một ngày: mở thẳng vào danh sách bài (điền sẵn theo lịch nếu có, hoặc tự thêm bài)
 * rồi nhập Set / Kg / Rep → bấm Lưu buổi. Không bắt chọn lại buổi hay đổi kế hoạch.
 */
export function QuickStrengthSheet({
  date,
  onClose,
}: {
  date: string;
  onClose: () => void;
}) {
  const plan = useStore((s) => s.plan);
  const templates = useStore((s) => s.templates);
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const logStrength = useStore((s) => s.logStrength);

  const planned = planDayFor(plan, date);
  const toRow = (it: Pick<PlanItem, "exerciseId" | "repMin" | "repMax"> & { id?: string; sets: number }): Row => ({
    key: `q${++k}`,
    exerciseId: it.exerciseId,
    planItemId: it.id,
    sets: it.sets,
    ...quickPrefill(sessions, it, date),
  });

  const [title, setTitle] = useState<string>(() =>
    planned?.type === "strength" && planned.title ? planned.title : "Buổi tập tạ",
  );
  const [rows, setRows] = useState<Row[]>(() =>
    planned?.type === "strength" && planned.items.length ? planned.items.map(toRow) : [],
  );
  const [picker, setPicker] = useState(false);

  const patch = (key: string, p: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const loadTemplate = (tTitle: string, list: PlanItem[]) => {
    setTitle(tTitle);
    setRows(list.map(toRow));
  };

  const save = () => {
    logStrength({
      date,
      title: title.trim() || "Buổi tập tạ",
      planWeekday: planned?.weekday,
      rows: rows.map(({ exerciseId, planItemId, sets, weight, reps }) => ({ exerciseId, planItemId, sets, weight, reps })),
    });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={`Ghi buổi tạ ${formatShort(date)}`}>
      <div className="space-y-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tên buổi tập"
          className="h-11 w-full rounded-xl bg-bg px-3 font-bold outline-none focus:ring-2 focus:ring-accent"
        />
        {templates.some((t) => t.items.length > 0) && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="shrink-0 text-foot text-mute">Mẫu nhanh:</span>
            {templates
              .filter((t) => t.items.length > 0)
              .map((t) => (
                <button
                  key={t.id}
                  onClick={() => loadTemplate(t.title, t.items)}
                  className="shrink-0 rounded-full bg-card2 px-3 py-1 text-foot text-sub hover:text-ink"
                >
                  {t.title}
                </button>
              ))}
          </div>
        )}
        <div className="space-y-2">
          {rows.length === 0 && (
            <div className="rounded-xl bg-card2 px-3 py-4 text-center text-callout text-sub">
              Chưa có bài nào. Bấm <strong>+ Thêm bài</strong> để chọn bài bạn đã tập.
            </div>
          )}
          {rows.map((r) => {
            const e = ex(r.exerciseId);
            const time = e?.mode === "time";
            return (
              <div key={r.key} className="rounded-xl bg-card2 p-2.5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-callout font-bold">{e?.name ?? r.exerciseId}</div>
                    <div className="text-foot text-mute">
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
        <ExercisePicker
          open={picker}
          onClose={() => setPicker(false)}
          onPick={(id) => {
            setRows([...rows, toRow({ exerciseId: id, sets: 3, repMin: 8, repMax: 12 })]);
            setPicker(false);
          }}
        />
      </div>
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-foot text-mute">{label}</span>
      {children}
    </label>
  );
}
