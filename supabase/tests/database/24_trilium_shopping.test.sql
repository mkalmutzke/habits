-- Shopping list sync (v4.1, Step 44): state per user, changes from Trilium, schedule.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'authenticated', 'authenticated');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.due() returns boolean language sql as $$
  select exists (select 1 from public.shopping_jobs_due() j where j.user_id = '11111111-1111-1111-1111-111111111111');
$$;

select ok(exists (select 1 from cron.job where jobname = 'trilium-shopping' and schedule = '* * * * *'), 'the scheduler looks every minute');

-- A connects Trilium and has two items; B has one
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.connect_trilium('https://notes.example.com', 'test-token-one');
insert into public.shopping_items (id, title, position) values
  ('a0000000-0000-0000-0000-000000000001', 'Milk', 1),
  ('a0000000-0000-0000-0000-000000000002', 'Soap', 2);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
insert into public.shopping_items (id, title, position) values ('b0000000-0000-0000-0000-000000000001', 'Bread', 1);

-- the app can't use the server functions
select throws_ok($$ select public.store_shopping_note('22222222-2222-2222-2222-222222222222', 'shopNote01', 'List') $$, '42501', null, 'the app can’t store a note itself');
select throws_ok($$ select public.apply_shopping_changes('22222222-2222-2222-2222-222222222222', '[]') $$, '42501', null, 'the app can’t apply changes itself');
select throws_ok($$ select * from public.shopping_items_of('11111111-1111-1111-1111-111111111111') $$, '42501', null, 'the app can’t read another list through the server function');

set local role service_role;
select public.store_shopping_note('11111111-1111-1111-1111-111111111111', 'shopNote01', 'Shopping list');
set local role postgres;
select is((select note_id || ' ' || note_title || ' ' || enabled || ' ' || (base is null) from public.trilium_shopping_sync), 'shopNote01 Shopping list false true', 'the note is stored, the sync still off');
select ok(not pg_temp.due(), 'nothing is due while the sync is off');

-- B sees nothing of A's row; A can switch it on but not change the note
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.trilium_shopping_sync), 0, 'another user sees nothing');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.trilium_shopping_sync), 1, 'the owner sees their row');
select throws_ok($$ update public.trilium_shopping_sync set note_id = 'otherNote1' $$, '42501', null, 'the note can’t be changed directly');
update public.trilium_shopping_sync set enabled = true;
set local role postgres;
select ok(pg_temp.due(), 'switched on: the first sync is due');
select ok(not exists (select 1 from public.shopping_jobs_due() j where j.token is null), 'jobs carry the token for the function');

-- one run at a time
set local role service_role;
select ok(public.claim_shopping_run('11111111-1111-1111-1111-111111111111'), 'a run starts');
select ok(public.claim_shopping_run('11111111-1111-1111-1111-111111111111') is null, 'a second run at the same time doesn’t');
set local role postgres;
select ok(not pg_temp.due(), 'not due while a run is going on');

-- changes from Trilium: only A's items, tick / rename / add
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select public.apply_shopping_changes('11111111-1111-1111-1111-111111111111', '[
  {"op":"tick","id":"a0000000-0000-0000-0000-000000000002"},
  {"op":"rename","id":"a0000000-0000-0000-0000-000000000001","title":"Oat milk"},
  {"op":"add","id":"a0000000-0000-0000-0000-000000000003","title":"Batteries","position":3},
  {"op":"tick","id":"b0000000-0000-0000-0000-000000000001"},
  {"op":"rename","id":"b0000000-0000-0000-0000-000000000001","title":"Taken over"}
]');
select public.finish_shopping_run('11111111-1111-1111-1111-111111111111', null, 3, '{"synced_at":"2026-12-11T10:00:00Z","entries":[]}', null);
set local role postgres;
select is((select string_agg(title || ':' || (ticked_at is not null), ',' order by position) from public.shopping_items where user_id = '11111111-1111-1111-1111-111111111111'),
  'Oat milk:false,Soap:true,Batteries:false', 'A’s items: renamed, ticked, added');
select is((select title || ':' || (ticked_at is not null) from public.shopping_items where id = 'b0000000-0000-0000-0000-000000000001'), 'Bread:false', 'another user’s item is not touched');
set local role service_role;
select is((select string_agg(title, ',') from public.shopping_items_of('11111111-1111-1111-1111-111111111111')), 'Oat milk,Soap,Batteries', 'the sync reads one user’s whole list, ticked items too');
set local role postgres;
select is((select last_change_count || ' ' || (run_started_at is null) || ' ' || (last_sync_at is not null) || ' ' || sync_due from public.trilium_shopping_sync), '3 true true false',
  'the run is finished; the sync’s own changes don’t make it due');
select ok(not pg_temp.due(), 'not due right after a run');

-- a change in the app makes it due; after 15 minutes it is due anyway
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.shopping_items set title = 'Soap bars' where id = 'a0000000-0000-0000-0000-000000000002';
set local role postgres;
select ok(pg_temp.due(), 'a change in the app makes the sync due');
update public.trilium_shopping_sync set sync_due = false, last_attempt_at = now() - interval '15 minutes';
select ok(pg_temp.due(), 'due again after 15 minutes');

select * from finish();
rollback;
