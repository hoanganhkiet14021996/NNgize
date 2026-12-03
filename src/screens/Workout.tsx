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
import { useEffect, useMemo, useRef, useState } from "react";
import { ExerciseInfo, ExercisePicker } from "../components/ExerciseUI";
import { BodyMap, Ring } from "../components/Visual";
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
import { beep, keepAwake, unlockAudio, vibrate } from "../lib/device";
import {
  isDeload,
  lastPerformance,
  restFor,
  sessionPRs,
  suggest,
  workingSets,
} from "../lib/training";
import { useStore } from "../store";
import type { Exercise, Session, SessionEntry } from "../types";

const entryDone = (e: SessionEntry) =>
  e.sets.length > 0 && e.sets.every((x) => x.done);

/** Màn đang tập: mỗi lần 1 bài, vuốt / bấm để sang bài khác. */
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
            <div className="truncate text-sm font-semibold">
              {session.title}
            </div>
            <div className="text-xs text-mute tnum">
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
        <div className="flex gap-1">
          {session.entries.map((e, i) => {
            const d = e.sets.filter((x) => x.done).length;
            return (
              <button
                key={e.id}
                onClick={() => go(i)}
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-card2"
                aria-label={`Bài ${i + 1}`}
              >
                <div
                  className={cx(
                    "h-full rounded-full",
                    i === cur ? "bg-accent" : "bg-accent/60",
                  )}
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
                className="h-12 flex-1 rounded-2xl text-base font-bold"
                onClick={() => setFinish(true)}
              >
                <Check size={18} /> Kết thúc buổi
              </Button>
            ) : (
              <Button
                variant={entry && entryDone(entry) ? "primary" : "soft"}
                className="h-12 flex-1 rounded-2xl text-base font-semibold"
                onClick={() => go(cur + 1)}
              >
                Bài sau <ChevronRight size={18} />
              </Button>
            )}
          </div>
        </div>
      </footer>

      <Sheet
        open={list}
        onClose={() => setList(false)}
        title={`${session.title}`}
      >
        <div className="space-y-1.5">
          {session.entries.map((e, i) => {
            const ex = useStore.getState().ex(e.exerciseId);
            const d = e.sets.filter((x) => x.done).length;
            return (
              <button
                key={e.id}
                onClick={() => (go(i), setList(false))}
                className={cx(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left",
                  i === cur ? "bg-accent-soft" : "bg-card2",
                )}
              >
                <span
                  className={cx(
                    "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                    entryDone(e)
                      ? "bg-accent text-on-accent"
                      : "bg-bg text-sub",
                  )}
                >
                  {entryDone(e) ? <Check size={14} strokeWidth={3} /> : i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {ex?.name ?? e.exerciseId}
                </span>
                <span className="text-xs text-mute tnum">
                  {d}/{e.sets.length}
                </span>
              </button>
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
    <div className="mb-3 rounded-xl bg-run-soft px-3 py-2 text-sm text-run">
      Tuần deload: bớt ~{plan.deloadPct}% set, tạ nhẹ hơn.
    </div>
  );
}

function EntryView({
  session,
  entry,
  index,
  total,
  onAdd,
}: {
  session: Session;
  entry: SessionEntry;
  index: number;
  total: number;
  onAdd: () => void;
}) {
  const s = useStore();
  const ex = s.ex(entry.exerciseId);
  const planItem = useMemo(
    () =>
      s.plan.days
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
  const unit = ex?.mode === "time" ? "giây" : "rep";
  const target = planItem
    ? planItem.repMax === 0
      ? "tối đa"
      : planItem.repMin === planItem.repMax
        ? `${planItem.repMin}`
        : `${planItem.repMin}–${planItem.repMax}`
    : undefined;
  const load = useMemo(() => {
    const l: Partial<Record<string, number>> = {};
    for (const m of ex?.secondary ?? []) l[m] = 0.4;
    for (const m of ex?.primary ?? []) l[m] = 1;
    return l;
  }, [ex]);
  const curSet = entry.sets.findIndex((x) => !x.done);

  return (
    <div>
      <div className="overflow-hidden rounded-3xl bg-card">
        <button
          onClick={() => setInfo(true)}
          className="hero grid w-full place-items-center pt-4 pb-2"
          aria-label="Xem kỹ thuật"
        >
          <BodyMap load={load} width={180} />
        </button>
        <div className="px-4 pt-2 pb-4">
          <div className="flex items-center gap-2 text-xs text-mute">
            Bài {index + 1}/{total}
            {planItem?.block && planItem.block !== "Chính" && (
              <Chip tone="sport">{planItem.block}</Chip>
            )}
          </div>
          <div className="flex items-start gap-2">
            <button
              onClick={() => setInfo(true)}
              className="min-w-0 flex-1 text-left text-2xl leading-tight font-extrabold"
            >
              {ex?.name ?? entry.exerciseId}{" "}
              <Info size={15} className="inline align-baseline text-mute" />
            </button>
            <button
              onClick={() => setMenu(true)}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-card2 text-sub"
              aria-label="Tuỳ chọn"
            >
              <MoreHorizontal size={18} />
            </button>
          </div>
          {target && (
            <div className="mt-0.5 text-sm text-sub">
              Mục tiêu {entry.sets.length} × {target} {unit}
              {planItem?.note ? ` · ${planItem.note}` : ""}
            </div>
          )}
          {sug && (
            <div
              className={cx(
                "mt-1 text-sm",
                sug.progress === "up"
                  ? "font-semibold text-accent"
                  : "text-mute",
              )}
            >
              {(sug.progress === "up" ? "↑ " : "") + sug.reason}
            </div>
          )}
          {last && (
            <div className="mt-0.5 text-xs text-mute">
              Lần trước ({last.date.slice(5).split("-").reverse().join("/")}):{" "}
              <span className="tnum">
                {last.sets
                  .map((x) =>
                    ex?.mode === "weight"
                      ? `${x.weight ?? 0}×${x.reps}`
                      : `${x.reps}`,
                  )
                  .join(" · ")}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-[2rem_1fr_1fr_3.25rem] items-center gap-2 px-1 text-[11px] text-mute uppercase">
        <span className="text-center">Set</span>
        <span className="text-center">
          {ex?.mode === "weight"
            ? "kg"
            : ex?.mode === "bodyweight"
              ? "+kg"
              : ""}
        </span>
        <span className="text-center">{unit}</span>
        <span />
      </div>
      <div className="mt-1 space-y-2">
        {entry.sets.map((set, i) => (
          <SetRow
            key={set.id}
            ex={ex}
            session={session}
            entry={entry}
            setId={set.id}
            index={i}
            current={i === curSet}
          />
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button
          disabled={entry.sets.length === 0}
          onClick={() => {
            // bớt set cuối chưa tick; nếu đã tick hết thì bớt set cuối cùng
            const undone = [...entry.sets].reverse().find((x) => !x.done);
            const last = undone ?? entry.sets[entry.sets.length - 1];
            if (last) s.removeSet(session.id, entry.id, last.id);
          }}
        >
          <Minus size={16} /> Bớt set
        </Button>
        <Button onClick={() => s.addSet(session.id, entry.id)}>
          <Plus size={16} /> Thêm set
        </Button>
      </div>

      <ExerciseInfo ex={ex} open={info} onClose={() => setInfo(false)} />
      <Sheet open={menu} onClose={() => setMenu(false)} title={ex?.name}>
        <div className="grid gap-2">
          <Button onClick={() => (setMenu(false), setSwap(true))}>
            <Repeat size={16} /> Đổi bài khác (máy bận…)
          </Button>
          <Button onClick={() => (setMenu(false), onAdd())}>
            <Plus size={16} /> Thêm bài vào buổi
          </Button>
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

function SetRow({
  ex,
  session,
  entry,
  setId,
  index,
  current,
}: {
  ex?: Exercise;
  session: Session;
  entry: SessionEntry;
  setId: string;
  index: number;
  current: boolean;
}) {
  const set = entry.sets.find((x) => x.id === setId)!;
  const updateSet = useStore((s) => s.updateSet);
  const removeSet = useStore((s) => s.removeSet);
  const startRest = useStore((s) => s.startRest);
  const settings = useStore((s) => s.settings);
  const toggle = () => {
    unlockAudio();
    const done = !set.done;
    updateSet(session.id, entry.id, set.id, { done });
    if (done) {
      if (settings.vibrate) vibrate(30);
      if (settings.restTimer && ex) startRest(restFor(ex, settings.restSec));
    }
  };
  const box = cx(
    "h-14 text-2xl font-extrabold",
    set.done ? "border-transparent bg-transparent" : "bg-card",
  );
  return (
    <div
      className={cx(
        "grid grid-cols-[2rem_1fr_1fr_3.25rem] items-center gap-2 rounded-2xl p-1.5",
        set.done
          ? "bg-accent-soft"
          : current
            ? "bg-card2 ring-1 ring-accent"
            : "",
      )}
    >
      <button
        onClick={() =>
          updateSet(session.id, entry.id, set.id, { warmup: !set.warmup })
        }
        onDoubleClick={() => removeSet(session.id, entry.id, set.id)}
        title="Bấm: đánh dấu khởi động · bấm đúp: xoá set"
        className={cx(
          "h-12 rounded-lg text-sm font-bold tnum",
          set.warmup ? "text-sport" : "text-mute",
        )}
      >
        {set.warmup ? "K" : index + 1}
      </button>
      {ex?.mode === "time" ? (
        <div className="text-center text-xs text-mute">
          {ex.perSide ? "mỗi bên" : ""}
        </div>
      ) : (
        <NumInput
          value={set.weight}
          placeholder="–"
          onChange={(v) =>
            updateSet(session.id, entry.id, set.id, { weight: v })
          }
          className={box}
        />
      )}
      <NumInput
        value={set.reps}
        placeholder="–"
        onChange={(v) => updateSet(session.id, entry.id, set.id, { reps: v })}
        className={box}
      />
      <button
        onClick={toggle}
        aria-label={set.done ? "Bỏ tick" : "Xong set"}
        className={cx(
          "grid size-12 place-items-center rounded-full",
          set.done
            ? "bg-accent text-on-accent"
            : current
              ? "bg-accent/15 text-accent ring-2 ring-accent"
              : "border-2 border-line text-mute",
        )}
      >
        <Check size={22} strokeWidth={3} />
      </button>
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
      stop();
    }
  }, [left, until, stop, settings]);
  if (!until || left <= 0) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card2 p-2.5">
      <Ring value={left / total} size={52} stroke={5}>
        <span className="text-xs font-bold tnum">{formatClock(left)}</span>
      </Ring>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">Nghỉ</div>
        {next && <div className="truncate text-xs text-mute">{next}</div>}
      </div>
      <button
        onClick={() => startRest(Math.max(1, left - 15))}
        className="h-9 rounded-full bg-bg px-3 text-xs font-semibold text-sub"
      >
        −15s
      </button>
      <button
        onClick={() => startRest(left + 30)}
        className="h-9 rounded-full bg-bg px-3 text-xs font-semibold text-sub"
      >
        +30s
      </button>
      <button
        onClick={stop}
        className="h-9 rounded-full bg-bg px-3 text-xs font-semibold text-sub"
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
  const [pain, setPain] = useState<number | undefined>(session.pain);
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
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat
            k="Thời gian"
            v={formatDuration(Date.now() - (session.startedAt ?? Date.now()))}
          />
          <Stat k="Set xong" v={String(doneSets)} />
          <Stat
            k="Khối lượng"
            v={`${Math.round(tonnage).toLocaleString("vi")}kg`}
          />
        </div>
        {prs.length > 0 && (
          <div className="rounded-xl bg-accent-soft p-3 text-sm text-accent">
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
          <Label>Đau háng / chấn thương (0 = không đau)</Label>
          <Scale from={0} to={10} value={pain} onChange={setPain} />
        </div>
        <div>
          <Label>Ghi chú</Label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="w-full rounded-xl border border-line bg-bg p-3 outline-none focus:border-accent"
            placeholder="Máy bận, ngủ ít, cảm giác vai…"
          />
        </div>
        <p className="text-xs text-mute">
          Set chưa tick sẽ không được lưu. {formatDay(session.date)}
        </p>
        <Button
          variant="primary"
          className="w-full"
          onClick={() => (
            s.finishSession(session.id, {
              feel,
              pain,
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
      <div className="text-[11px] text-mute">{k}</div>
      <div className="mt-0.5 font-semibold tnum">{v}</div>
    </div>
  );
}
