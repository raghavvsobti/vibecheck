-- Restaurants, plan kinds, profile highlights and friends of friends (safe to run again).

-- Restaurants and cafes get their own category. Activities stay "experience".
alter type public.item_category add value if not exists 'food';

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
