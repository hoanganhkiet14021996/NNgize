import { Cloud, LogOut, RefreshCw } from "lucide-react";
import { useState } from "react";
import {
  PIN_LENGTH,
  displayName,
  signInWithPin,
  signOut,
  signUpWithPin,
  validatePin,
  validateUsername,
} from "../lib/auth";
import { supabase } from "../lib/supabase";
import { syncNow, useSync } from "../lib/sync";
import { useStore } from "../store";
import { Button, Label, cx } from "./ui";

const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** Đăng nhập (không bắt buộc) để đồng bộ buổi đã tập giữa điện thoại và máy tính. */
export function AccountCard() {
  const { auth, status, lastSyncedAt, error } = useSync();
  const pending = useStore((s) => Object.keys(s.outbox).length);

  if (!supabase) return null;
  if (!auth) return <LoginForm />;

  const line =
    status === "syncing"
      ? "Đang đồng bộ…"
      : status === "offline"
        ? "Mất mạng, có mạng sẽ tự đồng bộ"
        : status === "error"
          ? `Lỗi: ${error}`
          : lastSyncedAt
            ? `Đã đồng bộ lúc ${hhmm(lastSyncedAt)}${pending ? `, ${pending} buổi chờ gửi` : ""}`
            : "Đã đăng nhập";

  return (
    <div className="space-y-3 rounded-2xl bg-card2 p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
          <Cloud size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{displayName(auth.user)}</div>
          <div className={cx("text-[13px]", status === "error" ? "text-bad" : "text-sub")}>{line}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => void syncNow()} disabled={status === "syncing"}>
          <RefreshCw size={16} /> Đồng bộ ngay
        </Button>
        <Button variant="ghost" onClick={() => void signOut()}>
          <LogOut size={16} /> Đăng xuất
        </Button>
      </div>
    </div>
  );
}

function LoginForm() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const invalid = validateUsername(username) ?? validatePin(pin);

  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      if (mode === "login") await signInWithPin(username, pin);
      else await signUpWithPin(username, pin);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không đăng nhập được");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl bg-card2 p-4">
      <div>
        <div className="font-bold">Đồng bộ điện thoại và máy tính</div>
        <p className="text-[13px] text-sub">
          Đăng nhập cùng tài khoản với NomNam. Các buổi đã tập sẽ hiện trên mọi máy.
        </p>
      </div>
      <div className="grid grid-cols-2 rounded-full bg-bg p-1 text-sm font-semibold">
        {(
          [
            ["login", "Đăng nhập"],
            ["signup", "Tạo tài khoản"],
          ] as const
        ).map(([v, t]) => (
          <button
            key={v}
            onClick={() => setMode(v)}
            className={cx("h-9 rounded-full", mode === v ? "bg-accent text-on-accent" : "text-sub")}
          >
            {t}
          </button>
        ))}
      </div>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div>
          <Label>Tên đăng nhập</Label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            className="h-11 w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-accent"
          />
        </div>
        <div>
          <Label>Mã PIN {PIN_LENGTH} số</Label>
          <input
            type="password"
            inputMode="numeric"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH))}
            className="num h-11 w-full rounded-xl border border-line bg-bg px-3 tracking-[0.4em] outline-none focus:border-accent"
          />
        </div>
        {err && <p className="text-[13px] text-bad">{err}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !!invalid}>
          {busy ? "Đang đăng nhập…" : mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}
        </Button>
      </form>
    </div>
  );
}
