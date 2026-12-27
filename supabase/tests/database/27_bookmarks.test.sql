-- Bookmarks and reading list (v4.4): own rows only, a tree that stays a tree,
-- delete and restore, and the all-or-nothing sync call of the extension.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(36);

insert into auth.users (id, email, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'authenticated', 'authenticated');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.revision() returns bigint language sql as $$ select (public.link_snapshot() ->> 'revision')::bigint $$;

select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.bookmarks'::regclass, 'public.reading_items'::regclass, 'public.link_revisions'::regclass)), 'RLS is on for all three tables');

-- A builds a small tree: Travel > Trains > SBB, and Parks in Travel
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.revision(), 0::bigint, 'a new account starts at 0');
insert into public.bookmarks (id, parent_id, area, kind, title, url, position) values
  ('aaaaaaaa-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000002', null, 'link', 'SBB', 'https://sbb.ch/', 1),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', null, 'folder', 'Trains', null, 1),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', null, 'link', 'Parks', 'https://parks.canada.ca/', 2),
  ('aaaaaaaa-0000-0000-0000-000000000001', null, 'bar', 'folder', 'Travel', null, 1);
select is((select count(*) from public.bookmarks), 4::bigint, 'a folder and its contents in one go, in any order');
select is(pg_temp.revision(), 1::bigint, 'one statement counts as one change');

select throws_ok($$ insert into public.bookmarks (kind, title, url) values ('link', 'x', 'https://x/') $$, '23514', null, 'neither folder nor area: refused');
select throws_ok($$ insert into public.bookmarks (area, kind, title) values ('bar', 'link', 'x') $$, '23514', null, 'a link without an address: refused');
select throws_ok($$ insert into public.bookmarks (parent_id, kind, title, url) values ('aaaaaaaa-0000-0000-0000-000000000004', 'link', 'x', 'https://x/') $$, '23514', null, 'a bookmark inside a link: refused');
select throws_ok($$ update public.bookmarks set area = null, parent_id = 'aaaaaaaa-0000-0000-0000-000000000002' where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$, '23514', null, 'a folder into its own subfolder: refused');
select throws_ok($$ delete from public.bookmarks $$, '42501', null, 'nobody deletes for good');

-- B sees and changes nothing of A
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*) from public.bookmarks), 0::bigint, 'B sees no bookmarks of A');
update public.bookmarks set title = 'Hacked';
select public.delete_bookmarks(array['aaaaaaaa-0000-0000-0000-000000000001']::uuid[]);
select throws_ok($$ insert into public.bookmarks (user_id, area, kind, title, url) values ('11111111-1111-1111-1111-111111111111', 'bar', 'link', 'x', 'https://x/') $$, '42501', null, 'B can''t add for A');
select throws_ok($$ insert into public.bookmarks (parent_id, kind, title, url) values ('aaaaaaaa-0000-0000-0000-000000000001', 'link', 'x', 'https://x/') $$, null, null, 'B can''t use A''s folder');
select throws_ok($$ select public.apply_link_changes(pg_temp.revision(), '{"bookmarks":[{"id":"aaaaaaaa-0000-0000-0000-000000000004","area":"bar","kind":"link","title":"Hacked","url":"https://x/","position":1}]}') $$, '42501', null, 'B can''t overwrite A''s row through the sync call');
select public.apply_link_changes(pg_temp.revision(), '{"delete_bookmarks":["aaaaaaaa-0000-0000-0000-000000000004"]}');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*) from public.bookmarks where deleted_at is null and title <> 'Hacked'), 4::bigint, 'A''s tree is untouched');
select is(pg_temp.revision(), 1::bigint, 'and so is A''s number');

-- delete and restore: Parks first, then the whole folder (another moment)
update public.bookmarks set deleted_at = now() - interval '1 hour' where title = 'Parks';
select public.delete_bookmarks(array['aaaaaaaa-0000-0000-0000-000000000001']::uuid[]);
select is((select count(*) from public.bookmarks where deleted_at is null), 0::bigint, 'a folder takes its contents along');
select throws_ok($$ insert into public.bookmarks (parent_id, kind, title, url) values ('aaaaaaaa-0000-0000-0000-000000000001', 'link', 'x', 'https://x/') $$, '23514', null, 'nothing new goes into a deleted folder');
select public.restore_bookmark('aaaaaaaa-0000-0000-0000-000000000001');
select is((select string_agg(title, ',' order by title) from public.bookmarks where deleted_at is null), 'SBB,Trains,Travel', 'restore brings back what was deleted together, not what was deleted before');
select public.delete_bookmarks(array['aaaaaaaa-0000-0000-0000-000000000001']::uuid[]);
select public.restore_bookmark('aaaaaaaa-0000-0000-0000-000000000003');
select is((select area || ':' || coalesce(parent_id::text, '-') from public.bookmarks where title = 'SBB'), 'bar:-', 'without its folder it returns to the top of its area');

-- the sync call
select is(jsonb_array_length(public.link_snapshot() -> 'bookmarks'), 1, 'the snapshot holds the living bookmarks');
select throws_ok($$ select public.apply_link_changes(0, '{}') $$, 'PT409', null, 'an old number: refused');
select lives_ok($$ select public.apply_link_changes(pg_temp.revision(), '{"bookmarks":[
  {"id":"aaaaaaaa-0000-0000-0000-000000000006","parent_id":"aaaaaaaa-0000-0000-0000-000000000005","kind":"link","title":"Seat 61","url":"https://seat61.com/","position":1},
  {"id":"aaaaaaaa-0000-0000-0000-000000000005","area":"other","kind":"folder","title":"New","position":1}],
  "reading":[{"id":"cccccccc-0000-0000-0000-000000000001","url":"https://a.example/","title":"A"}]}') $$, 'bookmarks and reading items together');
select is((select count(*) from public.bookmarks where deleted_at is null), 3::bigint, 'they are there');
select throws_ok($$ select public.apply_link_changes(pg_temp.revision(), '{"delete_bookmarks":["aaaaaaaa-0000-0000-0000-000000000005"],"reading":[{"id":"cccccccc-0000-0000-0000-000000000002","url":"javascript:alert(1)","title":"A"}]}') $$, '23514', null, 'one bad change …');
select is((select count(*) from public.bookmarks where deleted_at is null), 3::bigint, '… and nothing is changed');
select public.apply_link_changes(pg_temp.revision(), '{"bookmarks":[{"id":"aaaaaaaa-0000-0000-0000-000000000004","area":"bar","kind":"link","title":"Parks again","url":"https://parks.canada.ca/","position":9}]}');
select is((select title from public.bookmarks where id = 'aaaaaaaa-0000-0000-0000-000000000004' and deleted_at is null), 'Parks again', 'a deleted bookmark can come back with its id');
select public.apply_link_changes(pg_temp.revision(), '{"delete_reading":["cccccccc-0000-0000-0000-000000000001"]}');
select isnt((select deleted_at from public.reading_items), null, 'reading items are only marked as deleted');
select throws_ok($$ insert into public.reading_items (url, title) values ('https://a.example/', 'again') $$, '23505', null, 'every address once, also while deleted');
select is((public.link_snapshot() -> 'reading' -> 0 ->> 'deleted_at') is not null, true, 'the snapshot says which reading items are deleted');

-- nobody who isn't signed in
select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.link_snapshot() $$, '42501', null, 'signed out: no snapshot');
select throws_ok($$ select public.apply_link_changes(0, '{}') $$, '42501', null, 'signed out: no changes');
select set_config('role', 'postgres', true);

-- the daily job
select ok(exists (select 1 from cron.job where jobname = 'purge-deleted-links'), 'the purge job is scheduled');
update public.bookmarks set deleted_at = now() - interval '31 days' where user_id = '11111111-1111-1111-1111-111111111111' and id in ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002');
update public.reading_items set deleted_at = now() - interval '29 days' where user_id = '11111111-1111-1111-1111-111111111111';
do $$ begin execute (select split_part(command, ';', 1) from cron.job where jobname = 'purge-deleted-links'); end $$;
do $$ begin execute (select split_part(command, ';', 1) from cron.job where jobname = 'purge-deleted-links'); end $$;
select is((select count(*) from public.bookmarks where user_id = '11111111-1111-1111-1111-111111111111' and deleted_at is not null), 0::bigint, 'after 30 days they are gone');
select is((select count(*) from public.bookmarks where user_id = '11111111-1111-1111-1111-111111111111'), 4::bigint, 'the living ones stay');
select is((select count(*) from public.reading_items where user_id = '11111111-1111-1111-1111-111111111111'), 1::bigint, '29 days: still there');

-- deleting the account works (its number goes with it)
select lives_ok($$ delete from auth.users where id = '11111111-1111-1111-1111-111111111111' $$, 'the account can be deleted');

select * from finish();
rollback;
