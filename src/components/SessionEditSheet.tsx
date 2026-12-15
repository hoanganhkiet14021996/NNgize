import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useStore } from "../store";
import type { SessionStatus } from "../types";
import { RunKindPicker } from "./RunKind";
import { RunFields } from "./RunFields";
import { Button, ConfirmButton, Label, Scale, Sheet, cx } from "./ui";

/** Sửa buổi đã lưu: tên, ngày, trạng thái, số liệu chạy, cảm giác, đau, ghi chú. Bài/set → mở lại buổi. */
export function SessionEditSheet({
  id,
  onClose,
  openWorkout,
}: {
  id: string;
  onClose: () => void;
  openWorkout: (id: string) => void;
}) {
  const s = useStore((st) => st.sessions.find((x) => x.id === id));
  const update = useStore((st) => st.updateSession);
  const deleteSession = useStore((st) => st.deleteSession);
  const reopen = useStore((st) => st.reopenSession);
  const templateFromSession = useStore((st) => st.templateFromSession);
  const [saved, setSaved] = useState(false);
  const hasOtherActive = useStore((st) =>
    st.sessions.some((x) => x.status === "active" && x.id !== id),
  );
  if (!s) return null;
  const patch = (p: Parameters<typeof update>[1]) => update(id, p);
  const isRun = s.type === "run" || s.type === "sport";

  return (
    <Sheet open onClose={onClose} title="Sửa buổi đã lưu">
      <div className="space-y-4">
        <div>
          <Label>Tên buổi</Label>
          <input
            value={s.title}
            onChange={(e) => patch({ title: e.target.value })}
            className="h-11 w-full rounded-xl bg-bg px-3 outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        <div>
          <Label>Ngày</Label>
          <input
            type="date"
            value={s.date}
            onChange={(e) => e.target.value && patch({ date: e.target.value })}
            className="h-11 w-full rounded-xl bg-bg px-3 outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["done", "Hoàn thành"],
              ["partial", "Rút ngắn"],
              ["skipped", "Bỏ"],
            ] as [SessionStatus, string][]
          ).map(([v, l]) => (
            <button
              key={v}
              onClick={() => patch({ status: v })}
              className={cx(
                "h-11 rounded-xl text-foot font-medium",
                s.status === v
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

        {s.type === "run" && (
          <RunKindPicker
            value={s.run?.kind}
            onChange={(v) => patch({ run: { ...s.run, kind: v } })}
          />
        )}
        {isRun && s.status !== "skipped" && (
          <RunFields
            run={s.run ?? {}}
            onChange={(run) => patch({ run })}
            date={s.date}
            sport={s.type === "sport"}
          />
        )}

        {s.status !== "skipped" && (
          <>
            <div>
              <Label>Cảm giác</Label>
              <Scale
                from={1}
                to={5}
                value={s.feel}
                onChange={(v) => patch({ feel: v })}
                labels={["Rất mệt", "Rất khoẻ"]}
              />
            </div>
          </>
        )}
        <div>
          <Label>Ghi chú</Label>
          <textarea
            value={s.note ?? ""}
            onChange={(e) => patch({ note: e.target.value || undefined })}
            rows={2}
            className="w-full rounded-xl bg-bg p-3 outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        {s.type === "strength" && (
          <>
            <Button
              className="w-full"
              disabled={hasOtherActive}
              onClick={() => {
                if (reopen(id)) {
                  onClose();
                  openWorkout(id);
                }
              }}
            >
              <Pencil size={16} /> Sửa bài, kg, rep (mở lại buổi)
            </Button>
            {hasOtherActive && (
              <p className="-mt-2 text-foot text-mute">
                Đang có buổi khác chưa kết thúc — kết thúc buổi đó trước.
              </p>
            )}
            <Button
              className="w-full"
              disabled={saved || !s.entries.length}
              onClick={() => templateFromSession(id) && setSaved(true)}
            >
              {saved ? "Đã lưu vào Kho buổi tập" : "Lưu buổi này vào Kho buổi tập"}
            </Button>
          </>
        )}

        <Button variant="primary" className="w-full" onClick={onClose}>
          Xong
        </Button>
        <ConfirmButton
          variant="ghost"
          className="w-full text-bad"
          confirmText="Bấm lần nữa để xoá"
          onConfirm={() => (deleteSession(id), onClose())}
        >
          <Trash2 size={14} /> Xoá buổi này
        </ConfirmButton>
      </div>
    </Sheet>
  );
}
