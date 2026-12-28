-- 16 Dec 2026: security fixes, reactions, chat and groups, map coordinates and live location.
-- Safe to run more than once.

-- 1. Security fixes ------------------------------------------------------------

-- A friendship row could be rewritten while accepting it (swap in another person, or flip who asked).
-- Only one change is allowed now: pending becomes accepted.
create or replace function public.friendships_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.user_a is distinct from old.user_a or new.user_b is distinct from old.user_b
     or new.requested_by is distinct from old.requested_by or new.created_at is distinct from old.created_at then
    raise exception 'A friendship cannot be changed, only accepted';
  end if;
  if old.status = 'accepted' and new.status <> 'accepted' then
    raise exception 'A friendship cannot go back to pending';
  end if;
  return new;
end;
$$;
drop trigger if exists friendships_guard on public.friendships;
create trigger friendships_guard before update on public.friendships for each row execute function public.friendships_guard();

-- A guest could move their invite to another plan. The plan and the guest are fixed now.
create or replace function public.party_guests_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.party_id is distinct from old.party_id or new.user_id is distinct from old.user_id then
    raise exception 'An invite cannot be moved';
  end if;
  return new;
end;
$$;
drop trigger if exists party_guests_guard on public.party_guests;
create trigger party_guests_guard before update on public.party_guests for each row execute function public.party_guests_guard();

-- Helper checks answered for any two people, so anyone could ask "are A and B friends" or "did A block B".
-- They now answer only when you are one of the two. The server (no user) still gets a full answer.
create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() in (a, b)) and exists (
    select 1 from friendships
    where user_a = least(a, b) and user_b = greatest(a, b) and status = 'accepted'
  );
$$;
create or replace function public.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() in (a, b))
     and exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;
create or replace function public.has_blocked(who uuid, target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() in (who, target))
     and exists (select 1 from blocks where blocker = who and blocked = target);
$$;
create or replace function public.party_member(pid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() = uid)
     and (exists (select 1 from parties where id = pid and host = uid)
       or exists (select 1 from party_guests where party_id = pid and user_id = uid));
$$;
create or replace function public.party_host(pid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() = uid) and exists (select 1 from parties where id = pid and host = uid);
$$;

-- profile_highlights compared two other people, which the stricter are_friends refuses. It reads the table itself now.
create or replace function public.profile_highlights(target uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with allowed as (select can_see_profile(target) as ok),
  together as (
    select unnest(with_ids) as friend from checkins where user_id = target
    union all
    select other.uid from parties p
      cross join lateral (
        select p.host as uid union all select g.user_id from party_guests g where g.party_id = p.id and g.status = 'going'
      ) other
      where p.starts_at < now()
        and (p.host = target or exists (select 1 from party_guests g where g.party_id = p.id and g.user_id = target and g.status = 'going'))
        and other.uid <> target
  ),
  dearest as (
    select t.friend, count(*) as times from together t
    where exists (select 1 from friendships f where f.user_a = least(target, t.friend) and f.user_b = greatest(target, t.friend) and f.status = 'accepted')
      and not is_blocked(auth.uid(), t.friend)
    group by t.friend order by count(*) desc, t.friend limit 1
  ),
  attended as (
    select p.kind, count(*) as n from parties p
    where p.starts_at < now()
      and (p.host = target or exists (select 1 from party_guests g where g.party_id = p.id and g.user_id = target and g.status = 'going'))
    group by p.kind
  )
  select case when (select ok from allowed) then jsonb_build_object(
    'dearest', (select jsonb_build_object('id', friend, 'times', times) from dearest),
    'plans', coalesce((select jsonb_object_agg(kind, n) from attended), '{}'::jsonb)
  ) else '{}'::jsonb end;
$$;

-- Signed-out visitors have no use for these.
revoke all on function public.are_friends(uuid, uuid), public.is_blocked(uuid, uuid), public.has_blocked(uuid, uuid),
  public.party_member(uuid, uuid), public.party_host(uuid, uuid), public.taste_match(uuid, public.item_category),
  public.search_items(text, public.item_category[], int) from public, anon;
grant execute on function public.are_friends(uuid, uuid), public.is_blocked(uuid, uuid), public.has_blocked(uuid, uuid),
  public.party_member(uuid, uuid), public.party_host(uuid, uuid), public.taste_match(uuid, public.item_category),
  public.search_items(text, public.item_category[], int) to authenticated, service_role;

-- Size limits on free text that had none. "not valid" keeps old rows and checks every new one.
do $$ begin alter table public.recommendations add constraint recommendations_message_len check (message is null or char_length(message) <= 500) not valid; exception when duplicate_object then null; end $$;
do $$ begin alter table public.checkins add constraint checkins_with_text_len check (with_text is null or char_length(with_text) <= 120) not valid; exception when duplicate_object then null; end $$;
do $$ begin alter table public.checkins add constraint checkins_with_ids_max check (cardinality(with_ids) <= 30) not valid; exception when duplicate_object then null; end $$;
do $$ begin alter table public.profiles add constraint profiles_name_len check (char_length(display_name) between 1 and 80) not valid; exception when duplicate_object then null; end $$;
do $$ begin alter table public.profiles add constraint profiles_city_len check (city is null or char_length(city) <= 60) not valid; exception when duplicate_object then null; end $$;
-- A profile photo must be a file in your own avatars folder, never a link to someone else's server.
do $$ begin alter table public.profiles add constraint profiles_avatar_own check (
  avatar_url is null or avatar_url ~ ('^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/avatars/' || id::text || '/')
) not valid; exception when duplicate_object then null; end $$;

-- 2. Reactions: "Same" and "No way" on a friend's check-in ---------------------------
-- The key is its own id. A two-column key would read as a second link between check-ins and profiles.
create table if not exists public.checkin_reactions (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid not null references public.checkins on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('same', 'noway')),
  created_at timestamptz not null default now(),
  constraint checkin_reactions_one_each unique (checkin_id, user_id)
);
alter table public.checkin_reactions enable row level security;
-- You see reactions on check-ins you can see. The check-in lookup runs under your own row rules.
drop policy if exists "reactions visible with the check-in" on public.checkin_reactions;
create policy "reactions visible with the check-in" on public.checkin_reactions for select to authenticated
  using (exists (select 1 from public.checkins c where c.id = checkin_id) and not is_blocked(auth.uid(), user_id));
drop policy if exists "react to a visible check-in" on public.checkin_reactions;
create policy "react to a visible check-in" on public.checkin_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.checkins c where c.id = checkin_id and c.user_id <> auth.uid()));
drop policy if exists "change own reaction" on public.checkin_reactions;
create policy "change own reaction" on public.checkin_reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and exists (select 1 from public.checkins c where c.id = checkin_id and c.user_id <> auth.uid()));
drop policy if exists "remove own reaction" on public.checkin_reactions;
create policy "remove own reaction" on public.checkin_reactions for delete to authenticated using (user_id = auth.uid());

-- 3. Chat and groups -----------------------------------------------------------
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  is_group boolean not null default false,
  name text check (name is null or char_length(name) between 1 and 60),
  -- Direct chats: "smaller id:larger id", so two people share exactly one.
  dm_key text unique,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create table if not exists public.chat_members (
  chat_id uuid not null references public.chats on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index if not exists chat_members_user on public.chat_members (user_id);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats on delete cascade,
  sender uuid not null references public.profiles on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  item_id uuid references public.items on delete set null,
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or item_id is not null)
);
create index if not exists messages_chat_created on public.messages (chat_id, created_at desc);

create or replace function public.chat_member(cid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() = uid) and exists (select 1 from chat_members where chat_id = cid and user_id = uid);
$$;

-- You can post when you are in the chat. In a direct chat, not when either of you blocked the other.
create or replace function public.can_post(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from chat_members where chat_id = cid and user_id = auth.uid())
     and not exists (
       select 1 from chats c join chat_members m on m.chat_id = c.id
       where c.id = cid and not c.is_group and m.user_id <> auth.uid()
         and exists (select 1 from blocks b where (b.blocker = auth.uid() and b.blocked = m.user_id) or (b.blocker = m.user_id and b.blocked = auth.uid()))
     );
$$;

alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;

-- Chats and memberships are created only by the functions below, so there are no insert policies for them.
drop policy if exists "chats visible to members" on public.chats;
create policy "chats visible to members" on public.chats for select to authenticated using (chat_member(id, auth.uid()));
drop policy if exists "members visible to members" on public.chat_members;
create policy "members visible to members" on public.chat_members for select to authenticated using (chat_member(chat_id, auth.uid()));
drop policy if exists "mark own chat read" on public.chat_members;
create policy "mark own chat read" on public.chat_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "leave a chat" on public.chat_members;
create policy "leave a chat" on public.chat_members for delete to authenticated using (user_id = auth.uid());
drop policy if exists "messages visible to members" on public.messages;
create policy "messages visible to members" on public.messages for select to authenticated using (chat_member(chat_id, auth.uid()));
drop policy if exists "members send messages" on public.messages;
create policy "members send messages" on public.messages for insert to authenticated with check (sender = auth.uid() and can_post(chat_id));
drop policy if exists "delete own message" on public.messages;
create policy "delete own message" on public.messages for delete to authenticated using (sender = auth.uid());

-- Only the read marker of a membership can change.
create or replace function public.chat_members_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.chat_id is distinct from old.chat_id or new.user_id is distinct from old.user_id or new.joined_at is distinct from old.joined_at then
    raise exception 'A membership cannot be moved';
  end if;
  return new;
end;
$$;
drop trigger if exists chat_members_guard on public.chat_members;
create trigger chat_members_guard before update on public.chat_members for each row execute function public.chat_members_guard();

-- A new message moves its chat to the top. A slow down stops floods: 30 messages a minute per person.
create or replace function public.messages_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from messages where sender = new.sender and created_at > now() - interval '1 minute') > 30 then
    raise exception 'Slow down. Too many messages.';
  end if;
  update chats set last_message_at = new.created_at where id = new.chat_id;
  update chat_members set last_read_at = new.created_at where chat_id = new.chat_id and user_id = new.sender;
  return new;
end;
$$;
drop trigger if exists messages_after on public.messages;
create trigger messages_after after insert on public.messages for each row execute function public.messages_after();

-- A chat with nobody left is removed.
create or replace function public.chat_members_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from chats c where c.id = old.chat_id and not exists (select 1 from chat_members m where m.chat_id = c.id);
  return old;
end;
$$;
drop trigger if exists chat_members_cleanup on public.chat_members;
create trigger chat_members_cleanup after delete on public.chat_members for each row execute function public.chat_members_cleanup();

-- Open (or start) the direct chat with a friend.
create or replace function public.open_dm(other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k text; cid uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if other = me then raise exception 'Pick a friend'; end if;
  if not are_friends(me, other) or is_blocked(me, other) then raise exception 'You can only message friends'; end if;
  k := least(me, other)::text || ':' || greatest(me, other)::text;
  select id into cid from chats where dm_key = k;
  if cid is null then
    insert into chats (is_group, dm_key, created_by) values (false, k, me) on conflict (dm_key) do nothing returning id into cid;
    if cid is null then select id into cid from chats where dm_key = k; end if;
  end if;
  insert into chat_members (chat_id, user_id) values (cid, me), (cid, other) on conflict do nothing;
  return cid;
end;
$$;

-- Start a group with friends. You plus up to 31 others.
create or replace function public.create_group(group_name text, member_ids uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cid uuid; ids uuid[];
begin
  if me is null then raise exception 'Not signed in'; end if;
  if char_length(btrim(coalesce(group_name, ''))) not between 1 and 60 then raise exception 'Give the group a name, up to 60 letters'; end if;
  select array_agg(distinct x) into ids from unnest(member_ids) x where x <> me;
  if coalesce(cardinality(ids), 0) < 1 then raise exception 'Add at least one friend'; end if;
  if cardinality(ids) > 31 then raise exception 'A group holds up to 32 people'; end if;
  if exists (select 1 from unnest(ids) x where not are_friends(me, x) or is_blocked(me, x)) then raise exception 'You can only add friends'; end if;
  insert into chats (is_group, name, created_by) values (true, btrim(group_name), me) returning id into cid;
  insert into chat_members (chat_id, user_id) select cid, me union all select cid, x from unnest(ids) x;
  return cid;
end;
$$;

-- Any member can add one of their own friends to a group.
create or replace function public.add_group_member(cid uuid, who uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from chats c join chat_members m on m.chat_id = c.id where c.id = cid and c.is_group and m.user_id = me) then raise exception 'Group not found'; end if;
  if not are_friends(me, who) or is_blocked(me, who) then raise exception 'You can only add friends'; end if;
  if (select count(*) from chat_members where chat_id = cid) >= 32 then raise exception 'A group holds up to 32 people'; end if;
  insert into chat_members (chat_id, user_id) values (cid, who) on conflict do nothing;
end;
$$;

-- Rename a group you are in.
create or replace function public.rename_group(cid uuid, group_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(group_name, ''))) not between 1 and 60 then raise exception 'Give the group a name, up to 60 letters'; end if;
  update chats set name = btrim(group_name)
  where id = cid and is_group and exists (select 1 from chat_members m where m.chat_id = cid and m.user_id = auth.uid());
  if not found then raise exception 'Group not found'; end if;
end;
$$;

-- Your chats, newest first, with the last message and how many you have not read.
-- Later upgrades give this list more columns, so it has to go before it comes back.
drop function if exists public.chat_list();
create or replace function public.chat_list()
returns table (chat_id uuid, is_group boolean, name text, last_message_at timestamptz, last_body text, last_item uuid, last_sender uuid, unread int)
language sql stable security definer set search_path = public as $$
  select c.id, c.is_group, c.name, c.last_message_at, lm.body, lm.item_id, lm.sender,
         (select count(*)::int from messages x where x.chat_id = c.id and x.created_at > me.last_read_at and x.sender <> auth.uid())
  from chat_members me
  join chats c on c.id = me.chat_id
  left join lateral (select m.body, m.item_id, m.sender from messages m where m.chat_id = c.id order by m.created_at desc limit 1) lm on true
  where me.user_id = auth.uid()
  order by c.last_message_at desc
  limit 100;
$$;

revoke all on function public.chat_member(uuid, uuid), public.can_post(uuid), public.open_dm(uuid), public.create_group(text, uuid[]),
  public.add_group_member(uuid, uuid), public.rename_group(uuid, text), public.chat_list() from public, anon;
grant execute on function public.chat_member(uuid, uuid), public.can_post(uuid), public.open_dm(uuid), public.create_group(text, uuid[]),
  public.add_group_member(uuid, uuid), public.rename_group(uuid, text), public.chat_list() to authenticated;
-- Trigger functions are never called directly.
revoke all on function public.friendships_guard(), public.party_guests_guard(), public.chat_members_guard(), public.messages_after(), public.chat_members_cleanup() from public, anon, authenticated;

-- Live updates for open chats. Row rules still apply to what each person receives.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end;
  end if;
end $$;

-- 4. Map -----------------------------------------------------------------------
-- Where a place is, so friends' places can sit on a map.
alter table public.items add column if not exists lat double precision;
alter table public.items add column if not exists lon double precision;
do $$ begin alter table public.items add constraint items_coords check ((lat is null) = (lon is null) and (lat is null or (lat between -90 and 90 and lon between -180 and 180))); exception when duplicate_object then null; end $$;

-- Live location. Off until you turn it on. Friends see it for 8 hours after your last update, then it hides.
create table if not exists public.live_locations (
  user_id uuid primary key references public.profiles on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  updated_at timestamptz not null default now()
);
alter table public.live_locations enable row level security;
drop policy if exists "location visible to self and friends" on public.live_locations;
create policy "location visible to self and friends" on public.live_locations for select to authenticated
  using (user_id = auth.uid() or (updated_at > now() - interval '8 hours' and are_friends(auth.uid(), user_id) and not is_blocked(auth.uid(), user_id)));
drop policy if exists "share own location" on public.live_locations;
create policy "share own location" on public.live_locations for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "update own location" on public.live_locations;
create policy "update own location" on public.live_locations for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "hide own location" on public.live_locations;
create policy "hide own location" on public.live_locations for delete to authenticated using (user_id = auth.uid());

-- The server stamps the time, so nobody can post a location that never expires.
create or replace function public.live_locations_stamp() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists live_locations_stamp on public.live_locations;
create trigger live_locations_stamp before insert or update on public.live_locations for each row execute function public.live_locations_stamp();
revoke all on function public.live_locations_stamp() from public, anon, authenticated;

grant select, insert, update, delete on public.checkin_reactions, public.chat_members, public.messages, public.live_locations to authenticated;
grant select on public.chats to authenticated;
grant all on public.checkin_reactions, public.chats, public.chat_members, public.messages, public.live_locations to service_role;
