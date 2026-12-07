import { Check, ChevronLeft, ChevronRight, Pencil, Play } from "lucide-react";
import { useState } from "react";
import { DayEditSheet } from "../components/DayEditSheet";
import { DayLogSheet } from "../components/DayLogSheet";
import { QuickStrengthSheet } from "../components/QuickLog";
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
  periodSummary,
  planDayFor,
  weekDays,
} from "../lib/training";
import { useStore } from "../store";
import type { DayType, Session } from "../types";
import { PlanScreen } from "./PlanScreen";
import { TYPE_EMOJI } from "../components/icons";
import { DoneCard, groupBy, TYPE_META } from "./Today";
import { fmtNum } from "../lib/format";
import { runKindLabel } from "../data/runKinds";

const FILL: Record<Exclude<DayType, "rest">, string> = {
  strength: "var(--accent)",
  run: "var(--run)",
  sport: "var(--run)", // đá banh chung gam xanh dương với chạy
};
// Nền ô đã tập (màu đặc nhạt, không dùng *-soft trong suốt: ra màu xám)
const SOFT: Record<Exclude<DayType, "rest">, string> = {
  strength: "var(--lift-2)",
  run: "var(--run-2)",
  sport: "var(--run-2)",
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
      <div className="grid grid-cols-2 rounded-full bg-line p-1 text-[14px] font-bold">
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
              "h-10 rounded-full",
              view === v ? "bg-card text-accent shadow-sm" : "text-sub",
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
  // Tổng kết dưới lịch: tuần này hoặc tháng đang xem
  const [span, setSpan] = useState<"week" | "month">("week");
  const mon = mondayOf(today);
  const sum =
    span === "week"
      ? periodSummary(plan, sessions, mon, addDays(mon, 6), today)
      : periodSummary(plan, sessions, first, addDays(next, -1), today);
  const segs = sum.acts;
  const doneN = segs.filter((a) => a.done).length;

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-card p-4">
        <div className="mb-3 flex items-center justify-between px-1.5">
          <div>
            <div className="text-2xl font-extrabold tracking-tight">
              {MONTHS[f.getMonth()]}
              {f.getFullYear() !== fromKey(today).getFullYear() &&
                ` ${f.getFullYear()}`}
            </div>
            {hasCycle(plan) && (
              <div className="text-sm text-mute">
                Tuần {cycleWeek(plan, today)}/{plan.cycleWeeks} chu kỳ
                {isDeload(plan, today) ? ", deload" : ""}
              </div>
            )}
          </div>
          <div className="flex gap-1">
            <button
              onClick={() => setFirst(prev)}
              className="grid size-10 place-items-center rounded-full text-sub active:bg-card2"
              aria-label="Tháng trước"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              onClick={() => setFirst(next)}
              className="grid size-10 place-items-center rounded-full text-sub active:bg-card2"
              aria-label="Tháng sau"
            >
              <ChevronRight size={22} />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[13px] font-semibold text-mute">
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
                  "relative flex aspect-square flex-col items-center justify-center gap-[3px] rounded-[14px] tnum transition active:scale-95",
                  out && "opacity-30",
                  d === today && "ring-2 ring-accent ring-inset",
                )}
                style={{
                  background: tint ? SOFT[tint] : undefined,
                  opacity:
                    out ? 0.3 : s?.status === "partial" ? 0.75 : undefined,
                }}
              >
                <span
                  className={cx(
                    "text-[14px] leading-none",
                    tint ? "font-extrabold" : "font-semibold",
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
      </div>

      <div>
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex rounded-full bg-line p-1 text-[14px] font-bold">
            {(
              [
                ["week", "Tuần này"],
                ["month", MONTHS[f.getMonth()]],
              ] as const
            ).map(([v, t]) => (
              <button
                key={v}
                onClick={() => setSpan(v)}
                className={cx(
                  "h-9 rounded-full px-4 whitespace-nowrap",
                  span === v ? "bg-card text-accent shadow-sm" : "text-sub",
                )}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="num text-2xl whitespace-nowrap">
            {doneN}
            <span className="text-lg text-mute">/{segs.length} buổi</span>
          </div>
        </div>
        {segs.length > 0 &&
          (span === "week" ? (
            <div className="mx-1 mt-3 flex gap-1.5">
              {segs.map((a, i) => (
                <i
                  key={i}
                  className="h-2.5 flex-1 rounded-full"
                  style={{
                    background: !a.done
                      ? "var(--line)"
                      : a.type === "strength"
                        ? "var(--accent)"
                        : "var(--run)",
                  }}
                />
              ))}
            </div>
          ) : (
            // Tháng nhiều buổi → 1 thanh liền: phần tạ, phần chạy, còn lại xám
            <div className="mx-1 mt-3 flex h-2.5 overflow-hidden rounded-full bg-line">
              {(["strength", "run"] as const).map((t) => (
                <i
                  key={t}
                  style={{
                    width: `${(segs.filter((a) => a.done && (t === "strength" ? a.type === "strength" : a.type !== "strength")).length / segs.length) * 100}%`,
                    background: t === "strength" ? "var(--accent)" : "var(--run)",
                  }}
                />
              ))}
            </div>
          ))}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <Block
            emoji={TYPE_EMOJI.strength}
            bg="var(--lift-b)"
            v={String(sum.strengthDays)}
            k="buổi tạ"
          />
          <Block
            emoji={TYPE_EMOJI.run}
            bg="var(--run-b)"
            v={sum.runKm ? fmtNum(sum.runKm) : String(sum.runMinutes)}
            unit={sum.runKm || !sum.runMinutes ? "km" : "phút"}
            k="chạy"
          />
        </div>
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
  const sessions = useStore((s) => s.sessions);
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
        <div className="text-[22px] font-extrabold tracking-tight">Nhật ký</div>
        <div className="flex gap-1.5 text-[14px] font-bold">
          {(
            [
              ["all", "Tất cả"],
              ["strength", "Tạ"],
              ["run", "Chạy"],
            ] as const
          ).map(([v, t]) => (
            <button
              key={v}
              onClick={() => setFilter(v)}
              className={cx(
                "h-10 rounded-full px-3.5",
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
        const done = list.filter((s) => s.status !== "skipped");
        return (
          <div key={mon} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2 px-1">
              <div className="text-lg font-extrabold">
                {mon === mondayOf(today)
                  ? "Tuần này"
                  : `${formatShort(mon)} – ${formatShort(addDays(mon, 6))}`}
              </div>
              <div className="text-base font-semibold text-sub">
                {done.length} buổi
              </div>
            </div>
            <div className="divide-y divide-line rounded-3xl bg-card px-4">
              {list.map((s) => (
                <LogRow key={s.id} s={s} onClick={() => setEdit(s.id)} />
              ))}
            </div>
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

/** Tên ngắn của buổi: "Push (Ngực + Vai)", "Chạy Zone 2", "Đá banh". */
function sessionName(s: Session): string {
  if (s.type === "run") {
    const k = runKindLabel(s.run?.kind);
    return k ? `Chạy ${k}` : s.title;
  }
  return s.title;
}

/** 1 dòng nhật ký: ngày · vạch màu (tạ = cổ vịt, chạy/đá banh = xanh dương) · emoji · tên buổi. */
function LogRow({ s, onClick }: { s: Session; onClick: () => void }) {
  const Icon = TYPE_META[s.type].Icon;
  const run = s.type === "run" || s.type === "sport";
  const skipped = s.status === "skipped";
  return (
    <button
      onClick={onClick}
      className="grid w-full grid-cols-[40px_5px_28px_1fr_auto] items-center gap-3 py-3.5 text-left active:opacity-70"
    >
      <div className="text-center leading-tight">
        <div className="text-[13px] font-semibold text-mute">
          {WEEKDAY_SHORT[weekdayOf(s.date)]}
        </div>
        <div className="num text-[18px]">{Number(s.date.slice(8))}</div>
      </div>
      <i
        className="h-9 rounded-full"
        style={{
          background: skipped
            ? "var(--line)"
            : run
              ? "var(--run)"
              : "var(--accent)",
        }}
      />
      <Icon size={26} className="text-center" />
      <div
        className={cx(
          "line-clamp-2 text-[15px] leading-snug font-bold",
          skipped && "text-mute line-through",
        )}
      >
        {sessionName(s)}
      </div>
      {s.status === "partial" ? (
        <span className="text-sm font-semibold text-sub">rút ngắn</span>
      ) : skipped ? (
        <span className="text-sm font-semibold text-bad">bỏ</span>
      ) : (
        <span />
      )}
    </button>
  );
}

/** Khối màu đặc "Tuần này": emoji + số to + nhãn, chữ trắng, canh giữa. */
function Block({
  k,
  v,
  unit,
  emoji,
  bg,
}: {
  k: string;
  v: string;
  unit?: string;
  emoji: string;
  bg: string;
}) {
  return (
    <div
      className="flex flex-col items-center rounded-2xl px-2 py-2.5 text-center text-white"
      style={{ background: bg }}
    >
      <div className="flex items-center gap-1.5 leading-none">
        <span className="text-xl">{emoji}</span>
        <span className="num text-[24px]">{v}</span>
        {unit && (
          <span className="text-base font-bold opacity-85">{unit}</span>
        )}
      </div>
      <div className="mt-1 text-[14px] font-semibold opacity-90">{k}</div>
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
  const day = planDayFor(plan, date);
  const [log, setLog] = useState(false);
  const [quick, setQuick] = useState(false);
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
            onClick={() => setQuick(true)}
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
      {quick && (
        <QuickStrengthSheet
          date={date}
          onClose={() => setQuick(false)}
          openWorkout={(id) => (onClose(), openWorkout(id))}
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
