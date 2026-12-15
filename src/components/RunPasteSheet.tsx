import { useMemo, useState } from "react";
import { runKindLabel } from "../data/runKinds";
import { formatDay } from "../lib/date";
import { PASTE_PROMPT, parseRunList, planImport, runLine } from "../lib/runPaste";
import { planDayFor } from "../lib/training";
import { useStore } from "../store";
import { Button, Sheet, cx } from "./ui";

const STATE = { new: "Thêm mới", update: "Bổ sung số", same: "Đã có" } as const;

/** Dán danh sách buổi chạy Claude đọc từ ảnh trong chat → xem lại → lưu 1 lần. */
export function RunPasteSheet({ onClose }: { onClose: () => void }) {
  const sessions = useStore((s) => s.sessions);
  const plan = useStore((s) => s.plan);
  const logDay = useStore((s) => s.logDay);
  const update = useStore((s) => s.updateSession);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState("");
  const rows = useMemo(() => planImport(parseRunList(text), sessions), [text, sessions]);
  const todo = rows.filter((r) => r.state !== "same");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(PASTE_PROMPT);
      setCopied("Đã chép. Dán vào chat có ảnh buổi chạy.");
    } catch {
      setCopied("Máy không cho chép tự động.");
    }
  };

  const save = () => {
    for (const r of todo) {
      if (r.session) update(r.session.id, { run: r.next });
      else {
        const day = planDayFor(plan, r.run.date);
        const isRunDay = day?.type === "run";
        logDay({
          date: r.run.date,
          day: isRunDay ? day : undefined,
          type: "run",
          title: isRunDay ? day.title : "Chạy",
          status: "done",
          run: r.next,
        });
      }
    }
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title="Dán từ Claude" dismissOnBackdrop={false}>
      <div className="space-y-4">
        <div className="text-body text-sub">
          Chép câu hỏi, gửi vào chat có ảnh buổi chạy, rồi dán câu trả lời vào đây.
        </div>
        <Button className="w-full" onClick={copy}>
          Chép câu hỏi cho Claude
        </Button>
        {copied && (
          <div className="text-center text-callout text-sub" role="status">
            {copied}
          </div>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          aria-label="Câu trả lời của Claude"
          placeholder="Dán câu trả lời vào đây"
          className="w-full rounded-xl bg-bg p-3 outline-none focus:ring-2 focus:ring-accent"
        />
        {text.trim() && !rows.length && (
          <div className="text-callout font-semibold text-bad">
            Không thấy buổi chạy nào. Mỗi buổi cần 1 dòng, bắt đầu bằng ngày như 2026-12-12.
          </div>
        )}
        {rows.length > 0 && (
          <div className="divide-y divide-line">
            {rows.map((r, i) => (
              <div key={i} className={cx("py-2.5", r.state === "same" && "text-mute")}>
                <div className="flex justify-between gap-2 text-body font-semibold">
                  <span>
                    {formatDay(r.run.date)} {runKindLabel(r.next.kind)}
                  </span>
                  <span className={cx("shrink-0 text-callout", r.state === "same" ? "text-mute" : "text-run")}>
                    {STATE[r.state]}
                  </span>
                </div>
                <div className="text-callout text-sub tnum">{runLine(r.run)}</div>
              </div>
            ))}
          </div>
        )}
        {rows.length > 0 && (
          <Button variant="primary" className="w-full" disabled={!todo.length} onClick={save}>
            {todo.length ? `Lưu ${todo.length} buổi` : "Mọi buổi đã có sẵn"}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
