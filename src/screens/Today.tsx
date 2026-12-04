import {
  Check,
  ChevronDown,
  Moon,
  Pencil,
  Play,
  Settings2,
} from "lucide-react";
import { emojiIcon, TYPE_EMOJI, type IconProps } from "../components/icons";
import { useMemo, useState, type ReactElement } from "react";
import { DayEditSheet } from "../components/DayEditSheet";
import { DayLogSheet } from "../components/DayLogSheet";
import { SessionEditSheet } from "../components/SessionEditSheet";
import { BodyMap } from "../components/Visual";
import { Button, Card, Chip, Sheet, cx } from "../components/ui";
import {
  addDays,
  formatDay,
  formatDuration,
  formatPace,
  formatShort,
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
  matchActivities,
  muscleLoad,
  planDayFor,
  runTargetFor,
  targetSets,
  workingSets,
} from "../lib/training";
import { runKindLabel } from "../data/runKinds";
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
  strength: { label: "Tạ", tone: "accent", Icon: emojiIcon(TYPE_EMOJI.strength, "Tạ") },
  run: { label: "Chạy", tone: "run", Icon: emojiIcon(TYPE_EMOJI.run, "Chạy") },
  sport: { label: "Đá banh", tone: "sport", Icon: emojiIcon(TYPE_EMOJI.sport, "Đá banh") },
  rest: { label: "Nghỉ", tone: "mute", Icon: emojiIcon(TYPE_EMOJI.rest, "Nghỉ") },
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
  const [editSession, setEditSession] = useState<string>();
  const setDayOverride = useStore((s) => s.setDayOverride);
  const updateSession = useStore((s) => s.updateSession);
  const week = cycleWeek(plan, today);
  const deload = isDeload(plan, today);

  const start = (d?: PlanDay) => openWorkout(startStrength(today, d));

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div className="text-sm text-sub">{formatDay(today)}</div>
        <div className="flex items-center gap-2">
          {hasCycle(plan) && (
            <Chip tone={deload ? "run" : "mute"}>
              Tuần {week}/{plan.cycleWeeks}
              {deload ? " · Deload" : ""}
            </Chip>
          )}
          <button
            onClick={openSettings}
            className="grid size-9 place-items-center rounded-full bg-card text-sub"
            aria-label="Cài đặt"
          >
            <Settings2 size={17} />
          </button>
        </div>
      </header>

      <BackupNudge onOpen={openSettings} />

      {active && (
        <ActiveHero
          s={active}
          today={today}
          onOpen={() => openWorkout(active.id)}
          onMoveToToday={() => updateSession(active.id, { date: today })}
        />
      )}
      {todays.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold tracking-wider text-accent uppercase">
            Hôm nay đã tập 🎉
          </div>
          {todays.map((s) => (
            <DoneCard key={s.id} s={s} onClick={() => setEditSession(s.id)} />
          ))}
          <div className="text-center text-[11px] text-mute">
            Bấm vào buổi để sửa tên, số liệu, bài/set
          </div>
        </div>
      )}
      {!active &&
        !todays.length &&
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
          <div className="hero rounded-3xl p-5">
            <div className="flex items-start justify-between">
              <Moon className="text-accent" />
              <EditBtn onClick={() => setEditDay(today)} />
            </div>
            <div className="mt-2 text-3xl font-extrabold">
              {day?.title && day.title !== "Nghỉ" ? day.title : "Nghỉ ngơi"}
            </div>
            <div className="text-sub">
              Hôm nay không có lịch tập. Muốn tập thì bấm bên dưới.
            </div>
          </div>
        ))}

      {!active &&
        day?.type === "strength" &&
        day.run &&
        !todays.some((s) => s.type === "run") && (
          <Card className="flex items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-run-soft text-run">
              <TYPE_META.run.Icon size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold tracking-wider text-run uppercase">
                Tối nay · chạy
              </div>
              <div className="truncate text-sm text-sub">
                {runTargetFor(plan, day, today)}
              </div>
            </div>
            <Button
              variant="run"
              className="min-h-10 shrink-0 px-3 text-sm"
              onClick={() =>
                setLog({
                  ...day,
                  type: "run",
                  title: "Chạy tối",
                  items: [],
                  checklist: undefined,
                })
              }
            >
              Ghi
            </Button>
          </Card>
        )}

      {!active &&
        day &&
        (() => {
          const acts = dayActivities(day);
          const matched = matchActivities(day, todays);
          return acts.map((a, i) =>
            !a.extraId || matched[i]?.done ? null : (
              <Card key={a.extraId} className="flex items-center gap-3">
                <div
                  className={cx(
                    "grid size-11 shrink-0 place-items-center rounded-2xl",
                    a.type === "run"
                      ? "bg-run-soft"
                      : a.type === "sport"
                        ? "bg-sport-soft"
                        : "bg-accent-soft",
                  )}
                >
                  {(() => {
                    const A = TYPE_META[a.type].Icon;
                    return <A size={22} />;
                  })()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold tracking-wider text-sub uppercase">
                    Thêm hôm nay
                  </div>
                  <div className="truncate font-semibold">{a.title}</div>
                  {a.target && (
                    <div className="truncate text-sm text-sub">{a.target}</div>
                  )}
                </div>
                <Button
                  variant={a.type === "run" ? "run" : "primary"}
                  className={cx(
                    "min-h-10 shrink-0 px-3 text-sm",
                    a.type === "sport" && "!bg-sport",
                  )}
                  onClick={() =>
                    a.type === "strength"
                      ? start({
                          weekday: day.weekday,
                          type: "strength",
                          title: a.title,
                          items: [],
                        })
                      : setLog({
                          weekday: day.weekday,
                          type: a.type,
                          title: a.title,
                          items: [],
                          run:
                            a.type === "run"
                              ? { kind: "easy", target: a.target ?? "" }
                              : undefined,
                        })
                  }
                >
                  {a.type === "strength" ? "Bắt đầu" : "Ghi"}
                </Button>
              </Card>
            ),
          );
        })()}

      {!active && (
        <div className="flex justify-center gap-2 text-sm">
          <button
            onClick={() => setAddOpen(true)}
            className="flex items-center gap-1 rounded-full bg-card px-4 py-2 font-semibold text-ink active:scale-95"
          >
            + Thêm buổi
          </button>
          <button
            onClick={() => setPickOther(!pickOther)}
            className="rounded-full px-3 py-2 text-sub active:bg-card"
          >
            ⇄ Đổi buổi hôm nay
          </button>
        </div>
      )}

      {pickOther && (
        <Card>
          <div className="mb-2 text-sm text-sub">
            Đổi buổi hôm nay thành buổi của ngày (Lịch tuần cũng đổi theo):
          </div>
          <div className="grid gap-1.5">
            {plan.days
              .filter((d) => d.type !== "rest")
              .map((d) => (
                <button
                  key={d.weekday}
                  onClick={() => {
                    setPickOther(false);
                    setDayOverride(today, { ...d, items: [...d.items] });
                  }}
                  className="flex items-center justify-between rounded-xl bg-card2 px-3 py-2.5 text-left text-sm"
                >
                  <span>
                    <span className="text-mute">
                      {WEEKDAY_LONG[d.weekday]} ·{" "}
                    </span>
                    {d.title}
                  </span>
                  <Chip tone={TYPE_META[d.type].tone}>
                    {TYPE_META[d.type].label}
                  </Chip>
                </button>
              ))}
          </div>
        </Card>
      )}

      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Thêm buổi hôm nay"
      >
        <div className="space-y-3">
          <p className="text-sm text-sub">
            Vd. sáng đã tập tạ, tối chạy thêm → chọn Chạy. Buổi mới được lưu
            cùng ngày, không ảnh hưởng buổi đã tập.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["strength", "Tập tạ"],
                ["run", "Chạy"],
                ["sport", "Đá banh"],
              ] as const
            ).map(([t, label]) => {
              const M = TYPE_META[t];
              return (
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
                  className="flex flex-col items-center gap-1.5 rounded-2xl bg-card2 py-4 text-sm font-semibold active:scale-95"
                >
                  <M.Icon size={28} />
                  {label}
                </button>
              );
            })}
          </div>
          {plan.days.some((d) => d.type === "strength") && (
            <div>
              <div className="mb-1.5 text-xs text-mute">
                Hoặc tập tạ theo buổi trong kế hoạch:
              </div>
              <div className="grid gap-1.5">
                {plan.days
                  .filter((d) => d.type === "strength")
                  .map((d) => (
                    <button
                      key={d.weekday}
                      onClick={() => (setAddOpen(false), start(d))}
                      className="flex items-center justify-between rounded-xl bg-card2 px-3 py-2.5 text-left text-sm"
                    >
                      <span>
                        <span className="text-mute">
                          {WEEKDAY_LONG[d.weekday]} ·{" "}
                        </span>
                        {d.title}
                      </span>
                      <Play size={15} className="text-accent" />
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </Sheet>

      <Upcoming onEdit={setEditDay} />
      {log !== null && (
        <DayLogSheet open onClose={() => setLog(null)} date={today} day={log} />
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

/** Thẻ lớn buổi hôm nay: tên to, hình cơ (tạ) hoặc mục tiêu chạy, 3 con số, 1 nút. */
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
  const [showList, setShowList] = useState(false);
  const meta = TYPE_META[day.type];
  const tint =
    day.type === "run"
      ? "var(--run)"
      : day.type === "sport"
        ? "var(--sport)"
        : "var(--accent)";
  const tintText =
    day.type === "run"
      ? "text-run"
      : day.type === "sport"
        ? "text-sport"
        : "text-accent";
  const sets = day.items.reduce((a, it) => a + targetSets(plan, it, date), 0);
  const mins = estimateMinutes(plan, day, date, ex);
  const load = muscleLoad(
    day.items.map((it) => ({
      exerciseId: it.exerciseId,
      sets: targetSets(plan, it, date),
    })),
    ex,
  );
  const { main, sub } = splitTitle(day.title);
  const stats: [string, string][] =
    day.type === "strength"
      ? [
          [String(day.items.length), "bài"],
          [String(sets), "set"],
          [mins ? `~${mins}'` : "–", "phút"],
        ]
      : [];
  // Ngày tạ có chạy tối: chạy hiện ở thẻ riêng bên dưới, không lẫn vào thẻ tạ
  const runTarget =
    day.type === "strength" ? undefined : runTargetFor(plan, day, date);

  return (
    <div
      className="hero rounded-3xl p-5"
      style={{ ["--hero" as string]: tint }}
    >
      <div
        className={cx(
          "flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase",
          tintText,
        )}
      >
        <meta.Icon size={14} /> Buổi hôm nay
        {overridden && (
          <span className="rounded-full bg-card2 px-2 py-0.5 text-[10px] text-sub normal-case">
            đã đổi riêng
          </span>
        )}
        <span className="flex-1" />
        <EditBtn onClick={onEdit} />
      </div>
      <div className="mt-1.5 text-4xl leading-[1.05] font-extrabold tracking-tight">
        {main}
      </div>
      {sub && <div className="mt-1 text-lg text-sub">{sub}</div>}

      {day.type === "strength" && day.items.length > 0 && (
        <button
          onClick={() => setShowList(!showList)}
          className="mt-3 grid w-full place-items-center"
          aria-label="Xem danh sách bài"
        >
          <BodyMap load={load} width={230} />
        </button>
      )}

      {runTarget && (
        <div className="mt-4 rounded-2xl bg-run-soft px-4 py-3 text-lg font-semibold text-run">
          {runTarget}
        </div>
      )}

      {stats.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {stats.map(([v, k]) => (
            <div key={k} className="rounded-2xl bg-card2/70 py-2">
              <div className="text-xl font-extrabold tnum">{v}</div>
              <div className="text-[11px] text-mute">{k}</div>
            </div>
          ))}
        </div>
      )}

      {day.type === "strength" && day.items.length > 0 && (
        <button
          onClick={() => setShowList(!showList)}
          className="mt-3 flex w-full items-center justify-center gap-1 text-sm text-sub"
        >
          {showList ? "Ẩn danh sách bài" : "Xem danh sách bài"}{" "}
          <ChevronDown
            size={15}
            className={cx("transition", showList && "rotate-180")}
          />
        </button>
      )}
      {showList && (
        <div className="mt-2 space-y-1.5">
          {day.items.map((it) => (
            <div
              key={it.id}
              className="flex justify-between gap-3 rounded-xl bg-card2/70 px-3 py-2 text-sm"
            >
              <span className="truncate">
                {ex(it.exerciseId)?.name ?? it.exerciseId}
              </span>
              <span className="shrink-0 text-sub tnum">
                {targetSets(plan, it, date)} ×{" "}
                {it.repMax === 0
                  ? "max"
                  : it.repMin === it.repMax
                    ? it.repMin
                    : `${it.repMin}–${it.repMax}`}
              </span>
            </div>
          ))}
        </div>
      )}

      {day.checklist && day.type !== "strength" && (
        <ul className="mt-4 space-y-1.5 text-sm text-sub">
          {day.checklist.map((c) => (
            <li key={c} className="flex gap-2">
              <span className={tintText}>•</span>
              {c}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5">
        {day.type === "strength" ? (
          <Button
            variant="primary"
            className="h-14 w-full rounded-2xl text-base font-bold"
            onClick={onStart}
          >
            <Play size={20} /> Bắt đầu buổi tập
          </Button>
        ) : (
          <Button
            variant={day.type === "run" ? "run" : "primary"}
            className={cx(
              "h-14 w-full rounded-2xl text-base font-bold",
              day.type === "sport" && "!bg-sport",
            )}
            onClick={onLog}
          >
            <Check size={20} /> Ghi kết quả
          </Button>
        )}
      </div>
    </div>
  );
}

/** Đang có buổi dở: tên buổi, hình cơ của buổi, tiến độ, nút Tiếp tục. */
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
  const load = useMemo(
    () =>
      muscleLoad(
        s.entries.map((e) => ({
          exerciseId: e.exerciseId,
          sets: e.sets.length,
        })),
        ex,
      ),
    [s.entries, ex],
  );
  const { main, sub } = splitTitle(s.title);
  const doneSets = s.entries.reduce(
    (a, e) => a + e.sets.filter((x) => x.done).length,
    0,
  );
  const totalSets = s.entries.reduce((a, e) => a + e.sets.length, 0);
  const doneEx = s.entries.filter(
    (e) => e.sets.length && e.sets.every((x) => x.done),
  ).length;
  const next = s.entries.find((e) => e.sets.some((x) => !x.done));
  const mins = s.startedAt ? Math.round((Date.now() - s.startedAt) / 60000) : 0;
  return (
    <div className="hero rounded-3xl p-5">
      <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-accent uppercase">
        <span className="size-2 animate-pulse rounded-full bg-accent" /> Đang
        tập
      </div>
      {s.date !== today && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-sport-soft px-3 py-2 text-sm text-sport">
          <span>Buổi này đang ghi cho {formatDay(s.date)}.</span>
          <button onClick={onMoveToToday} className="shrink-0 font-semibold">
            Tính là hôm nay
          </button>
        </div>
      )}
      <div className="mt-1.5 text-4xl leading-[1.05] font-extrabold tracking-tight">
        {main}
      </div>
      {sub && <div className="mt-1 text-lg text-sub">{sub}</div>}
      {s.entries.length > 0 && (
        <button
          onClick={onOpen}
          className="mt-3 grid w-full place-items-center"
          aria-label="Tiếp tục"
        >
          <BodyMap load={load} width={230} />
        </button>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {(
          [
            [`${doneEx}/${s.entries.length}`, "bài xong"],
            [`${doneSets}/${totalSets}`, "set"],
            [`${mins}'`, "đã tập"],
          ] as const
        ).map(([v, k]) => (
          <div key={k} className="rounded-2xl bg-card2/70 py-2">
            <div className="text-xl font-extrabold tnum">{v}</div>
            <div className="text-[11px] text-mute">{k}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-card2">
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }}
        />
      </div>
      {next && (
        <div className="mt-2 text-center text-sm text-sub">
          Tiếp theo:{" "}
          <span className="font-semibold text-ink">
            {ex(next.exerciseId)?.name ?? next.exerciseId}
          </span>
        </div>
      )}
      <Button
        variant="primary"
        className="mt-4 h-14 w-full rounded-2xl text-base font-bold"
        onClick={onOpen}
      >
        <Play size={20} /> Tiếp tục buổi tập
      </Button>
    </div>
  );
}

function EditBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 rounded-full bg-card2/80 px-2.5 py-1 text-[11px] font-semibold text-sub normal-case tracking-normal"
    >
      <Pencil size={12} /> Sửa
    </button>
  );
}

/** "Push 2 (Vai + Tay)" → tên chính "Push 2", phụ "Vai + Tay". */
function splitTitle(t: string): { main: string; sub?: string } {
  const m = t.match(/^(.*?)\s*\((.+)\)\s*$/);
  return m ? { main: m[1], sub: m[2] } : { main: t };
}

export function DoneCard({ s, onClick }: { s: Session; onClick?: () => void }) {
  const ex = useStore((st) => st.ex);
  const meta = TYPE_META[s.type];
  const sets = s.entries.reduce((a, e) => a + workingSets(e.sets).length, 0);
  const status =
    s.status === "done"
      ? "Hoàn thành"
      : s.status === "partial"
        ? "Rút ngắn"
        : s.status === "skipped"
          ? "Đã bỏ"
          : "Đang tập";
  return (
    <Card onClick={onClick}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <meta.Icon size={16} className="shrink-0 text-mute" />
          <span className="truncate font-semibold">{s.title}</span>
        </div>
        <Chip tone={s.status === "skipped" ? "bad" : "accent"}>{status}</Chip>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-sub tnum">
        {s.startedAt && s.endedAt && s.type === "strength" && (
          <span>{formatDuration(s.endedAt - s.startedAt)}</span>
        )}
        {sets > 0 && <span>{sets} set</span>}
        {s.run?.kind && <span>{runKindLabel(s.run.kind)}</span>}
        {s.run?.minutes && <span>{s.run.minutes}'</span>}
        {s.run?.km && <span>{s.run.km} km</span>}
        {s.run?.paceSec && <span>{formatPace(s.run.paceSec)}</span>}
        {s.feel && <span>Cảm giác {s.feel}/5</span>}
      </div>
      {s.entries.length > 0 && (
        <div className="mt-2 text-xs text-mute">
          {s.entries
            .slice(0, 6)
            .map((e) => {
              const ws = workingSets(e.sets);
              const top = Math.max(...ws.map((x) => x.weight ?? 0));
              return `${ex(e.exerciseId)?.name ?? e.exerciseId}${top ? ` ${top}kg` : ""}`;
            })
            .join(" · ")}
          {s.entries.length > 6 && " …"}
        </div>
      )}
      {s.note && <div className="mt-1 text-xs text-sub italic">{s.note}</div>}
    </Card>
  );
}

/** Nhắc sao lưu: dữ liệu chỉ nằm trên máy này cho tới khi có đăng nhập (M2). */
function BackupNudge({ onOpen }: { onOpen: () => void }) {
  const count = useStore(
    (s) => s.sessions.filter((x) => x.status !== "active").length,
  );
  const last = useStore((s) => s.settings.lastBackupAt);
  const days = last ? Math.floor((Date.now() - last) / 86_400_000) : Infinity;
  if (count < 3 || days < 7) return null;
  return (
    <button
      onClick={onOpen}
      className="w-full rounded-xl bg-sport-soft px-3 py-2.5 text-left text-sm text-sport"
    >
      {last ? `Đã ${days} ngày chưa sao lưu` : "Chưa sao lưu lần nào"} · dữ liệu
      đang chỉ nằm trên máy này. Bấm để sao lưu.
    </button>
  );
}

function Upcoming({ onEdit }: { onEdit: (date: string) => void }) {
  const plan = useStore((s) => s.plan);
  const today = todayKey();
  const next = [1, 2, 3, 4]
    .map((i) => addDays(today, i))
    .map((d) => ({ d, day: planDayFor(plan, d) }));
  return (
    <div>
      <div className="mb-2 text-xs font-medium text-mute uppercase">
        Sắp tới
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {next.map(({ d, day }) => {
          const meta = TYPE_META[day?.type ?? "rest"];
          const bg =
            day?.type === "run"
              ? "bg-run-soft text-run"
              : day?.type === "sport"
                ? "bg-sport-soft text-sport"
                : day?.type === "strength"
                  ? "bg-accent-soft text-accent"
                  : "bg-card2 text-mute";
          return (
            <button
              key={d}
              onClick={() => onEdit(d)}
              className="w-28 shrink-0 rounded-2xl bg-card p-3 text-left"
            >
              <div className="flex gap-1">
                <div
                  className={cx("grid size-8 place-items-center rounded-xl", bg)}
                >
                  <meta.Icon size={16} />
                </div>
                {dayActivities(day)
                  .slice(1)
                  .map((a, i) => {
                    const A = TYPE_META[a.type].Icon;
                    return (
                      <div
                        key={i}
                        className="grid size-8 place-items-center rounded-xl bg-card2"
                      >
                        <A size={16} />
                      </div>
                    );
                  })}
              </div>
              <div className="mt-2 text-[11px] text-mute">
                {WEEKDAY_SHORT[weekdayOf(d)]} · {formatShort(d)}
              </div>
              <div className="line-clamp-2 text-sm leading-snug font-semibold">
                {day ? splitTitle(day.title).main : "Nghỉ"}
              </div>
              {isOverridden(plan, d) && (
                <div className="mt-0.5 text-[10px] text-accent">đã đổi riêng</div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function groupBy<T>(
  arr: T[],
  key: (t: T) => string,
): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const a of arr) (out[key(a)] ??= []).push(a);
  return out;
}
