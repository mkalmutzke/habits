-- Habit pictures (v4.2): the column, the private bucket and its owner-only rules.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

insert into auth.users (id, email, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'authenticated', 'authenticated');
insert into public.habits (id, user_id, name, emoji, position)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Walk', '🚶', 1);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select has_column('public', 'habits', 'picture_path', 'habits have a picture path');
select is((select picture_path from public.habits where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), null, 'a habit has no picture to start with');
select is((select public from storage.buckets where id = 'habit-pictures'), false, 'the bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'habit-pictures'), array['image/webp'], 'the bucket takes WebP only');
select is((select file_size_limit from storage.buckets where id = 'habit-pictures'), 1048576::bigint, 'the bucket takes at most 1 MB per file');

-- a picture path always points into the owner's own folder
select throws_ok(
  $$ update public.habits set picture_path = '22222222-2222-2222-2222-222222222222/x.webp' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '23514', null, 'a habit can''t point at a picture in another user''s folder'
);
select lives_ok(
  $$ update public.habits set picture_path = '11111111-1111-1111-1111-111111111111/x.webp' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'a habit can point at a picture in its owner''s folder'
);

-- files: A in A's folder, B in B's folder (written as the storage service would)
insert into storage.objects (bucket_id, name, owner_id) values
  ('habit-pictures', '11111111-1111-1111-1111-111111111111/a.webp', '11111111-1111-1111-1111-111111111111'),
  ('habit-pictures', '22222222-2222-2222-2222-222222222222/b.webp', '22222222-2222-2222-2222-222222222222');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*) from storage.objects where bucket_id = 'habit-pictures'), 1::bigint, 'A sees only the pictures in A''s folder');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('habit-pictures', '11111111-1111-1111-1111-111111111111/c.webp', '11111111-1111-1111-1111-111111111111') $$,
  'A may add a picture to A''s folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('habit-pictures', '22222222-2222-2222-2222-222222222222/d.webp', '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'A can''t add a picture to B''s folder'
);
-- deletes go through the Storage API, which sets this flag (as here)
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name = '22222222-2222-2222-2222-222222222222/b.webp';
delete from storage.objects where name = '11111111-1111-1111-1111-111111111111/c.webp';
select is((select count(*) from storage.objects where bucket_id = 'habit-pictures'), 1::bigint, 'A may delete A''s own picture');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*) from storage.objects where bucket_id = 'habit-pictures'), 1::bigint, 'A couldn''t delete B''s picture');

-- not signed in: nothing
set local role anon;
select is((select count(*) from storage.objects where bucket_id = 'habit-pictures'), 0::bigint, 'anon sees no pictures');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('habit-pictures', '11111111-1111-1111-1111-111111111111/e.webp') $$,
  '42501', null, 'anon can''t add a picture'
);

select * from finish();
rollback;
