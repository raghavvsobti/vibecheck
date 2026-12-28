-- Upgrade 29 December 2026: a full chat. Safe to run again.
-- Ticks, typing, online and last seen, replies, reactions, edit, delete for everyone, photos, voice, mute and pin.

-- 1. Messages ---------------------------------------------------------------------
alter table public.messages add column if not exists reply_to uuid references public.messages on delete set null;
alter table public.messages add column if not exists media_path text;
alter table public.messages add column if not exists media_kind text check (media_kind in ('image', 'audio'));
alter table public.messages add column if not exists media_ms int check (media_ms between 0 and 3600000);
alter table public.messages add column if not exists media_w int check (media_w between 1 and 20000);
alter table public.messages add column if not exists media_h int check (media_h between 1 and 20000);
alter table public.messages add column if not exists forwarded boolean not null default false;
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists deleted_at timestamptz;
create index if not exists messages_reply_to on public.messages (reply_to) where reply_to is not null;

-- The first rule only knew text and titles. The new one also knows photos, voice and deleted messages.
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.messages'::regclass and contype = 'c' and conname <> 'messages_has_content'
    and pg_get_constraintdef(oid) like '%item_id%' loop
    execute format('alter table public.messages drop constraint %I', c);
  end loop;
end $$;
do $$ begin
  alter table public.messages add constraint messages_has_content check (char_length(body) > 0 or item_id is not null or media_path is not null or deleted_at is not null);
exception when duplicate_object then null; end $$;
-- A file must sit in this chat's folder, under its sender.
do $$ begin
  alter table public.messages add constraint messages_media_own check (
    (media_path is null and media_kind is null) or (media_kind is not null and media_path like chat_id::text || '/' || sender::text || '/%' and char_length(media_path) < 200));
exception when duplicate_object then null; end $$;

-- The server sets the time, and a reply only quotes the same chat.
create or replace function public.messages_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.created_at := now(); new.edited_at := null; new.deleted_at := null;
  end if;
  if new.reply_to is not null and not exists (select 1 from messages m where m.id = new.reply_to and m.chat_id = new.chat_id) then new.reply_to := null; end if;
  return new;
end;
$$;
drop trigger if exists messages_before on public.messages;
create trigger messages_before before insert on public.messages for each row execute function public.messages_before();

create or replace function public.edit_message(mid uuid, new_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(new_body, ''))) not between 1 and 2000 then raise exception 'Write something first'; end if;
  update messages set body = btrim(new_body), edited_at = now()
  where id = mid and sender = auth.uid() and deleted_at is null and media_path is null and item_id is null and created_at > now() - interval '15 minutes'
    and chat_member(chat_id, auth.uid());
  if not found then raise exception 'You can edit a message for 15 minutes'; end if;
end;
$$;

-- Delete for everyone: the text, title, file link and reactions go. A line that says so stays.
create or replace function public.delete_message(mid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update messages set body = '', item_id = null, media_path = null, media_kind = null, media_ms = null, media_w = null, media_h = null, reply_to = null, forwarded = false, edited_at = null, deleted_at = now()
  where id = mid and sender = auth.uid() and deleted_at is null and created_at > now() - interval '2 days' and chat_member(chat_id, auth.uid());
  if not found then raise exception 'You can delete a message for everyone for two days'; end if;
  update message_reactions set emoji = '' where message_id = mid;
  delete from notices where message_id = mid;
end;
$$;

-- 2. Reactions --------------------------------------------------------------------
-- Its own id is the key. A two-column key would read as a second link between messages and profiles.
-- Taking one back empties it, because the live connection does not pass on who removed a row.
create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages on delete cascade,
  chat_id uuid not null references public.chats on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  emoji text not null default '' check (char_length(emoji) <= 16),
  constraint message_reactions_one_each unique (message_id, user_id)
);
alter table public.message_reactions enable row level security;
drop policy if exists "reactions visible to members" on public.message_reactions;
create policy "reactions visible to members" on public.message_reactions for select to authenticated using (chat_member(chat_id, auth.uid()));
create or replace function public.react_message(mid uuid, e text) returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  select chat_id into cid from messages where id = mid and deleted_at is null;
  if cid is null or not can_post(cid) then raise exception 'Message not found'; end if;
  insert into message_reactions (message_id, chat_id, user_id, emoji) values (mid, cid, auth.uid(), coalesce(e, ''))
  on conflict (message_id, user_id) do update set emoji = excluded.emoji;
end;
$$;

-- 3. Your own settings: privacy, and mute and pin per chat. Nobody else sees these. -------
create table if not exists public.chat_settings (
  user_id uuid primary key references public.profiles on delete cascade,
  show_last_seen boolean not null default true,
  show_read boolean not null default true
);
alter table public.chat_settings enable row level security;
drop policy if exists "own chat settings" on public.chat_settings;
create policy "own chat settings" on public.chat_settings for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.chat_prefs (
  chat_id uuid not null references public.chats on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  muted boolean not null default false,
  pinned boolean not null default false,
  -- How far you read, when you keep read receipts to yourself.
  read_at timestamptz,
  primary key (chat_id, user_id)
);
alter table public.chat_prefs enable row level security;
drop policy if exists "own chat prefs" on public.chat_prefs;
create policy "own chat prefs" on public.chat_prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and chat_member(chat_id, auth.uid()));

create schema if not exists private;
create or replace function private.shows(who uuid, what text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select case what when 'read' then show_read else show_last_seen end from chat_settings where user_id = who), true)
$$;

-- 4. Ticks and typing ----------------------------------------------------------------
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'chat_members' and column_name = 'last_delivered_at') then
    alter table public.chat_members add column last_delivered_at timestamptz;
    -- What someone read has reached them. For the rest we do not know yet.
    update public.chat_members set last_delivered_at = last_read_at;
    alter table public.chat_members alter column last_delivered_at set default now();
    alter table public.chat_members alter column last_delivered_at set not null;
  end if;
end $$;
alter table public.chat_members add column if not exists typing_at timestamptz;

-- Markers never run ahead of the server's clock or backwards. With read receipts off, how far you read stays in chat_prefs.
create or replace function public.chat_members_guard() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  if new.chat_id is distinct from old.chat_id or new.user_id is distinct from old.user_id or new.joined_at is distinct from old.joined_at then
    raise exception 'A membership cannot be moved';
  end if;
  new.last_read_at := greatest(old.last_read_at, least(new.last_read_at, now()));
  new.last_delivered_at := greatest(old.last_delivered_at, least(new.last_delivered_at, now()));
  if new.last_read_at > old.last_read_at and not private.shows(old.user_id, 'read') then
    insert into chat_prefs (chat_id, user_id, read_at) values (old.chat_id, old.user_id, new.last_read_at)
    on conflict (chat_id, user_id) do update set read_at = greatest(chat_prefs.read_at, excluded.read_at);
    new.last_read_at := old.last_read_at;
  end if;
  return new;
end;
$$;

create or replace function public.mark_read(cid uuid) returns void
language sql security definer set search_path = public as $$
  update chat_members cm set last_read_at = now(), last_delivered_at = now() from chats c left join chat_prefs p on p.chat_id = c.id and p.user_id = auth.uid()
  where cm.chat_id = cid and cm.user_id = auth.uid() and c.id = cid and greatest(cm.last_read_at, p.read_at) < c.last_message_at
$$;
create or replace function public.mark_delivered() returns void
language sql security definer set search_path = public as $$
  update chat_members cm set last_delivered_at = now() from chats c
  where cm.user_id = auth.uid() and c.id = cm.chat_id and cm.last_delivered_at < c.last_message_at
$$;
create or replace function public.set_typing(cid uuid, on_now boolean) returns void
language sql security definer set search_path = public as $$
  update chat_members set typing_at = case when on_now then clock_timestamp() end
  where chat_id = cid and user_id = auth.uid() and can_post(cid) and (on_now or typing_at is not null)
$$;

-- 5. Online and last seen ---------------------------------------------------------------
create table if not exists public.last_seen (
  user_id uuid primary key references public.profiles on delete cascade,
  online boolean not null default false,
  at timestamptz not null default now()
);
alter table public.last_seen enable row level security;
-- Friends only. Hide yours and you do not see theirs either.
create or replace function public.can_see_presence(who uuid) returns boolean
language sql stable security definer set search_path = public, private as $$
  select auth.uid() is not null and (who = auth.uid() or (are_friends(who, auth.uid()) and not is_blocked(who, auth.uid()) and private.shows(who, 'seen') and private.shows(auth.uid(), 'seen')))
$$;
drop policy if exists "friends see last seen" on public.last_seen;
create policy "friends see last seen" on public.last_seen for select to authenticated using (can_see_presence(user_id));
create or replace function public.i_am(online_now boolean) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  -- Hidden: keep nothing.
  if not private.shows(auth.uid(), 'seen') then delete from last_seen where user_id = auth.uid(); return; end if;
  insert into last_seen (user_id, online, at) values (auth.uid(), online_now, now())
  on conflict (user_id) do update set online = excluded.online, at = excluded.at;
end;
$$;
-- The server compares the times, so a phone with a wrong clock still shows the right thing.
create or replace function public.friends_seen() returns table (user_id uuid, online boolean, at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.user_id, l.online and l.at > now() - interval '100 seconds', l.at from last_seen l where l.user_id <> auth.uid() and can_see_presence(l.user_id)
$$;

-- 6. The list of chats ------------------------------------------------------------------
drop function if exists public.chat_list();
create function public.chat_list()
returns table (chat_id uuid, is_group boolean, name text, last_message_at timestamptz, last_body text, last_item uuid, last_sender uuid, unread int,
  last_id uuid, last_kind text, last_deleted boolean, muted boolean, pinned boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.is_group, c.name, c.last_message_at, lm.body, lm.item_id, lm.sender,
         (select count(*)::int from messages x where x.chat_id = c.id and x.created_at > greatest(me.last_read_at, p.read_at) and x.sender <> auth.uid() and x.deleted_at is null),
         lm.id, lm.media_kind, lm.deleted_at is not null, coalesce(p.muted, false), coalesce(p.pinned, false)
  from chat_members me
  join chats c on c.id = me.chat_id
  left join chat_prefs p on p.chat_id = c.id and p.user_id = me.user_id
  left join lateral (select m.* from messages m where m.chat_id = c.id order by m.created_at desc limit 1) lm on true
  where me.user_id = auth.uid()
  order by coalesce(p.pinned, false) desc, c.last_message_at desc
  limit 100;
$$;

-- 7. Notifications: none from muted chats, and the right words for photos, voice and reactions ----------
create or replace function private.notify(people uuid[], who uuid, k text, ttl text, txt text, link text, tg text,
  msg uuid default null, ci uuid default null, pt uuid default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare m record;
begin
  delete from notices where id in (select n.id from notices n where n.created_at < now() - interval '14 days' limit 200);
  if msg is not null then
    select x.chat_id, x.media_kind, x.body into m from messages x where x.id = msg;
    if m.media_kind is not null and m.body = '' then txt := case m.media_kind when 'audio' then 'Voice message' else 'Photo' end; end if;
  end if;
  insert into notices (user_id, actor, kind, title, body, url, tag, message_id, checkin_id, party_id)
  select p, who, k, left(ttl, 120), left(regexp_replace(coalesce(txt, ''), '\s+', ' ', 'g'), 180), link, tg, msg, ci, pt
  from (select distinct unnest(people) p) x
  where p is not null and p <> who
    and not exists (select 1 from blocks b where (b.blocker = p and b.blocked = who) or (b.blocker = who and b.blocked = p))
    and not exists (select 1 from notice_prefs np where np.user_id = p and k = any (np.muted))
    and not (k = 'messages' and exists (select 1 from chat_prefs cp where cp.user_id = p and cp.muted and link = '/chats/' || cp.chat_id))
    -- One person cannot flood another, and undoing and redoing something does not ring twice.
    and (select count(*) from notices n where n.user_id = p and n.actor = who and n.created_at > now() - interval '1 hour') < 100
    and (k = 'messages' or not exists (select 1 from notices n where n.user_id = p and n.actor = who and n.tag = tg and n.created_at > now() - interval '1 hour'));
exception when others then raise warning 'notify: %', sqlerrm;
end;
$$;

create or replace function private.on_message_reaction() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare m record;
begin
  select sender, body, media_kind into m from messages where id = new.message_id;
  if new.emoji <> '' and m.sender <> new.user_id then
    perform private.notify(array[m.sender], new.user_id, 'messages', name_of(new.user_id) || ' reacted ' || new.emoji,
      case when m.body <> '' then m.body when m.media_kind = 'audio' then 'Voice message' when m.media_kind = 'image' then 'Photo' else 'Your message' end,
      '/chats/' || new.chat_id, 'react-' || new.message_id || '-' || new.user_id);
  end if;
  return null;
exception when others then raise warning 'reaction notice: %', sqlerrm; return null;
end;
$$;
drop trigger if exists notice_message_reaction on public.message_reactions;
create trigger notice_message_reaction after insert on public.message_reactions for each row execute function private.on_message_reaction();

create or replace function public.new_notices(seen bigint)
returns table (id bigint, title text, body text, url text, tag text, pushed boolean)
language sql stable security definer set search_path = public as $$
  select * from (
    select n.id, n.title, n.body, n.url, n.tag, n.pushed_at is not null
    from notices n left join messages m on m.id = n.message_id
      left join chat_members cm on cm.chat_id = m.chat_id and cm.user_id = n.user_id
      left join chat_prefs cp on cp.chat_id = m.chat_id and cp.user_id = n.user_id
    where n.user_id = auth.uid() and n.id > seen and n.created_at > now() - interval '3 days'
      and (n.message_id is null or greatest(cm.last_read_at, cp.read_at) < m.created_at)
    order by n.id desc limit 20) x order by 1;
$$;

-- 8. Photos and voice: a private folder per chat. Members read, each sender writes and removes their own. -------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/mpeg'])
on conflict (id) do nothing;
create or replace function public.chat_of_file(path text) returns uuid
language sql immutable set search_path = public as $$
  select case when split_part(path, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(path, '/', 1)::uuid end
$$;
drop policy if exists "chat files read" on storage.objects;
create policy "chat files read" on storage.objects for select to authenticated using (bucket_id = 'chat' and public.chat_member(public.chat_of_file(name), auth.uid()));
drop policy if exists "chat files upload" on storage.objects;
create policy "chat files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and public.can_post(public.chat_of_file(name)) and split_part(name, '/', 2) = auth.uid()::text);
drop policy if exists "chat files delete" on storage.objects;
create policy "chat files delete" on storage.objects for delete to authenticated using (bucket_id = 'chat' and split_part(name, '/', 2) = auth.uid()::text);

-- 9. Who may call what, and live updates ---------------------------------------------------
revoke all on public.message_reactions, public.last_seen, public.chat_settings, public.chat_prefs from anon;
grant select on public.message_reactions, public.last_seen to authenticated;
grant select, insert, update, delete on public.chat_settings, public.chat_prefs to authenticated;
grant all on public.message_reactions, public.last_seen, public.chat_settings, public.chat_prefs to service_role;
revoke all on function public.edit_message(uuid, text), public.delete_message(uuid), public.react_message(uuid, text), public.mark_read(uuid), public.mark_delivered(),
  public.set_typing(uuid, boolean), public.i_am(boolean), public.friends_seen(), public.chat_list(), public.can_see_presence(uuid), public.chat_of_file(text), public.new_notices(bigint) from public, anon;
grant execute on function public.edit_message(uuid, text), public.delete_message(uuid), public.react_message(uuid, text), public.mark_read(uuid), public.mark_delivered(),
  public.set_typing(uuid, boolean), public.i_am(boolean), public.friends_seen(), public.chat_list(), public.can_see_presence(uuid), public.chat_of_file(text), public.new_notices(bigint) to authenticated;
revoke all on function public.messages_before(), public.chat_members_guard() from public, anon, authenticated;
revoke all on all functions in schema private from public;

do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['messages', 'chat_members', 'message_reactions', 'last_seen'] loop
      begin execute format('alter publication supabase_realtime add table public.%I', t); exception when duplicate_object then null; end;
    end loop;
  end if;
end $$;
notify pgrst, 'reload schema';
