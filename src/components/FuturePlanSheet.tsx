import { Plus, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { formatDay, weekdayOf } from "../lib/date";
import { uid } from "../lib/ids";
import { isOverridden, planDayFor } from "../lib/training";
import { useStore } from "../store";
import type { DayType, PlanDay, PlanItem } from "../types";
import { ExercisePicker } from "./ExerciseUI";
import { Button, NumInput, Sheet, cx } from "./ui";

const TYPES: { id: DayType; label: string }[] = [
  { id: "strength", label: "Tập tạ" },
  { id: "run", label: "Chạy" },
  { id: "sport", label: "Đá banh" },
  { id: "rest", label: "Nghỉ" },
];

function parseKm(target?: string): number | undefined {
  if (!target) return undefined;
  const m = target.match(/(\d+(?:[.,]\d+)?)\s*km/i);
  return m ? Number(m[1].replace(",", ".")) : undefined;
}

/** Lên kế hoạch đơn giản cho 1 ngày tương lai: chọn Tập tạ / Chạy (km) / Đá banh / Nghỉ → Lưu. */
export function FuturePlanSheet({
  date,
  onClose,
}: {
  date: string;
  onClose: () => void;
}) {
  const plan = useStore((s) => s.plan);
  const templates = useStore((s) => s.templates);
  const ex = useStore((s) => s.ex);
  const setDayOverride = useStore((s) => s.setDayOverride);

  const wd = weekdayOf(date);
  const cur = planDayFor(plan, date);
  const overridden = isOverridden(plan, date);

  const [type, setType] = useState<DayType>(cur?.type ?? "strength");
  const [title, setTitle] = useState(cur?.title ?? "Tập tạ");
  const [items, setItems] = useState<PlanItem[]>(cur?.items ?? []);
  const [km, setKm] = useState<number | undefined>(() => parseKm(cur?.run?.target));
  const [note, setNote] = useState(cur?.run?.target ?? cur?.note ?? "");
  const [picker, setPicker] = useState(false);

  const switchType = (t: DayType) => {
    setType(t);
    if (t === "strength" && (!title || title === "Nghỉ" || title === "Đá banh" || title.startsWith("Chạy"))) {
      setTitle("Tập tạ");
    } else if (t === "run") {
      setTitle("Chạy");
    } else if (t === "sport") {
      setTitle("Đá banh");
    } else if (t === "rest") {
      setTitle("Nghỉ");
    }
  };

  const save = () => {
    let day: PlanDay;
    if (type === "strength") {
      day = { weekday: wd, type: "strength", title: title.trim() || "Tập tạ", items };
    } else if (type === "run") {
      const target = [km ? `${km} km` : "", note.trim()].filter(Boolean).join(" · ");
      day = {
        weekday: wd,
        type: "run",
        title: km ? `Chạy ${km} km` : title.trim() || "Chạy",
        items: [],
        run: { kind: cur?.run?.kind ?? "easy", target },
      };
    } else if (type === "sport") {
      day = {
        weekday: wd,
        type: "sport",
        title: title.trim() || "Đá banh",
        items: [],
        note: note.trim() || undefined,
      };
    } else {
      day = { weekday: wd, type: "rest", title: "Nghỉ", items: [] };
    }
    setDayOverride(date, day);
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={`Kế hoạch · ${formatDay(date)}`}>
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-1.5">
          {TYPES.map((t) => (
            <button
              key={t.id}
              onClick={() => switchType(t.id)}
              className={cx(
                "h-10 rounded-xl text-foot",
                type === t.id ? "bg-seg-on font-semibold text-seg-on-ink" : "bg-card2 text-sub",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {type === "strength" && (
          <div className="space-y-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tên buổi (vd: Push, Ngực, Chân)"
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
                      onClick={() => {
                        setTitle(t.title);
                        setItems(t.items.map((it) => ({ ...it, id: uid() })));
                      }}
                      className="shrink-0 rounded-full bg-card2 px-3 py-1 text-foot text-sub hover:text-ink"
                    >
                      {t.title}
                    </button>
                  ))}
              </div>
            )}
            <div className="space-y-2">
              {items.map((it) => (
                <div key={it.id} className="flex items-center gap-2 rounded-xl bg-card2 px-3 py-2">
                  <div className="min-w-0 flex-1 truncate text-callout font-bold">
                    {ex(it.exerciseId)?.name ?? it.exerciseId}
                  </div>
                  <div className="w-16 shrink-0">
                    <NumInput
                      value={it.sets}
                      onChange={(v) =>
                        setItems(items.map((x) => (x.id === it.id ? { ...x, sets: Math.max(1, Math.round(v ?? 3)) } : x)))
                      }
                    />
                  </div>
                  <span className="text-foot text-mute">set</span>
                  <button
                    onClick={() => setItems(items.filter((x) => x.id !== it.id))}
                    className="grid size-8 place-items-center text-mute"
                    aria-label="Bỏ bài"
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
              <Button className="w-full" onClick={() => setPicker(true)}>
                <Plus size={16} /> Thêm bài
              </Button>
            </div>
          </div>
        )}

        {type === "run" && (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-foot text-mute">Số km dự kiến</span>
              <NumInput value={km} onChange={setKm} placeholder="vd: 5" />
            </label>
            <label className="block">
              <span className="mb-1 block text-foot text-mute">Ghi chú (tuỳ chọn)</span>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="vd: Chạy nhẹ, Tempo, Long run…"
                className="h-11 w-full rounded-xl bg-bg px-3 outline-none focus:ring-2 focus:ring-accent"
              />
            </label>
          </div>
        )}

        {type === "sport" && (
          <div className="space-y-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Đá banh"
              className="h-11 w-full rounded-xl bg-bg px-3 font-bold outline-none focus:ring-2 focus:ring-accent"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú (tuỳ chọn, vd: Sân 7 lúc 19h)"
              className="h-11 w-full rounded-xl bg-bg px-3 outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        )}

        {type === "rest" && (
          <div className="rounded-xl bg-card2 px-3 py-4 text-center text-callout text-sub">
            Ngày nghỉ phục hồi.
          </div>
        )}

        <Button variant="primary" className="w-full" onClick={save}>
          Lưu kế hoạch
        </Button>

        {overridden && (
          <button
            onClick={() => {
              setDayOverride(date, undefined);
              onClose();
            }}
            className="flex w-full items-center justify-center gap-1.5 py-2 text-foot font-semibold text-sub"
          >
            <RotateCcw size={14} /> Về lịch gốc
          </button>
        )}

        <ExercisePicker
          open={picker}
          onClose={() => setPicker(false)}
          onPick={(id) => {
            setItems([...items, { id: uid(), exerciseId: id, sets: 3, repMin: 8, repMax: 12 }]);
            setPicker(false);
          }}
        />
      </div>
    </Sheet>
  );
}
