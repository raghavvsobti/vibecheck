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
