-- NEXUS AI Intelligence System — Supabase Schema with Row Level Security
-- Run this SQL in your Supabase Dashboard -> SQL Editor.
-- Every table is strictly scoped to auth.uid() = user_id so users can only
-- read, insert, update, and delete their own AI records.

create table if not exists public.nexus_ai_conversations (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  workspace_id text not null,
  project_id text not null,
  messages jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists nexus_ai_conversations_user_project_idx
  on public.nexus_ai_conversations (user_id, workspace_id, project_id);

alter table public.nexus_ai_conversations enable row level security;

drop policy if exists "Users manage own AI conversations" on public.nexus_ai_conversations;
create policy "Users manage own AI conversations"
  on public.nexus_ai_conversations
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.nexus_ai_recommendations (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  workspace_id text not null,
  resource_key text not null,
  name text not null,
  kind text not null check (kind in ('application', 'website', 'collection', 'workflow')),
  url text,
  description text not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'added', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists nexus_ai_recommendations_user_ws_idx
  on public.nexus_ai_recommendations (user_id, workspace_id, status);

alter table public.nexus_ai_recommendations enable row level security;

drop policy if exists "Users manage own AI recommendations" on public.nexus_ai_recommendations;
create policy "Users manage own AI recommendations"
  on public.nexus_ai_recommendations
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.nexus_ai_history (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  workspace_id text not null,
  feature text not null check (feature in ('workspace_builder', 'organization', 'search', 'project_assistant', 'recommendations')),
  summary text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists nexus_ai_history_user_ws_idx
  on public.nexus_ai_history (user_id, workspace_id, created_at desc);

alter table public.nexus_ai_history enable row level security;

drop policy if exists "Users manage own AI history" on public.nexus_ai_history;
create policy "Users manage own AI history"
  on public.nexus_ai_history
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
