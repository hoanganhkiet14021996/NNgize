-- ═══════════════════════════════════════════════════════════════════
-- App: NNgize — lưu PushSubscription (Web Push cho hết giờ nghỉ trên iPhone/Android).
-- Chạy lại nhiều lần vẫn an toàn. Chỉ Edge Function (service_role) đọc/ghi bảng này.
-- ═══════════════════════════════════════════════════════════════════
create table if not exists public.trn_push_subscriptions (
  endpoint text primary key,
  subscription jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.trn_push_subscriptions enable row level security;
revoke all on public.trn_push_subscriptions from anon, authenticated;
