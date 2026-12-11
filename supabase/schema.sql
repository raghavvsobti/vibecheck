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
