import { Check, ChevronLeft, ChevronRight, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { DayLogSheet } from "../components/DayLogSheet";
import { Button, Chip, ConfirmButton, Sheet, cx } from "../components/ui";
import {
  addDays,
  formatDay,
  formatShort,
  fromKey,
  mondayOf,
  toKey,
  todayKey,
  WEEKDAY_SHORT,
  weekdayOf,
} from "../lib/date";
import { cycleWeek, dayStatus, hasCycle, isDeload, weekDays } from "../lib/training";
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
  const doneWeek = weekDays(plan, sessions, mondayOf(today), today).filter(
    (d) => d.state === "done" || d.state === "partial",
  ).length;
  const planWeek = plan.days.filter((d) => d.type !== "rest").length;

  return (
    <div className="space-y-4">
      <WeekTimeline onOpen={setOpen} />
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
            {hasCycle(plan) && (
              <div className="text-xs text-mute">
                Tuần {cycleWeek(plan, today)}/{plan.cycleWeeks} chu kỳ
                {isDeload(plan, today) ? " · Deload" : ""}
              </div>
            )}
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

/** Tuần dạng dòng thời gian: ngày xong có ✓ màu, hôm nay nổi bật. */
function WeekTimeline({ onOpen }: { onOpen: (date: string) => void }) {
  const plan = useStore((s) => s.plan);
  const sessions = useStore((s) => s.sessions);
  const today = todayKey();
  const [monday, setMonday] = useState(() => mondayOf(today));
  const days = weekDays(plan, sessions, monday, today);
  const planned = days.filter((d) => d.plan && d.plan.type !== "rest").length;
  const done = days.filter(
    (d) => d.state === "done" || d.state === "partial",
  ).length;
  const isThis = monday === mondayOf(today);
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <button
          onClick={() => setMonday(addDays(monday, -7))}
          className="grid size-8 place-items-center rounded-full bg-card text-sub"
          aria-label="Tuần trước"
        >
          <ChevronLeft size={16} />
        </button>
        <div className="flex-1">
          <div className="text-xl font-extrabold">
            {isThis
              ? "Tuần này"
              : `${formatShort(monday)} – ${formatShort(addDays(monday, 6))}`}
          </div>
          <div className="text-xs text-mute">
            {hasCycle(plan) &&
              `Tuần ${cycleWeek(plan, monday)}/${plan.cycleWeeks} chu kỳ${isDeload(plan, monday) ? " · Deload" : ""}`}
            {!isThis && (
              <button
                className="ml-2 text-accent"
                onClick={() => setMonday(mondayOf(today))}
              >
                Về tuần này
              </button>
            )}
          </div>
        </div>
        <div className="text-sm font-semibold text-sub tnum">
          {done}/{planned} buổi
        </div>
        <button
          onClick={() => setMonday(addDays(monday, 7))}
          className="grid size-8 place-items-center rounded-full bg-card text-sub"
          aria-label="Tuần sau"
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="relative space-y-2">
        <div className="absolute top-5 bottom-5 left-[19px] w-0.5 bg-line" />
        {days.map((d) => {
          const s =
            d.sessions.find((x) => x.status !== "skipped") ?? d.sessions[0];
          const type: DayType = s?.type ?? d.plan?.type ?? "rest";
          const meta = TYPE_META[type];
          const fill = type !== "rest" ? FILL[type] : "var(--card2)";
          const isDone = d.state === "done" || d.state === "partial";
          const isToday = d.date === today;
          const sets = s
            ? s.entries.reduce(
                (a, e) => a + e.sets.filter((x) => x.done && !x.warmup).length,
                0,
              )
            : 0;
          const mins =
            s?.run?.minutes ??
            (s?.startedAt && s?.endedAt && s.type === "strength"
              ? Math.round((s.endedAt - s.startedAt) / 60000)
              : undefined);
          const info = isDone
            ? [
                mins ? `${mins}'` : "",
                s?.run?.km ? `${s.run.km} km` : "",
                sets ? `${sets} set` : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : d.state === "active"
              ? "Đang tập"
              : d.state === "skipped"
                ? "Đã bỏ"
                : d.state === "missed"
                  ? "Chưa ghi"
                  : isToday && type !== "rest"
                    ? "Bắt đầu →"
                    : d.plan?.run?.minutes
                      ? `${d.plan.run.minutes}'`
                      : "";
          return (
            <button
              key={d.date}
              onClick={() => onOpen(d.date)}
              className="relative flex w-full items-center gap-3 text-left"
            >
              <div
                className={cx(
                  "z-10 grid size-10 shrink-0 place-items-center rounded-full",
                  isToday && "ring-2 ring-accent ring-offset-2 ring-offset-bg",
                )}
                style={
                  isDone
                    ? { background: fill, color: "var(--on-accent)" }
                    : {
                        background: "var(--card)",
                        color: type === "rest" ? "var(--mute)" : fill,
                        border: "1px solid var(--line)",
                      }
                }
              >
                {isDone ? (
                  <Check size={18} strokeWidth={3} />
                ) : (
                  <meta.Icon size={17} />
                )}
              </div>
              <div
                className={cx(
                  "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl px-3 py-2.5",
                  isToday ? "bg-accent-soft" : "bg-card",
                  type === "rest" && !isToday && "opacity-60",
                )}
              >
                <div className="min-w-0">
                  <div className="text-[11px] text-mute">
                    {WEEKDAY_SHORT[weekdayOf(d.date)]} · {formatShort(d.date)}
                  </div>
                  <div className="truncate text-sm font-semibold">
                    {s?.title ?? d.plan?.title ?? "Nghỉ"}
                  </div>
                </div>
                {info && (
                  <div
                    className={cx(
                      "shrink-0 text-xs tnum",
                      info === "Bắt đầu →"
                        ? "font-bold text-accent"
                        : d.state === "missed" || d.state === "skipped"
                          ? "text-bad"
                          : "text-sub",
                    )}
                  >
                    {info}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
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
