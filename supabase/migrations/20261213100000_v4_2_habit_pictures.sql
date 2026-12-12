-- Version 4.2: a picture per habit (optional). Shown at the top of the habit
-- window in the app and in the habit details in Trilium.
--   habits.picture_path: where the picture is in the storage bucket
--                        "habit-pictures" (null = no picture)
-- The bucket is private: each user has a folder named after their user id and
-- may only read, add, replace or delete the files in it. The browser shrinks
-- a picture before the upload (WebP, at most 1600 px, under 1 MB), which also
-- drops the photo's location data; the bucket refuses anything else.
-- Pictures are shown through short-lived signed links.
-- Additive only (rollback-safe).

alter table public.habits add column picture_path text;
comment on column public.habits.picture_path is 'v4.2: the habit''s picture in the storage bucket habit-pictures (<user id>/<file>.webp), or null.';

-- a picture always lies in the habit owner's own folder
alter table public.habits
  add constraint habits_picture_in_own_folder
  check (picture_path is null or picture_path like user_id::text || '/%');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('habit-pictures', 'habit-pictures', false, 1048576, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- only the signed-in owner, only in their own folder
create policy "habit pictures: owner reads"
  on storage.objects for select to authenticated
  using (bucket_id = 'habit-pictures' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "habit pictures: owner adds"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'habit-pictures' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "habit pictures: owner replaces"
  on storage.objects for update to authenticated
  using (bucket_id = 'habit-pictures' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'habit-pictures' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "habit pictures: owner deletes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'habit-pictures' and (storage.foldername(name))[1] = (select auth.uid())::text);
