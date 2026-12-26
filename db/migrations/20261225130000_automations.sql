-- YouDo: things Naazhi does on its own for a person, at set times or when an email arrives, and a record of every run.
-- People read their own rows; all writes go through the server, which checks the input and the limits first
-- (services/automation). Neither table is reachable through the browser's query endpoint.

create table if not exists public.automations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  instruction text not null check (char_length(instruction) between 1 and 2000),
  trigger text not null default 'schedule' check (trigger in ('schedule', 'email')),
  repeat text not null default 'daily' check (repeat in ('daily', 'weekdays', 'weekly', 'monthly')),
  weekday text check (weekday in ('sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat')),
  month_day smallint check (month_day between 1 and 31),
  -- "HH:MM" on the person's own clock.
  at_time text not null default '08:00' check (at_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  time_zone text not null default 'UTC' check (char_length(time_zone) <= 64),
  mail_match text not null default '' check (char_length(mail_match) <= 200),
  -- What it may read, ticked by the person one by one.
  reads text[] not null default '{}' check (reads <@ array['tasks', 'journal', 'notes', 'news', 'health', 'calendar', 'mail', 'web']),
  deliver text not null default 'chat' check (deliver in ('chat', 'note')),
  enabled boolean not null default true,
  problem text not null default '' check (char_length(problem) <= 300),
  chat_id uuid references public.chats(id) on delete set null,
  next_run_at timestamptz,
  claimed_at timestamptz,
  failures smallint not null default 0,
  -- Ids of the emails already dealt with (email trigger), newest last. Never their content.
  seen_mail text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists automations_user on public.automations (user_id, created_at);
create index if not exists automations_due on public.automations (next_run_at) where enabled;

create table if not exists public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Kept without its automation, so deleting and adding one again doesn't give new runs this month.
  automation_id uuid references public.automations(id) on delete set null,
  status text not null default 'running' check (status in ('running', 'done', 'failed', 'skipped')),
  summary text not null default '' check (char_length(summary) <= 300),
  chat_id uuid references public.chats(id) on delete set null,
  note_id uuid references public.notes(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists automation_runs_user_month on public.automation_runs (user_id, started_at desc);
create index if not exists automation_runs_automation on public.automation_runs (automation_id, started_at desc);
create index if not exists automation_runs_chat on public.automation_runs (chat_id) where chat_id is not null;
create index if not exists automation_runs_note on public.automation_runs (note_id) where note_id is not null;
create index if not exists automations_chat on public.automations (chat_id) where chat_id is not null;

alter table public.automations enable row level security;
alter table public.automation_runs enable row level security;
create policy "owner read" on public.automations for select to authenticated using (user_id = auth.uid());
create policy "owner read" on public.automation_runs for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.automations, public.automation_runs from authenticated;
grant select on public.automations, public.automation_runs to authenticated;

-- The inbox message that says a result is ready.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('admin', 'invite', 'reader', 'youdo'));
