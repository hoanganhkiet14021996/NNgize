import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { formatDay, formatShort, WEEKDAY_LONG, weekdayOf } from "../lib/date";
import { dayChoices } from "../data/templates";
import { planDayFor, weeklyDay } from "../lib/training";
import { TYPE_META } from "../screens/Today";
import { useStore } from "../store";
import { DayForm, restDay } from "./DayForm";
import { Button, Chip, Sheet, cx } from "./ui";

/** Sửa buổi của 1 ngày: chỉ ngày đó (đổi riêng) hoặc mọi tuần (lịch lặp). */
export function DayEditSheet({
  date,
  onClose,
}: {
  date: string;
  onClose: () => void;
}) {
  const plan = useStore((s) => s.plan);
  const setDayOverride = useStore((s) => s.setDayOverride);
  const templates = useStore((s) => s.templates);
  const updatePlanDay = useStore((s) => s.updatePlanDay);
  const wd = weekdayOf(date);
  const [mode, setMode] = useState<"once" | "weekly">("once");
  const [pick, setPick] = useState(false);
  const [ver, setVer] = useState(0);
  const overridden = !!plan.overrides?.[date];
  const weekly = weeklyDay(plan, date);
  const day =
    mode === "once"
      ? (planDayFor(plan, date) ?? restDay(wd))
      : (weekly ?? restDay(wd));
  const onPatch =
    mode === "once"
      ? (p: Partial<typeof day>) => setDayOverride(date, { ...day, ...p })
      : (p: Partial<typeof day>) => updatePlanDay(wd, p);

  return (
    <Sheet open onClose={onClose} title={`Sửa buổi · ${formatDay(date)}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 rounded-[10px] bg-seg-track p-0.5 text-body">
          {(
            [
              ["once", `Chỉ ngày ${formatShort(date)}`],
              ["weekly", `Mọi ${WEEKDAY_LONG[wd]}`],
            ] as const
          ).map(([v, t]) => (
            <button
              key={v}
              onClick={() => setMode(v)}
              className={cx(
                "h-9 truncate rounded-lg px-1",
                mode === v ? "bg-seg-on font-semibold text-seg-on-ink shadow-sm" : "text-sub",
              )}
            >
              {t}
            </button>
          ))}
        </div>

        {mode === "once" ? (
          <div className="space-y-2">
            {overridden && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-2 text-foot text-accent">
                <span>Ngày này đã đổi riêng.</span>
                <button
                  onClick={() => (setDayOverride(date, undefined), setVer(ver + 1))}
                  className="flex shrink-0 items-center gap-1 font-semibold"
                >
                  <RotateCcw size={14} /> Về lịch gốc
                  {weekly ? ` (${weekly.title})` : ""}
                </button>
              </div>
            )}
            <Button className="w-full" onClick={() => setPick(!pick)}>
              ⇄ Lấy buổi của ngày khác
            </Button>
            {pick && (
              <div className="grid gap-1.5">
                {dayChoices(plan, templates, date).map(({ day: d, label, key }) => (
                    <button
                      key={key}
                      onClick={() => {
                        setDayOverride(date, d);
                        setPick(false);
                        setVer(ver + 1);
                      }}
                      className="flex items-center justify-between rounded-xl bg-card2 px-3 py-2.5 text-left text-foot"
                    >
                      <span>
                        <span className="text-mute">{label} · </span>
                        {d.title}
                      </span>
                      <Chip tone={TYPE_META[d.type].tone}>
                        {TYPE_META[d.type].label}
                      </Chip>
                    </button>
                  ))}
              </div>
            )}
          </div>
        ) : (
          overridden && (
            <div className="rounded-xl bg-sport-soft px-3 py-2 text-foot text-sport">
              Ngày {formatShort(date)} đang dùng bản đổi riêng, nên sửa ở đây
              chỉ áp dụng cho các {WEEKDAY_LONG[wd]} khác.
            </div>
          )
        )}

        <DayForm
          key={`${mode}|${date}|${ver}`}
          day={day}
          onPatch={onPatch}
        />
        <Button variant="primary" className="w-full" onClick={onClose}>
          Xong
        </Button>
      </div>
    </Sheet>
  );
}
