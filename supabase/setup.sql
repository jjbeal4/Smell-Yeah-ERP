-- Smell Yeah! ERP — database setup for Supabase.
-- Paste this whole file into Supabase → SQL Editor → New query, then click Run. Safe to run more than once.

-- One table holds every record as a JSON document (items, stock, sales, orders, …), keyed by collection + id.
create table if not exists public.docs (
  col        text        not null,
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (col, id)
);

-- Deleted rows must report their collection + id to the live-update stream.
alter table public.docs replica identity full;

-- Access: the website uses the public "anon" key. Who may do what inside the app is controlled by the
-- staff / customer PINs, so the database itself lets the website read and write.
alter table public.docs enable row level security;
drop policy if exists "website read"   on public.docs;
drop policy if exists "website insert" on public.docs;
drop policy if exists "website update" on public.docs;
drop policy if exists "website delete" on public.docs;
create policy "website read"   on public.docs for select using (true);
create policy "website insert" on public.docs for insert with check (true);
create policy "website update" on public.docs for update using (true) with check (true);
create policy "website delete" on public.docs for delete using (true);
grant select, insert, update, delete on public.docs to anon, authenticated;

-- Live updates: every open screen hears about changes made by other users.
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
