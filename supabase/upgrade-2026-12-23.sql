-- 23 Dec 2026: invite links, and what you told us you like. Safe to run more than once.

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
