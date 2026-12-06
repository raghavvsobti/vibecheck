-- Check-in details: theatre, platform, book format, and private ebook files. Safe to run more than once.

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
