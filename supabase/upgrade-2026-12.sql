-- Run this only if you ran schema.sql before December 2026. Safe to run more than once.
-- Adds blocking, hides blocked users everywhere, and the friend lookup index.

create index if not exists friendships_user_b on public.friendships (user_b);
alter table public.watch_events add column if not exists dismissed boolean not null default false;

create table if not exists public.blocks (
  blocker uuid not null references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.blocks enable row level security;

create or replace function public.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function public.has_blocked(who uuid, target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where blocker = who and blocked = target);
$$;

drop policy if exists "own blocks" on public.blocks;
create policy "own blocks" on public.blocks for all to authenticated using (blocker = auth.uid()) with check (blocker = auth.uid());

drop policy if exists "profiles readable by signed-in users" on public.profiles;
create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using (not has_blocked(id, auth.uid()));

drop policy if exists "send request" on public.friendships;
create policy "send request" on public.friendships for insert to authenticated with check (requested_by = auth.uid() and auth.uid() in (user_a, user_b) and status = 'pending' and not is_blocked(user_a, user_b));

drop policy if exists "checkins visible" on public.checkins;
create policy "checkins visible" on public.checkins for select to authenticated using (
  user_id = auth.uid()
  or (
    not is_blocked(auth.uid(), user_id)
    and (are_friends(auth.uid(), user_id) or (visibility = 'public' and exists (select 1 from profiles p where p.id = user_id and p.is_public)))
  )
);

drop policy if exists "recs between friends" on public.recommendations;
create policy "recs between friends" on public.recommendations for select to authenticated using (auth.uid() in (from_user, to_user) and not is_blocked(from_user, to_user));

drop policy if exists "top ten visible" on public.top_ten;
create policy "top ten visible" on public.top_ten for select to authenticated using (
  user_id = auth.uid()
  or (not is_blocked(auth.uid(), user_id) and (are_friends(auth.uid(), user_id) or exists (select 1 from profiles p where p.id = user_id and p.is_public)))
);

create or replace function public.friend_count(uid uuid)
returns integer language sql stable security definer set search_path = public as $$
  select case
    when uid = auth.uid() or are_friends(auth.uid(), uid) or (not is_blocked(auth.uid(), uid) and exists (select 1 from profiles where id = uid and is_public))
    then (select count(*)::int from friendships where status = 'accepted' and uid in (user_a, user_b))
    else 0 end;
$$;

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

-- Data API access. Supabase projects created after 30 May 2026 no longer grant new tables to the API roles
-- automatically, so the app gets "permission denied" without these. Row level security above still decides
-- which rows each person can see or change.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
