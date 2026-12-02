import { Footprints, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Bars, Sparkline } from "../components/Visual";
import { Card, Empty, Label, Sheet } from "../components/ui";
import { addDays, formatShort, mondayOf, todayKey } from "../lib/date";
import {
  exerciseHistory,
  records,
  sessionPRs,
  weeklyRunMinutes,
} from "../lib/training";
import { useStore } from "../store";
import { DoneCard } from "./Today";

/** Tab Tiến bộ: tường kỷ lục — mỗi bài 1 ô có số + đường xu hướng, bấm để xem chi tiết. */
export function Progress() {
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const today = todayKey();
  const used = useMemo(() => {
    const count = new Map<string, number>();
    for (const s of sessions)
      for (const e of s.entries)
        if (e.sets.some((x) => x.done))
          count.set(e.exerciseId, (count.get(e.exerciseId) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }, [sessions]);
  const [sel, setSel] = useState<string>();
  const newPR = useMemo(() => {
    const since = addDays(today, -7);
    const recent = sessions
      .filter((s) => s.date >= since && s.status === "done")
      .sort((a, b) => b.date.localeCompare(a.date));
    for (const s of recent) {
      const p = sessionPRs(sessions, s, ex);
      if (p.length) return p[0];
    }
    return undefined;
  }, [sessions, ex, today]);
  const runWeeks = useMemo(
    () => weeklyRunMinutes(sessions, today, 8),
    [sessions, today],
  );
  const done = sessions.filter(
    (s) => s.status === "done" || s.status === "partial",
  );
  const recent = [...done]
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || (b.startedAt ?? 0) - (a.startedAt ?? 0),
    )
    .slice(0, 8);
  const mon = mondayOf(today);

  return (
    <div className="space-y-4">
      <header className="text-2xl font-extrabold">Tiến bộ</header>

      <div
        className="hero flex items-center gap-3 rounded-3xl p-4"
        style={{ ["--hero" as string]: "var(--sport)" }}
      >
        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-sport-soft text-sport">
          <Trophy size={20} />
        </div>
        <div className="min-w-0">
          <div className="text-xs text-mute">
            {newPR ? "Kỷ lục mới tuần này" : "Tổng cộng"}
          </div>
          <div className="font-bold">
            {newPR ? `${newPR} 🎉` : `${done.length} buổi đã ghi`}
          </div>
        </div>
      </div>

      {!used.length && !runWeeks.some(Boolean) ? (
        <Empty>
          Chưa có dữ liệu. Tập buổi đầu tiên ở tab Hôm nay, các ô tiến bộ sẽ
          hiện ở đây.
        </Empty>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {runWeeks.some(Boolean) && (
            <div className="col-span-2 rounded-2xl bg-card p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <Footprints size={15} className="text-run" /> Phút chạy mỗi
                  tuần
                </div>
                <div className="text-lg font-extrabold text-run tnum">
                  {runWeeks[runWeeks.length - 1]}'
                </div>
              </div>
              <div className="mt-2">
                <Bars
                  values={runWeeks}
                  labels={runWeeks.map((_, i) =>
                    formatShort(addDays(mon, -7 * (runWeeks.length - 1 - i))),
                  )}
                  height={64}
                />
              </div>
            </div>
          )}
          {used.map((id) => (
            <ExTile key={id} id={id} onOpen={() => setSel(id)} />
          ))}
        </div>
      )}

      {recent.length > 0 && (
        <div>
          <div className="mb-2 text-xs font-medium text-mute uppercase">
            Buổi gần đây
          </div>
          <div className="space-y-2">
            {recent.map((s) => (
              <div key={s.id}>
                <div className="mb-1 text-xs text-mute">
                  {formatShort(s.date)}
                </div>
                <DoneCard s={s} />
              </div>
            ))}
          </div>
        </div>
      )}

      {sel && <ExerciseDetail id={sel} onClose={() => setSel(undefined)} />}
    </div>
  );
}

function ExTile({ id, onOpen }: { id: string; onOpen: () => void }) {
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const e = ex(id);
  const hist = useMemo(() => exerciseHistory(sessions, id), [sessions, id]);
  const isWeight = e?.mode === "weight";
  const vals = hist.slice(-8).map((h) => (isWeight ? h.bestE1rm : h.bestReps));
  const lastV = vals[vals.length - 1] ?? 0;
  const trend = vals.length < 2 ? 0 : lastV - vals[0];
  const color = trend > 0 ? "var(--accent)" : "var(--mute)";
  return (
    <button
      onClick={onOpen}
      className="rounded-2xl bg-card p-3 text-left active:bg-card2"
    >
      <div className="flex items-start justify-between gap-1">
        <div className="line-clamp-2 text-sm leading-snug font-semibold">
          {e?.name ?? id}
        </div>
        <span
          className={
            trend > 0
              ? "text-xs font-bold text-accent"
              : "text-xs font-bold text-mute"
          }
        >
          {trend > 0 ? "↑" : trend < 0 ? "↓" : "="}
        </span>
      </div>
      <div className="mt-1 text-2xl font-extrabold tnum">
        {Math.round(lastV * 10) / 10}
        <span className="ml-0.5 text-xs font-medium text-mute">
          {isWeight ? "kg" : e?.mode === "time" ? "giây" : "rep"}
        </span>
      </div>
      <div className="text-[10px] text-mute">
        {isWeight ? "1RM ước tính" : "tốt nhất"} · {hist.length} buổi
      </div>
      <div className="mt-1.5">
        <Sparkline values={vals} color={color} height={26} />
      </div>
    </button>
  );
}

function ExerciseDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const sessions = useStore((s) => s.sessions);
  const ex = useStore((s) => s.ex);
  const e = ex(id);
  const hist = useMemo(() => exerciseHistory(sessions, id), [sessions, id]);
  const rec = records(hist);
  const isWeight = e?.mode === "weight";
  const data = hist.map((h) => ({
    d: formatShort(h.date),
    top: h.topWeight,
    e1rm: h.bestE1rm,
    reps: h.bestReps,
  }));
  return (
    <Sheet open onClose={onClose} title={e?.name}>
      <div className="space-y-3">
        <Card>
          <div className="mb-3 text-xs text-mute">
            {isWeight
              ? "Tạ nặng nhất & 1RM ước tính (kg)"
              : e?.mode === "time"
                ? "Giây tốt nhất"
                : "Rep tốt nhất"}
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ left: -20, right: 8, top: 4 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis
                  dataKey="d"
                  tick={{ fill: "var(--mute)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--mute)", fontSize: 11 }}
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
                />
                {isWeight ? (
                  <>
                    <Line
                      type="monotone"
                      dataKey="e1rm"
                      name="1RM ước tính"
                      stroke="var(--sub)"
                      strokeDasharray="4 4"
                      dot={false}
                      strokeWidth={1.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="top"
                      name="Nặng nhất"
                      stroke="var(--accent)"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "var(--accent)" }}
                    />
                  </>
                ) : (
                  <Line
                    type="monotone"
                    dataKey="reps"
                    name="Tốt nhất"
                    stroke="var(--accent)"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: "var(--accent)" }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {isWeight ? (
              <>
                <Rec
                  k="Nặng nhất"
                  v={
                    rec.topWeight
                      ? `${rec.topWeight.value}×${rec.topWeight.reps}`
                      : "–"
                  }
                />
                <Rec
                  k="1RM ước tính"
                  v={rec.bestE1rm ? `${rec.bestE1rm.value}kg` : "–"}
                />
                <Rec k="Số buổi" v={String(hist.length)} />
              </>
            ) : (
              <>
                <Rec
                  k="Tốt nhất"
                  v={rec.bestReps ? String(rec.bestReps.value) : "–"}
                />
                <Rec k="Số buổi" v={String(hist.length)} />
                <Rec
                  k="Gần nhất"
                  v={
                    hist.length ? formatShort(hist[hist.length - 1].date) : "–"
                  }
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
              .slice(0, 12)
              .map((h) => (
                <div
                  key={h.date + h.volume}
                  className="flex justify-between gap-3 py-2 text-sm"
                >
                  <span className="text-sub">{formatShort(h.date)}</span>
                  <span className="text-right tnum">
                    {h.sets
                      .map((x) => (isWeight ? `${x.weight}×${x.reps}` : x.reps))
                      .join(" · ")}
                  </span>
                </div>
              ))}
          </div>
        </Card>
      </div>
    </Sheet>
  );
}

function Rec({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-card2 p-2">
      <div className="text-[11px] text-mute">{k}</div>
      <div className="mt-0.5 font-semibold tnum">{v}</div>
    </div>
  );
}
