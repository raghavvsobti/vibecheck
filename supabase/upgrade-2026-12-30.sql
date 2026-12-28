-- Upgrade 30 December 2026: a pick you send to a friend also lands in your chat with them. Safe to run again.

-- The direct chat of two people, made when it is not there yet.
create or replace function private.dm(a uuid, b uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare k text := least(a, b)::text || ':' || greatest(a, b)::text; cid uuid;
begin
  select id into cid from chats where dm_key = k;
  if cid is null then
    insert into chats (is_group, dm_key, created_by) values (false, k, a) on conflict (dm_key) do nothing returning id into cid;
    if cid is null then select id into cid from chats where dm_key = k; end if;
  end if;
  -- A second back: the pick that follows in the same moment counts as new.
  insert into chat_members (chat_id, user_id, last_read_at, last_delivered_at) select cid, x, now() - interval '1 second', now() - interval '1 second' from unnest(array[a, b]) x on conflict do nothing;
  return cid;
end;
$$;

-- One pick: one message with the title and the note, and one notification that opens the chat.
create or replace function private.on_pick() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare cid uuid; mid uuid;
begin
  if not is_blocked(new.from_user, new.to_user) then
    begin
      cid := private.dm(new.from_user, new.to_user);
      -- The message itself stays quiet. The pick has its own notification.
      perform set_config('app.quiet_message', '1', true);
      insert into messages (chat_id, sender, body, item_id) values (cid, new.from_user, left(btrim(coalesce(new.message, '')), 2000), new.item_id) returning id into mid;
      perform set_config('app.quiet_message', '', true);
    exception when others then
      perform set_config('app.quiet_message', '', true);
      raise warning 'pick to chat: %', sqlerrm; cid := null; mid := null;
    end;
  end if;
  if exists (select 1 from chat_prefs where chat_id = cid and user_id = new.to_user and muted) then return null; end if;
  perform private.notify(array[new.to_user], new.from_user, 'picks', name_of(new.from_user) || ' sent you a pick',
    title_of(new.item_id) || case when coalesce(new.message, '') <> '' then ': "' || new.message || '"' else '' end,
    case when cid is null then '/item/' || new.item_id else '/chats/' || cid end, 'pick-' || new.from_user || '-' || new.item_id, msg => mid);
  return null;
exception when others then raise warning 'pick notice: %', sqlerrm; return null;
end;
$$;
drop trigger if exists notice_pick on public.recommendations;
create trigger notice_pick after insert on public.recommendations for each row execute function private.on_pick();
drop trigger if exists notice_message on public.messages;
create trigger notice_message after insert on public.messages for each row when (coalesce(current_setting('app.quiet_message', true), '') <> '1') execute function private.on_event();
revoke all on all functions in schema private from public;

-- When a friend logs a title you talk about, the chat shows it at once. Row rules still decide who hears about which check-in.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.checkins; exception when duplicate_object then null; end;
  end if;
end $$;
notify pgrst, 'reload schema';
