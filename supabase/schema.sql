-- VibeCheck database schema (Supabase / Postgres).
-- Run in the Supabase SQL editor, or save as a migration under supabase/migrations.

create extension if not exists pg_trgm;

-- Profiles ------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null,
  avatar_url text,
  city text,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

-- Friendships: one row per pair, user_a < user_b. Pending until accepted.
create type friendship_status as enum ('pending', 'accepted');
create table public.friendships (
  user_a uuid not null references public.profiles on delete cascade,
  user_b uuid not null references public.profiles on delete cascade,
  requested_by uuid not null references public.profiles on delete cascade,
  status friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

-- The primary key covers lookups by user_a. This covers lookups by user_b.
create index friendships_user_b on public.friendships (user_b);

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where user_a = least(a, b) and user_b = greatest(a, b) and status = 'accepted'
  );
$$;

-- Blocks: the blocker stops seeing the blocked user and the other way round.
create table public.blocks (
  blocker uuid not null references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

-- True when either user blocked the other.
create or replace function public.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

-- True when `who` blocked `target`. Runs as owner so the blocked person's queries can check it.
create or replace function public.has_blocked(who uuid, target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where blocker = who and blocked = target);
$$;

-- Items: one row per movie, show, book, game or place, cached from its source API.
create type item_category as enum ('movie', 'tv', 'book', 'game', 'place', 'experience', 'food', 'country', 'adventure');
create table public.items (
  id uuid primary key default gen_random_uuid(),
  category item_category not null,
  source text not null,          -- tmdb | google_books | igdb | google_places | custom
  external_id text not null,
  title text not null,
  subtitle text,                 -- year, author, city
  image_url text,
  backdrop_url text,
  trailer_key text,              -- YouTube key from TMDB videos
  meta jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  unique (source, external_id)
);
create index items_title_trgm on public.items using gin (title gin_trgm_ops);

-- Check-ins: "just watched / read / played / visited".
create type verdict as enum ('loved', 'liked', 'timepass', 'skip');
create type visibility as enum ('friends', 'public');
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  verdict verdict not null,
  note text check (char_length(note) <= 500),
  visibility visibility not null default 'friends',
  source text not null default 'manual', -- manual | netflix_import | trakt | android_now_playing
  created_at timestamptz not null default now()
);
create index checkins_user_created on public.checkins (user_id, created_at desc);
create index checkins_item on public.checkins (item_id);

-- Direct picks sent to one friend.
create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles on delete cascade,
  to_user uuid not null references public.profiles on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  message text,
  created_at timestamptz not null default now()
);

-- Watch, Read, Play and Visit lists.
create type list_kind as enum ('watch', 'read', 'play', 'visit');
create table public.list_items (
  user_id uuid not null references public.profiles on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  kind list_kind not null,
  recommended_by uuid references public.profiles on delete set null,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- Top 10 per category.
create table public.top_ten (
  user_id uuid not null references public.profiles on delete cascade,
  category item_category not null,
  rank smallint not null check (rank between 1 and 10),
  item_id uuid not null references public.items on delete cascade,
  primary key (user_id, category, rank),
  unique (user_id, category, item_id)
);

-- Prompts created by watch sync: "You finished X. How was it?"
create table public.watch_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  provider text not null,        -- netflix | prime | trakt | other
  finished_at timestamptz not null,
  answered_checkin uuid references public.checkins on delete set null,
  unique (user_id, item_id, provider, finished_at)
);

-- Row level security ------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.items enable row level security;
alter table public.checkins enable row level security;
alter table public.recommendations enable row level security;
alter table public.list_items enable row level security;
alter table public.top_ten enable row level security;
alter table public.watch_events enable row level security;
alter table public.blocks enable row level security;

-- Someone who blocked you disappears for you. People you blocked stay visible so you can unblock them.
create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using (not has_blocked(id, auth.uid()));
create policy "own profile insert" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid());

create policy "see own friendships" on public.friendships for select to authenticated using (auth.uid() in (user_a, user_b));
create policy "send request" on public.friendships for insert to authenticated with check (requested_by = auth.uid() and auth.uid() in (user_a, user_b) and status = 'pending' and not is_blocked(user_a, user_b));
create policy "accept request" on public.friendships for update to authenticated using (auth.uid() in (user_a, user_b) and requested_by <> auth.uid());
create policy "remove friendship" on public.friendships for delete to authenticated using (auth.uid() in (user_a, user_b));

create policy "items readable" on public.items for select to authenticated using (true);
-- Items are written by the edge function that calls the media APIs (service role), so no insert policy.

create policy "checkins visible" on public.checkins for select to authenticated using (
  user_id = auth.uid()
  or (
    not is_blocked(auth.uid(), user_id)
    and (are_friends(auth.uid(), user_id) or (visibility = 'public' and exists (select 1 from profiles p where p.id = user_id and p.is_public)))
  )
);
create policy "own checkins write" on public.checkins for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "recs between friends" on public.recommendations for select to authenticated using (auth.uid() in (from_user, to_user) and not is_blocked(from_user, to_user));
create policy "send rec to friend" on public.recommendations for insert to authenticated with check (from_user = auth.uid() and are_friends(from_user, to_user));

create policy "own lists" on public.list_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "top ten visible" on public.top_ten for select to authenticated using (
  user_id = auth.uid()
  or (not is_blocked(auth.uid(), user_id) and (are_friends(auth.uid(), user_id) or exists (select 1 from profiles p where p.id = user_id and p.is_public)))
);
create policy "own top ten write" on public.top_ten for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own blocks" on public.blocks for all to authenticated using (blocker = auth.uid()) with check (blocker = auth.uid());

create policy "own watch events" on public.watch_events for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Feed: friends' check-ins plus your own, newest first.
create or replace view public.feed with (security_invoker = true) as
  select c.*, p.display_name, p.avatar_url, i.title, i.category, i.image_url, i.backdrop_url
  from checkins c
  join profiles p on p.id = c.user_id
  join items i on i.id = c.item_id;

-- Taste match: share of items you both rated where your verdicts sit within one step.
create or replace function public.taste_match(other uuid, cat item_category)
returns integer language sql stable security invoker set search_path = public as $$
  with mine as (
    select distinct on (item_id) item_id, array_position(enum_range(null::verdict), verdict) v
    from checkins where user_id = auth.uid() order by item_id, created_at desc
  ), theirs as (
    select distinct on (item_id) item_id, array_position(enum_range(null::verdict), verdict) v
    from checkins where user_id = other order by item_id, created_at desc
  )
  select coalesce(round(100.0 * avg(case when abs(m.v - t.v) <= 1 then 1 else 0 end))::int, 0)
  from mine m join theirs t using (item_id) join items i on i.id = m.item_id
  where i.category = cat;
$$;

-- Watch prompts the user waved away ("Not now") stay hidden.
alter table public.watch_events add column if not exists dismissed boolean not null default false;

-- Friend count for any profile. RLS hides other people's friendships, so this runs as the owner.
create or replace function public.friend_count(uid uuid)
returns integer language sql stable security definer set search_path = public as $$
  -- Hidden (0) on a private profile unless you are that person or their friend.
  select case
    when uid = auth.uid() or are_friends(auth.uid(), uid) or (not is_blocked(auth.uid(), uid) and exists (select 1 from profiles where id = uid and is_public))
    then (select count(*)::int from friendships where status = 'accepted' and uid in (user_a, user_b))
    else 0 end;
$$;

-- Replace your Top 10 for one category in a single transaction. Order of item_ids is the rank.
create or replace function public.set_top_ten(cat item_category, item_ids uuid[])
returns void language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if coalesce(array_length(item_ids, 1), 0) > 10 then raise exception 'A Top 10 holds at most 10 items'; end if;
  delete from top_ten where user_id = auth.uid() and category = cat;
  insert into top_ten (user_id, category, rank, item_id)
    select auth.uid(), cat, t.ord::smallint, t.item
    from unnest(item_ids) with ordinality as t(item, ord);
end;
$$;

-- App Store rule: users must be able to delete their account in the app.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.friend_count(uuid) from public, anon;
revoke all on function public.set_top_ten(item_category, uuid[]) from public, anon;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.friend_count(uuid) to authenticated;
grant execute on function public.set_top_ten(item_category, uuid[]) to authenticated;

-- Block someone: hides both of you from each other and ends any friendship or request.
create or replace function public.block_user(target uuid)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if target = auth.uid() then raise exception 'You cannot block yourself'; end if;
  insert into blocks (blocker, blocked) values (auth.uid(), target) on conflict do nothing;
  delete from friendships where user_a = least(auth.uid(), target) and user_b = greatest(auth.uid(), target);
end;
$$;

revoke all on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;

-- Check-in details: theatre, platform, book format, and private ebook files.

alter table public.checkins add column if not exists in_theatre boolean not null default false;
alter table public.checkins add column if not exists platform text;
alter table public.checkins add column if not exists book_format text;
alter table public.checkins add column if not exists file_path text;

do $$ begin
  alter table public.checkins add constraint checkins_platform_len check (platform is null or char_length(platform) between 1 and 40);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.checkins add constraint checkins_book_format check (book_format is null or book_format in ('physical', 'kindle', 'pdf'));
exception when duplicate_object then null; end $$;

-- Ebook and PDF uploads. Private: each file lives under the owner's id and only the owner can read it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ebooks', 'ebooks', false, 52428800, array['application/pdf', 'application/epub+zip'])
on conflict (id) do nothing;

drop policy if exists "own ebooks read" on storage.objects;
create policy "own ebooks read" on storage.objects for select to authenticated
  using (bucket_id = 'ebooks' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own ebooks upload" on storage.objects;
create policy "own ebooks upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'ebooks' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own ebooks delete" on storage.objects;
create policy "own ebooks delete" on storage.objects for delete to authenticated
  using (bucket_id = 'ebooks' and (storage.foldername(name))[1] = auth.uid()::text);

-- Genres on items, for genre filters in Feed, Search and profile history.
alter table public.items add column if not exists genres text[] not null default '{}';
create index if not exists items_genres on public.items using gin (genres);

-- Profile details: bio, photo storage, and birthdays that only friends can see 
alter table public.profiles add column if not exists bio text;
do $$ begin
  alter table public.profiles add constraint profiles_bio_len check (bio is null or char_length(bio) <= 160);
exception when duplicate_object then null; end $$;

-- Birthdays live in their own table so people who are not your friends never see them.
create table if not exists public.birthdays (
  user_id uuid primary key references public.profiles on delete cascade,
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  year smallint check (year is null or year between 1900 and 2100),
  show_year boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.birthdays enable row level security;
drop policy if exists "birthday visible to self and friends" on public.birthdays;
create policy "birthday visible to self and friends" on public.birthdays for select to authenticated
  using (user_id = auth.uid() or (are_friends(user_id, auth.uid()) and not has_blocked(user_id, auth.uid())));
drop policy if exists "own birthday insert" on public.birthdays;
create policy "own birthday insert" on public.birthdays for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "own birthday update" on public.birthdays;
create policy "own birthday update" on public.birthdays for update to authenticated using (user_id = auth.uid());
drop policy if exists "own birthday delete" on public.birthdays;
create policy "own birthday delete" on public.birthdays for delete to authenticated using (user_id = auth.uid());

-- Friends see the year only when the owner allows it.
create or replace view public.friend_birthdays with (security_invoker = true) as
  select user_id, month, day, case when show_year or user_id = auth.uid() then year end as year, show_year
  from public.birthdays;

grant select, insert, update, delete on public.birthdays to authenticated;
grant select on public.friend_birthdays to authenticated;
grant all on public.birthdays to service_role;

-- Profile photos: public to read (they show next to names), each person writes only their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "own avatar upload" on storage.objects;
create policy "own avatar upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own avatar update" on storage.objects;
create policy "own avatar update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own avatar delete" on storage.objects;
create policy "own avatar delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Per check-in switches: show in Feed, and alert friends.
alter table public.checkins add column if not exists in_feed boolean not null default true;
alter table public.checkins add column if not exists notify boolean not null default false;
create index if not exists checkins_notify on public.checkins (created_at desc) where notify;


-- When you watched, read, played or visited it, and who you were with.
alter table public.checkins add column if not exists done_on date;
alter table public.checkins add column if not exists with_ids uuid[] not null default '{}';
alter table public.checkins add column if not exists with_text text;

drop policy if exists "avatars readable" on storage.objects;
create policy "avatars readable" on storage.objects for select to anon, authenticated using (bucket_id = 'avatars');

-- Watch parties: a host picks a title, a place and a time, and invites friends who answer going or not.
create table if not exists public.parties (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references public.profiles on delete cascade,
  item_id uuid references public.items on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  place text check (place is null or char_length(place) <= 200),
  starts_at timestamptz not null,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists parties_starts on public.parties (starts_at);

create table if not exists public.party_guests (
  party_id uuid not null references public.parties on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'going', 'declined')),
  responded_at timestamptz,
  primary key (party_id, user_id)
);
create index if not exists party_guests_user on public.party_guests (user_id);

-- Looks past row security so the policies below do not loop into each other.
create or replace function public.party_member(pid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from parties where id = pid and host = uid)
      or exists (select 1 from party_guests where party_id = pid and user_id = uid);
$$;
create or replace function public.party_host(pid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from parties where id = pid and host = uid);
$$;

alter table public.parties enable row level security;
alter table public.party_guests enable row level security;

drop policy if exists "party visible to members" on public.parties;
create policy "party visible to members" on public.parties for select to authenticated using (host = auth.uid() or party_member(id, auth.uid()));
drop policy if exists "host creates party" on public.parties;
create policy "host creates party" on public.parties for insert to authenticated with check (host = auth.uid());
drop policy if exists "host edits party" on public.parties;
create policy "host edits party" on public.parties for update to authenticated using (host = auth.uid()) with check (host = auth.uid());
drop policy if exists "host cancels party" on public.parties;
create policy "host cancels party" on public.parties for delete to authenticated using (host = auth.uid());

drop policy if exists "guests visible to members" on public.party_guests;
create policy "guests visible to members" on public.party_guests for select to authenticated using (party_member(party_id, auth.uid()));
drop policy if exists "host invites friends" on public.party_guests;
create policy "host invites friends" on public.party_guests for insert to authenticated
  with check (party_host(party_id, auth.uid()) and are_friends(auth.uid(), user_id) and status = 'invited');
drop policy if exists "guest answers" on public.party_guests;
create policy "guest answers" on public.party_guests for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "host removes guest" on public.party_guests;
create policy "host removes guest" on public.party_guests for delete to authenticated using (party_host(party_id, auth.uid()) or user_id = auth.uid());

grant select, insert, update, delete on public.parties, public.party_guests to authenticated;
grant all on public.parties, public.party_guests to service_role;
grant execute on function public.party_member(uuid, uuid), public.party_host(uuid, uuid) to authenticated;

-- A plan is a watch party, a dinner, an outing, an activity, a game or a party.
alter table public.parties add column if not exists kind text not null default 'watch';
do $$ begin
  alter table public.parties add constraint parties_kind check (kind in ('watch', 'dinner', 'outing', 'activity', 'game', 'party'));
exception when duplicate_object then null; end $$;

-- Who can see someone's extras: themselves, their friends, or anyone when the profile is public.
create or replace function public.can_see_profile(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select target = auth.uid()
      or (not is_blocked(auth.uid(), target)
          and (are_friends(auth.uid(), target) or exists (select 1 from profiles where id = target and is_public)));
$$;

-- Dearest friend (most check-ins and plans together) and plans attended by kind.
create or replace function public.profile_highlights(target uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with allowed as (select can_see_profile(target) as ok),
  together as (
    select unnest(with_ids) as friend from checkins where user_id = target
    union all
    -- Past plans where both went (the host counts as going).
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
    where are_friends(target, t.friend) and not is_blocked(auth.uid(), t.friend)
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

-- A friend's friends. Only for you and their friends, never people blocked by or blocking you.
create or replace function public.friends_of(target uuid)
returns setof public.profiles language sql stable security definer set search_path = public as $$
  select p.* from friendships f
  join profiles p on p.id = case when f.user_a = target then f.user_b else f.user_a end
  where f.status = 'accepted' and target in (f.user_a, f.user_b)
    and (target = auth.uid() or are_friends(auth.uid(), target))
    and not is_blocked(auth.uid(), p.id)
  order by p.display_name;
$$;

revoke all on function public.can_see_profile(uuid), public.profile_highlights(uuid), public.friends_of(uuid) from public, anon;
grant execute on function public.can_see_profile(uuid), public.profile_highlights(uuid), public.friends_of(uuid) to authenticated;

-- Titles someone already saved whose names look like the query ("intersteller" finds "Interstellar").
create or replace function public.search_items(q text, cats public.item_category[] default null, lim int default 20)
returns setof public.items language sql stable set search_path = public, extensions as $$
  select * from items
  where (cats is null or category = any (cats))
    and (title ilike '%' || q || '%' or word_similarity(lower(q), lower(title)) > 0.4)
  order by (lower(title) = lower(q)) desc, word_similarity(lower(q), lower(title)) desc, similarity(lower(q), lower(title)) desc
  limit least(greatest(lim, 1), 50);
$$;
grant execute on function public.search_items(text, public.item_category[], int) to authenticated, service_role;

-- Titles people loved most lately, across everyone on the app. Only counts leave the database, never who.
create or replace function public.hot_items(cats public.item_category[] default null, days int default 14, lim int default 20)
returns table (item_id uuid, people bigint, loved bigint, liked bigint, score bigint)
language sql stable security definer set search_path = public as $$
  select c.item_id,
         count(distinct c.user_id) as people,
         count(*) filter (where c.verdict = 'loved') as loved,
         count(*) filter (where c.verdict = 'liked') as liked,
         sum(case c.verdict when 'loved' then 3 when 'liked' then 2 when 'timepass' then 1 else -1 end) as score
  from checkins c
  join items i on i.id = c.item_id
  where c.created_at > now() - make_interval(days => least(greatest(days, 1), 90))
    and (cats is null or i.category = any (cats))
    and not is_blocked(auth.uid(), c.user_id)
  group by c.item_id
  having sum(case c.verdict when 'loved' then 3 when 'liked' then 2 when 'timepass' then 1 else -1 end) > 0
  order by score desc, people desc
  limit least(greatest(lim, 1), 50);
$$;
revoke all on function public.hot_items(public.item_category[], int, int) from public, anon;
grant execute on function public.hot_items(public.item_category[], int, int) to authenticated;

-- Matches: things both you and a friend have saved and not done yet.
-- Lists stay private. This only tells you about an item you saved yourself.
create or replace function public.list_matches() returns table (friend_id uuid, item_id uuid, saved_at timestamptz)
language sql stable security definer set search_path = public as $$
  select theirs.user_id, theirs.item_id, greatest(mine.created_at, theirs.created_at)
  from public.list_items mine
  join public.list_items theirs on theirs.item_id = mine.item_id and theirs.user_id <> mine.user_id
  where mine.user_id = auth.uid()
    and mine.done_at is null and theirs.done_at is null
    and public.are_friends(auth.uid(), theirs.user_id)
    and not public.is_blocked(auth.uid(), theirs.user_id)
  order by 3 desc
  limit 20;
$$;
revoke all on function public.list_matches() from public, anon;
grant execute on function public.list_matches() to authenticated;

-- Data API access. Supabase projects created after 30 May 2026 no longer grant new tables to the API roles
-- automatically, so the app gets "permission denied" without these. Row level security above still decides
-- which rows each person can see or change.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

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

-- Invite links and taste (same as upgrade-2026-12-23.sql) ------------------------

-- 1. Taste -----------------------------------------------------------------------
-- Your answers from the quick start. Only you read them. Friends see your check-ins, never this.
create table if not exists public.taste_profiles (
  user_id uuid primary key references public.profiles on delete cascade,
  genres text[] not null default '{}' check (cardinality(genres) <= 40),
  cuisines text[] not null default '{}' check (cardinality(cuisines) <= 40),
  langs text[] not null default '{}' check (cardinality(langs) <= 20),
  updated_at timestamptz not null default now()
);
alter table public.taste_profiles enable row level security;
drop policy if exists "own taste" on public.taste_profiles;
create policy "own taste" on public.taste_profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2. Invite links ------------------------------------------------------------------
-- No policies on purpose: codes are only reachable through the functions below.
create table if not exists public.invites (
  code text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  uses int not null default 0
);
create index if not exists invites_user on public.invites (user_id);
alter table public.invites enable row level security;

-- Marks friends who came through a link, so Activity can tell the person who shared it.
alter table public.friendships add column if not exists via_invite boolean not null default false;

/* Your current link. A fresh one is made when the last has under 3 days left. */
create or replace function public.my_invite() returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  delete from invites i where i.user_id = me and i.expires_at < now();
  if not exists (select 1 from invites i where i.user_id = me and i.expires_at > now() + interval '3 days' and i.uses < 100) then
    insert into invites (code, user_id) values (substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), me);
  end if;
  return query select i.code, i.expires_at from invites i where i.user_id = me and i.uses < 100 order by i.expires_at desc limit 1;
end;
$$;

/* Turns off every link you shared and gives you a new one. */
create or replace function public.reset_invite() returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from invites i where i.user_id = auth.uid();
  return query select * from my_invite();
end;
$$;

/* Who sent this code. Empty when it is wrong, expired, used up, or one of you blocked the other. */
create or replace function public.invite_info(invite_code text)
returns table (id uuid, handle text, display_name text, avatar_url text, already boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.handle, p.display_name, p.avatar_url,
    p.id = auth.uid() or exists (
      select 1 from friendships f
      where f.user_a = least(p.id, auth.uid()) and f.user_b = greatest(p.id, auth.uid()) and f.status = 'accepted')
  from invites i join profiles p on p.id = i.user_id
  where auth.uid() is not null and i.code = lower(trim(invite_code)) and i.expires_at > now() and i.uses < 100
    and not is_blocked(auth.uid(), p.id);
$$;

/* Sharing the link is the sender's yes. Accepting it is yours. So you are friends at once. */
create or replace function public.accept_invite(invite_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); host uuid; was friendship_status;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select i.user_id into host from invites i
  where i.code = lower(trim(invite_code)) and i.expires_at > now() and i.uses < 100 for update;
  if host is null or is_blocked(me, host) then raise exception 'This invite does not work any more. Ask for a new one.'; end if;
  if host = me then raise exception 'This is your own invite. Send it to a friend.'; end if;
  select f.status into was from friendships f where f.user_a = least(me, host) and f.user_b = greatest(me, host);
  if was = 'accepted' then return host; end if;
  if was = 'pending' then
    update friendships set status = 'accepted' where user_a = least(me, host) and user_b = greatest(me, host);
  else
    insert into friendships (user_a, user_b, requested_by, status, via_invite) values (least(me, host), greatest(me, host), host, 'accepted', true);
  end if;
  update invites i set uses = i.uses + 1 where i.code = lower(trim(invite_code));
  return host;
end;
$$;

revoke all on function public.my_invite(), public.reset_invite(), public.invite_info(text), public.accept_invite(text) from public, anon;
grant execute on function public.my_invite(), public.reset_invite(), public.invite_info(text), public.accept_invite(text) to authenticated;
grant select, insert, update, delete on public.taste_profiles to authenticated;
revoke all on public.invites from authenticated, anon;
grant all on public.taste_profiles, public.invites to service_role;
notify pgrst, 'reload schema';

-- Everything below comes from upgrade-2026-12-27.sql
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
    select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'url', n.url, 'tag', n.tag, 'message', n.message_id, 'actor', n.actor,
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

-- Upgrade 1 January 2027: "Currently". What you are watching, eating or visiting right now. After four hours the app asks how it was.
-- Safe to run again.
create table if not exists public.doing (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  started_at timestamptz not null default now(),
  -- When it stops showing and the question comes.
  ask_at timestamptz not null default now() + interval '4 hours',
  -- Answered, or put away.
  done boolean not null default false
);
create index if not exists doing_open on public.doing (user_id, ask_at desc) where not done;
alter table public.doing enable row level security;
drop policy if exists "friends see what you do now" on public.doing;
create policy "friends see what you do now" on public.doing for select to authenticated
  using (user_id = auth.uid() or (are_friends(user_id, auth.uid()) and not is_blocked(user_id, auth.uid())));

-- One thing at a time. What you were on for a while gets its question now. A quick change of mind just goes.
create or replace function public.start_doing(item uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); did uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select d.id into did from doing d where d.user_id = me and d.item_id = item and not d.done and d.ask_at > now();
  if did is not null then return did; end if;
  update doing set done = started_at > now() - interval '20 minutes', ask_at = now() where user_id = me and not done and ask_at > now();
  update doing set done = true where user_id = me and item_id = item and not done;
  insert into doing (user_id, item_id) values (me, item) returning id into did;
  return did;
end;
$$;

-- Done early: ask now, or never.
create or replace function public.stop_doing(did uuid, ask boolean) returns void
language sql security definer set search_path = public as $$
  update doing set ask_at = least(ask_at, now()), done = not ask where id = did and user_id = auth.uid() and not done
$$;

-- The answer. Tapping twice, or on two phones, logs it once.
create or replace function public.answer_doing(did uuid, v text) returns void
language plpgsql security definer set search_path = public as $$
declare it uuid;
begin
  update doing set done = true, ask_at = least(ask_at, now()) where id = did and user_id = auth.uid() and not done returning item_id into it;
  if it is not null then insert into checkins (user_id, item_id, verdict) values (auth.uid(), it, v::verdict); end if;
end;
$$;

-- Logging the title anywhere else answers the question too.
create or replace function private.doing_logged() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update doing set done = true, ask_at = least(ask_at, now()) where user_id = new.user_id and item_id = new.item_id and not done;
  return null;
end;
$$;
drop trigger if exists doing_logged on public.checkins;
create trigger doing_logged after insert on public.checkins for each row execute function private.doing_logged();

-- Yours, running or waiting for an answer (a week at most), and what friends are on right now. The server's clock decides.
create or replace function public.doing_now() returns table (id uuid, user_id uuid, item_id uuid, started_at timestamptz, ask_at timestamptz, due boolean)
language sql stable security definer set search_path = public as $$
  select d.id, d.user_id, d.item_id, d.started_at, d.ask_at, d.ask_at <= now() from doing d
  where not d.done and ((d.user_id = auth.uid() and d.ask_at > now() - interval '7 days')
    or (d.user_id <> auth.uid() and d.ask_at > now() and are_friends(d.user_id, auth.uid()) and not is_blocked(d.user_id, auth.uid())))
  order by d.started_at desc limit 60
$$;

revoke all on public.doing from anon;
grant select on public.doing to authenticated;
grant all on public.doing to service_role;
revoke all on function public.start_doing(uuid), public.stop_doing(uuid, boolean), public.answer_doing(uuid, text), public.doing_now() from public, anon;
grant execute on function public.start_doing(uuid), public.stop_doing(uuid, boolean), public.answer_doing(uuid, text), public.doing_now() to authenticated;
revoke all on all functions in schema private from public;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.doing; exception when duplicate_object then null; end;
  end if;
end $$;
notify pgrst, 'reload schema';
