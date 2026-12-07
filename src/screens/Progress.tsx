import { Plus, Trophy } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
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
  Sheet,
  cx,
} from "../components/ui";
import {
  WEEK_ORDER,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  weekdayOf,
  addDays,
  diffDays,
  formatShort,
  mondayOf,
  todayKey,
} from "../lib/date";
import { fmtNum } from "../lib/format";
import {
  MOVE_GROUPS,
  MUSCLE_GROUPS,
  bmi,
  dayStatus,
  exerciseHistory,
  exerciseTrend,
  fullWeekStreak,
  groupSets,
  lastPerformance,
  moveGroup,
  progressMetric,
  rangeStats,
  records,
  sessionRecords,
  suggest,
  weeklyRun,
  type HistoryPoint,
} from "../lib/training";
import { useStore } from "../store";
import type { BodyLog, Exercise } from "../types";

type Range = "4" | "12" | "all";
type Tab = "ta" | "chay" | "body";

/**
 * Tab Tiến bộ.
 * - Khoảng thời gian (4 / 12 tuần / tất cả) chỉ áp cho phần tổng quan + biểu đồ chạy.
 * - Danh sách bài tạ luôn tính từ trước tới giờ (kỷ lục, đứng yên).
 */
export function Progress() {
  const sessions = useStore((s) => s.sessions);
  const plan = useStore((s) => s.plan);
  const ex = useStore((s) => s.ex);
  const today = todayKey();
  const mon = mondayOf(today);
  const [range, setRange] = useState<Range>("12");
  const [tab, setTab] = useState<Tab>("ta");
  const [sel, setSel] = useState<string>();

  const first = useMemo(
    () =>
      sessions.reduce<string | undefined>(
        (a, s) => (!a || s.date < a ? s.date : a),
        undefined,
      ),
    [sessions],
  );
  const startMon =
    range === "4"
      ? addDays(mon, -21)
      : range === "12"
        ? addDays(mon, -77)
        : mondayOf(first && first < mon ? first : mon);
  // Không tính những ngày trước buổi đầu tiên (chưa dùng app → không phải "bỏ lỡ")
  const start = first && first > startMon ? first : startMon;
  // Số tuần thật sự có dữ liệu trong khoảng (từ tuần của buổi đầu tiên)
  const weeks = Math.min(52, diffDays(mondayOf(start), mon) / 7 + 1);

  const stats = useMemo(
    () => rangeStats(plan, sessions, start, today, ex),
    [plan, sessions, start, today, ex],
  );

  return (
    <div className="space-y-5">
      <header className="text-[27px] leading-tight font-extrabold tracking-tight">
        Tiến bộ
      </header>

      <Seg
        value={range}
        onChange={setRange}
        options={[
          ["4", "4 tuần"],
          ["12", "12 tuần"],
          ["all", "Tất cả"],
        ]}
      />

      {/* 3 con số đặt thẳng trên nền, ngăn bằng vạch mảnh */}
      <div className="grid grid-cols-3 divide-x-[1.5px] divide-line text-center">
        <Stat
          v={stats.done}
          unit={stats.planned ? `/${stats.planned}` : undefined}
          k="buổi tập"
        />
        <Stat v={stats.prs} k="kỷ lục" color="var(--pr)" />
        {stats.runKm > 0 ? (
          <Stat v={fmtNum(stats.runKm)} unit="km" k="chạy" color="var(--run)" />
        ) : (
          <Stat
            v={fmtNum(stats.runMinutes, 0)}
            unit="phút"
            k="chạy"
            color="var(--run)"
          />
        )}
      </div>

      <PrCard />

      <Heatmap startMon={mondayOf(start)} weeks={weeks} start={start} />

      <div className="flex gap-6 border-b-[1.5px] border-line px-0.5 pt-1">
        {(
          [
            ["ta", "Tạ"],
            ["chay", "Chạy"],
            ["body", "Cơ thể"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cx(
              "pb-2.5 text-[16px] font-extrabold",
              tab === k
                ? "text-ink shadow-[inset_0_-3px_0_var(--accent)]"
                : "text-mute",
            )}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === "ta" && <WeightsTab onOpen={setSel} />}
      {tab === "chay" && (
        <RunTab weeks={Math.max(4, Math.min(26, weeks))} stats={stats} />
      )}
      {tab === "body" && <BodyTab />}

      {sel && <ExerciseDetail id={sel} onClose={() => setSel(undefined)} />}
    </div>
  );
}

// ── Phần chung ──────────────────────────────────────────────────

function Seg<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
}) {
  return (
    <div className="flex gap-0.5 rounded-full bg-line p-1">
      {options.map(([k, l]) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          className={cx(
            "flex-1 rounded-full py-2 text-[14px] font-bold",
            value === k ? "bg-card text-accent shadow-sm" : "text-sub",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

/** Số to + nhãn bên dưới (không khung). */
function Stat({
  v,
  unit,
  k,
  color,
}: {
  v: ReactNode;
  unit?: string;
  k: string;
  color?: string;
}) {
  return (
    <div className="min-w-0 px-1">
      <div className="truncate leading-none" style={{ color }}>
        <span className="num text-[32px]">{v}</span>
        {unit && (
          <span className="ml-0.5 text-lg font-bold text-mute">{unit}</span>
        )}
      </div>
      <div className="mt-1.5 text-[14px] font-semibold text-sub">{k}</div>
    </div>
  );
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
    <div className={cx("min-w-0 rounded-3xl bg-card py-3.5 text-center", small ? "px-1.5" : "px-3", className)}>
      <div className="truncate leading-none">
        <span
          className={cx("num", small ? "text-[19px]" : "text-[25px]")}
          style={{ color }}
        >
          {value}
        </span>
        {unit && (
          <span className="ml-0.5 text-sm font-bold text-mute">{unit}</span>
        )}
      </div>
      <div className="mt-1.5 truncate text-[14px] font-semibold text-sub">
        {label}
      </div>
      {note && (
        <div
          className={cx(
            "mt-0.5 truncate text-sm font-semibold",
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
      <span className="rounded-full bg-pr-soft px-2.5 py-1 text-sm font-bold whitespace-nowrap text-pr">
        🏆 kỷ lục
      </span>
    );
  if (status === "stalled")
    return (
      <span className="rounded-full bg-bad-soft px-2.5 py-1 text-sm font-bold whitespace-nowrap text-bad">
        ⏸ đứng yên {flat} buổi
      </span>
    );
  if (status === "new")
    return (
      <span className="rounded-full bg-card2 px-2.5 py-1 text-sm font-bold whitespace-nowrap text-sub">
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
      className="rounded-[32px] px-5 pt-5 pb-6 text-white"
      style={{ background: "var(--hero)" }}
    >
      <div className="flex items-center gap-2 text-base font-bold text-pr">
        <Trophy size={18} /> {fresh ? "Kỷ lục mới" : "Kỷ lục gần nhất"},{" "}
        {WEEKDAY_LONG[weekdayOf(s.date)].toLowerCase()} {formatShort(s.date)}
      </div>
      <div className="mt-3 truncate text-xl font-bold opacity-90">
        {ex(top.exerciseId)?.name}
      </div>
      <div className="mt-1 leading-none whitespace-nowrap">
        <span className="num text-[50px]">{kg(top.weight)}</span>
        <span className="num ml-1.5 text-[20px] opacity-80">kg × {top.reps}</span>
      </div>
      {top.kind === "weight" && top.prevWeight > 0 && (
        <span
          className="mt-4 inline-block rounded-full px-3.5 py-1.5 text-base font-bold"
          style={{ background: "var(--pr)", color: "var(--hero)" }}
        >
          +{kg(top.weight - top.prevWeight)} kg so với lần trước
        </span>
      )}
      {r.length > 1 && (
        <div className="mt-3 text-[14px] opacity-75">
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

// ── Độ đều đặn ──────────────────────────────────────────────────

function Heatmap({
  startMon,
  weeks,
  start,
}: {
  startMon: string;
  weeks: number;
  start: string;
}) {
  const sessions = useStore((s) => s.sessions);
  const plan = useStore((s) => s.plan);
  const today = todayKey();
  const cellH = weeks <= 6 ? 22 : weeks <= 14 ? 16 : 10;
  const streak = useMemo(
    () => fullWeekStreak(plan, sessions, today, start),
    [plan, sessions, today, start],
  );
  const cells = useMemo(() => {
    const out: { date: string; c: string; border?: boolean }[] = [];
    for (let d = 0; d < 7; d++)
      for (let w = 0; w < weeks; w++) {
        const date = addDays(startMon, w * 7 + d);
        if (date > today || date < start) {
          out.push({ date, c: "transparent", border: date > today });
          continue;
        }
        const st = dayStatus(plan, sessions, date, today);
        const ds = st.sessions.filter(
          (s) => s.status === "done" || s.status === "partial",
        );
        // Màu theo loại: có tạ = cổ vịt, chỉ chạy/đá banh = xanh dương
        out.push({
          date,
          c: ds.some((s) => s.type === "strength")
            ? "var(--accent)"
            : ds.length
              ? "var(--run)"
              : st.state === "missed" || st.state === "skipped"
                ? "var(--bad-soft)"
                : "var(--line)",
        });
      }
    return out;
  }, [plan, sessions, startMon, weeks, start, today]);

  return (
    <div className="rounded-3xl bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xl font-extrabold">Độ đều đặn</div>
        {streak > 0 && (
          <span className="text-base font-bold text-accent">
            🔥 {streak} tuần liền
          </span>
        )}
      </div>
      <div className="mt-3 flex gap-1.5">
        <div className="flex flex-col justify-between py-px text-xs leading-none font-semibold text-mute">
          {WEEK_ORDER.map((d) => (
            <span
              key={d}
              style={{ height: cellH }}
              className="flex items-center"
            >
              {d === 1 || d === 0 ? WEEKDAY_SHORT[d] : ""}
            </span>
          ))}
        </div>
        <div
          className="grid flex-1 gap-1"
          style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
        >
          {cells.map((x) => (
            <i
              key={x.date}
              className="block rounded-md"
              style={{
                height: cellH,
                background: x.c,
                border: x.border ? "1.5px dashed var(--line)" : undefined,
              }}
            />
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between text-sm font-semibold text-sub">
        <span>từ {formatShort(startMon)}</span>
        <span className="flex items-center gap-1">
          <Dot c="var(--accent)" /> tạ
          <Dot c="var(--run)" /> chạy
          <Dot c="var(--bad-soft)" /> bỏ lỡ
        </span>
      </div>
    </div>
  );
}

const Dot = ({ c }: { c: string }) => (
  <i
    className="ml-2 inline-block size-3 rounded-[4px]"
    style={{ background: c }}
  />
);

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
      <p className="px-0.5 text-[14px] text-sub">
        Tính từ trước tới giờ. Bấm vào bài để xem chi tiết.
      </p>
      {groups.map((g) => (
        <div key={g.key}>
          <div className="mb-2 flex items-baseline gap-2.5 px-0.5">
            <span className="text-[18px] font-extrabold">{g.title}</span>
            <span className="text-[14px] text-sub">{g.hint}</span>
          </div>
          <div className="divide-y divide-line overflow-hidden rounded-3xl bg-card">
            {g.ids.map((id) => (
              <ExRow key={id} id={id} onOpen={() => onOpen(id)} />
            ))}
          </div>
        </div>
      ))}

      <div className="rounded-3xl bg-card p-4">
        <div className="text-xl font-extrabold">Số set mỗi nhóm cơ tuần này</div>
        <div className="mt-1 flex items-center gap-2 text-[14px] text-sub">
          <span
            className="inline-block h-3 w-6 rounded-[4px]"
            style={{ background: "var(--lift-2)" }}
          />
          vùng nên có: 10–20 set
        </div>
        {MUSCLE_GROUPS.map((g, i) => (
          <div
            key={g.label}
            className="mt-3 grid grid-cols-[84px_1fr_34px] items-center gap-2.5 text-[14px]"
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
            <span className="num text-right text-lg">
              {fmtNum(sets[i])}
            </span>
          </div>
        ))}
        <p className="mt-3 text-sm text-sub">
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
        <div className="truncate text-[15px] font-bold">{e?.name ?? id}</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span className="leading-none whitespace-nowrap">
            <span className="num text-[24px]">{best.v}</span>
            <span className="num ml-1.5 text-lg text-sub">{best.u}</span>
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
            "mt-1 text-base font-bold",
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

function RunTab({
  weeks,
  stats,
}: {
  weeks: number;
  stats: { runMinutes: number; runKm: number };
}) {
  const sessions = useStore((s) => s.sessions);
  const today = todayKey();
  const data = useMemo(
    () => weeklyRun(sessions, today, weeks),
    [sessions, today, weeks],
  );
  const hasKm = data.some((w) => w.km > 0);
  const [unit, setUnit] = useState<"min" | "km">("min");
  const u = hasKm ? unit : "min";
  const cur = data[data.length - 1];
  const runs = sessions.filter(
    (s) =>
      s.type === "run" &&
      (s.status === "done" || s.status === "partial") &&
      s.date >= data[0].start,
  ).length;

  if (!data.some((w) => w.count))
    return (
      <Empty>
        Chưa có buổi chạy nào. Ghi buổi chạy ở tab Hôm nay (số phút, km nếu
        có).
      </Empty>
    );

  const step = Math.ceil(data.length / 8);
  return (
    <div className="space-y-3">
      <div className="rounded-3xl bg-card p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-lg font-bold">Tuần này</div>
            <div className="leading-none">
              <span className="num text-[30px]">
                {fmtNum(cur.minutes, 0)}
              </span>
              <span className="num ml-1 text-lg text-mute">phút</span>
              {cur.km > 0 && (
                <>
                  <span className="num ml-3 text-[22px]">
                    {fmtNum(cur.km)}
                  </span>
                  <span className="num ml-1 text-lg text-mute">km</span>
                </>
              )}
            </div>
          </div>
          <span className="rounded-full bg-run-soft px-3 py-1 text-[14px] font-bold text-run">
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
          note="trong khoảng"
        />
        <Kpi
          label="Tổng km"
          value={stats.runKm ? fmtNum(stats.runKm) : "–"}
          note="nếu có ghi"
        />
        <Kpi label="Số buổi" value={runs} note={`${data.length} tuần`} />
      </div>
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
      <div className="rounded-3xl bg-card p-4">
        <div className="text-[14px] font-semibold text-sub">{label}</div>
        <div className="mt-0.5 leading-none">
          <span className="num text-[24px]">
            {v === undefined ? "–" : fmtNum(v)}
          </span>
          {v !== undefined && (
            <span className="ml-1 text-base font-semibold text-sub">
              {unit}
            </span>
          )}
        </div>
        <div
          className={cx(
            "mt-1.5 text-sm font-semibold",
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
          <div className="px-0.5 text-[14px] text-sub">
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
            <div className="px-0.5 text-[14px] text-sub">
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
              className="flex w-full justify-between gap-3 border-b border-line py-2.5 text-left text-sm last:border-0"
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
      <span className="text-sm font-semibold text-sub">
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
          <span className="text-sm font-semibold text-sub">Ngày đo</span>
          <input
            type="date"
            value={f.date}
            onChange={(e) => e.target.value && setF({ ...f, date: e.target.value })}
            className="mt-1 h-11 w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-accent"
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
        <p className="text-sm text-sub">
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
  const [metric, setMetric] = useState<"top" | "e1rm" | "volume">("top");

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

  const data = hist.map((h) => ({
    d: formatShort(h.date),
    v: !isWeight
      ? h.bestReps
      : metric === "top"
        ? h.topWeight
        : metric === "e1rm"
          ? h.bestE1rm
          : Math.round(h.volume),
    pr: prDates.has(h.date),
  }));
  const first = hist[0];
  const lastH = hist[hist.length - 1];
  const grow =
    first && lastH && progressMetric(first, mode) > 0
      ? Math.round(
          (progressMetric(lastH, mode) / progressMetric(first, mode) - 1) * 100,
        )
      : 0;

  return (
    <Sheet open onClose={onClose} title={e?.name}>
      <div className="space-y-3">
        {sug && sug.progress !== "new" && (
          <div className="flex items-start gap-3 rounded-3xl bg-accent-soft p-4">
            <span className="text-3xl">🎯</span>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-sub">Gợi ý buổi tới</div>
              <div className="leading-tight">
                <span className="num text-[24px]">
                  {sug.weight ? `${kg(sug.weight)} kg × ` : ""}
                  {sug.reps}
                  {mode === "time" ? " giây" : " rep"}
                </span>
                {sug.progress === "up" && (
                  <span className="ml-2 text-base font-bold text-accent">
                    ▲ tăng
                  </span>
                )}
              </div>
              <div className="mt-1 text-[14px] text-sub">{sug.reason}</div>
              {nextUp && (
                <div className="mt-2 text-[14px] font-semibold text-accent">
                  📈 Lần tăng tạ tới: {kg(nextUp.weight)} kg (+{kg(nextUp.inc)}) khi
                  đủ {nextUp.reps} rep × {nextUp.sets} set ở {kg(nextUp.at)} kg
                </div>
              )}
            </div>
          </div>
        )}

        <Card>
          {isWeight && (
            <Seg
              value={metric}
              onChange={setMetric}
              options={[
                ["top", "Nặng nhất"],
                ["e1rm", "1RM"],
                ["volume", "Khối lượng"],
              ]}
            />
          )}
          <div className="mt-3 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ left: -14, right: 8, top: 8 }}>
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
                />
                <YAxis
                  tick={{ fill: "var(--sub)", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                  domain={["auto", "auto"]}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--card2)",
                    border: "1px solid var(--line)",
                    borderRadius: 12,
                  }}
                  labelStyle={{ color: "var(--sub)" }}
                  formatter={(v) => [
                    `${fmtNum(Number(v), 2)} ${isWeight ? "kg" : mode === "time" ? "giây" : "rep"}`,
                    isWeight
                      ? { top: "Tạ nặng nhất", e1rm: "1RM ước tính", volume: "Khối lượng" }[metric]
                      : "Tốt nhất",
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
                      r={data[p.index ?? 0]?.pr ? 5 : 3}
                      fill={
                        data[p.index ?? 0]?.pr ? "var(--pr)" : "var(--accent)"
                      }
                      stroke="var(--card)"
                      strokeWidth={1.5}
                    />
                  )}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 text-sm text-sub">
            <span className="text-pr">●</span> buổi lập kỷ lục
          </div>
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
                <Kpi
                  className="bg-card2" small
                  label={`${hist.length} buổi`}
                  value={`${grow > 0 ? "+" : ""}${grow}%`}
                  color={grow > 0 ? "var(--accent)" : undefined}
                />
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
                  value={`${grow > 0 ? "+" : ""}${grow}%`}
                  color={grow > 0 ? "var(--accent)" : undefined}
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
                  className="flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <span className="text-sub">{formatShort(h.date)}</span>
                  <span className="num text-right text-[15px] font-semibold">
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
