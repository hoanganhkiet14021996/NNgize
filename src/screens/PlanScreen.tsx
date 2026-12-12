import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { DayForm, restDay } from "../components/DayForm";
import { TemplateLibrary } from "../components/TemplateLibrary";
import {
  Button,
  Card,
  Chip,
  ConfirmButton,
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
import { cycleWeek, hasCycle } from "../lib/training";
import { defaultPlan, useStore } from "../store";
import type { PlanDay } from "../types";
import { TYPE_META } from "./Today";

export function PlanScreen() {
  const plan = useStore((s) => s.plan);
  const setPlan = useStore((s) => s.setPlan);
  const [open, setOpen] = useState<number>();
  const today = todayKey();

  return (
    <div className="space-y-4">
      <TemplateLibrary />
      <header className="pt-2">
        <div className="text-title3 font-bold">Lịch lặp hằng tuần</div>
        <div className="text-foot text-sub">{plan.name} · lặp lại mỗi tuần. Muốn đổi riêng 1 ngày: bấm ngày đó ở Lịch tập hoặc "Sửa" ở Hôm nay.</div>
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
          <div className="flex items-center justify-between gap-2 text-foot">
            <span className="text-sub">
              Tuần 1 bắt đầu: {formatShort(mondayOf(plan.cycleStart))}
            </span>
            <Button
              className="min-h-9 text-foot"
              onClick={() => setPlan({ ...plan, cycleStart: mondayOf(today) })}
            >
              Đặt tuần này = tuần 1
            </Button>
          </div>
          {plan.notes?.map((n) => (
            <div key={n} className="text-foot text-mute">
              • {n}
            </div>
          ))}
        </Card>
      )}
      {!hasCycle(plan) && !!plan.notes?.length && (
        <Card className="space-y-1">
          {plan.notes?.map((n) => (
            <div key={n} className="text-foot text-mute">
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
      <span className="mb-1 block text-foot text-mute">{label}</span>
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
  const meta = TYPE_META[day?.type ?? "rest"];
  return (
    <Card className="p-0">
      <button
        onClick={toggle}
        className="flex w-full items-center gap-3 p-4 text-left"
      >
        <div className="w-14 text-foot text-mute">{WEEKDAY_LONG[weekday]}</div>
        <meta.Icon size={16} className="shrink-0 text-mute" />
        <div className="min-w-0 flex-1 truncate font-medium">
          {day?.title || "Nghỉ"}
        </div>
        <ChevronDown
          size={18}
          className={cx("text-mute transition", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="border-t border-line p-4">
          <DayForm
            day={day ?? restDay(weekday)}
            onPatch={(p) => update(weekday, p)}
          />
        </div>
      )}
    </Card>
  );
}
