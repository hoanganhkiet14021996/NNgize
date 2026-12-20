import { Check, HardDriveDownload, Pencil, Play, X } from "lucide-react";
import { AppLogo, TYPE_BLOCK, TYPE_ICON, TYPE_INK, TypeBadge, type IconProps } from "../components/icons";
import { useMemo, useState, type ReactElement } from "react";
import { DayEditSheet } from "../components/DayEditSheet";
import { DaySheet } from "./Calendar";
import { DayLogSheet } from "../components/DayLogSheet";
import { SessionEditSheet } from "../components/SessionEditSheet";
import { Card, Sheet, cx } from "../components/ui";
import { fmtNum } from "../lib/format";
import {
  formatDay,
  formatDuration,
  mondayOf,
  todayKey,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  weekdayOf,
} from "../lib/date";
import {
  cycleWeek,
  hasCycle,
  estimateMinutes,
  isDeload,
  dayActivities,
  isOverridden,
  lastPerformance,
  matchActivities,
  planDayFor,
  runTargetFor,
  suggest,
  targetSets,
  weekDays,
  workingSets,
  sessionProgress,
} from "../lib/training";
import { Ring } from "../components/Visual";
import { runKindLabel } from "../data/runKinds";
import { dayChoices } from "../data/templates";
import { useActiveSession, useStore } from "../store";
import type { DayType, PlanDay, Session } from "../types";

export const TYPE_META: Record<
  DayType,
  {
    label: string;
    tone: "accent" | "run" | "sport" | "mute";
    Icon: (p: IconProps) => ReactElement;
  }
> = {
  strength: { label: "Tạ", tone: "accent", Icon: TYPE_ICON.strength },
  run: { label: "Chạy", tone: "run", Icon: TYPE_ICON.run },
  sport: { label: "Đá banh", tone: "run", Icon: TYPE_ICON.sport },
  rest: { label: "Nghỉ", tone: "mute", Icon: TYPE_ICON.rest },
};

const BLOCK = TYPE_BLOCK;
const SOFT: Record<DayType, string> = {
  strength: "var(--lift-2)",
  run: "var(--run-2)",
  sport: "var(--run-2)",
  rest: "var(--card2)",
};
const MONTH_LONG = (key: string) => {
  const [, m, d] = key.split("-").map(Number);
  return `${d} tháng ${m}`;
};

export function Today({
  openWorkout,
  openSettings,
}: {
  openWorkout: (id: string) => void;
  openSettings: () => void;
}) {
  const plan = useStore((s) => s.plan);
  const sessions = useStore((s) => s.sessions);
  const startStrength = useStore((s) => s.startStrength);
  const active = useActiveSession();
  const today = todayKey();
  const day = planDayFor(plan, today);
  const todays = sessions.filter(
    (s) => s.date === today && s.status !== "active",
  );
  const [log, setLog] = useState<PlanDay | undefined | null>(null);
  const [pickOther, setPickOther] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editDay, setEditDay] = useState<string>();
  const [daySheet, setDaySheet] = useState<string>();
  const [editSession, setEditSession] = useState<string>();
  const setDayOverride = useStore((s) => s.setDayOverride);
  const templates = useStore((s) => s.templates);
  const updateSession = useStore((s) => s.updateSession);
  const week = cycleWeek(plan, today);
  const deload = isDeload(plan, today);

  const start = (d?: PlanDay) => openWorkout(startStrength(today, d));

  // Hoạt động trong kế hoạch hôm nay, đánh dấu cái nào đã ghi
  const acts = dayActivities(day);
  const matched = matchActivities(day, todays);
  const mainDone = !!matched[0]?.done;
  const rest = acts
    .map((a, i) => ({ a, done: !!matched[i]?.done }))
    .slice(1)
    .filter((x) => !x.done)
    .map((x) => x.a);

  const logActivity = (a: (typeof acts)[number]) =>
    a.type === "strength"
      ? start({
          weekday: weekdayOf(today),
          type: "strength",
          title: a.title,
          items: [],
        })
      : setLog({
          ...(day && a.title === "Chạy tối" ? day : {}),
          weekday: weekdayOf(today),
          type: a.type,
          title: a.title,
          items: [],
          checklist: undefined,
          run:
            a.type === "run"
              ? (day?.run && a.title === "Chạy tối"
                  ? day.run
                  : { kind: "easy", target: a.target ?? "" })
              : undefined,
        });

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="mb-2 flex items-center gap-2 text-callout font-semibold text-sub">
            <AppLogo size={24} />
            NNgize
          </div>
          <h1 className="text-title1 leading-none font-bold tracking-[-0.028em]">
            {WEEKDAY_LONG[weekdayOf(today)]}
          </h1>
          <div className="mt-1.5 text-body text-sub tnum">
            {MONTH_LONG(today)}
            {hasCycle(plan) && (
              <>
                , tuần {week}/{plan.cycleWeeks}
                {deload && (
                  <span className="ml-2 font-bold text-run">Deload</span>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <WeekStrip onOpen={setDaySheet} />

      {active && (
        <ActiveHero
          s={active}
          today={today}
          onOpen={() => openWorkout(active.id)}
          onMoveToToday={() => updateSession(active.id, { date: today })}
        />
      )}

      {!active &&
        !mainDone &&
        (day && day.type !== "rest" ? (
          <Hero
            date={today}
            day={day}
            overridden={isOverridden(plan, today)}
            onStart={() => start(day)}
            onLog={() => setLog(day)}
            onEdit={() => setEditDay(today)}
          />
        ) : (
          !todays.length && (
            <div className="rounded-2xl bg-card p-5">
              <div className="flex items-start justify-between">
                <TypeBadge type="rest" size={44} />
                <EditBtn onClick={() => setEditDay(today)} />
              </div>
              <div className="mt-3 text-title2 leading-tight font-bold">
                {day?.title && day.title !== "Nghỉ" ? day.title : "Nghỉ ngơi"}
              </div>
              <div className="mt-1 text-body text-sub">
                Hôm nay không có lịch tập. Muốn tập thì bấm Thêm buổi.
              </div>
            </div>
          )
        ))}

      {!active && rest.length > 0 && (
        <section>
          <h2 className="mb-2 px-0.5 text-title3 font-bold">
            {mainDone ? "Còn lại hôm nay" : "Thêm trong ngày"}
          </h2>
          <div className="divide-y divide-line rounded-2xl bg-card px-4">
            {rest.map((a, i) => (
              <div key={i} className="flex items-center gap-3 py-3.5">
                <TypeBadge type={a.type} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-body font-bold">{a.title}</div>
                  {(a.title === "Chạy tối" && day
                    ? runTargetFor(plan, day, today)
                    : a.target) && (
                    <div className="truncate text-callout text-sub">
                      {a.title === "Chạy tối" && day
                        ? runTargetFor(plan, day, today)
                        : a.target}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => logActivity(a)}
                  className="h-11 shrink-0 rounded-full px-5 text-callout font-bold text-white active:scale-95"
                  style={{ background: BLOCK[a.type] }}
                >
                  {a.type === "strength" ? "Bắt đầu" : "Ghi"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {todays.length > 0 && (
        <section>
          <h2 className="mb-2 px-0.5 text-title3 font-bold">
            Đã xong hôm nay
          </h2>
          <div className="divide-y divide-line rounded-2xl bg-card px-4">
            {todays.map((s) => (
              <DoneRow key={s.id} s={s} onClick={() => setEditSession(s.id)} />
            ))}
          </div>
          <p className="mt-2 px-0.5 text-callout text-sub">
            Bấm vào buổi để sửa số liệu.
          </p>
        </section>
      )}

      {!active && (
        <div className="-mt-2 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => setPickOther(!pickOther)}
            className={cx(
              "h-11 rounded-full px-4 text-body font-semibold text-accent active:scale-[0.97]",
              pickOther && "bg-accent-soft",
            )}
          >
            Đổi buổi khác
          </button>
          <button
            onClick={() => setAddOpen(true)}
            className="h-11 rounded-full px-4 text-body font-semibold text-accent active:scale-[0.97]"
          >
            + Thêm buổi
          </button>
          {!mainDone && day?.type !== "rest" && (
            <button
              onClick={() => {
                setPickOther(false);
                setDayOverride(today, {
                  weekday: weekdayOf(today),
                  type: "rest",
                  title: "Nghỉ",
                  items: [],
                });
              }}
              className="flex h-11 items-center gap-1.5 rounded-full px-4 text-body font-semibold text-sub active:scale-[0.97]"
            >
              <TYPE_ICON.rest size={16} />
              Nghỉ
            </button>
          )}
        </div>
      )}

      {pickOther && (
        <div className="rounded-2xl bg-card p-4">
          <div className="mb-3 text-callout text-sub">
            Hôm nay tập buổi nào? Chỉ đổi hôm nay, ngày khác giữ nguyên.
          </div>
          <div className="grid gap-2">
            {dayChoices(plan, templates, today).map(({ day: d, label, key }) => (
                <button
                  key={key}
                  onClick={() => {
                    setPickOther(false);
                    setDayOverride(today, d);
                  }}
                  className="flex items-center gap-3 rounded-2xl bg-card2 px-3.5 py-3 text-left active:scale-[0.98]"
                >
                  <TypeBadge type={d.type} />
                  <span className="min-w-0 flex-1 truncate text-body font-bold">
                    {d.title}
                  </span>
                  <span className="text-foot text-sub">{label}</span>
                </button>
              ))}
          </div>
        </div>
      )}

      <BackupNudge onOpen={openSettings} />

      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Thêm buổi hôm nay"
      >
        <div className="space-y-4">
          <p className="text-callout text-sub">
            Ví dụ sáng đã tập tạ, tối chạy thêm thì chọn Chạy. Buổi mới lưu cùng
            ngày, không ảnh hưởng buổi đã tập.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["strength", "Tập tạ"],
                ["run", "Chạy"],
                ["sport", "Đá banh"],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                onClick={() => {
                  setAddOpen(false);
                  if (t === "strength") start(undefined);
                  else
                    setLog({
                      weekday: weekdayOf(today),
                      type: t,
                      title: label,
                      items: [],
                      run:
                        t === "run" ? { kind: "easy", target: "" } : undefined,
                    });
                }}
                className="flex flex-col items-center gap-2 rounded-2xl py-4 text-body font-bold active:scale-95"
                style={{ background: SOFT[t] }}
              >
                <TypeBadge type={t} size={44} />
                {label}
              </button>
            ))}
          </div>
          {dayChoices(plan, templates, today, "strength").length > 0 && (
            <div>
              <div className="mb-2 text-body font-bold">
                Hoặc chọn buổi tạ từ Kho
              </div>
              <div className="grid gap-2">
                {dayChoices(plan, templates, today, "strength").map(({ day: d, label, key }) => (
                    <button
                      key={key}
                      onClick={() => (setAddOpen(false), start(d))}
                      className="flex items-center gap-3 rounded-2xl bg-card2 px-3.5 py-3 text-left"
                    >
                      <span className="min-w-0 flex-1 truncate text-body font-bold">
                        {d.title}
                      </span>
                      <span className="text-foot text-sub">{label}</span>
                      <Play size={18} className="text-accent" />
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </Sheet>

      {log !== null && (
        <DayLogSheet open onClose={() => setLog(null)} date={today} day={log} />
      )}
      {daySheet && (
        <DaySheet
          date={daySheet}
          onClose={() => setDaySheet(undefined)}
          openWorkout={openWorkout}
        />
      )}
      {editDay && (
        <DayEditSheet date={editDay} onClose={() => setEditDay(undefined)} />
      )}
      {editSession && (
        <SessionEditSheet
          id={editSession}
          onClose={() => setEditSession(undefined)}
          openWorkout={openWorkout}
        />
      )}
    </div>
  );
}

/** Thẻ màu buổi hôm nay: tên to, 3 con số, danh sách bài kèm mức tạ gợi ý, 1 nút. */
function Hero({
  date,
  day,
  overridden,
  onStart,
  onLog,
  onEdit,
}: {
  date: string;
  day: PlanDay;
  overridden: boolean;
  onStart: () => void;
  onLog: () => void;
  onEdit: () => void;
}) {
  const plan = useStore((s) => s.plan);
  const ex = useStore((s) => s.ex);
  const sessions = useStore((s) => s.sessions);
  const strength = day.type === "strength";
  const sets = day.items.reduce((a, it) => a + targetSets(plan, it, date), 0);
  const mins = estimateMinutes(plan, day, date, ex);
  const deload = isDeload(plan, date);
  const { main, sub } = splitTitle(day.title);
  const runTarget = strength ? undefined : runTargetFor(plan, day, date);
  const rows = useMemo(
    () =>
      day.items.map((it) => {
        const e = ex(it.exerciseId);
        const last = lastPerformance(sessions, it.exerciseId, {
          beforeDate: date,
        });
        const sug = e ? suggest(e, it, last, deload) : undefined;
        const n = targetSets(plan, it, date);
        const reps =
          it.repMax === 0
            ? "max"
            : sug && sug.progress !== "new"
              ? String(sug.reps)
              : it.repMin === it.repMax
                ? String(it.repMin)
                : `${it.repMin}–${it.repMax}`;
        return {
          id: it.id,
          name: e?.name ?? it.exerciseId,
          weight: sug?.progress !== "new" ? sug?.weight : undefined,
          up: sug?.progress === "up",
          sets: n,
          reps: e?.mode === "time" ? `${reps}s` : reps,
        };
      }),
    [day.items, ex, sessions, date, deload, plan],
  );

  return (
    <div
      className="rounded-2xl px-5 pt-5 pb-5 text-white"
      style={{ background: BLOCK[day.type] }}
    >
      <div className="flex items-center gap-2 text-body font-semibold opacity-90">
        {(() => {
          const I = TYPE_ICON[day.type];
          return <I size={20} />;
        })()}
        {overridden ? "Hôm nay, đã đổi" : "Buổi hôm nay"}
        <span className="flex-1" />
        <EditBtn onClick={onEdit} onColor />
      </div>
      <div className="mt-2 text-title1 leading-[1.05] font-bold tracking-tight">
        {main}
      </div>
      {sub && <div className="mt-1 text-head opacity-85">{sub}</div>}

      {strength && day.items.length > 0 && (
        <div className="mt-4 flex gap-6">
          {(
            [
              [String(day.items.length), "bài"],
              [String(sets), "set"],
              [mins ? `~${mins}` : "–", "phút"],
            ] as const
          ).map(([v, k]) => (
            <div key={k} className="leading-none">
              <span className="num text-title2">{v}</span>
              <span className="ml-1 text-body font-semibold opacity-80">{k}</span>
            </div>
          ))}
        </div>
      )}

      {runTarget && (
        <div className="mt-3 text-head leading-snug font-semibold opacity-95">{runTarget}</div>
      )}
      {day.checklist && !strength && (
        <ul className="mt-3 space-y-1.5 text-body opacity-90">
          {day.checklist.map((c) => (
            <li key={c} className="flex gap-2">
              <span>•</span>
              {c}
            </li>
          ))}
        </ul>
      )}

      <button
        onClick={strength ? onStart : onLog}
        className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-body font-bold active:scale-[0.98]"
        style={
          strength
            ? { background: "var(--accent)", color: "var(--on-accent)" }
            : { background: "#fff", color: BLOCK[day.type] }
        }
      >
        {strength ? (
          <>
            <Play size={20} fill="currentColor" /> Bắt đầu buổi tập
          </>
        ) : (
          <>
            <Check size={22} strokeWidth={3} /> Ghi kết quả
          </>
        )}
      </button>

      {strength && rows.length > 0 && (
        <div
          className="mt-4 divide-y rounded-2xl px-3.5"
          style={{
            background: "rgb(0 0 0 / 0.16)",
            borderColor: "rgb(255 255 255 / 0.12)",
          }}
        >
          {rows.map((r) => (
            <div
              key={r.id}
              className="flex items-center gap-3 py-2.5"
              style={{ borderColor: "rgb(255 255 255 / 0.12)" }}
            >
              <span className="line-clamp-2 min-w-0 flex-1 text-body leading-snug font-semibold">
                {r.name}
              </span>
              <span className="shrink-0 text-right leading-none whitespace-nowrap">
                {r.weight ? (
                  <>
                    <span className="num text-head">{kgText(r.weight)}</span>
                    <span className="text-callout opacity-80"> kg</span>
                    {r.up && <span className="ml-0.5 text-callout">▲</span>}
                    <span className="ml-2 text-callout opacity-80">
                      {r.sets} × {r.reps}
                    </span>
                  </>
                ) : (
                  <span className="text-callout font-semibold opacity-90">
                    {r.sets} × {r.reps}
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
      {strength && rows.some((r) => r.weight) && (
        <div className="mt-2.5 text-callout opacity-85">
          Mức tạ gợi ý theo lần trước. ▲ là lần này nên tăng.
        </div>
      )}


    </div>
  );
}

const kgText = (v: number) => fmtNum(v, 2);

/** Đang có buổi dở: tên buổi, tiến độ, bài tiếp theo, nút Tiếp tục. */
function ActiveHero({
  s,
  today,
  onOpen,
  onMoveToToday,
}: {
  s: Session;
  today: string;
  onOpen: () => void;
  onMoveToToday: () => void;
}) {
  const ex = useStore((st) => st.ex);
  const { main, sub } = splitTitle(s.title);
  const p = sessionProgress(s, ex);
  const next = s.entries.find((e) => e.sets.some((x) => !x.done));
  const mins = s.startedAt ? Math.round((Date.now() - s.startedAt) / 60000) : 0;
  return (
    <div
      className="rounded-2xl p-5 text-white"
      style={{ background: "var(--lift-b)" }}
    >
      <div className="flex items-center gap-2 text-body font-semibold">
        <span className="size-2.5 animate-pulse rounded-full bg-white" /> Đang
        tập
      </div>
      {s.date !== today && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-white/15 px-3 py-2 text-callout">
          <span>Buổi này đang ghi cho {formatDay(s.date)}.</span>
          <button onClick={onMoveToToday} className="shrink-0 font-bold">
            Tính là hôm nay
          </button>
        </div>
      )}
      <div className="mt-2 text-title1 leading-[1.05] font-bold tracking-tight">
        {main}
      </div>
      {sub && <div className="mt-1 text-head opacity-85">{sub}</div>}
      <div className="mt-4 flex items-center gap-4">
        <Ring
          value={p.pct / 100}
          size={92}
          stroke={9}
          color="var(--accent)"
          track="rgba(255,255,255,.16)"
        >
          <span className="num text-title2 leading-none">
            {p.pct >= 100 ? "✓" : p.pct}
            {p.pct < 100 && <span className="text-callout opacity-80">%</span>}
          </span>
        </Ring>
        <div className="min-w-0 flex-1 space-y-1.5">
          {(
            [
              [p.doneEx, p.totalEx, "bài", p.totalEx - p.doneEx],
              [p.doneSets, p.totalSets, "set", p.totalSets - p.doneSets],
            ] as const
          ).map(([d, t, k, left]) => (
            <div key={k} className="flex items-baseline justify-between gap-2 leading-none">
              <span className="whitespace-nowrap">
                <span className="num text-title2">{d}</span>
                <span className="num text-body opacity-70">/{t}</span>
                <span className="ml-1 text-body font-semibold opacity-85">{k}</span>
              </span>
              <span className="text-callout font-semibold opacity-75">
                {left ? `còn ${left}` : "xong"}
              </span>
            </div>
          ))}
          <div className="text-callout font-semibold opacity-75">
            đã {mins} phút
            {p.totalSets > p.doneSets && `, còn khoảng ${p.minsLeft} phút`}
          </div>
        </div>
      </div>
      {next && (
        <div className="mt-3 text-body">
          <span className="opacity-80">Tiếp theo: </span>
          <span className="font-bold">
            {ex(next.exerciseId)?.name ?? next.exerciseId}
          </span>
        </div>
      )}
      <button
        onClick={onOpen}
        className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-body font-bold active:scale-[0.98]"
        style={{ background: "var(--accent)", color: "var(--on-accent)" }}
      >
        <Play size={20} fill="currentColor" /> Tiếp tục buổi tập
      </button>
    </div>
  );
}

function EditBtn({ onClick, onColor }: { onClick: () => void; onColor?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "flex h-9 items-center gap-1.5 rounded-full px-3.5 text-callout font-semibold",
        onColor ? "bg-white/20 text-white" : "bg-card2 text-sub",
      )}
    >
      <Pencil size={15} /> Sửa
    </button>
  );
}

/** "Push 2 (Vai + Tay)" → tên chính "Push 2", phụ "Vai + Tay". */
function splitTitle(t: string): { main: string; sub?: string } {
  const m = t.match(/^(.*?)\s*\((.+)\)\s*$/);
  return m ? { main: m[1], sub: m[2] } : { main: t };
}

/** Tóm tắt 1 buổi đã lưu: "48 phút, 18 set" / "Easy, 5.2 km, 32 phút" */
function sessionSummary(s: Session): string {
  const sets = s.entries.reduce((a, e) => a + workingSets(e.sets).length, 0);
  const parts: string[] = [];
  const kind = s.run?.kind ? runKindLabel(s.run.kind) : undefined;
  if (kind) parts.push(kind);
  if (s.run?.km) parts.push(`${fmtNum(s.run.km)} km`);
  if (s.run?.minutes) parts.push(`${fmtNum(s.run.minutes, 0)} phút`);
  if (s.run?.hr) parts.push(`tim ${s.run.hr}`);
  if (s.startedAt && s.endedAt && s.type === "strength")
    parts.push(formatDuration(s.endedAt - s.startedAt));
  if (sets) parts.push(`${sets} set`);
  if (s.status === "partial") parts.push("rút ngắn");
  if (s.status === "skipped") parts.push("đã bỏ");
  return parts.join(", ");
}

function DoneRow({ s, onClick }: { s: Session; onClick: () => void }) {
  const skipped = s.status === "skipped";
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 py-3.5 text-left"
    >
      <TypeBadge type={s.type} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-body font-semibold">
          {s.type === "run" && s.run?.kind
            ? `Chạy ${runKindLabel(s.run.kind) ?? ""}`
            : s.title}
        </div>
        <div className="truncate text-callout text-sub">{sessionSummary(s)}</div>
      </div>
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full text-white"
        style={{
          background: skipped ? "var(--line)" : BLOCK[s.type],
        }}
      >
        <Check size={20} strokeWidth={3} />
      </span>
    </button>
  );
}

export function DoneCard({ s, onClick }: { s: Session; onClick?: () => void }) {
  const ex = useStore((st) => st.ex);
  return (
    <Card onClick={onClick}>
      <div className="flex items-center gap-3">
        <TypeBadge type={s.type} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-body font-bold">{s.title}</div>
          <div className="text-callout text-sub">{sessionSummary(s)}</div>
        </div>
      </div>
      {s.entries.length > 0 && (
        <div className="mt-2 text-callout text-sub">
          {s.entries
            .slice(0, 6)
            .map((e) => {
              const ws = workingSets(e.sets);
              const top = Math.max(...ws.map((x) => x.weight ?? 0));
              return `${ex(e.exerciseId)?.name ?? e.exerciseId}${top ? ` ${fmtNum(top, 2)} kg` : ""}`;
            })
            .join(", ")}
          {s.entries.length > 6 && "…"}
        </div>
      )}
      {s.note && <div className="mt-1 text-callout text-sub italic">{s.note}</div>}
    </Card>
  );
}

/** Nhắc sao lưu: dữ liệu chỉ nằm trên máy này. Dòng nhỏ ở cuối trang, có ✕ ẩn 7 ngày. */
function BackupNudge({ onOpen }: { onOpen: () => void }) {
  const count = useStore(
    (s) => s.sessions.filter((x) => x.status !== "active").length,
  );
  const last = useStore((s) => s.settings.lastBackupAt);
  const off = useStore((s) => s.settings.backupNudgeOffAt);
  const setSettings = useStore((s) => s.setSettings);
  const days = last ? Math.floor((Date.now() - last) / 86_400_000) : Infinity;
  const snoozed = off && Date.now() - off < 7 * 86_400_000;
  if (count < 3 || days < 7 || snoozed) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card py-2 pr-1 pl-4">
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left">
        <span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-bad-soft text-bad">
          <HardDriveDownload size={17} />
        </span>
        <span className="min-w-0">
          <span className="block text-body font-semibold">
            {last ? `Đã ${days} ngày chưa sao lưu` : "Chưa sao lưu lần nào"}
          </span>
          <span className="block text-foot text-sub">Dữ liệu chỉ nằm trên máy này. Bấm để sao lưu.</span>
        </span>
      </button>
      <button
        onClick={() => setSettings({ backupNudgeOffAt: Date.now() })}
        className="grid size-11 shrink-0 place-items-center text-mute"
        aria-label="Ẩn nhắc sao lưu 7 ngày"
      >
        <X size={18} />
      </button>
    </div>
  );
}

/** Dải 7 ngày tuần này: icon loại buổi (màu khi đã tập, mờ khi chưa/lỡ), nền màu khi đã tập, hôm nay = vòng vàng. */
function WeekStrip({ onOpen }: { onOpen: (date: string) => void }) {
  const plan = useStore((s) => s.plan);
  const sessions = useStore((s) => s.sessions);
  const today = todayKey();
  const days = useMemo(
    () => weekDays(plan, sessions, mondayOf(today), today),
    [plan, sessions, today],
  );
  const segs = days.flatMap((d) => matchActivities(d.plan, d.sessions));
  const done = segs.filter((a) => a.done).length;
  const left = segs.length - done;
  return (
    <div className="rounded-2xl bg-card px-3 pt-3.5 pb-3">
      <div className="mb-3 flex items-baseline justify-between px-1">
        <span className="text-head font-semibold">Tuần này</span>
        <span className="text-body text-sub tnum">
          {left > 0 ? (
            <>
              Còn <span className="font-semibold text-ink">{left}</span>/{segs.length} buổi
            </>
          ) : segs.length ? (
            <span className="font-semibold text-accent">Xong cả tuần</span>
          ) : null}
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const acts = matchActivities(d.plan, d.sessions);
          const first = acts[0];
          const isDone = d.state === "done" || d.state === "partial";
          const isToday = d.date === today;
          const I = first ? TYPE_ICON[first.type] : undefined;
          return (
            <button
              key={d.date}
              onClick={() => onOpen(d.date)}
              className="flex flex-col items-center gap-1 active:scale-95"
            >
              <span
                className={cx(
                  "text-foot",
                  isToday ? "font-bold text-accent" : "font-medium text-sub",
                )}
              >
                {WEEKDAY_SHORT[weekdayOf(d.date)]}
              </span>
              <span
                className={cx(
                  "grid h-12 w-full place-items-center rounded-xl",
                  isToday && "ring-2 ring-accent ring-inset",
                )}
                style={{
                  background: isDone ? SOFT[first?.type ?? "strength"] : "var(--card2)",
                  color: isDone && first ? TYPE_INK[first.type] : "var(--mute)",
                }}
              >
                {I ? (
                  <I size={22} strokeWidth={isDone ? 2.2 : 1.8} style={isDone || isToday ? undefined : { opacity: 0.55 }} />
                ) : (
                  <span className="text-body">–</span>
                )}
              </span>
              <span className={cx("num text-callout", !isDone && !isToday && "text-sub")}>
                {fromKeyDay(d.date)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const fromKeyDay = (key: string) => Number(key.slice(8));

export function groupBy<T>(
  arr: T[],
  key: (t: T) => string,
): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const a of arr) (out[key(a)] ??= []).push(a);
  return out;
}
