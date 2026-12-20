import { ImagePlus, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { formatClock, formatPace, formatShort, parsePace } from "../lib/date";
import { applyShot, missingSplits, shotMismatch, type RunShot } from "../lib/runShot";
import type { RunLog } from "../types";
import { NumInput, cx } from "./ui";

/** Số liệu buổi chạy / đá banh: nhập từ ảnh chụp Fitness, Strava hoặc gõ tay. */
export function RunFields({
  run,
  onChange,
  date,
  sport,
}: {
  run: RunLog;
  onChange: (r: RunLog) => void;
  date: string;
  /** Đá banh: không có pace và từng km */
  sport?: boolean;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  // Chữ pace đang gõ dở (undefined = hiện số đã lưu)
  const [pace, setPace] = useState<string>();

  const read = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setMsg(undefined);
    try {
      const { readRunShots } = await import("../lib/ocr");
      const shot = await readRunShots(files);
      const next = applyShot(run, sport ? { ...shot, paceSec: undefined, splits: undefined } : shot);
      onChange(next);
      setPace(undefined);
      setMsg(describe(shot, next, date, sport));
    } catch {
      setMsg({ ok: false, text: "Không đọc được ảnh. Kiểm tra mạng (lần đầu cần tải 7 MB) rồi thử lại." });
    } finally {
      setBusy(false);
    }
  };

  // Sửa km / phút → tính lại pace; sửa phút → bỏ số giây lẻ từ ảnh
  const patch = (p: Partial<RunLog>) => {
    const r = { ...run, ...p };
    if ("minutes" in p) r.sec = undefined;
    if (!sport && r.km && r.minutes)
      r.paceSec = Math.round((r.sec ?? r.minutes * 60) / r.km);
    setPace(undefined);
    onChange(r);
  };

  const box = "h-11 w-full rounded-xl bg-bg px-2 text-center tnum outline-none focus:ring-2 focus:ring-accent";
  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => file.current?.click()}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-run-2 px-4 text-body font-semibold text-run active:scale-[0.98]"
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
        {busy ? "Đang đọc ảnh…" : "Nhập từ ảnh chụp Fitness"}
      </button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Ảnh buổi chạy"
        onChange={(e) => {
          const f = [...(e.target.files ?? [])];
          e.target.value = "";
          void read(f);
        }}
      />
      {msg && (
        <div className={cx("text-callout", msg.ok ? "text-sub" : "font-semibold text-bad")} role="status">
          {msg.text}
        </div>
      )}
      <div className={cx("grid gap-2", sport ? "grid-cols-2" : "grid-cols-3")}>
        <Field label="Km">
          <NumInput value={run.km} onChange={(km) => patch({ km })} />
        </Field>
        <Field label="Phút">
          <NumInput value={run.minutes} onChange={(minutes) => patch({ minutes })} />
        </Field>
        {!sport && (
          <Field label="Pace (5:30)">
            <input
              value={pace ?? (run.paceSec ? formatClock(run.paceSec) : "")}
              onChange={(e) => {
                setPace(e.target.value);
                onChange({ ...run, paceSec: parsePace(e.target.value) });
              }}
              onBlur={() => setPace(undefined)}
              placeholder="–"
              className={box}
            />
          </Field>
        )}
        <Field label="Nhịp tim TB">
          <NumInput value={run.hr} onChange={(hr) => onChange({ ...run, hr })} />
        </Field>
        <Field label="Kcal">
          <NumInput value={run.kcal} onChange={(kcal) => onChange({ ...run, kcal })} />
        </Field>
      </div>
      {!!run.splits?.length && !sport && (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-body font-semibold">Từng km</span>
            <button
              type="button"
              onClick={() => onChange({ ...run, splits: undefined })}
              className="min-h-11 px-2 text-callout text-sub"
            >
              Bỏ phần này
            </button>
          </div>
          <SplitTable splits={run.splits} />
        </div>
      )}
    </div>
  );
}

function describe(s: RunShot, run: RunLog, date: string, sport?: boolean): { ok: boolean; text: string } {
  if (!s.km && !s.sec && !s.hr && !s.kcal && !s.splits)
    return { ok: false, text: "Không thấy số liệu chạy trong ảnh. Chụp màn hình chi tiết buổi tập rồi thử lại." };
  if (!sport && shotMismatch(s))
    return { ok: false, text: "Km, phút và pace không khớp nhau, có số bị đọc sai. Xem lại giúp mình." };
  if (s.date && s.date !== date)
    return { ok: false, text: `Ảnh ghi ngày ${formatShort(s.date)} nhưng bạn đang lưu cho ngày ${formatShort(date)}.` };
  const gap = missingSplits(s.splits);
  if (!sport && gap.length)
    return { ok: false, text: `Đọc sót km ${gap.join(", ")}. Chụp lại rõ phần đó rồi thử lại.` };
  // Ảnh chỉ có bảng từng km: đã tự tính km, thời gian, pace và nhịp tim từ các dòng km
  if (s.splits && !s.km && !s.sec)
    return {
      ok: true,
      text: run.km
        ? `Đã đọc ${s.splits.length} km và tự tính tổng km, thời gian, pace${run.hr ? ", nhịp tim" : ""}.`
        : `Đã thêm ${s.splits.length} dòng từng km.`,
    };
  const miss = [!s.km && !sport && "km", !s.sec && "thời gian", !s.hr && "nhịp tim", !s.kcal && "kcal"].filter(Boolean);
  return {
    ok: true,
    text: miss.length ? `Đã điền. Ảnh không thấy: ${miss.join(", ")}.` : "Đã điền đủ từ ảnh. Xem lại rồi lưu.",
  };
}

/** Bảng từng km: thanh dài = chạy nhanh hơn. */
function SplitTable({ splits }: { splits: NonNullable<RunLog["splits"]> }) {
  const min = Math.min(...splits.map((s) => s.paceSec));
  // Km đi bộ (chậm gấp rưỡi trở lên) để thanh ngắn nhất, không kéo lệch cả bảng
  const range = Math.min(Math.max(...splits.map((s) => s.paceSec)), min * 1.5) - min || 1;
  return (
    <div className="space-y-1">
      {splits.map((s) => (
        <div key={s.n} className="grid grid-cols-[24px_1fr_44px] items-center gap-2 text-callout">
          <span className="text-right text-sub tnum">{s.n}</span>
          <span
            className="rounded-md bg-run-2 px-2 py-1 font-semibold whitespace-nowrap tnum"
            style={{ width: `${100 - Math.min(1, (s.paceSec - min) / range) * 55}%` }}
          >
            {formatPace(s.paceSec)}
          </span>
          <span className="text-right tnum">{s.hr ?? "–"}</span>
        </div>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-center text-foot text-mute">{label}</span>
      {children}
    </label>
  );
}
