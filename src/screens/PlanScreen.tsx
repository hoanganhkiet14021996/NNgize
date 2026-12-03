import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ExercisePicker } from "../components/ExerciseUI";
import {
  Button,
  Card,
  Chip,
  ConfirmButton,
  Label,
  NumInput,
  cx,
} from "../components/ui";
import {
  formatShort,
  mondayOf,
  todayKey,
  WEEK_ORDER,
  WEEKDAY_LONG,
} from "../lib/date";
import { uid } from "../lib/ids";
import { cycleWeek, hasCycle } from "../lib/training";
import { defaultPlan, useStore } from "../store";
import type { DayType, PlanDay, PlanItem } from "../types";
import { TYPE_META } from "./Today";

export function PlanScreen() {
  const plan = useStore((s) => s.plan);
  const setPlan = useStore((s) => s.setPlan);
  const [open, setOpen] = useState<number>();
  const today = todayKey();

  return (
    <div className="space-y-4">
      <header>
        <div className="text-xl font-bold">Kế hoạch</div>
        <div className="text-sm text-sub">{plan.name}</div>
      </header>

      {hasCycle(plan) && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-semibold">Chu kỳ</div>
            <Chip tone="accent">
              Đang ở tuần {cycleWeek(plan, today)}/{plan.cycleWeeks}
            </Chip>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Num
              label="Số tuần"
              value={plan.cycleWeeks}
              onChange={(v) =>
                v && setPlan({ ...plan, cycleWeeks: Math.max(1, Math.round(v)) })
              }
            />
            <Num
              label="Tuần deload"
              value={plan.deloadWeek}
              onChange={(v) =>
                setPlan({ ...plan, deloadWeek: Math.max(0, Math.round(v ?? 0)) })
              }
            />
            <Num
              label="Giảm %"
              value={plan.deloadPct}
              onChange={(v) =>
                setPlan({ ...plan, deloadPct: Math.min(90, Math.max(0, v ?? 0)) })
              }
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-sub">
              Tuần 1 bắt đầu: {formatShort(mondayOf(plan.cycleStart))}
            </span>
            <Button
              className="min-h-9 text-xs"
              onClick={() => setPlan({ ...plan, cycleStart: mondayOf(today) })}
            >
              Đặt tuần này = tuần 1
            </Button>
          </div>
          {plan.notes?.map((n) => (
            <div key={n} className="text-xs text-mute">
              • {n}
            </div>
          ))}
        </Card>
      )}
      {!hasCycle(plan) && !!plan.notes?.length && (
        <Card className="space-y-1">
          {plan.notes?.map((n) => (
            <div key={n} className="text-xs text-mute">
              • {n}
            </div>
          ))}
        </Card>
      )}

      <div className="space-y-2">
        {WEEK_ORDER.map((wd) => {
          const day = plan.days.find((d) => d.weekday === wd);
          return (
            <DayEditor
              key={wd}
              weekday={wd}
              day={day}
              open={open === wd}
              toggle={() => setOpen(open === wd ? undefined : wd)}
            />
          );
        })}
      </div>

      <ConfirmButton
        variant="soft"
        className="w-full"
        confirmText="Bấm lần nữa: về lịch mặc định"
        onConfirm={() => setPlan(defaultPlan(plan.cycleStart))}
      >
        Khôi phục lịch mặc định
      </ConfirmButton>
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

function DayEditor({
  weekday,
  day,
  open,
  toggle,
}: {
  weekday: number;
  day?: PlanDay;
  open: boolean;
  toggle: () => void;
}) {
  const update = useStore((s) => s.updatePlanDay);
  const ex = useStore((s) => s.ex);
  const [picker, setPicker] = useState(false);
  const type = day?.type ?? "rest";
  const meta = TYPE_META[type];
  const items = day?.items ?? [];
  const patch = (p: Partial<PlanDay>) => update(weekday, p);
  const setItem = (id: string, p: Partial<PlanItem>) =>
    patch({ items: items.map((i) => (i.id === id ? { ...i, ...p } : i)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    patch({ items: next });
  };

  return (
    <Card className="p-0">
      <button
        onClick={toggle}
        className="flex w-full items-center gap-3 p-4 text-left"
      >
        <div className="w-14 text-sm text-mute">{WEEKDAY_LONG[weekday]}</div>
        <meta.Icon size={16} className="shrink-0 text-mute" />
        <div className="min-w-0 flex-1 truncate font-medium">
          {day?.title ?? "Nghỉ"}
        </div>
        <ChevronDown
          size={18}
          className={cx("text-mute transition", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="space-y-4 border-t border-line p-4">
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(TYPE_META) as DayType[]).map((t) => (
              <button
                key={t}
                onClick={() =>
                  patch({
                    type: t,
                    run:
                      t === "run"
                        ? (day?.run ?? { kind: "easy", target: "" })
                        : day?.run,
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
          <div>
            <Label>Tên buổi</Label>
            <input
              value={day?.title ?? ""}
              onChange={(e) => patch({ title: e.target.value })}
              className="h-11 w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-accent"
            />
          </div>

          {type === "run" && (
            <div className="space-y-2">
              <Label>Mục tiêu chạy</Label>
              <textarea
                value={day?.run?.target ?? ""}
                onChange={(e) =>
                  patch({
                    run: {
                      ...(day?.run ?? { kind: "easy" }),
                      target: e.target.value,
                    },
                  })
                }
                rows={2}
                className="w-full rounded-xl border border-line bg-bg p-3 text-sm outline-none focus:border-accent"
              />
              {day?.run?.byWeek && (
                <>
                  <Label>Theo tuần trong chu kỳ</Label>
                  {day.run.byWeek.map((t, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-8 text-xs text-mute">T{i + 1}</span>
                      <input
                        value={t}
                        onChange={(e) =>
                          patch({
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
              {!day?.run?.byWeek && day?.run && (
                <Button
                  className="min-h-9 text-xs"
                  onClick={() =>
                    patch({
                      run: {
                        ...day.run!,
                        byWeek: Array(4).fill(day.run!.target),
                      },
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
              <Label>
                {type === "strength" ? "Bài tập" : "Bài kèm (prehab…)"}
              </Label>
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
                          patch({ items: items.filter((x) => x.id !== it.id) })
                        }
                        className="grid size-8 place-items-center text-bad"
                        aria-label="Xoá"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="mt-1.5 grid grid-cols-[1fr_1fr_1fr_1.3fr] gap-1.5">
                      <Num
                        label="Set"
                        value={it.sets}
                        onChange={(v) =>
                          setItem(it.id, {
                            sets: Math.max(1, Math.round(v ?? 1)),
                          })
                        }
                      />
                      <Num
                        label="Rep từ"
                        value={it.repMin}
                        onChange={(v) =>
                          setItem(it.id, { repMin: Math.round(v ?? 0) })
                        }
                      />
                      <Num
                        label="đến"
                        value={it.repMax}
                        onChange={(v) =>
                          setItem(it.id, { repMax: Math.round(v ?? 0) })
                        }
                      />
                      <label className="block">
                        <span className="mb-1 block text-[11px] text-mute">
                          Nhóm
                        </span>
                        <input
                          value={it.block ?? ""}
                          onChange={(e) =>
                            setItem(it.id, {
                              block: e.target.value || undefined,
                            })
                          }
                          placeholder="Chính"
                          className="h-11 w-full rounded-xl border border-line bg-bg px-2 text-center text-sm outline-none focus:border-accent"
                        />
                      </label>
                    </div>
                  </div>
                ))}
                <Button className="w-full" onClick={() => setPicker(true)}>
                  <Plus size={16} /> Thêm bài
                </Button>
              </div>
            </div>
          )}

          <div>
            <Label>Việc cần tick (mỗi dòng 1 việc)</Label>
            <textarea
              defaultValue={(day?.checklist ?? []).join("\n")}
              onBlur={(e) =>
                patch({
                  checklist: e.target.value
                    .split("\n")
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }
              rows={3}
              placeholder="Mobility 10'&#10;Giãn cơ sau chạy"
              className="w-full rounded-xl border border-line bg-bg p-3 text-sm outline-none focus:border-accent"
            />
          </div>
        </div>
      )}
      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(id) =>
          patch({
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
    </Card>
  );
}
