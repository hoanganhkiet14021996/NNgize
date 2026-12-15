import { Pause, Plus, Trophy } from "lucide-react";
import { AppLogo } from "../components/icons";
import { useMemo, useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Bars, Sparkline } from "../components/Visual";
import {
  Button,
  Card,
  ConfirmButton,
  Empty,
  Label,
  NumInput,
  Segmented,
  Sheet,
  cx,
} from "../components/ui";
import {
  WEEKDAY_LONG,
  weekdayOf,
  diffDays,
  formatClock,
  formatShort,
  mondayOf,
  todayKey,
} from "../lib/date";
import { fmtNum } from "../lib/format";
import {
  MOVE_GROUPS,
  MUSCLE_GROUPS,
  bmi,
  checkRun,
  exerciseHistory,
  exerciseTrend,
  groupSets,
  lastPerformance,
  moveGroup,
  progressMetric,
  records,
  runTargetOn,
  sessionRecords,
  suggest,
  weeklyConsistency,
  exerciseSeries,
  weeklyRun,
  type HistoryPoint,
} from "../lib/training";
import { useStore } from "../store";
import { RunPasteSheet } from "../components/RunPasteSheet";
import { SessionEditSheet } from "../components/SessionEditSheet";
import { runKindLabel } from "../data/runKinds";
import type { BodyLog, Exercise, Session } from "../types";

type Tab = "all" | "ta" | "chay" | "body";

/**
 * Tab Tiến bộ: kỷ lục gần nhất → độ đều đặn (cột theo tuần) → Tạ / Chạy / Cơ thể.
 * Danh sách bài tạ tính từ trước tới giờ; bấm bài → biểu đồ kg / rep theo buổi hoặc tuần.
 */
export function Progress() {
  const [tab, setTab] = useState<Tab>("all");
  const [sel, setSel] = useState<string>();
  const hasData = useStore((s) => s.sessions.some((x) => x.status !== "active"));

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-2.5 text-title1 leading-none font-bold tracking-[-0.028em]">
        <AppLogo size={30} />
        Tiến bộ
      </header>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          ["all", "Tổng"],
          ["ta", "Tạ"],
          ["chay", "Chạy"],
          ["body", "Cơ thể"],
        ]}
      />

      {tab === "all" &&
        (hasData ? (
          <>
            <PrCard />
            <WeeklyBars />
          </>
        ) : (
          <Empty>Chưa có buổi nào. Tập buổi đầu tiên ở tab Hôm nay, biểu đồ sẽ hiện ở đây.</Empty>
        ))}
      {tab === "ta" && <WeightsTab onOpen={setSel} />}
      {tab === "chay" && <RunTab />}
      {tab === "body" && <BodyTab />}

      {sel && <ExerciseDetail id={sel} onClose={() => setSel(undefined)} />}
    </div>
  );
}

// ── Phần chung ──────────────────────────────────────────────────

function Seg<T extends string>(p: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
}) {
  return <Segmented {...p} />;
}

/** Ô số trong thẻ: số to, nhãn viết thường bên dưới. */
function Kpi({
  label,
  value,
  unit,
  note,
  tone,
  color,
  className,
  small,
}: {
  small?: boolean;
  label: string;
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
  tone?: "accent" | "bad" | "mute";
  color?: string;
  className?: string;
}) {
  return (
    <div className={cx("min-w-0 rounded-2xl bg-card py-3.5 text-center", small ? "px-1.5" : "px-3", className)}>
      <div className="truncate leading-none">
        <span
          className={cx("num", small ? "text-head" : "text-title2")}
          style={{ color }}
        >
          {value}
        </span>
        {unit && (
          <span className="ml-0.5 text-foot font-bold text-mute">{unit}</span>
        )}
      </div>
      <div className="mt-1.5 truncate text-callout font-semibold text-sub">
        {label}
      </div>
      {note && (
        <div
          className={cx(
            "mt-0.5 truncate text-foot font-semibold",
            tone === "accent"
              ? "text-accent"
              : tone === "bad"
                ? "text-bad"
                : "text-mute",
          )}
        >
          {note}
        </div>
      )}
    </div>
  );
}

function StatusChip({ status, flat }: { status: string; flat: number }) {
  if (status === "pr")
    return (
      <span className="rounded-full bg-pr-soft px-2.5 py-1 text-foot font-bold whitespace-nowrap text-pr">
        <Trophy size={13} className="-mt-0.5 inline" /> kỷ lục
      </span>
    );
  if (status === "stalled")
    return (
      <span className="rounded-full bg-bad-soft px-2.5 py-1 text-foot font-bold whitespace-nowrap text-bad">
        <Pause size={13} className="-mt-0.5 inline" /> đứng yên {flat} buổi
      </span>
    );
  if (status === "new")
    return (
      <span className="rounded-full bg-card2 px-2.5 py-1 text-foot font-bold whitespace-nowrap text-sub">
        mới
      </span>
    );
  return null;
}

/** Số kg gọn: 36.25 → "36.25", 60 → "60" */
const kg = (v: number) => fmtNum(v, 2);

// ── Kỷ lục gần nhất ─────────────────────────────────────────────

function PrCard() {
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const today = todayKey();
  const found = useMemo(() => {
    const list = sessions
      .filter((s) => s.type === "strength" && s.status !== "skipped")
      .sort((a, b) => b.date.localeCompare(a.date));
    for (const s of list) {
      const r = sessionRecords(sessions, s, ex);
      if (r.length) return { s, r };
    }
    return undefined;
  }, [sessions, ex]);
  if (!found) return null;
  const { s, r } = found;
  const top = r[0];
  const fresh = diffDays(s.date, today) <= 7;
  return (
    <div
      className="rounded-2xl px-5 pt-5 pb-6 text-white"
      style={{ background: "var(--hero)" }}
    >
      <div className="flex items-center gap-2 text-body font-bold text-pr">
        <Trophy size={18} /> {fresh ? "Kỷ lục mới" : "Kỷ lục gần nhất"},{" "}
        {WEEKDAY_LONG[weekdayOf(s.date)].toLowerCase()} {formatShort(s.date)}
      </div>
      <div className="mt-3 truncate text-title3 font-bold opacity-90">
        {ex(top.exerciseId)?.name}
      </div>
      <div className="mt-1 leading-none whitespace-nowrap">
        <span className="num text-huge">{kg(top.weight)}</span>
        <span className="num ml-1.5 text-title3 opacity-80">kg × {top.reps}</span>
      </div>
      {top.kind === "weight" && top.prevWeight > 0 && (
        <span
          className="mt-4 inline-block rounded-full px-3.5 py-1.5 text-body font-bold"
          style={{ background: "var(--pr)", color: "var(--hero)" }}
        >
          +{kg(top.weight - top.prevWeight)} kg so với lần trước
        </span>
      )}
      {r.length > 1 && (
        <div className="mt-3 text-callout opacity-75">
          Cùng buổi:{" "}
          {r
            .slice(1)
            .map((x) => `${ex(x.exerciseId)?.name} ${kg(x.weight)} kg`)
            .join(", ")}
        </div>
      )}
    </div>
  );
}

// ── Mỗi tuần: buổi tạ + km chạy ─────────────────────────────────

const WEEKS = 9;

/** 2 biểu đồ cột theo tuần (số ghi trên cột): buổi tạ (vạch đứt = kế hoạch tuần đó) và km chạy. */
function WeeklyBars() {
  const sessions = useStore((s) => s.sessions);
  const plan = useStore((s) => s.plan);
  const today = todayKey();
  const data = useMemo(
    () => weeklyConsistency(plan, sessions, today, WEEKS),
    [plan, sessions, today],
  );
  if (!data.length) return null;
  const mon = mondayOf(today);
  const useKm = data.some((w) => w.km > 0);
  // Ghi ngày cách 1 tuần (đếm lùi từ tuần này) cho khỏi dính chữ
  const labels = data.map((w, i) =>
    w.start === mon
      ? "nay"
      : (data.length - 1 - i) % 2 === 0
        ? formatShort(w.start)
        : "",
  );
  const now = (i: number) => data[i].start === mon;
  return (
    <div className="space-y-5 rounded-2xl bg-card p-4">
      <ColChart
        title="Buổi tạ mỗi tuần"
        note="Vạch đứt = số buổi theo kế hoạch"
        values={data.map((w) => w.lift)}
        goals={data.map((w) => w.liftPlan)}
        labels={labels}
        color="var(--accent)"
        now={now}
      />
      <ColChart
        title={useKm ? "Km chạy mỗi tuần" : "Phút chạy mỗi tuần"}
        values={data.map((w) => (useKm ? w.km : w.minutes))}
        labels={labels}
        color="var(--run)"
        now={now}
      />
    </div>
  );
}

function ColChart({
  title,
  note,
  values,
  goals,
  labels,
  color,
  now,
}: {
  title: string;
  note?: string;
  values: number[];
  goals?: number[];
  labels: string[];
  color: string;
  now: (i: number) => boolean;
}) {
  const H = 96;
  const max = Math.max(1, ...values, ...(goals ?? []));
  const h = (v: number) => (v / max) * H;
  const pad = WEEKS - values.length;
  return (
    <div>
      <div className="text-title3 font-bold">{title}</div>
      {note && <div className="text-callout text-sub">{note}</div>}
      <div className="mt-2 flex gap-1.5">
        {Array.from({ length: pad }, (_, i) => (
          <div key={"p" + i} className="flex-1" />
        ))}
        {values.map((v, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col items-center">
            <div className="relative w-full" style={{ height: H + 20 }}>
              <div
                className="absolute inset-x-0 text-center"
                style={{ bottom: h(v) + 3 }}
              >
                <span className={cx("num text-callout", !v && "text-mute")}>
                  {fmtNum(v, 1)}
                </span>
              </div>
              <i
                className="absolute inset-x-0 bottom-0 block rounded-t-[7px] rounded-b-[3px]"
                style={{
                  height: Math.max(v ? 4 : 0, h(v)),
                  background: color,
                }}
              />
              {goals && goals[i] > 0 && (
                <i
                  className="absolute -inset-x-[3px] block border-t-2 border-dashed"
                  style={{ bottom: h(goals[i]), borderColor: "var(--mute)" }}
                />
              )}
            </div>
            <span
              className={cx(
                "mt-1.5 text-foot whitespace-nowrap",
                now(i) ? "font-bold text-accent" : "font-semibold text-mute",
              )}
            >
              {labels[i] || " "}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Tạ ──────────────────────────────────────────────────────────

function WeightsTab({ onOpen }: { onOpen: (id: string) => void }) {
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const today = todayKey();
  const mon = mondayOf(today);

  // Gom theo Push / Pull / Chân / Core; trong nhóm: bài nặng (compound) lên trước
  const groups = useMemo(() => {
    const used = new Set<string>();
    for (const s of sessions)
      for (const e of s.entries)
        if (e.sets.some((x) => x.done)) used.add(e.exerciseId);
    const top = (id: string) =>
      records(exerciseHistory(sessions, id)).topWeight?.value ?? 0;
    const all = [
      ...MOVE_GROUPS.map((g) => ({ key: g.key, title: g.label, hint: g.hint })),
      { key: "other", title: "Khác", hint: "" },
    ];
    return all
      .map((g) => ({
        ...g,
        ids: [...used]
          .filter((id) => {
            const e = ex(id);
            return e && moveGroup(e) === g.key;
          })
          .sort((a, b) => top(b) - top(a)),
      }))
      .filter((g) => g.ids.length);
  }, [sessions, ex]);

  const sets = useMemo(
    () =>
      groupSets(
        sessions.filter((s) => s.date >= mon && s.date <= today),
        ex,
      ),
    [sessions, mon, today, ex],
  );

  if (!groups.length)
    return (
      <Empty>
        Chưa có buổi tạ nào. Tập buổi đầu tiên ở tab Hôm nay, tiến bộ từng bài
        sẽ hiện ở đây.
      </Empty>
    );

  const scale = Math.max(24, ...sets);
  return (
    <div className="space-y-3">
      <p className="px-0.5 text-callout text-sub">
        Tính từ trước tới giờ. Bấm vào bài để xem chi tiết.
      </p>
      {groups.map((g) => (
        <div key={g.key}>
          <div className="mb-2 flex items-baseline gap-2.5 px-0.5">
            <span className="text-head font-bold">{g.title}</span>
            <span className="text-callout text-sub">{g.hint}</span>
          </div>
          <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
            {g.ids.map((id) => (
              <ExRow key={id} id={id} onOpen={() => onOpen(id)} />
            ))}
          </div>
        </div>
      ))}

      <div className="rounded-2xl bg-card p-4">
        <div className="text-title3 font-bold">Số set mỗi nhóm cơ tuần này</div>
        <div className="mt-1 flex items-center gap-2 text-callout text-sub">
          <span
            className="inline-block h-3 w-6 rounded-[4px]"
            style={{ background: "var(--lift-2)" }}
          />
          vùng nên có: 10–20 set
        </div>
        {MUSCLE_GROUPS.map((g, i) => (
          <div
            key={g.label}
            className="mt-3 grid grid-cols-[84px_1fr_34px] items-center gap-2.5 text-callout"
          >
            <span className="text-sub">{g.label}</span>
            <div className="relative h-3.5 rounded-full bg-line">
              <i
                className="absolute inset-y-0"
                style={{
                  left: `${(10 / scale) * 100}%`,
                  width: `${(Math.min(10, scale - 10) / scale) * 100}%`,
                  background: "var(--lift-2)",
                }}
              />
              <span
                className="absolute inset-y-0 left-0 rounded-full"
                style={{
                  width: `${(Math.min(sets[i], scale) / scale) * 100}%`,
                  background:
                    sets[i] >= 10
                      ? "var(--accent)"
                      : "var(--lift-b)",
                }}
              />
            </div>
            <span className="num text-right text-head">
              {fmtNum(sets[i])}
            </span>
          </div>
        ))}
        <p className="mt-3 text-foot text-sub">
          Cơ chính tính 1 set, cơ phụ tính ½ set.
        </p>
      </div>
    </div>
  );
}

/** Giá trị hiển thị chính của 1 bài: tạ → "62.5 kg × 8", khác → "12 rep" / "45 giây" */
function bestText(e: Exercise | undefined, hist: HistoryPoint[]) {
  const r = records(hist);
  if (e?.mode === "weight" && r.topWeight)
    return {
      v: kg(r.topWeight.value),
      u: `kg × ${r.topWeight.reps}`,
    };
  return {
    v: String(r.bestReps?.value ?? 0),
    u: e?.mode === "time" ? "giây" : "rep",
  };
}

function ExRow({ id, onOpen }: { id: string; onOpen: () => void }) {
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const e = ex(id);
  const hist = useMemo(() => exerciseHistory(sessions, id), [sessions, id]);
  const mode = e?.mode ?? "weight";
  const trend = exerciseTrend(hist, mode);
  const best = bestText(e, hist);
  const series = hist.map((h) =>
    mode === "weight" ? h.topWeight : h.bestReps,
  );
  const delta = series.length > 1 ? series[series.length - 1] - series[0] : 0;
  const unit = mode === "weight" ? " kg" : mode === "time" ? "s" : " rep";
  const bad = trend.status === "stalled";
  return (
    <button
      onClick={onOpen}
      className="grid w-full grid-cols-[1fr_76px] items-center gap-3 px-4 py-3.5 text-left active:bg-card2"
    >
      <div className="min-w-0">
        <div className="truncate text-body font-bold">{e?.name ?? id}</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span className="leading-none whitespace-nowrap">
            <span className="num text-title2">{best.v}</span>
            <span className="num ml-1.5 text-head text-sub">{best.u}</span>
          </span>
          <StatusChip status={trend.status} flat={trend.flat} />
        </div>
      </div>
      <div className="text-right">
        <Sparkline
          values={series}
          width={76}
          height={32}
          color={bad ? "var(--bad)" : "var(--accent)"}
        />
        <div
          className={cx(
            "mt-1 text-body font-bold",
            delta > 0 ? "text-accent" : bad ? "text-bad" : "text-mute",
          )}
        >
          {series.length < 2
            ? `${hist.length} buổi`
            : delta > 0
              ? `+${fmtNum(delta, 2)}${unit}`
              : delta < 0
                ? `${fmtNum(delta, 2)}${unit}`
                : "±0"}
        </div>
      </div>
    </button>
  );
}

// ── Chạy ────────────────────────────────────────────────────────

function RunTab() {
  const sessions = useStore((s) => s.sessions);
  const today = todayKey();
  const weeks = 12;
  const data = useMemo(
    () => weeklyRun(sessions, today, weeks),
    [sessions, today, weeks],
  );
  const hasKm = data.some((w) => w.km > 0);
  const [unit, setUnit] = useState<"min" | "km">("min");
  const u = hasKm ? unit : "min";
  const cur = data[data.length - 1];
  const stats = {
    runMinutes: data.reduce((a, w) => a + w.minutes, 0),
    runKm: Math.round(data.reduce((a, w) => a + w.km, 0) * 10) / 10,
  };
  const runs = sessions.filter(
    (s) =>
      s.type === "run" &&
      (s.status === "done" || s.status === "partial") &&
      s.date >= data[0].start,
  ).length;

  if (!data.some((w) => w.count))
    return (
      <div className="space-y-3">
        <Empty>
          Chưa có buổi chạy nào. Ghi buổi chạy ở tab Hôm nay (số phút, km nếu
          có).
        </Empty>
        <PasteRuns />
      </div>
    );

  const step = Math.ceil(data.length / 8);
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-card p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-head font-bold">Tuần này</div>
            <div className="leading-none">
              <span className="num text-big">
                {fmtNum(cur.minutes, 0)}
              </span>
              <span className="num ml-1 text-head text-mute">phút</span>
              {cur.km > 0 && (
                <>
                  <span className="num ml-3 text-title2">
                    {fmtNum(cur.km)}
                  </span>
                  <span className="num ml-1 text-head text-mute">km</span>
                </>
              )}
            </div>
          </div>
          <span className="rounded-full bg-run-soft px-3 py-1 text-callout font-bold text-run">
            {cur.count} buổi
          </span>
        </div>
        {hasKm && (
          <div className="mt-3 w-40">
            <Seg
              value={unit}
              onChange={setUnit}
              options={[
                ["min", "Phút"],
                ["km", "Km"],
              ]}
            />
          </div>
        )}
        <div className="mt-3">
          <Bars
            values={data.map((w) => (u === "km" ? w.km : w.minutes))}
            labels={data.map((w, i) =>
              (data.length - 1 - i) % step === 0 ? formatShort(w.start) : "",
            )}
            dim={(i) => i < data.length - 1}
            height={90}
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Kpi
          label="Tổng phút"
          value={fmtNum(stats.runMinutes, 0)}
          note="12 tuần"
        />
        <Kpi
          label="Tổng km"
          value={stats.runKm ? fmtNum(stats.runKm) : "–"}
          note="12 tuần"
        />
        <Kpi label="Số buổi" value={runs} note={`${data.length} tuần`} />
      </div>
      <RunTrend />
      <RunList />
      <PasteRuns />
    </div>
  );
}

function PasteRuns() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="w-full" onClick={() => setOpen(true)}>
        Dán từ Claude
      </Button>
      {open && <RunPasteSheet onClose={() => setOpen(false)} />}
    </>
  );
}

const savedRuns = (sessions: Session[]) =>
  sessions
    .filter((s) => s.type === "run" && (s.status === "done" || s.status === "partial"))
    .sort((a, b) => a.date.localeCompare(b.date));

/** Pace / nhịp tim 8 buổi chạy gần nhất. Pace: càng cao = càng nhanh. */
function RunTrend() {
  const sessions = useStore((s) => s.sessions);
  const [by, setBy] = useState<"pace" | "hr">("pace");
  const data = savedRuns(sessions)
    .map((s) => ({ d: formatShort(s.date), v: by === "pace" ? s.run?.paceSec : s.run?.hr }))
    .filter((x): x is { d: string; v: number } => !!x.v)
    .slice(-8);
  const show = (v: number) => (by === "pace" ? formatClock(v) : String(v));
  return (
    <div className="rounded-2xl bg-card p-4">
      <Segmented
        value={by}
        onChange={setBy}
        options={[
          ["pace", "Pace"],
          ["hr", "Nhịp tim"],
        ]}
      />
      {data.length < 2 ? (
        <div className="py-6 text-center text-callout text-sub">
          Cần ít nhất 2 buổi có {by === "pace" ? "pace" : "nhịp tim"} để vẽ biểu đồ.
        </div>
      ) : (
        <>
          <div className="mt-3 h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ left: 18, right: 18, top: 24, bottom: 4 }}>
                <XAxis
                  dataKey="d"
                  tick={{ fill: "var(--sub)", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis hide reversed={by === "pace"} domain={["dataMin - 5", "dataMax + 5"]} />
                <Area
                  type="monotone"
                  dataKey="v"
                  fill="none"
                  stroke="var(--run)"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                  dot={{ r: 3.5, fill: "var(--run)", fillOpacity: 1, stroke: "var(--card)", strokeWidth: 1.5 }}
                >
                  <LabelList
                    dataKey="v"
                    position="top"
                    offset={9}
                    formatter={(v) => show(Number(v))}
                    style={{ fill: "var(--ink)", fontSize: 13, fontWeight: 700 }}
                  />
                </Area>
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {by === "pace" && (
            <div className="text-center text-foot text-sub">Điểm càng cao là chạy càng nhanh</div>
          )}
        </>
      )}
    </div>
  );
}

/** Các buổi chạy gần nhất: pace, nhịp tim, so với mục tiêu theo lịch. Bấm để xem từng km / sửa. */
function RunList() {
  const sessions = useStore((s) => s.sessions);
  const plan = useStore((s) => s.plan);
  const [n, setN] = useState(8);
  const [edit, setEdit] = useState<string>();
  const list = savedRuns(sessions).reverse();
  return (
    <div className="rounded-2xl bg-card px-4 pt-4 pb-1">
      <div className="text-title3 font-bold">Các buổi chạy</div>
      <div className="divide-y divide-line">
        {list.slice(0, n).map((s) => {
          const c = checkRun(runTargetOn(plan, s.date), s.run);
          const kind = runKindLabel(s.run?.kind);
          return (
            <button
              key={s.id}
              onClick={() => setEdit(s.id)}
              className="flex w-full items-center gap-3 py-3 text-left active:opacity-70"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-body font-semibold">
                  {formatShort(s.date)} {kind ?? s.title}
                </div>
                <div className={cx("text-callout", c && !c.ok ? "font-semibold text-bad" : "text-sub")}>
                  {c?.text ??
                    (s.run?.km || s.run?.minutes
                      ? `${s.run.minutes ? `${fmtNum(s.run.minutes, 0)} phút` : ""}`
                      : "Chưa có số liệu")}
                </div>
              </div>
              <RunNum v={s.run?.km && fmtNum(s.run.km)} unit="km" />
              <RunNum v={s.run?.paceSec && formatClock(s.run.paceSec)} unit="/km" />
              <RunNum v={s.run?.hr} unit="bpm" />
            </button>
          );
        })}
      </div>
      {list.length > n && (
        <Button variant="ghost" className="w-full" onClick={() => setN(n + 12)}>
          Xem thêm
        </Button>
      )}
      {edit && <SessionEditSheet id={edit} onClose={() => setEdit(undefined)} openWorkout={() => {}} />}
    </div>
  );
}

function RunNum({ v, unit }: { v?: string | number; unit: string }) {
  return (
    <div className="w-11 shrink-0 text-center leading-tight">
      <div className={cx("num text-head", !v && "text-mute")}>{v || "–"}</div>
      <div className="text-foot text-sub">{unit}</div>
    </div>
  );
}

// ── Cơ thể (InBody) ─────────────────────────────────────────────

function BodyTab() {
  const body = useStore((s) => s.body);
  const height = useStore((s) => s.settings.heightCm);
  const [edit, setEdit] = useState<BodyLog | "new">();
  const last = body[body.length - 1];
  const prev = body[body.length - 2];

  const tile = (
    label: string,
    key: "weight" | "muscle" | "fatPct" | "bmi",
    unit: string,
    good: 1 | -1 | 0,
  ) => {
    const val = (b?: BodyLog) =>
      !b ? undefined : key === "bmi" ? bmi(b.weight, height) : b[key];
    const v = val(last);
    const p = val(prev);
    const d = v !== undefined && p !== undefined ? v - p : undefined;
    const series = body
      .map((b) => val(b))
      .filter((x): x is number => x !== undefined);
    const tone =
      d === undefined || d === 0 || good === 0
        ? "mute"
        : d * good > 0
          ? "accent"
          : "bad";
    return (
      <div className="rounded-2xl bg-card p-4">
        <div className="text-callout font-semibold text-sub">{label}</div>
        <div className="mt-0.5 leading-none">
          <span className="num text-title2">
            {v === undefined ? "–" : fmtNum(v)}
          </span>
          {v !== undefined && (
            <span className="ml-1 text-body font-semibold text-sub">
              {unit}
            </span>
          )}
        </div>
        <div
          className={cx(
            "mt-1.5 text-foot font-semibold",
            tone === "accent"
              ? "text-accent"
              : tone === "bad"
                ? "text-bad"
                : "text-mute",
          )}
        >
          {d === undefined
            ? key === "bmi" && !height
              ? "cần chiều cao"
              : "—"
            : `${d > 0 ? "▲ +" : d < 0 ? "▼ " : "±"}${fmtNum(d)} so với lần trước`}
        </div>
        <div className="mt-1.5">
          <Sparkline
            values={series}
            height={24}
            color="var(--accent)"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {!last ? (
        <Empty>
          Ghi chỉ số cơ thể mỗi lần đo (vd. InBody hằng tháng): cân nặng, khối
          cơ, % mỡ. App tự tính BMI và so với lần trước.
        </Empty>
      ) : (
        <>
          <div className="px-0.5 text-callout text-sub">
            Lần đo gần nhất {formatShort(last.date)}
            {prev && `, so với ${formatShort(prev.date)}`}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {tile("Cân nặng", "weight", "kg", 0)}
            {tile("Khối cơ (SMM)", "muscle", "kg", 1)}
            {tile("Mỡ (PBF)", "fatPct", "%", -1)}
            {tile("BMI", "bmi", "", 0)}
          </div>
          {last.weight && last.fatPct !== undefined && (
            <div className="px-0.5 text-callout text-sub">
              Khối mỡ ≈{" "}
              <b className="tnum">
                {fmtNum((last.weight * last.fatPct) / 100)} kg
              </b>
              , khối không mỡ ≈{" "}
              <b className="tnum">
                {fmtNum(last.weight * (1 - last.fatPct / 100))} kg
              </b>
            </div>
          )}
        </>
      )}

      <Button variant="primary" className="w-full" onClick={() => setEdit("new")}>
        <Plus size={16} /> Thêm lần đo
      </Button>

      {body.length > 0 && (
        <div className="rounded-2xl bg-card px-3.5 py-1">
          {[...body].reverse().map((b) => (
            <button
              key={b.id}
              onClick={() => setEdit(b)}
              className="flex w-full justify-between gap-3 border-b border-line py-2.5 text-left text-foot last:border-0"
            >
              <span className="text-sub">{formatShort(b.date)}</span>
              <span className="tnum">
                {[
                  b.weight !== undefined && `${fmtNum(b.weight)} kg`,
                  b.muscle !== undefined && `cơ ${fmtNum(b.muscle)}`,
                  b.fatPct !== undefined && `mỡ ${fmtNum(b.fatPct)}%`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </button>
          ))}
        </div>
      )}

      {edit && (
        <BodySheet
          log={edit === "new" ? undefined : edit}
          onClose={() => setEdit(undefined)}
        />
      )}
    </div>
  );
}

function BodySheet({ log, onClose }: { log?: BodyLog; onClose: () => void }) {
  const save = useStore((s) => s.saveBody);
  const del = useStore((s) => s.deleteBody);
  const setSettings = useStore((s) => s.setSettings);
  const heightCm = useStore((s) => s.settings.heightCm);
  const [f, setF] = useState<Omit<BodyLog, "id">>(
    log ?? { date: todayKey() },
  );
  const [h, setH] = useState(heightCm);
  const field = (
    label: string,
    unit: string,
    value: number | undefined,
    set: (v?: number) => void,
  ) => (
    <label className="block">
      <span className="text-foot font-semibold text-sub">
        {label} <span className="text-mute/70">({unit})</span>
      </span>
      <NumInput value={value} onChange={set} className="mt-1" />
    </label>
  );
  const empty =
    f.weight === undefined && f.muscle === undefined && f.fatPct === undefined;
  return (
    <Sheet
      open
      onClose={onClose}
      title={log ? "Sửa lần đo" : "Thêm lần đo"}
      dismissOnBackdrop={false}
    >
      <div className="space-y-3">
        <label className="block">
          <span className="text-foot font-semibold text-sub">Ngày đo</span>
          <input
            type="date"
            value={f.date}
            onChange={(e) => e.target.value && setF({ ...f, date: e.target.value })}
            className="mt-1 h-11 w-full rounded-xl bg-bg px-3 outline-none focus:ring-2 focus:ring-accent"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          {field("Cân nặng", "kg", f.weight, (v) => setF({ ...f, weight: v }))}
          {field("Khối cơ xương SMM", "kg", f.muscle, (v) =>
            setF({ ...f, muscle: v }),
          )}
          {field("Tỉ lệ mỡ PBF", "%", f.fatPct, (v) =>
            setF({ ...f, fatPct: v }),
          )}
          {field("Chiều cao", "cm", h, setH)}
        </div>
        <p className="text-foot text-sub">
          Trên phiếu InBody: <b>Weight</b>, <b>SMM</b> (Skeletal Muscle Mass),{" "}
          <b>PBF</b> (Percent Body Fat). Chiều cao nhập 1 lần, dùng để tính
          BMI.
        </p>
        <Button
          variant="primary"
          className="w-full"
          disabled={empty}
          onClick={() => {
            save({ ...f, id: log?.id });
            if (h !== heightCm) setSettings({ heightCm: h });
            onClose();
          }}
        >
          Lưu
        </Button>
        {log && (
          <ConfirmButton
            className="w-full"
            onConfirm={() => {
              del(log.id);
              onClose();
            }}
          >
            Xoá lần đo này
          </ConfirmButton>
        )}
      </div>
    </Sheet>
  );
}

// ── Chi tiết 1 bài ──────────────────────────────────────────────

function ExerciseDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const sessions = useStore((s) => s.sessions);
  const plan = useStore((s) => s.plan);
  const ex = useStore((s) => s.ex);
  const e = ex(id);
  const hist = useMemo(() => exerciseHistory(sessions, id), [sessions, id]);
  const rec = records(hist);
  const isWeight = e?.mode === "weight";
  const mode = e?.mode ?? "weight";
  const [metric, setMetric] = useState<"kg" | "reps">(
    isWeight ? "kg" : "reps",
  );
  const [by, setBy] = useState<"session" | "week">("session");
  const unitTxt = metric === "kg" ? "kg" : mode === "time" ? "giây" : "rep";

  const item = plan.days.flatMap((d) => d.items).find((i) => i.exerciseId === id);
  const sug = useMemo(() => {
    if (!e) return undefined;
    const last = lastPerformance(sessions, id);
    return suggest(e, item ?? { sets: 3, repMin: 8, repMax: 12 }, last);
  }, [e, sessions, id, item]);

  // Mốc tăng tạ kế tiếp (double progression): đủ rep tối đa ở mọi set → +bước tạ
  const nextUp =
    e && isWeight && e.increment > 0 && sug?.weight && sug.progress !== "up"
      ? {
          at: sug.weight,
          weight: sug.weight + e.increment,
          inc: e.increment,
          reps: (item?.repMax || item?.repMin) ?? 12,
          sets: item?.sets ?? 3,
        }
      : undefined;

  // Đánh dấu buổi lập kỷ lục (vượt mọi buổi trước)
  const prDates = useMemo(() => {
    const out = new Set<string>();
    let best = 0;
    hist.forEach((h, i) => {
      const v = progressMetric(h, mode);
      if (i > 0 && v > best) out.add(h.date);
      best = Math.max(best, v);
    });
    return out;
  }, [hist, mode]);

  const series = useMemo(
    () => exerciseSeries(hist, by, metric),
    [hist, by, metric],
  );
  const data = series.map((p) => ({
    d: formatShort(p.date),
    v: metric === "kg" ? p.kg : p.reps,
    // nhãn phụ dưới số: kg → "× 8", rep → "60 kg"
    sub: metric === "kg" ? `×${p.reps}` : p.kg ? `${kg(p.kg)}kg` : "",
    pr: by === "session" && prDates.has(p.date),
  }));
  const from = data[0];
  const to = data[data.length - 1];
  const delta = from && to ? to.v - from.v : 0;
  const showLabels = data.length <= 10;
  // Thêm khoảng trống trên/dưới để nhãn số không bị cắt
  const vals = data.map((x) => x.v);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const padY = Math.max(1, (hi - lo) * 0.2);
  // Mốc trục tròn: kg bước 5 (hoặc 1 khi dao động nhỏ), rep bước 1
  const stepY = metric === "kg" && hi - lo >= 6 ? 5 : 1;
  const yLo = Math.max(0, Math.floor((lo - padY) / stepY) * stepY);
  const yHi = Math.ceil((hi + padY) / stepY) * stepY;

  return (
    <Sheet open onClose={onClose} title={e?.name}>
      <div className="space-y-3">
        {sug && sug.progress !== "new" && (
          <div className="flex items-start gap-3 rounded-2xl bg-accent-soft p-4">
            <span className="text-title1">🎯</span>
            <div className="min-w-0">
              <div className="text-callout font-semibold text-sub">Gợi ý buổi tới</div>
              <div className="leading-tight">
                <span className="num text-title2">
                  {sug.weight ? `${kg(sug.weight)} kg × ` : ""}
                  {sug.reps}
                  {mode === "time" ? " giây" : " rep"}
                </span>
                {sug.progress === "up" && (
                  <span className="ml-2 text-body font-bold text-accent">
                    ▲ tăng
                  </span>
                )}
              </div>
              <div className="mt-1 text-callout text-sub">{sug.reason}</div>
              {nextUp && (
                <div className="mt-2 text-callout font-semibold text-accent">
                  📈 Lần tăng tạ tới: {kg(nextUp.weight)} kg (+{kg(nextUp.inc)}) khi
                  đủ {nextUp.reps} rep × {nextUp.sets} set ở {kg(nextUp.at)} kg
                </div>
              )}
            </div>
          </div>
        )}

        <Card>
          {from && to && (
            <div className="mb-3">
              <div className="text-callout font-semibold text-sub">
                {by === "session" ? "Buổi đầu" : "Tuần đầu"} ({from.d}) → gần nhất
                ({to.d})
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 leading-none">
                <span className="num text-title2 text-sub">{fmtNum(from.v, 2)}</span>
                <span className="text-head text-mute">→</span>
                <span className="num text-big">{fmtNum(to.v, 2)}</span>
                <span className="num text-head text-sub">{unitTxt}</span>
                {data.length > 1 && (
                  <span
                    className={cx(
                      "ml-1 self-center rounded-full px-2.5 py-1 text-body font-bold",
                      delta > 0
                        ? "bg-accent-soft text-accent"
                        : delta < 0
                          ? "bg-bad-soft text-bad"
                          : "bg-card2 text-sub",
                    )}
                  >
                    {delta > 0 ? "+" : delta < 0 ? "" : "±"}
                    {fmtNum(delta, 2)} {unitTxt}
                  </span>
                )}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            {isWeight && (
              <div className="w-[42%]">
                <Seg
                  value={metric}
                  onChange={setMetric}
                  options={[
                    ["kg", "Kg"],
                    ["reps", "Rep"],
                  ]}
                />
              </div>
            )}
            <div className="flex-1">
              <Seg
                value={by}
                onChange={setBy}
                options={[
                  ["session", "Theo buổi"],
                  ["week", "Theo tuần"],
                ]}
              />
            </div>
          </div>
          <div className="mt-3 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data}
                margin={{ left: -14, right: 14, top: 22, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="exFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis
                  dataKey="d"
                  tick={{ fill: "var(--sub)", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fill: "var(--sub)", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={metric === "kg"}
                  domain={[yLo, yHi]}
                  tickCount={4}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--card2)",
                    border: "1px solid var(--line)",
                    borderRadius: 12,
                  }}
                  labelStyle={{ color: "var(--sub)" }}
                  formatter={(v, _n, p) => [
                    `${fmtNum(Number(v), 2)} ${unitTxt}  ${(p?.payload as { sub?: string })?.sub ?? ""}`,
                    metric === "kg" ? "Tạ nặng nhất" : "Số rep",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="v"
                  fill="url(#exFill)"
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                  dot={(p: { cx?: number; cy?: number; index?: number }) => (
                    <circle
                      key={p.index}
                      cx={p.cx}
                      cy={p.cy}
                      r={data[p.index ?? 0]?.pr ? 5 : 3.5}
                      fill={
                        data[p.index ?? 0]?.pr ? "var(--pr)" : "var(--accent)"
                      }
                      stroke="var(--card)"
                      strokeWidth={1.5}
                    />
                  )}
                >
                  {showLabels && (
                    <LabelList
                      dataKey="v"
                      position="top"
                      offset={9}
                      formatter={(v: unknown) => fmtNum(Number(v), 2)}
                      style={{
                        fill: "var(--ink)",
                        fontSize: 13,
                        fontWeight: 800,
                      }}
                    />
                  )}
                </Area>
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {by === "session" && metric === "kg" && prDates.size > 0 && (
            <div className="mt-1 text-foot text-sub">
              <span className="text-pr">●</span> buổi lập kỷ lục
            </div>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {isWeight ? (
              <>
                <Kpi
                  className="bg-card2" small
                  label="Nặng nhất"
                  value={rec.topWeight ? kg(rec.topWeight.value) : "–"}
                  unit="kg"
                  note={rec.topWeight ? `× ${rec.topWeight.reps} rep` : undefined}
                />
                <Kpi
                  className="bg-card2" small
                  label="1RM ước"
                  value={rec.bestE1rm ? fmtNum(rec.bestE1rm.value) : "–"}
                  unit="kg"
                />
                <Kpi className="bg-card2" small label="Số buổi" value={hist.length} />
              </>
            ) : (
              <>
                <Kpi
                  className="bg-card2" small
                  label="Tốt nhất"
                  value={rec.bestReps?.value ?? "–"}
                  unit={mode === "time" ? "giây" : "rep"}
                />
                <Kpi className="bg-card2" small label="Số buổi" value={hist.length} />
                <Kpi
                  className="bg-card2" small
                  label="Tăng"
                  value={`${delta > 0 ? "+" : ""}${fmtNum(delta)}`}
                  color={delta > 0 ? "var(--accent)" : undefined}
                />
              </>
            )}
          </div>
        </Card>
        <Card>
          <Label>Lịch sử</Label>
          <div className="divide-y divide-line">
            {[...hist]
              .reverse()
              .slice(0, 20)
              .map((h) => (
                <div
                  key={h.date + h.volume}
                  className="flex items-center justify-between gap-3 py-2 text-foot"
                >
                  <span className="text-sub">{formatShort(h.date)}</span>
                  <span className="num text-right text-body font-semibold">
                    {h.sets
                      .map((x) =>
                        isWeight ? `${kg(x.weight ?? 0)}×${x.reps}` : x.reps,
                      )
                      .join(" · ")}
                    {prDates.has(h.date) && " 🏆"}
                  </span>
                </div>
              ))}
          </div>
        </Card>
      </div>
    </Sheet>
  );
}
