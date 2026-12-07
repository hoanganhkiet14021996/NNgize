import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { copyItems, templateDay } from "../data/templates";
import { todayKey, weekdayOf } from "../lib/date";
import { useStore } from "../store";
import type { PlanDay, WorkoutTemplate } from "../types";
import { DayForm } from "./DayForm";
import { TYPE_EMOJI } from "./icons";
import { Button, ConfirmButton, Sheet } from "./ui";

const NEW_TITLE = "Buổi mới";

export const templateSummary = (t: WorkoutTemplate) =>
  `${t.items.length} bài, ${t.items.reduce((a, i) => a + i.sets, 0)} set`;

/** Kho buổi tập: các buổi tạ đã lưu (bài + set/rep/nghỉ), chọn ra tập bất kỳ ngày nào. */
export function TemplateLibrary() {
  const templates = useStore((s) => s.templates);
  const saveTemplate = useStore((s) => s.saveTemplate);
  const [open, setOpen] = useState<string>();

  return (
    <section className="space-y-2">
      <header>
        <div className="text-xl font-bold">Kho buổi tập</div>
        <div className="text-sm text-sub">
          Buổi đã lưu sẵn bài, set, rep. Số kg app tự điền theo lần tập gần nhất.
        </div>
      </header>
      <div className="divide-y divide-line rounded-3xl bg-card px-4">
        {templates.map((t) => (
          <button
            key={t.id}
            onClick={() => setOpen(t.id)}
            className="flex w-full items-center gap-3 py-3.5 text-left"
          >
            <span className="text-[22px] leading-none">{TYPE_EMOJI.strength}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold">{t.title}</span>
              <span className="block text-[13px] text-sub">{templateSummary(t)}</span>
            </span>
            <ChevronRight size={18} className="text-mute" />
          </button>
        ))}
      </div>
      <Button
        className="w-full"
        onClick={() => setOpen(saveTemplate({ title: NEW_TITLE, items: [] }))}
      >
        <Plus size={16} /> Tạo buổi mới
      </Button>
      {open && <TemplateSheet id={open} onClose={() => setOpen(undefined)} onOpen={setOpen} />}
    </section>
  );
}

function TemplateSheet({
  id,
  onClose,
  onOpen,
}: {
  id: string;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const templates = useStore((s) => s.templates);
  const saveTemplate = useStore((s) => s.saveTemplate);
  const deleteTemplate = useStore((s) => s.deleteTemplate);
  const setDayOverride = useStore((s) => s.setDayOverride);
  const [merge, setMerge] = useState(false);
  const [done, setDone] = useState(false);
  const t = templates.find((x) => x.id === id);
  if (!t) return null;
  const today = todayKey();
  const day: PlanDay = { weekday: 0, type: "strength", title: t.title, items: t.items };
  const close = () => {
    // Buổi mới tạo mà chưa thêm gì → bỏ
    if (t.title === NEW_TITLE && !t.items.length) deleteTemplate(t.id);
    onClose();
  };

  return (
    <Sheet open onClose={close} title={t.title || "Buổi tập"}>
      <div className="space-y-4">
        <Button
          variant="primary"
          className="w-full"
          disabled={!t.items.length}
          onClick={() => {
            setDayOverride(today, templateDay(t, weekdayOf(today)));
            setDone(true);
          }}
        >
          {done ? "Đã đặt cho hôm nay, mở tab Hôm nay để tập" : "Tập buổi này hôm nay"}
        </Button>

        <DayForm
          day={day}
          itemsOnly
          onPatch={(p) => saveTemplate({ id: t.id, title: p.title ?? t.title, items: p.items ?? t.items })}
        />

        <div className="space-y-2">
          <Button className="w-full" onClick={() => setMerge(!merge)}>
            Ghép thêm bài từ buổi khác
          </Button>
          {merge && (
            <div className="grid gap-1.5">
              {templates
                .filter((x) => x.id !== t.id && x.items.length)
                .map((x) => (
                  <button
                    key={x.id}
                    onClick={() => {
                      saveTemplate({ id: t.id, title: t.title, items: [...t.items, ...copyItems(x.items)] });
                      setMerge(false);
                    }}
                    className="flex items-center justify-between rounded-xl bg-card2 px-3 py-2.5 text-left text-sm"
                  >
                    <span className="font-semibold">{x.title}</span>
                    <span className="text-sub">+{x.items.length} bài</span>
                  </button>
                ))}
            </div>
          )}
          <Button
            className="w-full"
            disabled={!t.items.length}
            onClick={() => onOpen(saveTemplate({ title: `${t.title} (bản sao)`, items: t.items, note: t.note }))}
          >
            Chép thành buổi mới
          </Button>
          <ConfirmButton
            className="w-full"
            confirmText="Bấm lần nữa để xoá buổi này"
            onConfirm={() => (deleteTemplate(t.id), onClose())}
          >
            Xoá khỏi kho
          </ConfirmButton>
        </div>
      </div>
    </Sheet>
  );
}
