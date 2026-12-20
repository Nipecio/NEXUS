-- NEXUS Workspace Cloud Sync — Supabase Schema with Row Level Security
-- Run this SQL in your Supabase Dashboard -> SQL Editor.
-- Stores each user's full workspace state scoped strictly to auth.uid() = user_id.

create table if not exists public.nexus_user_workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.nexus_user_workspaces enable row level security;

drop policy if exists "Users manage own workspace state" on public.nexus_user_workspaces;
create policy "Users manage own workspace state"
  on public.nexus_user_workspaces
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
