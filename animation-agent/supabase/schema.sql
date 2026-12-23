-- شغّله مرة واحدة من Supabase ← SQL Editor (إعادة تشغيله آمنة)
create table if not exists public.jobs (
  id text primary key,
  source text not null default 'web',
  owner text not null default '',
  status text not null,
  data jsonb not null,
  lock_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists jobs_created_at_idx on public.jobs (created_at desc);

create table if not exists public.telegram_sessions (
  chat_id text primary key,
  data jsonb not null default '{}'::jsonb
);

alter table public.jobs enable row level security;
alter table public.telegram_sessions enable row level security;
revoke all on public.jobs, public.telegram_sessions from anon, authenticated;
grant all on public.jobs, public.telegram_sessions to service_role;

insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do update set public = false;

-- The server signs in as one auth user whose app_metadata (not user-editable) has
-- {"role":"app_server"}. Nobody else, signed in or not, can read or write anything.
grant select, insert, update on public.jobs, public.telegram_sessions to authenticated;

drop policy if exists "app server" on public.jobs;
create policy "app server" on public.jobs for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'app_server')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'app_server');

drop policy if exists "app server" on public.telegram_sessions;
create policy "app server" on public.telegram_sessions for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'app_server')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'app_server');

drop policy if exists "app server media" on storage.objects;
create policy "app server media" on storage.objects for all to authenticated
  using (bucket_id = 'media' and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'app_server')
  with check (bucket_id = 'media' and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'app_server');
