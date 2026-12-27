-- 27 Dec 2026: notifications. Safe to run more than once.
-- An event (a pick, a message, a friend request...) writes one row per person to `notices`.
-- Phones and browsers that registered for push get it from the `push` function right away.
-- Other phones read new rows themselves, live while the app runs and every so often in the background.

-- Kept out of the public schema: the API cannot reach it, so nobody can fake a notification or read the keys.
create schema if not exists private;
revoke all on schema private from public;
do $$ begin create extension if not exists pg_net; exception when others then raise notice 'pg_net is not available: %', sqlerrm; end $$;

create table if not exists private.push_config (
  one boolean primary key default true check (one),
  url text,
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  vapid_public text,
  vapid_private text
);
insert into private.push_config default values on conflict do nothing;

create table if not exists public.notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  actor uuid references public.profiles on delete cascade,
  kind text not null check (kind in ('picks', 'messages', 'friends', 'plans', 'checkins')),
  title text not null,
  body text not null default '',
  url text not null,
  -- Same tag: the newer notification takes the place of the older one, like one per chat.
  tag text not null,
  -- Taking back the message or the check-in takes back its notice.
  message_id uuid references public.messages on delete cascade,
  checkin_id uuid references public.checkins on delete cascade,
  party_id uuid references public.parties on delete cascade,
  pushed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notices_user on public.notices (user_id, id desc);
create index if not exists notices_created on public.notices (created_at);
create index if not exists notices_actor on public.notices (actor);
create index if not exists notices_message on public.notices (message_id) where message_id is not null;
create index if not exists notices_checkin on public.notices (checkin_id) where checkin_id is not null;
create index if not exists notices_party on public.notices (party_id) where party_id is not null;
alter table public.notices enable row level security;
drop policy if exists "own notices" on public.notices;
create policy "own notices" on public.notices for select to authenticated using (user_id = auth.uid());

-- What you turned off in Settings. No row means everything is on.
create table if not exists public.notice_prefs (
  user_id uuid primary key references public.profiles on delete cascade,
  muted text[] not null default '{}' check (cardinality(muted) <= 10)
);
alter table public.notice_prefs enable row level security;
drop policy if exists "own notice prefs" on public.notice_prefs;
create policy "own notice prefs" on public.notice_prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Phones and browsers that take push. No policies on purpose: reached only through the functions below.
create table if not exists public.push_devices (
  token text primary key check (char_length(token) between 20 and 1000),
  user_id uuid not null references public.profiles on delete cascade,
  platform text not null check (platform in ('android', 'web')),
  p256dh text check (char_length(p256dh) <= 200),
  auth text check (char_length(auth) <= 100),
  updated_at timestamptz not null default now()
);
create index if not exists push_devices_user on public.push_devices (user_id);
alter table public.push_devices enable row level security;

/* Writes the notices. Never fails the event that caused it: a message must send even when this cannot. */
create or replace function private.notify(people uuid[], who uuid, k text, ttl text, txt text, link text, tg text,
  msg uuid default null, ci uuid default null, pt uuid default null) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  delete from notices where id in (select n.id from notices n where n.created_at < now() - interval '14 days' limit 200);
  insert into notices (user_id, actor, kind, title, body, url, tag, message_id, checkin_id, party_id)
  select p, who, k, left(ttl, 120), left(regexp_replace(coalesce(txt, ''), '\s+', ' ', 'g'), 180), link, tg, msg, ci, pt
  from (select distinct unnest(people) p) x
  where p is not null and p <> who
    and not exists (select 1 from blocks b where (b.blocker = p and b.blocked = who) or (b.blocker = who and b.blocked = p))
    and not exists (select 1 from notice_prefs np where np.user_id = p and k = any (np.muted))
    -- One person cannot flood another, and undoing and redoing something does not ring twice.
    and (select count(*) from notices n where n.user_id = p and n.actor = who and n.created_at > now() - interval '1 hour') < 100
    and (k = 'messages' or not exists (select 1 from notices n where n.user_id = p and n.actor = who and n.tag = tg and n.created_at > now() - interval '1 hour'));
exception when others then raise warning 'notify: %', sqlerrm;
end;
$$;

/* Hands new notices to the push function, only when someone in them has a registered device. */
create or replace function private.notices_push() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare cfg private.push_config; ids bigint[];
begin
  select * into cfg from private.push_config;
  select array_agg(n.id) into ids from added n where exists (select 1 from push_devices d where d.user_id = n.user_id);
  if cfg.url is not null and ids is not null then
    perform net.http_post(url := cfg.url, body := jsonb_build_object('ids', to_jsonb(ids)),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret), timeout_milliseconds := 15000);
  end if;
  return null;
exception when others then raise warning 'push: %', sqlerrm; return null;
end;
$$;
drop trigger if exists notices_push on public.notices;
create trigger notices_push after insert on public.notices referencing new table as added for each statement execute function private.notices_push();

create or replace function private.name_of(who uuid) returns text
language sql stable security definer set search_path = public as $$ select display_name from profiles where id = who $$;
create or replace function private.title_of(item uuid) returns text
language sql stable security definer set search_path = public as $$ select title from items where id = item $$;

-- The events ----------------------------------------------------------------------
create or replace function private.on_event() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare c record; pal uuid; others uuid[];
begin
  if tg_table_name = 'recommendations' then
    perform private.notify(array[new.to_user], new.from_user, 'picks', name_of(new.from_user) || ' sent you a pick',
      title_of(new.item_id) || case when coalesce(new.message, '') <> '' then ': "' || new.message || '"' else '' end,
      '/item/' || new.item_id, 'pick-' || new.from_user || '-' || new.item_id);

  elsif tg_table_name = 'friendships' then
    if tg_op = 'INSERT' and new.status = 'pending' then
      perform private.notify(array[new.user_a, new.user_b], new.requested_by, 'friends', name_of(new.requested_by) || ' wants to be friends',
        'Open Activity to answer.', '/activity', 'friend-' || new.requested_by);
    elsif new.status = 'accepted' and (tg_op = 'INSERT' or old.status = 'pending') then
      pal := case when new.user_a = new.requested_by then new.user_b else new.user_a end;
      perform private.notify(array[new.requested_by], pal, 'friends', name_of(pal) || ' is now your friend',
        case when new.via_invite then 'They joined with your invite link.' else 'See what they are into.' end, '/friend/' || pal, 'friend-' || pal);
    end if;

  elsif tg_table_name = 'messages' then
    select ch.is_group, ch.name into c from chats ch where ch.id = new.chat_id;
    select array_agg(m.user_id) into others from chat_members m where m.chat_id = new.chat_id and m.user_id <> new.sender;
    perform private.notify(others, new.sender, 'messages', name_of(new.sender) || case when c.is_group then ' in ' || coalesce(c.name, 'a group') else '' end,
      case when new.body <> '' then new.body else 'Shared ' || coalesce(title_of(new.item_id), 'something') end,
      '/chats/' || new.chat_id, 'chat-' || new.chat_id, msg => new.id);

  elsif tg_table_name = 'chat_members' then
    -- Only a group, and only when someone else added you.
    select ch.is_group, ch.name into c from chats ch where ch.id = new.chat_id;
    if c.is_group and auth.uid() is not null and auth.uid() <> new.user_id then
      perform private.notify(array[new.user_id], auth.uid(), 'messages', name_of(auth.uid()) || ' added you to ' || coalesce(c.name, 'a group'),
        'Say hello.', '/chats/' || new.chat_id, 'chat-' || new.chat_id);
    end if;

  elsif tg_table_name = 'checkin_reactions' then
    select ck.user_id, ck.item_id into c from checkins ck where ck.id = new.checkin_id;
    perform private.notify(array[c.user_id], new.user_id, 'checkins', name_of(new.user_id) || ' reacted to your check-in',
      case when new.kind = 'same' then 'Same here: ' else 'No way: ' end || coalesce(title_of(c.item_id), ''), '/item/' || c.item_id,
      'react-' || new.user_id || '-' || new.checkin_id, ci => new.checkin_id);

  elsif tg_table_name = 'checkins' then
    -- Only when you switched on "Notify friends" for this check-in.
    if new.notify then
      select array_agg(case when f.user_a = new.user_id then f.user_b else f.user_a end) into others
        from friendships f where new.user_id in (f.user_a, f.user_b) and f.status = 'accepted';
      perform private.notify(others, new.user_id, 'checkins', name_of(new.user_id) || ' checked in ' || coalesce(title_of(new.item_id), 'something'),
        case new.verdict when 'loved' then 'Loved it' when 'liked' then 'Liked it' when 'timepass' then 'Timepass' else 'Skip' end
          || case when coalesce(new.note, '') <> '' then ': "' || new.note || '"' else '' end,
        '/item/' || new.item_id, 'checkin-' || new.id, ci => new.id);
    end if;

  elsif tg_table_name = 'party_guests' then
    select pa.host, pa.title, pa.place into c from parties pa where pa.id = new.party_id;
    if tg_op = 'INSERT' and new.status = 'invited' then
      perform private.notify(array[new.user_id], c.host, 'plans', name_of(c.host) || ' invited you',
        c.title || coalesce(' at ' || nullif(c.place, ''), '') || '. Are you in?', '/activity', 'party-' || new.party_id, pt => new.party_id);
    elsif tg_op = 'UPDATE' and new.status <> old.status and new.status in ('going', 'declined') then
      perform private.notify(array[c.host], new.user_id, 'plans', name_of(new.user_id) || case when new.status = 'going' then ' is in' else ' cannot make it' end,
        c.title, '/activity', 'party-' || new.party_id || '-' || new.user_id || '-' || new.status, pt => new.party_id);
    end if;
  end if;
  return null;
exception when others then raise warning 'notice for %: %', tg_table_name, sqlerrm; return null;
end;
$$;

drop trigger if exists notice_pick on public.recommendations;
create trigger notice_pick after insert on public.recommendations for each row execute function private.on_event();
drop trigger if exists notice_friend on public.friendships;
create trigger notice_friend after insert or update on public.friendships for each row execute function private.on_event();
drop trigger if exists notice_message on public.messages;
create trigger notice_message after insert on public.messages for each row execute function private.on_event();
drop trigger if exists notice_group on public.chat_members;
create trigger notice_group after insert on public.chat_members for each row execute function private.on_event();
drop trigger if exists notice_reaction on public.checkin_reactions;
create trigger notice_reaction after insert on public.checkin_reactions for each row execute function private.on_event();
drop trigger if exists notice_checkin on public.checkins;
create trigger notice_checkin after insert on public.checkins for each row execute function private.on_event();
drop trigger if exists notice_party on public.party_guests;
create trigger notice_party after insert or update on public.party_guests for each row execute function private.on_event();

-- For the app -----------------------------------------------------------------------
/* Your newest notice, so a phone starts counting from now and not from last week. */
create or replace function public.latest_notice() returns bigint
language sql stable security definer set search_path = public as $$ select coalesce(max(id), 0) from notices where user_id = auth.uid() $$;

/* What came in after `seen`, oldest first, without messages you already read. */
create or replace function public.new_notices(seen bigint)
returns table (id bigint, title text, body text, url text, tag text, pushed boolean)
language sql stable security definer set search_path = public as $$
  select * from (
    select n.id, n.title, n.body, n.url, n.tag, n.pushed_at is not null
    from notices n left join messages m on m.id = n.message_id
      left join chat_members cm on cm.chat_id = m.chat_id and cm.user_id = n.user_id
    where n.user_id = auth.uid() and n.id > seen and n.created_at > now() - interval '3 days'
      and (n.message_id is null or cm.last_read_at < m.created_at)
    order by n.id desc limit 20) x order by 1;
$$;

/* Browser push goes only to the browser makers' own push servers. */
create or replace function public.register_device(device_token text, device_platform text, key_p256dh text default null, key_auth text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if device_platform = 'web' and (key_p256dh is null or key_auth is null or device_token !~
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/') then
    raise exception 'This browser is not supported';
  end if;
  insert into push_devices (token, user_id, platform, p256dh, auth) values (device_token, me, device_platform, key_p256dh, key_auth)
  on conflict (token) do update set user_id = me, platform = excluded.platform, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
  delete from push_devices d where d.user_id = me and d.token not in (select t.token from push_devices t where t.user_id = me order by t.updated_at desc limit 10);
end;
$$;
create or replace function public.forget_device(device_token text) returns void
language sql security definer set search_path = public as $$ delete from push_devices where token = device_token and user_id = auth.uid() $$;

/* The public half of the browser push key. */
create or replace function public.push_key() returns text
language sql stable security definer set search_path = public, private as $$ select vapid_public from private.push_config $$;

-- For the push function. Both answer only to the secret, which never leaves the database and that function.
create or replace function public.push_job(key text, notice_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare cfg private.push_config;
begin
  select * into cfg from private.push_config;
  if key is distinct from cfg.secret then raise exception 'No'; end if;
  return jsonb_build_object('vapidPublic', cfg.vapid_public, 'vapidPrivate', cfg.vapid_private, 'jobs', coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'url', n.url, 'tag', n.tag,
      'token', d.token, 'platform', d.platform, 'p256dh', d.p256dh, 'auth', d.auth))
    from notices n join push_devices d on d.user_id = n.user_id
    where n.id = any (notice_ids) and n.pushed_at is null), '[]'::jsonb));
end;
$$;
create or replace function public.push_done(key text, sent bigint[], dead text[]) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if key is distinct from (select secret from private.push_config) then raise exception 'No'; end if;
  update notices set pushed_at = now() where id = any (sent);
  delete from push_devices where token = any (dead);
end;
$$;

grant select on public.notices to authenticated;
grant select, insert, update, delete on public.notice_prefs to authenticated;
revoke all on public.push_devices from authenticated, anon;
grant all on public.notices, public.notice_prefs, public.push_devices to service_role;
revoke all on function public.latest_notice(), public.new_notices(bigint), public.register_device(text, text, text, text), public.forget_device(text),
  public.push_key(), public.push_job(text, bigint[]), public.push_done(text, bigint[], text[]) from public, anon;
grant execute on function public.latest_notice(), public.new_notices(bigint), public.register_device(text, text, text, text), public.forget_device(text), public.push_key() to authenticated;
grant execute on function public.push_job(text, bigint[]), public.push_done(text, bigint[], text[]) to service_role;
revoke all on all functions in schema private from public;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.notices; exception when duplicate_object then null; end;
  end if;
end $$;
notify pgrst, 'reload schema';
