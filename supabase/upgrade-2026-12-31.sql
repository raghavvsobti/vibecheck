-- Upgrade 31 December 2026: tag people, group photos, and when each person got and read a message. Safe to run again.

alter table public.messages add column if not exists mentions uuid[] not null default '{}';
alter table public.chats add column if not exists photo_path text;

-- The server sets the time. A reply only quotes the same chat, and a tag only names someone in it.
create or replace function public.messages_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.created_at := now(); new.edited_at := null; new.deleted_at := null;
  end if;
  if new.reply_to is not null and not exists (select 1 from messages m where m.id = new.reply_to and m.chat_id = new.chat_id) then new.reply_to := null; end if;
  if new.mentions <> '{}' then
    new.mentions := array(select m.user_id from chat_members m join chats c on c.id = m.chat_id where m.chat_id = new.chat_id and c.is_group and m.user_id = any (new.mentions) and m.user_id <> new.sender);
  end if;
  return new;
end;
$$;

create or replace function private.notify(people uuid[], who uuid, k text, ttl text, txt text, link text, tg text,
  msg uuid default null, ci uuid default null, pt uuid default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare m record; tagged uuid[] := '{}'; place text;
begin
  delete from notices where id in (select n.id from notices n where n.created_at < now() - interval '14 days' limit 200);
  if msg is not null then
    select x.chat_id, x.media_kind, x.body, x.mentions into m from messages x where x.id = msg;
    tagged := coalesce(m.mentions, '{}');
    if tagged <> '{}' then select coalesce(name, 'a group') into place from chats where id = m.chat_id; end if;
    if m.media_kind is not null and m.body = '' then txt := case m.media_kind when 'audio' then 'Voice message' else 'Photo' end; end if;
  end if;
  insert into notices (user_id, actor, kind, title, body, url, tag, message_id, checkin_id, party_id)
  select p, who, k, left(case when p = any (tagged) then name_of(who) || ' mentioned you in ' || place else ttl end, 120), left(regexp_replace(coalesce(txt, ''), '\s+', ' ', 'g'), 180), link, tg, msg, ci, pt
  from (select distinct unnest(people) p) x
  where p is not null and p <> who
    and not exists (select 1 from blocks b where (b.blocker = p and b.blocked = who) or (b.blocker = who and b.blocked = p))
    and not exists (select 1 from notice_prefs np where np.user_id = p and k = any (np.muted))
    -- Your name rings through a muted chat.
    and not (k = 'messages' and not p = any (tagged) and exists (select 1 from chat_prefs cp where cp.user_id = p and cp.muted and link = '/chats/' || cp.chat_id))
    -- One person cannot flood another, and undoing and redoing something does not ring twice.
    and (select count(*) from notices n where n.user_id = p and n.actor = who and n.created_at > now() - interval '1 hour') < 100
    and (k = 'messages' or not exists (select 1 from notices n where n.user_id = p and n.actor = who and n.tag = tg and n.created_at > now() - interval '1 hour'));
exception when others then raise warning 'notify: %', sqlerrm;
end;
$$;

-- When each person got a message and when they read it. Only the sender may ask.
create table if not exists public.message_receipts (
  id bigint generated always as identity primary key,
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  delivered_at timestamptz,
  read_at timestamptz,
  constraint message_receipts_one_each unique (message_id, user_id)
);
alter table public.message_receipts enable row level security;
revoke all on public.message_receipts from anon, authenticated;
grant all on public.message_receipts to service_role;

-- Follows the markers, so it also counts people on an older app. Read receipts that are off never move the read marker.
create or replace function private.keep_receipts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.last_delivered_at > old.last_delivered_at or new.last_read_at > old.last_read_at then
    insert into message_receipts (message_id, user_id, delivered_at, read_at)
    select m.id, new.user_id,
      case when m.created_at <= greatest(new.last_delivered_at, new.last_read_at) then greatest(new.last_delivered_at, new.last_read_at) end,
      case when m.created_at <= new.last_read_at and new.last_read_at > old.last_read_at then new.last_read_at end
    from messages m
    where m.chat_id = new.chat_id and m.sender <> new.user_id and m.deleted_at is null and m.created_at > least(old.last_delivered_at, old.last_read_at)
      and m.created_at > now() - interval '30 days'
    on conflict (message_id, user_id) do update set
      delivered_at = coalesce(message_receipts.delivered_at, excluded.delivered_at), read_at = coalesce(message_receipts.read_at, excluded.read_at)
      where message_receipts.delivered_at is null or message_receipts.read_at is null;
  end if;
  return null;
exception when others then raise warning 'receipts: %', sqlerrm; return null;
end;
$$;
drop trigger if exists keep_receipts on public.chat_members;
create trigger keep_receipts after update of last_delivered_at, last_read_at on public.chat_members for each row execute function private.keep_receipts();

create or replace function public.message_info(mid uuid) returns table (user_id uuid, delivered_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = public, private as $$
  select r.user_id, r.delivered_at, case when private.shows(auth.uid(), 'read') then r.read_at end
  from message_receipts r join messages m on m.id = r.message_id where r.message_id = mid and m.sender = auth.uid()
$$;

-- Anyone in the group changes its photo. The file sits in the group's own folder. Null takes it off.
create or replace function public.set_group_photo(cid uuid, path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if path is not null and (path not like cid::text || '/' || auth.uid()::text || '/%' or char_length(path) > 200) then raise exception 'That photo is not in this group'; end if;
  update chats set photo_path = path where id = cid and is_group and exists (select 1 from chat_members m where m.chat_id = cid and m.user_id = auth.uid());
  if not found then raise exception 'Group not found'; end if;
end;
$$;

drop function if exists public.chat_list();
create function public.chat_list()
returns table (chat_id uuid, is_group boolean, name text, last_message_at timestamptz, last_body text, last_item uuid, last_sender uuid, unread int,
  last_id uuid, last_kind text, last_deleted boolean, muted boolean, pinned boolean, photo text, mentioned boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.is_group, c.name, c.last_message_at, lm.body, lm.item_id, lm.sender,
         (select count(*)::int from messages x where x.chat_id = c.id and x.created_at > greatest(me.last_read_at, p.read_at) and x.sender <> auth.uid() and x.deleted_at is null),
         lm.id, lm.media_kind, lm.deleted_at is not null, coalesce(p.muted, false), coalesce(p.pinned, false), c.photo_path,
         exists (select 1 from messages x where x.chat_id = c.id and x.created_at > greatest(me.last_read_at, p.read_at) and me.user_id = any (x.mentions) and x.deleted_at is null)
  from chat_members me
  join chats c on c.id = me.chat_id
  left join chat_prefs p on p.chat_id = c.id and p.user_id = me.user_id
  left join lateral (select m.* from messages m where m.chat_id = c.id order by m.created_at desc limit 1) lm on true
  where me.user_id = auth.uid()
  order by coalesce(p.pinned, false) desc, c.last_message_at desc
  limit 100;
$$;

revoke all on function public.message_info(uuid), public.set_group_photo(uuid, text), public.chat_list() from public, anon;
grant execute on function public.message_info(uuid), public.set_group_photo(uuid, text), public.chat_list() to authenticated;
revoke all on function public.messages_before() from public, anon, authenticated;
revoke all on all functions in schema private from public;
notify pgrst, 'reload schema';
