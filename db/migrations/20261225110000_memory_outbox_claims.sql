-- AI memory queue: remember when a turn was claimed, so one left in 'processing' by a restart is picked up again instead of being lost.
alter table public.memory_indexing_outbox add column if not exists claimed_at timestamptz;

-- A finished turn has no reason to keep a second copy of the conversation. From now on the job deletes turns when they are done; this
-- clears the ones already finished (their memories live in conversation_memories).
delete from public.memory_indexing_outbox where status = 'done';
