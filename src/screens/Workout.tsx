import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  List,
  Minus,
  MoreHorizontal,
  Plus,
  Repeat,
  Trash2,
  Trophy,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ExerciseInfo, ExercisePicker } from "../components/ExerciseUI";
import { Ring } from "../components/Visual";
import {
  Button,
  Chip,
  ConfirmButton,
  Label,
  NumInput,
  Scale,
  Sheet,
  cx,
} from "../components/ui";
import { formatClock, formatDay, formatDuration } from "../lib/date";
import { fmtNum } from "../lib/format";
import { beep, keepAwake, unlockAudio, vibrate } from "../lib/device";
import {
  isDeload,
  lastPerformance,
  restFor,
  sessionPRs,
  suggest,
  workingSets,
  sessionProgress,
} from "../lib/training";
import { useStore } from "../store";
import type { Exercise, Session, SessionEntry, SetLog } from "../types";

const entryDone = (e: SessionEntry) =>
  e.sets.length > 0 && e.sets.every((x) => x.done);

/** Màn đang tập: mỗi lần 1 bài (vuốt / bấm để sang bài khác), mỗi lần 1 set với số to. */
export function Workout({
  sessionId,
  onClose,
}: {
  sessionId: string;
  onClose: () => void;
}) {
  const session = useStore((s) => s.sessions.find((x) => x.id === sessionId));
  const addEntry = useStore((s) => s.addEntry);
  const [picker, setPicker] = useState(false);
  const [finish, setFinish] = useState(false);
  const [list, setList] = useState(false);
  const [idx, setIdx] = useState(() => {
    const i = session?.entries.findIndex((e) => !entryDone(e)) ?? 0;
    return i < 0 ? 0 : i;
  });
  const now = useNow(1000);
  const touch = useRef<{ x: number; y: number }>(undefined);

  // Giữ màn hình sáng trong lúc tập
  useEffect(() => {
    void keepAwake(true);
    return () => void keepAwake(false);
  }, []);

  if (!session) return null;
  const n = session.entries.length;
  const cur = Math.min(idx, Math.max(0, n - 1));
  const entry = session.entries[cur];
  const go = (i: number) => setIdx(Math.max(0, Math.min(n - 1, i)));
  const isLast = cur >= n - 1;
  const allDone = n > 0 && session.entries.every(entryDone);

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-bg"
      onTouchStart={(e) =>
        (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })
      }
      onTouchEnd={(e) => {
        const t = touch.current;
        if (!t || (e.target as HTMLElement).closest("input,textarea")) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5)
          go(cur + (dx < 0 ? 1 : -1));
      }}
    >
      <header className="pt-safe mx-auto w-full max-w-xl px-4">
        <div className="flex items-center gap-2 pb-2">
          <button
            onClick={onClose}
            className="grid size-10 place-items-center rounded-full bg-card text-sub"
            aria-label="Thu nhỏ"
          >
            <ChevronDown size={20} />
          </button>
          <div className="flex-1 text-center">
            <div className="truncate text-foot font-semibold">
              {session.title}
            </div>
            <div className="text-foot text-mute tnum">
              {formatClock((now - (session.startedAt ?? now)) / 1000)}
            </div>
          </div>
          <button
            onClick={() => setList(true)}
            className="grid size-10 place-items-center rounded-full bg-card text-sub"
            aria-label="Danh sách bài"
          >
            <List size={18} />
          </button>
        </div>
        {n > 0 && <ProgressBlock session={session} />}
        {/* Vàng = đã tập. Bài đang xem: thanh dày hơn, phần chưa tập màu trắng. */}
        <div className="mt-2.5 flex h-3 items-center gap-1">
          {session.entries.map((e, i) => {
            const d = e.sets.filter((x) => x.done).length;
            return (
              <button
                key={e.id}
                onClick={() => go(i)}
                className={cx(
                  "flex-1 overflow-hidden rounded-full",
                  i === cur ? "h-3 bg-ink" :"h-1.5 bg-card2",
                )}
                aria-label={`Bài ${i + 1}`}
                aria-current={i === cur}
              >
                <div
                  className="h-full bg-accent"
                  style={{
                    width: `${e.sets.length ? (d / e.sets.length) * 100 : 0}%`,
                  }}
                />
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 overflow-y-auto px-4 pt-3 pb-48">
        <DeloadNote date={session.date} />
        {entry ? (
          <EntryView
            key={entry.id}
            session={session}
            entry={entry}
            index={cur}
            total={n}
            onAdd={() => setPicker(true)}
            onNext={() => go(cur + 1)}
            onFinish={() => setFinish(true)}
            nextName={
              session.entries[cur + 1]
                ? useStore.getState().ex(session.entries[cur + 1].exerciseId)
                    ?.name
                : undefined
            }
          />
        ) : (
          <div className="py-16 text-center text-sub">
            Buổi tự do: thêm bài đầu tiên.
            <Button
              variant="primary"
              className="mt-4 w-full"
              onClick={() => setPicker(true)}
            >
              <Plus size={18} /> Thêm bài
            </Button>
          </div>
        )}
      </main>

      <footer className="pb-safe fixed inset-x-0 bottom-0 z-20 bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-xl space-y-2 px-4 pt-2">
          <RestCard
            next={
              entry
                ? nextSetText(useStore.getState().ex(entry.exerciseId), entry)
                : undefined
            }
          />
          <div className="flex gap-2">
            <Button
              className="h-12 w-14 shrink-0 rounded-2xl"
              disabled={cur === 0}
              onClick={() => go(cur - 1)}
              aria-label="Bài trước"
            >
              <ChevronLeft size={20} />
            </Button>
            {isLast || allDone ? (
              <Button
                variant="primary"
                className="h-12 flex-1 rounded-2xl text-body font-bold"
                onClick={() => setFinish(true)}
              >
                <Check size={18} /> Kết thúc buổi
              </Button>
            ) : (
              <Button
                variant={entry && entryDone(entry) ? "primary" : "soft"}
                className="h-12 flex-1 rounded-2xl text-body font-semibold"
                onClick={() => go(cur + 1)}
              >
                Bài sau <ChevronRight size={18} />
              </Button>
            )}
            <Button
              className="h-12 w-12 shrink-0 rounded-2xl"
              onClick={() => setPicker(true)}
              aria-label="Thêm bài"
              title="Thêm bài"
            >
              <Plus size={20} />
            </Button>
          </div>
        </div>
      </footer>

      <Sheet
        open={list}
        onClose={() => setList(false)}
        title="Danh sách bài · bấm ↑↓ để đổi thứ tự"
      >
        <div className="space-y-1.5">
          {session.entries.map((e, i) => {
            const ex = useStore.getState().ex(e.exerciseId);
            const d = e.sets.filter((x) => x.done).length;
            return (
              <div
                key={e.id}
                className={cx(
                  "flex items-center gap-1 rounded-xl pr-1",
                  i === cur ? "bg-accent-soft" : "bg-card2",
                )}
              >
                <button
                  onClick={() => (go(i), setList(false))}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left"
                >
                  <span
                    className={cx(
                      "grid size-7 shrink-0 place-items-center rounded-full text-foot font-bold",
                      entryDone(e)
                        ? "bg-accent text-on-accent"
                        : "bg-bg text-sub",
                    )}
                  >
                    {entryDone(e) ? <Check size={14} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-foot font-medium">
                    {ex?.name ?? e.exerciseId}
                  </span>
                  <span className="text-foot text-mute tnum">
                    {d}/{e.sets.length}
                  </span>
                </button>
                {([-1, 1] as const).map((dir) => (
                  <button
                    key={dir}
                    disabled={i + dir < 0 || i + dir >= n}
                    onClick={() => {
                      useStore.getState().moveEntry(session.id, e.id, dir);
                      // giữ màn hình đang ở đúng bài đang tập
                      if (i === cur) setIdx(i + dir);
                      else if (i + dir === cur) setIdx(i);
                    }}
                    className="grid size-9 place-items-center rounded-lg text-sub active:bg-bg disabled:opacity-25"
                    aria-label={dir < 0 ? "Đưa lên trước" : "Đưa xuống sau"}
                  >
                    {dir < 0 ? <ArrowUp size={17} /> : <ArrowDown size={17} />}
                  </button>
                ))}
              </div>
            );
          })}
          <Button
            className="mt-2 w-full"
            onClick={() => (setList(false), setPicker(true))}
          >
            <Plus size={16} /> Thêm bài
          </Button>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => (setList(false), setFinish(true))}
          >
            Kết thúc buổi
          </Button>
        </div>
      </Sheet>
      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(id) => {
          addEntry(session.id, id);
          setIdx(n);
        }}
      />
      <FinishSheet
        open={finish}
        onClose={() => setFinish(false)}
        session={session}
        onDone={onClose}
      />
    </div>
  );
}

/** Vòng % + đã xong / còn lại (bài, set, phút ước tính). */
function ProgressBlock({ session }: { session: Session }) {
  const ex = useStore((s) => s.ex);
  const p = sessionProgress(session, ex);
  const leftEx = p.totalEx - p.doneEx;
  const leftSets = p.totalSets - p.doneSets;
  const col = (big: ReactNode, label: string) => (
    <div className="min-w-0 flex-1">
      <div className="truncate leading-none">{big}</div>
      <div className="mt-1 truncate text-foot font-semibold text-sub">{label}</div>
    </div>
  );
  const frac = (d: number, t: number) => (
    <>
      <span className="num text-title2">{d}</span>
      <span className="num text-body text-mute">/{t}</span>
    </>
  );
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card px-3.5 py-3">
      <Ring value={p.pct / 100} size={58} stroke={7}>
        <span className="num text-body">{p.pct >= 100 ? "✓" : `${p.pct}%`}</span>
      </Ring>
      {col(frac(p.doneEx, p.totalEx), leftEx ? `bài, còn ${leftEx}` : "bài, xong")}
      {col(frac(p.doneSets, p.totalSets), leftSets ? `set, còn ${leftSets}` : "set, xong")}
      {col(
        <span className="num text-title2">{leftSets ? p.minsLeft : 0}</span>,
        "phút nữa",
      )}
    </div>
  );
}

function nextSetText(ex: Exercise | undefined, entry: SessionEntry) {
  const next = entry.sets.find((x) => !x.done);
  if (!next) return undefined;
  return ex?.mode === "weight"
    ? `Set sau: ${next.weight ?? "–"}kg × ${next.reps ?? "–"}`
    : `Set sau: ${next.reps ?? "–"} ${ex?.mode === "time" ? "giây" : "rep"}`;
}

function DeloadNote({ date }: { date: string }) {
  const plan = useStore((s) => s.plan);
  if (!isDeload(plan, date)) return null;
  return (
    <div className="mb-3 rounded-xl bg-run-soft px-3 py-2 text-foot text-run">
      Tuần deload: bớt ~{plan.deloadPct}% set, tạ nhẹ hơn.
    </div>
  );
}

/** Kiểu C: mỗi lần 1 set, số kg/rep thật to, nút − + to, nút "Xong set" lớn. */
function EntryView({
  session,
  entry,
  index,
  total,
  onAdd,
  onNext,
  onFinish,
  nextName,
}: {
  session: Session;
  entry: SessionEntry;
  index: number;
  total: number;
  onAdd: () => void;
  onNext: () => void;
  onFinish: () => void;
  nextName?: string;
}) {
  const s = useStore();
  const ex = s.ex(entry.exerciseId);
  const planItem = useMemo(
    () =>
      [...s.plan.days, ...Object.values(s.plan.overrides ?? {}), ...s.templates]
        .flatMap((d) => d.items)
        .find((it) => it.id === entry.planItemId),
    [s.plan, entry.planItemId],
  );
  const last = useMemo(
    () =>
      lastPerformance(s.sessions, entry.exerciseId, {
        beforeDate: session.date,
        excludeSessionId: session.id,
      }),
    [s.sessions, entry.exerciseId, session],
  );
  const sug = ex
    ? suggest(
        ex,
        planItem ?? { sets: entry.sets.length, repMin: 8, repMax: 12 },
        last,
        isDeload(s.plan, session.date),
      )
    : undefined;
  const [info, setInfo] = useState(false);
  const [menu, setMenu] = useState(false);
  const [swap, setSwap] = useState(false);
  const firstUndone = entry.sets.findIndex((x) => !x.done);
  // Set "đang làm" = set đầu tiên chưa tick (dòng nổi bật trong bảng; menu khởi động áp cho set này)
  const sel = firstUndone < 0 ? Math.max(0, entry.sets.length - 1) : firstUndone;
  const set = entry.sets[sel];
  const allDone = entry.sets.length > 0 && entry.sets.every((x) => x.done);
  const isTime = ex?.mode === "time";
  const unit = isTime ? "giây" : "rep";
  const target = planItem
    ? planItem.repMax === 0
      ? "tối đa"
      : planItem.repMin === planItem.repMax
        ? `${planItem.repMin}`
        : `${planItem.repMin}–${planItem.repMax}`
    : undefined;
  const wStep = ex?.increment || 2.5;
  const rStep = isTime ? 5 : 1;

  const patch = (p: Partial<SetLog>) =>
    set && s.updateSet(session.id, entry.id, set.id, p);
  const patchAt = (x: SetLog, p: Partial<SetLog>) =>
    s.updateSet(session.id, entry.id, x.id, p);
  const bumpAt = (x: SetLog, k: "weight" | "reps", d: number) =>
    patchAt(x, { [k]: Math.max(0, Math.round(((x[k] ?? 0) + d) * 100) / 100) });
  const toggle = (x: SetLog) => {
    unlockAudio();
    if (x.done) return patchAt(x, { done: false });
    patchAt(x, { done: true });
    if (s.settings.vibrate) vibrate(30);
    if (s.settings.restTimer && ex)
      s.startRest(restFor(ex, s.settings.restSec, planItem?.rest), ex.vi || ex.name);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="text-center">
        <div className="flex items-center justify-center gap-2 text-foot text-mute">
          Bài {index + 1}/{total}, set {Math.min(sel + 1, entry.sets.length)}/{entry.sets.length}
          {planItem?.block && planItem.block !== "Chính" && (
            <Chip tone="sport">{planItem.block}</Chip>
          )}
        </div>
        <div className="mt-1 flex items-start gap-2">
          <span className="size-9 shrink-0" />
          <button
            onClick={() => setInfo(true)}
            className={cx(
              "min-w-0 flex-1 text-title2 leading-tight font-bold",
              allDone && "text-accent",
            )}
          >
            {ex?.name ?? entry.exerciseId}{" "}
            <Info size={15} className="inline align-baseline text-mute" />
          </button>
          <button
            onClick={() => setMenu(true)}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-sub"
            aria-label="Tuỳ chọn"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
        {target && (
          <div className="text-foot text-sub">
            Mục tiêu {entry.sets.length} × {target} {unit}
            {planItem?.note ? ` · ${planItem.note}` : ""}
          </div>
        )}
        {sug && (
          <div
            className={cx(
              "text-foot",
              sug.progress === "up" ? "font-semibold text-accent" : "text-mute",
            )}
          >
            {(sug.progress === "up" ? "↑ " : "") + sug.reason}
          </div>
        )}
        {last && (
          <div className="text-foot text-mute">
            Lần trước:{" "}
            {last.sets
              .map((x) =>
                ex?.mode === "weight"
                  ? `${x.weight ?? 0}×${x.reps}`
                  : `${x.reps}`,
              )
              .join(" · ")}
          </div>
        )}
      </div>

      <SetTable
        sets={entry.sets}
        current={firstUndone}
        showWeight={!isTime}
        weightLabel={ex?.mode === "bodyweight" ? "Kg thêm" : "Kg"}
        repLabel={`${isTime ? "Giây" : "Rep"}${ex?.perSide ? " mỗi bên" : ""}`}
        onWeight={(x, v) => patchAt(x, { weight: v })}
        onReps={(x, v) => patchAt(x, { reps: v })}
        onBump={(x, k, d) => bumpAt(x, k, d * (k === "weight" ? wStep : rStep))}
        onToggle={toggle}
        onAdd={() => s.addSet(session.id, entry.id)}
        onRemove={() => {
          const undone = [...entry.sets].reverse().find((x) => !x.done);
          const lastSet = undone ?? entry.sets[entry.sets.length - 1];
          if (lastSet) s.removeSet(session.id, entry.id, lastSet.id);
        }}
      />
      {allDone && (
        <Button
          variant="primary"
          className="h-14 rounded-2xl text-body font-bold"
          onClick={index >= total - 1 ? onFinish : onNext}
        >
          {index >= total - 1 ? "Kết thúc buổi tập" : "Sang bài sau"}{" "}
          <ChevronRight size={18} />
        </Button>
      )}
      {nextName && (
        <div className="text-center text-foot text-mute">
          Tiếp theo: {nextName}
        </div>
      )}

      <ExerciseInfo ex={ex} open={info} onClose={() => setInfo(false)} />
      <Sheet open={menu} onClose={() => setMenu(false)} title={ex?.name}>
        <div className="grid gap-2">
          <Button onClick={() => (setMenu(false), setInfo(true))}>
            <Info size={16} /> Kỹ thuật · nhóm cơ
          </Button>
          <Button onClick={() => (setMenu(false), setSwap(true))}>
            <Repeat size={16} /> Đổi bài khác (máy bận…)
          </Button>
          <Button onClick={() => (setMenu(false), onAdd())}>
            <Plus size={16} /> Thêm bài vào buổi
          </Button>
          {set && (
            <Button
              onClick={() => (patch({ warmup: !set.warmup }), setMenu(false))}
            >
              {set.warmup
                ? `Set ${sel + 1}: bỏ đánh dấu khởi động`
                : `Set ${sel + 1} là set khởi động (không tính)`}
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              disabled={index === 0}
              onClick={() => s.moveEntry(session.id, entry.id, -1)}
            >
              <ArrowUp size={16} /> Lên trước
            </Button>
            <Button
              disabled={index === total - 1}
              onClick={() => s.moveEntry(session.id, entry.id, 1)}
            >
              <ArrowDown size={16} /> Xuống sau
            </Button>
          </div>
          <ConfirmButton
            onConfirm={() => (
              setMenu(false),
              s.removeEntry(session.id, entry.id)
            )}
          >
            <Trash2 size={16} /> Bỏ bài này
          </ConfirmButton>
        </div>
      </Sheet>
      <ExercisePicker
        open={swap}
        title="Đổi sang bài"
        onClose={() => setSwap(false)}
        onPick={(id) => s.swapEntry(session.id, entry.id, id)}
      />
    </div>
  );
}

/** Bảng set: mỗi set 1 hàng (số set · kg · rep · tick). Hàng đang làm nổi bật, có nút − + để chỉnh nhanh;
 *  hàng khác bấm vào số để gõ. Tick xong → tự bật đồng hồ nghỉ. */
function SetTable({
  sets,
  current,
  showWeight,
  weightLabel,
  repLabel,
  onWeight,
  onReps,
  onBump,
  onToggle,
  onAdd,
  onRemove,
}: {
  sets: SetLog[];
  current: number;
  showWeight: boolean;
  weightLabel: string;
  repLabel: string;
  onWeight: (x: SetLog, v?: number) => void;
  onReps: (x: SetLog, v?: number) => void;
  onBump: (x: SetLog, k: "weight" | "reps", d: number) => void;
  onToggle: (x: SetLog) => void;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const cols = showWeight
    ? "grid-cols-[26px_minmax(0,1fr)_minmax(0,1fr)_44px]"
    : "grid-cols-[26px_minmax(0,1fr)_44px]";
  const cell = (x: SetLog, k: "weight" | "reps", active: boolean) => {
    const v = k === "weight" ? x.weight : x.reps;
    const set = k === "weight" ? onWeight : onReps;
    if (!active)
      return (
        <NumInput
          value={v}
          placeholder="–"
          onChange={(nv) => set(x, nv)}
          className={cx(
            "h-11 bg-transparent text-head font-semibold",
            x.done ? "text-sub" : "text-ink",
          )}
        />
      );
    return (
      <div className="flex h-11 items-center rounded-xl bg-bg">
        <button
          onClick={() => onBump(x, k, -1)}
          className="grid h-11 w-9 shrink-0 place-items-center text-ink active:scale-90"
          aria-label={k === "weight" ? "Bớt kg" : "Bớt rep"}
        >
          <Minus size={18} />
        </button>
        <NumInput
          value={v}
          placeholder="–"
          onChange={(nv) => set(x, nv)}
          className="h-11 min-w-0 flex-1 bg-transparent px-0 text-title3 font-bold"
        />
        <button
          onClick={() => onBump(x, k, 1)}
          className="grid h-11 w-9 shrink-0 place-items-center text-ink active:scale-90"
          aria-label={k === "weight" ? "Thêm kg" : "Thêm rep"}
        >
          <Plus size={18} />
        </button>
      </div>
    );
  };
  return (
    <div className="rounded-2xl bg-card px-2.5 pt-2.5 pb-1.5">
      <div className={cx("grid items-center gap-2 px-1.5 pb-1 text-center text-foot text-sub", cols)}>
        <span>Set</span>
        {showWeight && <span>{weightLabel}</span>}
        <span>{repLabel}</span>
        <span />
      </div>
      <div className="space-y-1">
        {sets.map((x, i) => {
          const active = i === current;
          return (
            <div
              key={x.id}
              className={cx(
                "grid items-center gap-2 rounded-xl px-1.5 py-1 tnum",
                cols,
                active && "bg-card2",
              )}
            >
              <span
                className={cx(
                  "text-center text-body font-bold",
                  x.done ? "text-accent" : active ? "text-ink" : "text-sub",
                )}
              >
                {x.warmup ? "K" : i + 1}
              </span>
              {showWeight && cell(x, "weight", active)}
              {cell(x, "reps", active)}
              <button
                onClick={() => onToggle(x)}
                className="grid size-11 place-items-center active:scale-90"
                aria-label={x.done ? `Bỏ tick set ${i + 1}` : `Xong set ${i + 1}`}
              >
                <span
                  className={cx(
                    "grid size-[30px] place-items-center rounded-full",
                    x.done
                      ? "bg-accent text-on-accent"
                      : active
                        ? "shadow-[inset_0_0_0_2px_var(--accent)]"
                        : "shadow-[inset_0_0_0_1.8px_var(--mute)]",
                  )}
                >
                  {x.done && <Check size={17} strokeWidth={3} />}
                </span>
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-center gap-1">
        <button
          onClick={onRemove}
          disabled={!sets.length}
          className="h-11 rounded-full px-4 text-body font-medium text-sub disabled:opacity-40"
        >
          − Bớt set
        </button>
        <button onClick={onAdd} className="h-11 rounded-full px-4 text-body font-semibold text-accent">
          + Thêm set
        </button>
      </div>
    </div>
  );
}

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function RestCard({ next }: { next?: string }) {
  const until = useStore((s) => s.restUntil);
  const total = useStore((s) => s.restTotal ?? 90);
  const startRest = useStore((s) => s.startRest);
  const stop = useStore((s) => s.stopRest);
  const settings = useStore((s) => s.settings);
  const now = useNow(250);
  const left = until ? Math.ceil((until - now) / 1000) : 0;
  useEffect(() => {
    if (until && left <= 0) {
      if (settings.vibrate) vibrate([200, 100, 200]);
      if (settings.sound !== false) beep(3);
      stop(false);
    }
  }, [left, until, stop, settings]);
  if (!until || left <= 0) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card2 p-2.5">
      <Ring value={left / total} size={52} stroke={5}>
        <span className="text-foot font-bold tnum">{formatClock(left)}</span>
      </Ring>
      <div className="min-w-0 flex-1">
        <div className="text-foot font-semibold">Nghỉ</div>
        {next && <div className="truncate text-foot text-mute">{next}</div>}
      </div>
      <button
        onClick={() => startRest(Math.max(1, left - 15), next)}
        className="h-9 rounded-full bg-bg px-3 text-foot font-semibold text-sub"
      >
        −15s
      </button>
      <button
        onClick={() => startRest(left + 30, next)}
        className="h-9 rounded-full bg-bg px-3 text-foot font-semibold text-sub"
      >
        +30s
      </button>
      <button
        onClick={() => stop(true)}
        className="h-9 rounded-full bg-bg px-3 text-foot font-semibold text-sub"
      >
        Bỏ
      </button>
    </div>
  );
}

function FinishSheet({
  open,
  onClose,
  session,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  session: Session;
  onDone: () => void;
}) {
  const s = useStore();
  const [feel, setFeel] = useState<number | undefined>(session.feel);
  const [note, setNote] = useState(session.note ?? "");
  const doneSets = session.entries.reduce(
    (a, e) => a + workingSets(e.sets).length,
    0,
  );
  const preview: Session = {
    ...session,
    entries: session.entries.map((e) => ({
      ...e,
      sets: e.sets.filter((x) => x.done),
    })),
  };
  const prs = sessionPRs(s.sessions, preview, s.ex);
  const tonnage = session.entries.reduce(
    (a, e) =>
      a +
      workingSets(e.sets).reduce(
        (b, x) => b + (x.weight ?? 0) * (x.reps ?? 0),
        0,
      ),
    0,
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Kết thúc buổi tập"
      dismissOnBackdrop={false}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <label className="block">
            <span className="mb-1 block text-foot text-mute">Tên buổi</span>
            <input
              value={session.title}
              onChange={(e) =>
                s.updateSession(session.id, { title: e.target.value })
              }
              className="h-11 w-full rounded-xl bg-bg px-3 outline-none focus:ring-2 focus:ring-accent"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-foot text-mute">Ngày</span>
            <input
              type="date"
              value={session.date}
              onChange={(e) =>
                e.target.value &&
                s.updateSession(session.id, { date: e.target.value })
              }
              className="h-11 rounded-xl bg-bg px-2 text-foot outline-none focus:ring-2 focus:ring-accent"
            />
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat
            k="Thời gian"
            v={formatDuration(Date.now() - (session.startedAt ?? Date.now()))}
          />
          <Stat k="Set xong" v={String(doneSets)} />
          <Stat
            k="Khối lượng"
            v={`${fmtNum(Math.round(tonnage))}kg`}
          />
        </div>
        {prs.length > 0 && (
          <div className="rounded-xl bg-accent-soft p-3 text-foot text-accent">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <Trophy size={16} /> Kỷ lục mới
            </div>
            {prs.map((p) => (
              <div key={p}>{p}</div>
            ))}
          </div>
        )}
        <div>
          <Label>Cảm giác buổi tập</Label>
          <Scale
            from={1}
            to={5}
            value={feel}
            onChange={setFeel}
            labels={["Rất mệt", "Rất khoẻ"]}
          />
        </div>
        <div>
          <Label>Ghi chú</Label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="w-full rounded-xl bg-bg p-3 outline-none focus:ring-2 focus:ring-accent"
            placeholder="Máy bận, ngủ ít, cảm giác vai…"
          />
        </div>
        <p className="text-foot text-mute">
          Set chưa tick sẽ không được lưu. {formatDay(session.date)}
        </p>
        <Button
          variant="primary"
          className="w-full"
          onClick={() => (
            s.finishSession(session.id, {
              feel,
              note: note.trim() || undefined,
            }),
            onDone()
          )}
        >
          Lưu buổi tập
        </Button>
        <ConfirmButton
          className="w-full"
          confirmText="Bấm lần nữa: xoá cả buổi"
          onConfirm={() => (
            s.deleteSession(session.id),
            s.stopRest(),
            onDone()
          )}
        >
          Huỷ buổi này (không lưu)
        </ConfirmButton>
      </div>
    </Sheet>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-card2 p-2">
      <div className="text-foot text-mute">{k}</div>
      <div className="mt-0.5 font-semibold tnum">{v}</div>
    </div>
  );
}
