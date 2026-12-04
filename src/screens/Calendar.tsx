import { Check, ChevronLeft, ChevronRight, Pencil, Play } from "lucide-react";
import { useState } from "react";
import { DayEditSheet } from "../components/DayEditSheet";
import { DayLogSheet } from "../components/DayLogSheet";
import { SessionEditSheet } from "../components/SessionEditSheet";
import { Button, Chip, Sheet, cx } from "../components/ui";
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
import {
  cycleWeek,
  hasCycle,
  dayStatus,
  isDeload,
  isOverridden,
  matchActivities,
  planDayFor,
  weekDays,
  weekSummary,
} from "../lib/training";
import { useStore } from "../store";
import type { DayType } from "../types";
import { PlanScreen } from "./PlanScreen";
import { DoneCard, groupBy, TYPE_META } from "./Today";
import { fmtNum } from "../lib/format";
import { runKindLabel } from "../data/runKinds";

const FILL: Record<Exclude<DayType, "rest">, string> = {
  strength: "var(--accent)",
  run: "var(--run)",
  sport: "var(--sport)",
};
const SOFT: Record<Exclude<DayType, "rest">, string> = {
  strength: "var(--accent-soft)",
  run: "var(--run-soft)",
  sport: "var(--sport-soft)",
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

/** Tab Lịch: "Đã tập" (lịch tháng + nhật ký buổi thực tế) · "Kế hoạch" (tuần sắp tới + lịch lặp). */
export function Calendar({
  openWorkout,
}: {
  openWorkout: (id: string) => void;
}) {
  const [view, setView] = useState<"done" | "plan">("done");
  const [open, setOpen] = useState<string>();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-full bg-card p-1 text-sm font-semibold">
        {(
          [
            ["done", "Đã tập"],
            ["plan", "Kế hoạch"],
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
      {view === "done" ? (
        <>
          <Month onOpen={setOpen} />
          <SessionLog openWorkout={openWorkout} />
        </>
      ) : (
        <>
          <WeekTimeline onOpen={setOpen} />
          <PlanScreen />
        </>
      )}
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

function Month({ onOpen }: { onOpen: (date: string) => void }) {
  const plan = useStore((s) => s.plan);
  const sessions = useStore((s) => s.sessions);
  const today = todayKey();
  const [first, setFirst] = useState(() => today.slice(0, 8) + "01");
  const setOpen = onOpen;
  // Chỉ tính "bỏ lỡ" từ ngày bắt đầu ghi buổi đầu tiên (trước đó chưa dùng app)
  const firstUse = sessions.reduce<string | undefined>(
    (a, s) => (!a || s.date < a ? s.date : a),
    undefined,
  );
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
  const thisWeek = weekDays(plan, sessions, mondayOf(today), today);
  const doneWeek = thisWeek.filter(
    (d) => d.state === "done" || d.state === "partial",
  ).length;
  const planWeek = thisWeek.filter(
    (d) => d.plan && d.plan.type !== "rest",
  ).length;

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
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((d) => {
            const st = dayStatus(plan, sessions, d, today);
            const out = d < first || d >= next;
            const s = st.sessions.find(
              (x) => x.status === "done" || x.status === "partial",
            );
            const type: DayType = s?.type ?? st.plan?.type ?? "rest";
            const acts = matchActivities(st.plan, st.sessions);
            const done = !!s;
            const missed =
              st.state === "skipped" ||
              (st.state === "missed" && !!firstUse && d >= firstUse);
            const emoji = acts.length
              ? acts
              : [{ type: "rest" as DayType, title: "Nghỉ", done: false }];
            const esize = emoji.length > 1 ? 10 : 12;
            const tint = done && type !== "rest" ? type : undefined;
            return (
              <button
                key={d}
                onClick={() => setOpen(d)}
                className={cx(
                  "relative flex aspect-square flex-col items-center justify-center gap-[3px] rounded-lg tnum transition active:scale-95",
                  out && "opacity-30",
                  d === today && "ring-[1.5px] ring-accent",
                )}
                style={{
                  background: tint ? SOFT[tint] : undefined,
                  opacity:
                    out ? 0.3 : s?.status === "partial" ? 0.75 : undefined,
                }}
              >
                <span
                  className={cx(
                    "text-[13px] leading-none",
                    tint ? "font-bold" : "font-medium",
                    !tint && (d < today ? "text-mute" : "text-sub"),
                  )}
                  style={tint ? { color: FILL[tint] } : undefined}
                >
                  {Number(d.slice(8))}
                </span>
                <span className="flex h-3 items-center gap-px leading-none">
                  {emoji.map((a, i) => {
                    const Icon = TYPE_META[a.type].Icon;
                    return (
                      <Icon
                        key={i}
                        size={esize}
                        style={
                          a.done
                            ? undefined
                            : {
                                filter: "grayscale(1)",
                                opacity: a.type === "rest" ? 0.3 : 0.45,
                              }
                        }
                      />
                    );
                  })}
                </span>
                {missed && (
                  <span className="absolute top-1 right-1 size-1 rounded-full bg-bad" />
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 space-y-1.5 text-[11px] text-sub">
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
            {(["strength", "run", "sport", "rest"] as const).map((t) => {
              const M = TYPE_META[t];
              return (
                <span key={t} className="flex items-center gap-1">
                  <M.Icon size={12} /> {M.label}
                </span>
              );
            })}
          </div>
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-mute">
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-accent-soft ring-1 ring-accent/40" />
              Đã tập
            </span>
            <span className="flex items-center gap-1">
              <span style={{ filter: "grayscale(1)", opacity: 0.5 }}>🏋️</span>
              Dự định
            </span>
            <span className="flex items-center gap-1">
              <span className="size-1 rounded-full bg-bad" /> Bỏ lỡ
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Tile v={`${doneWeek}/${planWeek}`} k="buổi tuần này" />
        <Tile v={runMin ? `${runMin}'` : "–"} k="chạy tháng này" />
        <Tile v={String(sets)} k="set tạ tháng này" />
      </div>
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
                runKindLabel(s?.run?.kind) ?? "",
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
                  {matchActivities(d.plan, d.sessions)
                    .slice(1)
                    .map((a, i) => {
                      const A = TYPE_META[a.type].Icon;
                      return (
                        <div
                          key={i}
                          className={cx(
                            "flex items-center gap-1 truncate text-xs",
                            a.done ? "font-semibold text-ink" : "text-sub",
                          )}
                        >
                          + <A size={12} /> {a.title}
                          {a.done && " ✓"}
                        </div>
                      );
                    })}
                  {!s && isOverridden(plan, d.date) && (
                    <div className="text-[10px] text-accent">đã đổi riêng</div>
                  )}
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

/** Nhật ký: mọi buổi đã lưu (thực tế), mới nhất trước, gom theo tuần + tổng tuần. */
function SessionLog({ openWorkout }: { openWorkout: (id: string) => void }) {
  const plan = useStore((s) => s.plan);
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const [filter, setFilter] = useState<"all" | "strength" | "run">("all");
  const [weeksShown, setWeeksShown] = useState(6);
  const [edit, setEdit] = useState<string>();
  const today = todayKey();

  const saved = sessions
    .filter((s) => s.status !== "active")
    .filter((s) =>
      filter === "all"
        ? true
        : filter === "strength"
          ? s.type === "strength"
          : s.type === "run" || s.type === "sport",
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || (b.startedAt ?? 0) - (a.startedAt ?? 0),
    );
  const weeks = Object.entries(groupBy(saved, (s) => mondayOf(s.date))).sort(
    (a, b) => b[0].localeCompare(a[0]),
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xl font-extrabold">Nhật ký</div>
        <div className="flex gap-1 text-xs font-semibold">
          {(
            [
              ["all", "Tất cả"],
              ["strength", "Tạ"],
              ["run", "Chạy/bóng"],
            ] as const
          ).map(([v, t]) => (
            <button
              key={v}
              onClick={() => setFilter(v)}
              className={cx(
                "h-8 rounded-full px-3",
                filter === v ? "bg-accent text-on-accent" : "bg-card text-sub",
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {weeks.length === 0 && (
        <div className="rounded-2xl bg-card p-4 text-center text-sm text-sub">
          Chưa có buổi nào được lưu. Tập xong bấm “Lưu buổi tập”, hoặc bấm 1
          ngày ở lịch trên để ghi bù buổi cũ.
        </div>
      )}

      {weeks.slice(0, weeksShown).map(([mon, list]) => {
        const sum = weekSummary(weekDays(plan, list, mon, today), ex);
        const done = list.filter((s) => s.status !== "skipped");
        const bits = [
          `${done.length} buổi`,
          sum.totalSets ? `${sum.totalSets} set` : "",
          sum.tonnage ? `${fmtNum(Math.round(sum.tonnage))} kg` : "",
          sum.runMinutes ? `chạy ${sum.runMinutes}'` : "",
          sum.runKm ? `${fmtNum(sum.runKm)} km` : "",
        ].filter(Boolean);
        return (
          <div key={mon} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2 border-b border-line pb-1">
              <div className="text-sm font-bold">
                {mon === mondayOf(today)
                  ? "Tuần này"
                  : `${formatShort(mon)} – ${formatShort(addDays(mon, 6))}`}
                {hasCycle(plan) && mon >= mondayOf(plan.cycleStart) && (
                  <span className="ml-1.5 text-[11px] font-normal text-mute">
                    tuần {cycleWeek(plan, mon)}/{plan.cycleWeeks}
                    {isDeload(plan, mon) ? " · deload" : ""}
                  </span>
                )}
              </div>
              <div className="text-right text-[11px] text-sub tnum">
                {bits.join(" · ")}
              </div>
            </div>
            {list.map((s) => (
              <div key={s.id} className="flex gap-2">
                <div className="w-10 shrink-0 pt-3 text-center">
                  <div className="text-[11px] font-semibold text-mute">
                    {WEEKDAY_SHORT[weekdayOf(s.date)]}
                  </div>
                  <div className="text-xs font-bold tnum">
                    {formatShort(s.date)}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <DoneCard s={s} onClick={() => setEdit(s.id)} />
                </div>
              </div>
            ))}
          </div>
        );
      })}
      {weeks.length > weeksShown && (
        <Button
          className="w-full"
          onClick={() => setWeeksShown(weeksShown + 6)}
        >
          Xem thêm tuần cũ hơn
        </Button>
      )}
      {edit && (
        <SessionEditSheet
          id={edit}
          onClose={() => setEdit(undefined)}
          openWorkout={openWorkout}
        />
      )}
    </div>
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
  const day = planDayFor(plan, date);
  const [log, setLog] = useState(false);
  const [editDay, setEditDay] = useState(false);
  const [editSession, setEditSession] = useState<string>();
  return (
    <Sheet open onClose={onClose} title={formatDay(date)}>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-card2 px-3 py-2.5 text-sm">
          <div className="min-w-0 text-sub">
            Kế hoạch:{" "}
            <span className="font-semibold text-ink">
              {day?.title || "Nghỉ"}
            </span>{" "}
            {day && (
              <Chip tone={TYPE_META[day.type].tone}>
                {TYPE_META[day.type].label}
              </Chip>
            )}
            {isOverridden(plan, date) && (
              <span className="ml-1 text-[11px] text-accent">đã đổi riêng</span>
            )}
          </div>
          <button
            onClick={() => setEditDay(true)}
            className="flex shrink-0 items-center gap-1 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-sub"
          >
            <Pencil size={12} /> Sửa
          </button>
        </div>
        {sessions.map((s) => (
          <DoneCard
            key={s.id}
            s={s}
            onClick={() =>
              s.status === "active"
                ? (onClose(), openWorkout(s.id))
                : setEditSession(s.id)
            }
          />
        ))}
        {sessions.some((s) => s.status !== "active") && (
          <div className="text-center text-[11px] text-mute">
            Bấm vào buổi để sửa hoặc xoá
          </div>
        )}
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
            day && day.type !== "strength" && day.type !== "rest"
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
      {editDay && (
        <DayEditSheet date={date} onClose={() => setEditDay(false)} />
      )}
      {editSession && (
        <SessionEditSheet
          id={editSession}
          onClose={() => setEditSession(undefined)}
          openWorkout={(id) => (onClose(), openWorkout(id))}
        />
      )}
    </Sheet>
  );
}
