-- Profile photo upload fix (safe to run again).
-- Uploads use upsert, which also needs permission to read and update the file, so add a read policy
-- for the public avatars bucket and make sure the bucket exists.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true;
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
