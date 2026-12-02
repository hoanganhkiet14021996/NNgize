import { ChevronLeft, ChevronRight, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { DayLogSheet } from "../components/DayLogSheet";
import { Button, Chip, ConfirmButton, Sheet, cx } from "../components/ui";
import {
  addDays,
  formatDay,
  fromKey,
  mondayOf,
  toKey,
  todayKey,
  weekdayOf,
} from "../lib/date";
import {
  cycleWeek,
  dayStatus,
  isDeload,
  planDayFor,
  weekDays,
  weekSummary,
} from "../lib/training";
import { useStore } from "../store";
import type { DayType } from "../types";
import { PlanScreen } from "./PlanScreen";
import { DoneCard, TYPE_META } from "./Today";

const FILL: Record<Exclude<DayType, "rest">, string> = {
  strength: "var(--accent)",
  run: "var(--run)",
  sport: "var(--sport)",
};
const MONTHS = [
  "Tháng 1",
  "Tháng 2",
  "Tháng 3",
  "Tháng 4",
  "Tháng 5",
  "Tháng 6",
  "Tháng 7",
  "Tháng 8",
  "Tháng 9",
  "Tháng 10",
  "Tháng 11",
  "Tháng 12",
];

/** Tab Lịch: lịch tháng (ô tô màu = đã tập) + Kế hoạch tuần. */
export function Calendar({
  openWorkout,
}: {
  openWorkout: (id: string) => void;
}) {
  const [view, setView] = useState<"cal" | "plan">("cal");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-full bg-card p-1 text-sm font-semibold">
        {(
          [
            ["cal", "Lịch tập"],
            ["plan", "Kế hoạch tuần"],
          ] as const
        ).map(([v, t]) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={cx(
              "h-9 rounded-full",
              view === v ? "bg-accent text-on-accent" : "text-sub",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      {view === "cal" ? <Month openWorkout={openWorkout} /> : <PlanScreen />}
    </div>
  );
}

function Month({ openWorkout }: { openWorkout: (id: string) => void }) {
  const plan = useStore((s) => s.plan);
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const today = todayKey();
  const [first, setFirst] = useState(() => today.slice(0, 8) + "01");
  const [open, setOpen] = useState<string>();
  const f = fromKey(first);
  const next = toKey(new Date(f.getFullYear(), f.getMonth() + 1, 1));
  const prev = toKey(new Date(f.getFullYear(), f.getMonth() - 1, 1));
  const gridStart = mondayOf(first);
  const cells = Array.from({ length: 42 }, (_, i) =>
    addDays(gridStart, i),
  ).filter((d, i) => i < 35 || d < next);
  const inMonth = sessions.filter(
    (s) =>
      s.date >= first &&
      s.date < next &&
      s.status !== "active" &&
      s.status !== "skipped",
  );
  const runMin = inMonth.reduce((a, s) => a + (s.run?.minutes ?? 0), 0);
  const sets = inMonth.reduce(
    (a, s) =>
      a +
      s.entries.reduce(
        (b, e) => b + e.sets.filter((x) => x.done && !x.warmup).length,
        0,
      ),
    0,
  );
  const week = weekSummary(
    weekDays(plan, sessions, mondayOf(today), today),
    ex,
  );
  const doneWeek = week.strengthDone + week.runDone;
  const planWeek = plan.days.filter((d) => d.type !== "rest").length;

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            onClick={() => setFirst(prev)}
            className="grid size-9 place-items-center rounded-full bg-card2 text-sub"
            aria-label="Tháng trước"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="text-center">
            <div className="text-lg font-extrabold">
              {MONTHS[f.getMonth()]} {f.getFullYear()}
            </div>
            <div className="text-xs text-mute">
              Tuần {cycleWeek(plan, today)}/{plan.cycleWeeks} chu kỳ
              {isDeload(plan, today) ? " · Deload" : ""}
            </div>
          </div>
          <button
            onClick={() => setFirst(next)}
            className="grid size-9 place-items-center rounded-full bg-card2 text-sub"
            aria-label="Tháng sau"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-mute">
          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {cells.map((d) => {
            const st = dayStatus(plan, sessions, d, today);
            const out = d < first || d >= next;
            const s = st.sessions.find(
              (x) => x.status === "done" || x.status === "partial",
            );
            const type = (s?.type ?? st.plan?.type) as DayType | undefined;
            const filled = !!s && type && type !== "rest";
            const planned =
              !s &&
              type &&
              type !== "rest" &&
              (st.state === "planned" || st.state === "missed");
            return (
              <button
                key={d}
                onClick={() => setOpen(d)}
                className={cx(
                  "relative grid aspect-square place-items-center rounded-xl text-sm font-semibold tnum",
                  out && "opacity-30",
                  !filled && "bg-card2 text-sub",
                  d === today && "ring-2 ring-accent",
                )}
                style={
                  filled
                    ? {
                        background: FILL[type as keyof typeof FILL],
                        color: "var(--on-accent)",
                        opacity: s?.status === "partial" ? 0.65 : out ? 0.3 : 1,
                      }
                    : undefined
                }
              >
                {Number(d.slice(8))}
                {planned && (
                  <span
                    className="absolute bottom-1 size-1.5 rounded-full"
                    style={{
                      background:
                        st.state === "missed"
                          ? "var(--bad)"
                          : FILL[type as keyof typeof FILL],
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex justify-center gap-4 text-[11px] text-sub">
          <Legend c="var(--accent)" t="Tạ" />
          <Legend c="var(--run)" t="Chạy" />
          <Legend c="var(--sport)" t="Bóng" />
          <Legend c="var(--bad)" t="Bỏ lỡ" dot />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Tile v={`${doneWeek}/${planWeek}`} k="buổi tuần này" />
        <Tile v={runMin ? `${runMin}'` : "–"} k="chạy tháng này" />
        <Tile v={String(sets)} k="set tạ tháng này" />
      </div>

      <TodayRow onOpen={() => setOpen(today)} />
      {open && (
        <DaySheet
          date={open}
          onClose={() => setOpen(undefined)}
          openWorkout={openWorkout}
        />
      )}
    </div>
  );
}

function TodayRow({ onOpen }: { onOpen: () => void }) {
  const plan = useStore((s) => s.plan);
  const today = todayKey();
  const day = planDayFor(plan, today);
  const meta = TYPE_META[day?.type ?? "rest"];
  return (
    <button
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left"
    >
      <div className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
        <meta.Icon size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs text-mute">Hôm nay · {formatDay(today)}</div>
        <div className="truncate font-semibold">{day?.title ?? "Nghỉ"}</div>
      </div>
      <ChevronRight size={18} className="text-mute" />
    </button>
  );
}

function Legend({ c, t, dot }: { c: string; t: string; dot?: boolean }) {
  return (
    <span className="flex items-center gap-1">
      <span
        className={dot ? "size-1.5 rounded-full" : "size-2.5 rounded"}
        style={{ background: c }}
      />
      {t}
    </span>
  );
}

function Tile({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-2xl bg-card p-3">
      <div className="text-xl font-extrabold tnum">{v}</div>
      <div className="text-[11px] text-mute">{k}</div>
    </div>
  );
}

export function DaySheet({
  date,
  onClose,
  openWorkout,
}: {
  date: string;
  onClose: () => void;
  openWorkout: (id: string) => void;
}) {
  const plan = useStore((s) => s.plan);
  const all = useStore((s) => s.sessions);
  const sessions = all.filter((x) => x.date === date);
  const startStrength = useStore((s) => s.startStrength);
  const deleteSession = useStore((s) => s.deleteSession);
  const day = plan.days.find((d) => d.weekday === weekdayOf(date));
  const [log, setLog] = useState(false);
  return (
    <Sheet open onClose={onClose} title={formatDay(date)}>
      <div className="space-y-3">
        {day && (
          <div className="text-sm text-sub">
            Kế hoạch: <span className="text-ink">{day.title}</span>{" "}
            <Chip tone={TYPE_META[day.type].tone}>
              {TYPE_META[day.type].label}
            </Chip>
          </div>
        )}
        {sessions.map((s) => (
          <div key={s.id} className="space-y-1.5">
            <DoneCard
              s={s}
              onClick={
                s.status === "active"
                  ? () => (onClose(), openWorkout(s.id))
                  : undefined
              }
            />
            {s.status !== "active" && (
              <ConfirmButton
                variant="ghost"
                className="w-full text-bad"
                confirmText="Bấm lần nữa để xoá"
                onConfirm={() => deleteSession(s.id)}
              >
                <Trash2 size={14} /> Xoá buổi này
              </ConfirmButton>
            )}
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={day?.type === "strength" ? "primary" : "soft"}
            onClick={() => (
              onClose(),
              openWorkout(
                startStrength(date, day?.type === "strength" ? day : undefined),
              )
            )}
          >
            <Play size={16} /> Ghi buổi tạ
          </Button>
          <Button
            variant={day?.type === "run" ? "run" : "soft"}
            onClick={() => setLog(true)}
          >
            Ghi chạy / khác
          </Button>
        </div>
      </div>
      {log && (
        <DayLogSheet
          open
          onClose={() => setLog(false)}
          date={date}
          day={
            day && day.type !== "strength"
              ? day
              : {
                  weekday: weekdayOf(date),
                  type: "run",
                  title: "Chạy",
                  items: [],
                  run: { kind: "easy", target: "" },
                }
          }
        />
      )}
    </Sheet>
  );
}
