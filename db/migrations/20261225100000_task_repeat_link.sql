-- Repeating to-dos: completing one creates the next, exactly once, on the server (services/tasks).
--   repeat_of   the completed to-do this one was created from. Unique per person, so two devices or a double click can't create it twice.
--   repeat_due  the due date it was created with. While due_date still equals it, the person hasn't moved this one.
--   repeat_day  the day of the month the series is meant for. "Every month" from 31 January is due on 28 February and then on 31 March;
--               without this the day would stay at 28 for good.
-- Older apps keep working: they leave all three empty.

alter table public.tasks
  add column if not exists repeat_of uuid references public.tasks(id) on delete set null,
  add column if not exists repeat_due date,
  add column if not exists repeat_day smallint check (repeat_day between 1 and 31);

create unique index if not exists tasks_repeat_of on public.tasks (user_id, repeat_of) where repeat_of is not null;
-- The foreign key's "on delete set null" looks rows up by repeat_of alone.
create index if not exists tasks_repeat_of_fk on public.tasks (repeat_of) where repeat_of is not null;
