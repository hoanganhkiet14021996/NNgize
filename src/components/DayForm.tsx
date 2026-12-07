import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { uid } from "../lib/ids";
import { TYPE_META } from "../screens/Today";
import { useStore } from "../store";
import type { DayType, PlanDay, PlanExtra, PlanItem } from "../types";
import { ExercisePicker } from "./ExerciseUI";
import { Button, Label, NumInput, cx } from "./ui";

/** Form sửa 1 buổi kế hoạch (loại, tên, bài/set/rep, mục tiêu chạy, việc cần tick).
 *  Dùng chung cho Kế hoạch tuần (lặp hằng tuần) và sửa riêng 1 ngày. */
export function DayForm({
  day,
  onPatch,
  itemsOnly,
}: {
  day: PlanDay;
  onPatch: (p: Partial<PlanDay>) => void;
  /** Chỉ tên + bài (kho buổi tập): ẩn loại buổi, chạy, hoạt động thêm, việc cần tick, ghi chú */
  itemsOnly?: boolean;
}) {
  const ex = useStore((s) => s.ex);
  const [picker, setPicker] = useState(false);
  const type = day.type;
  const items = day.items;
  const setItem = (id: string, p: Partial<PlanItem>) =>
    onPatch({ items: items.map((i) => (i.id === id ? { ...i, ...p } : i)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onPatch({ items: next });
  };

  return (
    <div className="space-y-4">
      {!itemsOnly && (
      <div className="grid grid-cols-4 gap-1.5">
        {(Object.keys(TYPE_META) as DayType[]).map((t) => (
          <button
            key={t}
            onClick={() =>
              onPatch({
                type: t,
                run:
                  t === "run" ? (day.run ?? { kind: "easy", target: "" }) : day.run,
              })
            }
            className={cx(
              "h-10 rounded-lg text-sm",
              type === t
                ? "bg-accent font-semibold text-on-accent"
                : "bg-card2 text-sub",
            )}
          >
            {TYPE_META[t].label}
          </button>
        ))}
      </div>
      )}
      <div>
        <Label>Tên buổi</Label>
        <input
          value={day.title}
          onChange={(e) => onPatch({ title: e.target.value })}
          placeholder="vd. Push, Pull, Chân…"
          className="h-11 w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-accent"
        />
      </div>

      {type === "run" && (
        <div className="space-y-2">
          <Label>Mục tiêu chạy</Label>
          <textarea
            value={day.run?.target ?? ""}
            onChange={(e) =>
              onPatch({
                run: { ...(day.run ?? { kind: "easy" }), target: e.target.value },
              })
            }
            rows={2}
            className="w-full rounded-xl border border-line bg-bg p-3 text-sm outline-none focus:border-accent"
          />
          <label className="block">
            <span className="mb-1 block text-[11px] text-mute">
              Thời gian dự kiến (phút)
            </span>
            <NumInput
              value={day.run?.minutes}
              onChange={(v) =>
                onPatch({
                  run: {
                    ...(day.run ?? { kind: "easy", target: "" }),
                    minutes: v,
                  },
                })
              }
              className="w-28"
            />
          </label>
          {day.run?.byWeek && (
            <>
              <Label>Theo tuần trong chu kỳ</Label>
              {day.run.byWeek.map((t, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-8 text-xs text-mute">T{i + 1}</span>
                  <input
                    value={t}
                    onChange={(e) =>
                      onPatch({
                        run: {
                          ...day.run!,
                          byWeek: day.run!.byWeek!.map((x, j) =>
                            j === i ? e.target.value : x,
                          ),
                        },
                      })
                    }
                    className="h-10 flex-1 rounded-lg border border-line bg-bg px-2 text-sm outline-none focus:border-accent"
                  />
                </div>
              ))}
            </>
          )}
          {!day.run?.byWeek && day.run && (
            <Button
              className="min-h-9 text-xs"
              onClick={() =>
                onPatch({
                  run: { ...day.run!, byWeek: Array(4).fill(day.run!.target) },
                })
              }
            >
              + Mục tiêu khác nhau theo tuần
            </Button>
          )}
        </div>
      )}

      {type !== "rest" && (
        <div>
          <Label>{type === "strength" ? "Bài tập" : "Bài kèm (prehab…)"}</Label>
          <div className="space-y-2">
            {items.map((it, i) => (
              <div key={it.id} className="rounded-xl bg-bg p-2.5">
                <div className="flex items-center gap-1">
                  <div className="min-w-0 flex-1 truncate text-sm font-medium">
                    {ex(it.exerciseId)?.name ?? it.exerciseId}
                  </div>
                  <button
                    onClick={() => move(i, -1)}
                    className="grid size-8 place-items-center text-mute"
                    aria-label="Lên"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    onClick={() => move(i, 1)}
                    className="grid size-8 place-items-center text-mute"
                    aria-label="Xuống"
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    onClick={() =>
                      onPatch({ items: items.filter((x) => x.id !== it.id) })
                    }
                    className="grid size-8 place-items-center text-bad"
                    aria-label="Xoá"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="mt-1.5 grid grid-cols-[1fr_1fr_1fr_1fr_1.2fr] gap-1.5">
                  <Num
                    label="Set"
                    value={it.sets}
                    onChange={(v) =>
                      setItem(it.id, { sets: Math.max(1, Math.round(v ?? 1)) })
                    }
                  />
                  <Num
                    label="Rep từ"
                    value={it.repMin}
                    onChange={(v) => setItem(it.id, { repMin: Math.round(v ?? 0) })}
                  />
                  <Num
                    label="đến"
                    value={it.repMax}
                    onChange={(v) => setItem(it.id, { repMax: Math.round(v ?? 0) })}
                  />
                  <Num
                    label="Nghỉ (giây)"
                    value={it.rest ?? ex(it.exerciseId)?.rest ?? 90}
                    onChange={(v) =>
                      setItem(it.id, { rest: v ? Math.round(v) : undefined })
                    }
                  />
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-mute">Nhóm</span>
                    <input
                      value={it.block ?? ""}
                      onChange={(e) =>
                        setItem(it.id, { block: e.target.value || undefined })
                      }
                      placeholder="Chính"
                      className="h-11 w-full rounded-xl border border-line bg-bg px-2 text-center text-sm outline-none focus:border-accent"
                    />
                  </label>
                </div>
                <input
                  value={it.note ?? ""}
                  onChange={(e) =>
                    setItem(it.id, { note: e.target.value || undefined })
                  }
                  placeholder="Ghi chú bài (tuỳ chọn)"
                  className="mt-1.5 h-9 w-full rounded-lg border border-line bg-bg px-2 text-xs outline-none focus:border-accent"
                />
              </div>
            ))}
            <Button className="w-full" onClick={() => setPicker(true)}>
              <Plus size={16} /> Thêm bài
            </Button>
          </div>
        </div>
      )}

      {!itemsOnly && (
        <>
      <div>
        <Label>Hoạt động thêm trong ngày (vd. sáng tạ, tối đá banh)</Label>
        <div className="space-y-2">
          {(day.extras ?? []).map((x) => {
            const setX = (p: Partial<PlanExtra>) =>
              onPatch({
                extras: (day.extras ?? []).map((y) =>
                  y.id === x.id ? { ...y, ...p } : y,
                ),
              });
            return (
              <div key={x.id} className="space-y-1.5 rounded-xl bg-bg p-2.5">
                <div className="flex items-center gap-1.5">
                  {(["strength", "run", "sport"] as const).map((t) => {
                    const M = TYPE_META[t];
                    return (
                      <button
                        key={t}
                        onClick={() =>
                          setX({
                            type: t,
                            title:
                              x.title === TYPE_META[x.type].label
                                ? M.label
                                : x.title,
                          })
                        }
                        className={cx(
                          "flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm",
                          x.type === t
                            ? "bg-accent font-semibold text-on-accent"
                            : "bg-card2 text-sub",
                        )}
                      >
                        <M.Icon size={14} /> {M.label}
                      </button>
                    );
                  })}
                  <span className="flex-1" />
                  <button
                    onClick={() =>
                      onPatch({
                        extras: (day.extras ?? []).filter((y) => y.id !== x.id),
                      })
                    }
                    className="grid size-8 place-items-center text-bad"
                    aria-label="Xoá hoạt động"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <input
                  value={x.title}
                  onChange={(e) => setX({ title: e.target.value })}
                  placeholder="Tên, vd. Đá banh tối"
                  className="h-10 w-full rounded-lg border border-line bg-bg px-2 text-sm outline-none focus:border-accent"
                />
                <input
                  value={x.target ?? ""}
                  onChange={(e) => setX({ target: e.target.value || undefined })}
                  placeholder="Mục tiêu (tuỳ chọn), vd. 40' Zone 2"
                  className="h-10 w-full rounded-lg border border-line bg-bg px-2 text-sm outline-none focus:border-accent"
                />
              </div>
            );
          })}
          <Button
            className="w-full"
            onClick={() =>
              onPatch({
                extras: [
                  ...(day.extras ?? []),
                  { id: uid("x_"), type: "sport", title: "Đá banh" },
                ],
              })
            }
          >
            <Plus size={16} /> Thêm hoạt động
          </Button>
        </div>
      </div>

      <div>
        <Label>Việc cần tick (mỗi dòng 1 việc)</Label>
        <textarea
          defaultValue={(day.checklist ?? []).join("\n")}
          onBlur={(e) =>
            onPatch({
              checklist: e.target.value
                .split("\n")
                .map((x) => x.trim())
                .filter(Boolean),
            })
          }
          rows={3}
          placeholder={"Mobility 10'\nGiãn cơ sau chạy"}
          className="w-full rounded-xl border border-line bg-bg p-3 text-sm outline-none focus:border-accent"
        />
      </div>
      <div>
        <Label>Ghi chú buổi</Label>
        <textarea
          value={day.note ?? ""}
          onChange={(e) => onPatch({ note: e.target.value || undefined })}
          rows={2}
          className="w-full rounded-xl border border-line bg-bg p-3 text-sm outline-none focus:border-accent"
        />
      </div>
        </>
      )}

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(id) =>
          onPatch({
            items: [
              ...items,
              {
                id: uid("pi_"),
                exerciseId: id,
                sets: 3,
                repMin: 8,
                repMax: 12,
                block: type === "strength" ? "Chính" : "Prehab",
              },
            ],
          })
        }
      />
    </div>
  );
}

function Num({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number;
  onChange: (v?: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-mute">{label}</span>
      <NumInput value={value} onChange={onChange} />
    </label>
  );
}

export const restDay = (weekday: number): PlanDay => ({
  weekday,
  type: "rest",
  title: "Nghỉ",
  items: [],
});
