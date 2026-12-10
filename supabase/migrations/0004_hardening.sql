-- MechMate v2 — 0004: hardening (Phase 6)
-- Run in the Supabase SQL Editor after 0003 and BEFORE deploying Phase 6 app code.
-- Safe to re-run (idempotent). Phase 4/5 app code keeps working after this runs.

------------------------------------------------------------------------------
-- 1. Account-wide AI spend, read as a single number
------------------------------------------------------------------------------
-- The app records cost_usd on every AI call (diagnostic_sessions.cost_usd and
-- diagnostic_turns.cost_usd). This function sums them for a rolling window.
--
-- security definer is required: the caller's RLS would otherwise hide every
-- other user's rows, and an account-wide budget has to see them. Only an
-- aggregate leaves the database (no rows, no ids, no prompts), and execute is
-- restricted to signed-in users.
create or replace function public.ai_month_spend(p_since timestamptz)
returns numeric
language sql
security definer
set search_path = ''
as $$
  select coalesce((select sum(s.cost_usd) from public.diagnostic_sessions s
                    where s.created_at >= p_since), 0)
       + coalesce((select sum(t.cost_usd) from public.diagnostic_turns t
                    where t.created_at >= p_since), 0);
$$;

revoke all on function public.ai_month_spend(timestamptz) from public, anon;
grant execute on function public.ai_month_spend(timestamptz) to authenticated;

------------------------------------------------------------------------------
-- 2. Feedback: users can send a note, only the owner reads them
------------------------------------------------------------------------------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Which screen the note came from, e.g. 'report', 'conversation', 'dashboard'.
  page text not null default 'unknown',
  message text not null,
  created_at timestamptz not null default now(),

  constraint feedback_message_length
    check (char_length(message) between 10 and 2000),
  constraint feedback_page_length
    check (char_length(page) between 1 and 64)
);

create index if not exists feedback_created_idx
  on public.feedback (created_at desc);

create index if not exists feedback_user_idx
  on public.feedback (user_id, created_at desc);

alter table public.feedback enable row level security;

revoke all on public.feedback from anon;
grant select, insert on public.feedback to authenticated;

-- A user sees only their own notes. There is no update or delete policy:
-- feedback is append-only from the app's side.
drop policy if exists "feedback_select_own" on public.feedback;
create policy "feedback_select_own"
  on public.feedback for select
  using (auth.uid() = user_id);

drop policy if exists "feedback_insert_own" on public.feedback;
create policy "feedback_insert_own"
  on public.feedback for insert
  with check (auth.uid() = user_id);