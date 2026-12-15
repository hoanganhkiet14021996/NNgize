import { Check } from "lucide-react";
import { useState } from "react";
import { formatDay } from "../lib/date";
import { runTargetFor } from "../lib/training";
import { useStore } from "../store";
import type { PlanDay, RunLog, SessionStatus } from "../types";
import { RunFields } from "./RunFields";
import { RunKindPicker } from "./RunKind";
import { Button, Label, Scale, Sheet, cx } from "./ui";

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
  const isSport = day?.type === "sport";
  const [status, setStatus] = useState<SessionStatus>("done");
  const [run, setRun] = useState<RunLog>({
    minutes: day?.run?.minutes,
    kind: isRun ? day?.run?.kind : undefined,
  });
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

  const save = () => {
    logDay({
      date,
      day,
      type: day?.type ?? "run",
      title: title.trim() || day?.title || "Chạy",
      status,
      run:
        (isRun || isSport) && status !== "skipped" ? run : undefined,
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
        <div className="text-foot text-sub">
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
            className="h-11 w-full rounded-xl bg-bg px-3 outline-none focus:ring-2 focus:ring-accent"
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
                "h-11 rounded-xl text-foot font-medium",
                status === v
                  ? v === "skipped"
                    ? "bg-bad text-on-accent"
                    : "bg-seg-on font-semibold text-seg-on-ink"
                  : "bg-card2 text-sub",
              )}
            >
              {l}
            </button>
          ))}
        </div>

        {(isRun || isSport) && status !== "skipped" && (
          <div className="space-y-3">
            <RunFields run={run} onChange={setRun} date={date} sport={isSport} />
            {isRun && (
              <div>
                <Label>Loại chạy</Label>
                <RunKindPicker
                  value={run.kind}
                  onChange={(kind) => setRun({ ...run, kind })}
                />
              </div>
            )}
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
                    className="flex w-full items-center gap-3 rounded-xl bg-card2 px-3 py-2.5 text-left text-foot"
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
            className="w-full rounded-xl bg-bg p-3 outline-none focus:ring-2 focus:ring-accent"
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
