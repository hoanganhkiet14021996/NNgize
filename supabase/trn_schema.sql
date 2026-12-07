-- ═══════════════════════════════════════════════════════════════════
-- App: NNgize (Web app 5) — đồng bộ BUỔI ĐÃ TẬP giữa các máy. Bảng: trn_*
-- Mỗi dòng = 1 buổi (data = cả buổi dạng JSON). Xoá = deleted true (để máy khác cũng xoá).
-- Chạy lại nhiều lần vẫn an toàn.
-- ═══════════════════════════════════════════════════════════════════
create table if not exists public.trn_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date text not null default '',
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.trn_sessions enable row level security;
revoke all on public.trn_sessions from anon;
drop policy if exists "own rows" on public.trn_sessions;
create policy "own rows" on public.trn_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
