import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatDay, formatPace, parsePace } from "../lib/date";
import { runTargetFor } from "../lib/training";
import { useStore } from "../store";
import type { PlanDay, RunKind, SessionStatus } from "../types";
import { RunKindPicker } from "./RunKind";
import { Button, Label, NumInput, Scale, Sheet, cx } from "./ui";

/** Ghi nhanh ngày chạy / đá banh / nghỉ: Hoàn thành · Rút ngắn · Bỏ + vài số tuỳ chọn. */
export function DayLogSheet({
  open,
  onClose,
  date,
  day,
}: {
  open: boolean;
  onClose: () => void;
  date: string;
  day?: PlanDay;
}) {
  const plan = useStore((s) => s.plan);
  const logDay = useStore((s) => s.logDay);
  const ex = useStore((s) => s.ex);
  const isRun = day?.type === "run";
  const [status, setStatus] = useState<SessionStatus>("done");
  const [minutes, setMinutes] = useState<number | undefined>(day?.run?.minutes);
  const [km, setKm] = useState<number | undefined>();
  const [kind, setKind] = useState<RunKind | undefined>(day?.run?.kind);
  const [pace, setPace] = useState("");
  const [feel, setFeel] = useState<number>();
  const [note, setNote] = useState("");
  const [title, setTitle] = useState(day?.title ?? "Chạy");
  const ticks = [
    ...(day?.checklist ?? []),
    ...(day?.items ?? []).map(
      (it) =>
        `${ex(it.exerciseId)?.name ?? it.exerciseId} ${it.sets}×${it.repMax || "max"}${it.note ? ` (${it.note})` : ""}`,
    ),
  ];
  const [checked, setChecked] = useState<string[]>([]);

  const paceSec =
    parsePace(pace) ??
    (minutes && km ? Math.round((minutes * 60) / km) : undefined);

  const save = () => {
    logDay({
      date,
      day,
      type: day?.type ?? "run",
      title: title.trim() || day?.title || "Chạy",
      status,
      run:
        isRun && status !== "skipped"
          ? { kind, minutes, km, paceSec }
          : undefined,
      checklistDone: checked.length ? checked : undefined,
      feel,
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={day?.title ?? "Ghi buổi"}
      dismissOnBackdrop={false}
    >
      <div className="space-y-4">
        <div className="text-sm text-sub">
          {formatDay(date)}
          {day && isRun && (
            <div className="mt-1 text-run">{runTargetFor(plan, day, date)}</div>
          )}
        </div>
        <div>
          <Label>Tên buổi</Label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-accent"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["done", "Hoàn thành"],
              ["partial", "Rút ngắn"],
              ["skipped", "Bỏ"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              onClick={() => setStatus(v)}
              className={cx(
                "h-11 rounded-xl text-sm font-medium",
                status === v
                  ? v === "skipped"
                    ? "bg-bad text-on-accent"
                    : "bg-accent text-on-accent"
                  : "bg-card2 text-sub",
              )}
            >
              {l}
            </button>
          ))}
        </div>

        {isRun && status !== "skipped" && (
          <div className="space-y-3">
            <div>
              <Label>Loại chạy</Label>
              <RunKindPicker value={kind} onChange={setKind} />
            </div>
            <div>
              <Label>Số liệu</Label>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Km">
                  <NumInput value={km} onChange={setKm} />
                </Field>
                <Field label="Phút">
                  <NumInput value={minutes} onChange={setMinutes} />
                </Field>
                <Field label="Pace (5:30)">
                  <input
                    value={pace}
                    onChange={(e) => setPace(e.target.value)}
                    placeholder={
                      paceSec ? formatPace(paceSec).replace("/km", "") : "–"
                    }
                    className="h-11 w-full rounded-xl border border-line bg-bg px-2 text-center tnum outline-none focus:border-accent"
                  />
                </Field>
              </div>
            </div>
          </div>
        )}

        {ticks.length > 0 && status !== "skipped" && (
          <div>
            <Label>
              {isRun ? "Prehab / việc kèm theo" : "Việc trong ngày"}
            </Label>
            <div className="space-y-1.5">
              {ticks.map((t) => {
                const on = checked.includes(t);
                return (
                  <button
                    key={t}
                    onClick={() =>
                      setChecked(
                        on ? checked.filter((x) => x !== t) : [...checked, t],
                      )
                    }
                    className="flex w-full items-center gap-3 rounded-xl bg-card2 px-3 py-2.5 text-left text-sm"
                  >
                    <span
                      className={cx(
                        "grid size-6 shrink-0 place-items-center rounded-md border",
                        on
                          ? "border-accent bg-accent text-on-accent"
                          : "border-line",
                      )}
                    >
                      {on && <Check size={14} strokeWidth={3} />}
                    </span>
                    <span className={cx(on && "text-sub line-through")}>
                      {t}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {status !== "skipped" && (
          <>
            <div>
              <Label>Cảm giác</Label>
              <Scale
                from={1}
                to={5}
                value={feel}
                onChange={setFeel}
                labels={["Rất mệt", "Rất khoẻ"]}
              />
            </div>
          </>
        )}
        <div>
          <Label>Ghi chú</Label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="w-full rounded-xl border border-line bg-bg p-3 outline-none focus:border-accent"
            placeholder={
              status === "skipped"
                ? "Lý do bỏ (mệt, mưa, đau…)"
                : "Nhịp tim hạ sau 1', trời nóng…"
            }
          />
        </div>
        <Button variant="primary" className="w-full" onClick={save}>
          Lưu
        </Button>
      </div>
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-center text-[11px] text-mute">
        {label}
      </span>
      {children}
    </label>
  );
}
