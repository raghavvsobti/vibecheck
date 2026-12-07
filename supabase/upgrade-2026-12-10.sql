-- Profile photo upload fix (safe to run again).
-- Uploads use upsert, which also needs permission to read and update the file, so add a read policy
-- for the public avatars bucket and make sure the bucket exists.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true;
drop policy if exists "avatars readable" on storage.objects;
create policy "avatars readable" on storage.objects for select to anon, authenticated using (bucket_id = 'avatars');
