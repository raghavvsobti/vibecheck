-- Profile details: bio, photo storage, and birthdays that only friends can see (safe to run again).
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
