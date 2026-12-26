-- Sub chats: a chat that goes on from one answer of another chat, and stays linked to it.
--   parent_id          the main chat. The key includes user_id, so a chat can only ever hang under a chat of the same person.
--   parent_message_id  the answer it started from, so that answer can show the link.
-- Deleting the main chat keeps its sub chats as chats of their own. Older apps leave both empty and keep working.

create unique index if not exists chats_user_id_id on public.chats (user_id, id);

alter table public.chats
  add column if not exists parent_id uuid,
  add column if not exists parent_message_id uuid references public.chat_messages(id) on delete set null;

alter table public.chats
  add constraint chats_parent_same_owner foreign key (user_id, parent_id) references public.chats (user_id, id) on delete set null (parent_id),
  add constraint chats_parent_not_self check (parent_id is null or parent_id <> id);

create index if not exists chats_parent on public.chats (user_id, parent_id) where parent_id is not null;
create index if not exists chats_parent_message on public.chats (parent_message_id) where parent_message_id is not null;
