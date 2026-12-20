import { Bell, Copy, Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { todayKey } from "../lib/date";
import {
  disableRestPush,
  enableRestPush,
  isPushConfigured,
  pushSupport,
  sendTestPush,
} from "../lib/push";
import { buildReport } from "../lib/report";
import { useStore } from "../store";
import { AccountCard } from "./AccountCard";
import { Button, ConfirmButton, Label, Sheet, cx } from "./ui";
import { AppLogo } from "./icons";

export function SettingsSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Cài đặt & dữ liệu">
      <SettingsBody />
    </Sheet>
  );
}

/** Tab Cài đặt (thanh tab dưới): cùng nội dung với SettingsSheet, đặt trong thẻ. */
export function SettingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-title1 leading-none font-bold tracking-[-0.028em]">Cài đặt</h1>
      <div className="rounded-2xl bg-card p-4">
        <SettingsBody />
      </div>
    </div>
  );
}

function SettingsBody() {
  const s = useStore();
  const [weeks, setWeeks] = useState(4);
  const [msg, setMsg] = useState("");
  const [pushBusy, setPushBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const support = pushSupport();
  const pushReady = isPushConfigured();

  const togglePush = async (next: boolean) => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (next) {
        const res = await enableRestPush();
        if (!res.ok) {
          flash(res.reason || "Không bật được thông báo.");
          return;
        }
        s.setSettings({ restPush: true });
        flash("Đã bật thông báo đẩy khi hết giờ nghỉ.");
      } else {
        await disableRestPush();
        s.setSettings({ restPush: false });
        flash("Đã tắt thông báo đẩy.");
      }
    } finally {
      setPushBusy(false);
    }
  };

  const testPush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      const res = await sendTestPush(5);
      flash(
        res.ok
          ? "Đã hẹn thử sau 5s — khóa màn hình iPhone để kiểm tra!"
          : res.reason || "Gửi thử thất bại.",
      );
    } finally {
      setPushBusy(false);
    }
  };

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(""), 2500);
  };
  const report = () => buildReport(s.plan, s.sessions, s.ex, todayKey(), weeks);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report());
      flash("Đã sao chép báo cáo. Dán vào Claude / Gemini.");
    } catch {
      download(`nngize-bao-cao-${todayKey()}.md`, report(), "text/markdown");
      flash("Không sao chép được, đã tải file thay thế.");
    }
  };

  return (
      <div className="space-y-5">
        <AccountCard />
        <div>
          <Label>Báo cáo cho AI</Label>
          <div className="mb-2 grid grid-cols-3 gap-1.5">
            {[2, 4, 8].map((w) => (
              <button
                key={w}
                onClick={() => setWeeks(w)}
                className={cx(
                  "h-10 rounded-lg text-foot",
                  weeks === w
                    ? "bg-seg-on font-semibold text-seg-on-ink"
                    : "bg-card2 text-sub",
                )}
              >
                {w} tuần
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" onClick={copy}>
              <Copy size={16} /> Sao chép
            </Button>
            <Button
              onClick={() =>
                download(
                  `nngize-bao-cao-${todayKey()}.md`,
                  report(),
                  "text/markdown",
                )
              }
            >
              <Download size={16} /> Tải .md
            </Button>
          </div>
          <p className="mt-1.5 text-foot text-mute">
            Gồm kế hoạch, tổng từng tuần, chi tiết từng set, kỷ lục.
            Dán vào AI để xin gợi ý tuần sau.
          </p>
        </div>

        <div>
          <Label>Giao diện</Label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ["auto", "Theo máy"],
                ["light", "Sáng"],
                ["dark", "Tối"],
              ] as const
            ).map(([v, t]) => (
              <button
                key={v}
                onClick={() => s.setSettings({ theme: v })}
                className={cx(
                  "h-10 rounded-lg text-foot",
                  (s.settings.theme ?? "auto") === v
                    ? "bg-seg-on font-semibold text-seg-on-ink"
                    : "bg-card2 text-sub",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label>Khi tập</Label>
          <Toggle
            label="Tự bật đồng hồ nghỉ sau mỗi set"
            on={s.settings.restTimer}
            set={(v) => s.setSettings({ restTimer: v })}
          />
          {s.settings.restTimer && (
            <div className="pb-2">
              <div className="mb-1.5 text-foot">Nghỉ giữa set</div>
              <div className="grid grid-cols-5 gap-1.5">
                {[0, 60, 90, 120, 180].map((v) => (
                  <button
                    key={v}
                    onClick={() => s.setSettings({ restSec: v })}
                    className={cx(
                      "h-10 rounded-lg text-foot",
                      (s.settings.restSec ?? 0) === v
                        ? "bg-seg-on font-semibold text-seg-on-ink"
                        : "bg-card2 text-sub",
                    )}
                  >
                    {v
                      ? `${v / 60}'`
                      : "Theo bài"}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-foot text-mute">
                "Theo bài" = bài nặng nhiều khớp (squat, đẩy ngực, kéo) nghỉ
                2–3', bài nhỏ (tay, vai bên) ~1–1,5', core/prehab ~45". Đang
                nghỉ vẫn bấm +30s / −15s được.
              </p>
            </div>
          )}
          <Toggle
            label="Âm báo hết giờ nghỉ"
            on={s.settings.sound !== false}
            set={(v) => s.setSettings({ sound: v })}
          />
          <Toggle
            label="Rung (Android; iPhone không hỗ trợ)"
            on={s.settings.vibrate}
            set={(v) => s.setSettings({ vibrate: v })}
          />
          <Toggle
            label="Thông báo đẩy khi hết giờ nghỉ"
            on={Boolean(s.settings.restPush)}
            set={(v) => void togglePush(v)}
          />
          {support === "needs-homescreen" && (
            <p className="pb-2 text-foot text-mute">
              Trên iPhone, hãy bấm Chia sẻ → Thêm vào Màn hình chính rồi mở lại
              app từ icon để bật thông báo khi khóa máy.
            </p>
          )}
          {support === "ready" && !pushReady && (
            <p className="pb-2 text-foot text-mute">
              Cần cấu hình Supabase và VITE_VAPID_PUBLIC_KEY trong .env để gửi
              thông báo khi khóa máy.
            </p>
          )}
          {s.settings.restPush && (
            <div className="pb-2">
              <Button onClick={() => void testPush()} disabled={pushBusy}>
                <Bell size={16} /> Thử thông báo (sau 5s)
              </Button>
            </div>
          )}
        </div>

        <div>
          <Label>Sao lưu (dữ liệu đang lưu trên máy này)</Label>
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => (
                download(
                  `nngize-sao-luu-${todayKey()}.json`,
                  JSON.stringify(
                    {
                      app: "nngize",
                      v: 1,
                      plan: s.plan,
                      sessions: s.sessions,
                      customExercises: s.customExercises,
                      templates: s.templates,
                      body: s.body,
                    },
                    null,
                    1,
                  ),
                  "application/json",
                ),
                s.setSettings({ lastBackupAt: Date.now() })
              )}
            >
              <Download size={16} /> Sao lưu
            </Button>
            <Button onClick={() => file.current?.click()}>
              <Upload size={16} /> Khôi phục
            </Button>
          </div>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const d = JSON.parse(await f.text());
                // File chỉ có lịch (kind: 'plan'): thay lịch, GIỮ các buổi đã ghi
                if (d.app === "nngize" && d.kind === "plan" && d.plan?.days) {
                  s.setPlan(d.plan);
                  flash("Đã nạp lịch mới. Các buổi đã ghi vẫn giữ nguyên.");
                  e.target.value = "";
                  return;
                }
                if (d.app !== "nngize" || !d.plan || !Array.isArray(d.sessions))
                  throw new Error();
                s.importAll(d);
                flash(`Đã khôi phục ${d.sessions.length} buổi.`);
              } catch {
                flash("File không hợp lệ.");
              }
              e.target.value = "";
            }}
          />
          <p className="mt-1.5 text-foot text-mute">
            {s.settings.lastBackupAt
              ? `Sao lưu gần nhất: ${new Date(s.settings.lastBackupAt).toLocaleDateString("vi-VN")}. `
              : "Chưa sao lưu lần nào. "}
            Chưa có đăng nhập / đồng bộ: dữ liệu chỉ nằm trong trình duyệt này.
            Đăng nhập + Supabase sẽ thêm sau.
          </p>
        </div>

        <ConfirmButton
          className="w-full"
          confirmText="Bấm lần nữa: xoá HẾT dữ liệu"
          onConfirm={() => (s.resetAll(), flash("Đã xoá."))}
        >
          Xoá toàn bộ dữ liệu
        </ConfirmButton>
        {msg && (
          <div className="rounded-xl bg-accent-soft p-3 text-center text-foot text-accent">
            {msg}
          </div>
        )}
        <div className="flex flex-col items-center gap-1.5 pt-4 pb-2 text-sub">
          <AppLogo size={44} />
          <div className="text-foot font-bold">NNgize</div>
        </div>
      </div>
  );
}

function Toggle({
  label,
  on,
  set,
}: {
  label: string;
  on: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => set(!on)}
      className="flex w-full items-center justify-between py-2 text-left text-foot"
    >
      {label}
      <span
        className={cx(
          "relative h-7 w-12 rounded-full transition",
          on ? "bg-accent" : "bg-card2",
        )}
      >
        <span
          className={cx(
            "absolute top-1 size-5 rounded-full bg-white shadow transition",
            on ? "left-6" : "left-1",
          )}
        />
      </span>
    </button>
  );
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
