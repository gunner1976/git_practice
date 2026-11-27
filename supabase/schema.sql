-- Run once in the Supabase SQL editor.
--
-- The app is local-first: every action is an append-only event (answer, session,
-- official score, plan check-off, setting, habit, note). Phone and laptop each push
-- their new events and pull everyone else's, so syncing is a conflict-free union.
-- Questions and passages ship with the app as static JSON, so no content tables.

create table if not exists public.events (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,
  data jsonb not null,
  at timestamptz not null,              -- when it happened on the device
  created_at timestamptz not null default clock_timestamp()  -- when the server got it (pull cursor)
);

create index if not exists events_user_created on public.events (user_id, created_at);

alter table public.events enable row level security;

drop policy if exists "own events: read" on public.events;
drop policy if exists "own events: insert" on public.events;
create policy "own events: read" on public.events for select to authenticated using (user_id = auth.uid());
create policy "own events: insert" on public.events for insert to authenticated with check (user_id = auth.uid());
-- No update or delete policies: the log is append-only. Deletions are themselves events.
