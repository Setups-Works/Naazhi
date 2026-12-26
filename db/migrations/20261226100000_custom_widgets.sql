-- Widgets a person put together themselves (Workspace, and the phone's home screen). Only what to show is kept here, never the items:
-- those are read when a widget is drawn. People read their own; all writes go through the server, which checks the shape and the limit.
create table if not exists public.custom_widgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 40),
  tint text not null default 'green' check (char_length(tint) <= 20),
  details boolean not null default true,
  -- One to three blocks: source, which list, how many, words to look for (packages/validation/src/customWidgets.ts).
  blocks jsonb not null check (jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) between 1 and 3 and pg_column_size(blocks) <= 8192),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists custom_widgets_user on public.custom_widgets (user_id, created_at);

alter table public.custom_widgets enable row level security;
create policy "owner read" on public.custom_widgets for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.custom_widgets from authenticated;
grant select on public.custom_widgets to authenticated;
