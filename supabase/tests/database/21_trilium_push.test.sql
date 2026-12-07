-- Trilium sync, part 2 (v4.0): the tree trilium-sync reads, links, the run lock, Resync everything.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(17);

insert into auth.users (id, email, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'authenticated', 'authenticated');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- A connects and has a small to-do tree
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.connect_trilium('https://notes.example.com', 'test-token-one');
select throws_ok($$ select public.request_trilium_resync() $$, 'P0002', null, 'no resync before a root note is set');
insert into public.todo_groups (id, name) values ('a0000000-0000-0000-0000-000000000001', 'Work');
insert into public.todo_lists (id, group_id, name) values ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Project X');
insert into public.todo_tasks (id, list_id, title) values
  ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Open task');
insert into public.todo_tasks (id, list_id, title, completed_at) values
  ('a0000000-0000-0000-0000-000000000004', null, 'Done yesterday', now() - interval '1 day'),
  ('a0000000-0000-0000-0000-000000000005', null, 'Done last month', now() - interval '30 days');
insert into public.todo_tasks (id, list_id, title, deleted_at) values
  ('a0000000-0000-0000-0000-000000000006', null, 'Deleted', now());
insert into public.todo_steps (task_id, title) values ('a0000000-0000-0000-0000-000000000003', 'A step');
select throws_ok($$ select public.trilium_todo_tree('11111111-1111-1111-1111-111111111111') $$, '42501', null, 'the app cannot call the server functions');
select throws_ok($$ select * from private.trilium_links $$, '42501', null, 'the links are not readable from the app');

set local role service_role;
select public.store_trilium_root('11111111-1111-1111-1111-111111111111', 'rootNote01', 'Todos');
select is(
  (select jsonb_agg(t ->> 'title' order by t ->> 'title') from jsonb_array_elements(public.trilium_todo_tree('11111111-1111-1111-1111-111111111111') -> 'tasks') t),
  '["Done yesterday", "Open task"]'::jsonb,
  'open tasks and tasks done in the last 7 days; old done and deleted tasks are left out');
select is(jsonb_array_length(public.trilium_todo_tree('11111111-1111-1111-1111-111111111111') -> 'steps'), 1, 'the steps of those tasks');
select is((select jsonb_array_length(public.trilium_todo_tree('22222222-2222-2222-2222-222222222222') -> 'tasks')), 0, 'only the user''s own to-dos');

-- one run at a time
select is(public.claim_trilium_run('11111111-1111-1111-1111-111111111111'), true, 'a run starts');
select is(public.claim_trilium_run('11111111-1111-1111-1111-111111111111'), null, 'a second run waits');

-- links: stored, replaced when an item gets a new note, removed
select public.store_trilium_links('11111111-1111-1111-1111-111111111111',
  '[{"kind": "group", "app_id": "a0000000-0000-0000-0000-000000000001", "note_id": "noteGroup1", "fingerprint": "f1"},
    {"kind": "ungrouped", "app_id": null, "note_id": "noteUngrp1", "fingerprint": "f2"}]'::jsonb, null);
select public.store_trilium_links('11111111-1111-1111-1111-111111111111',
  '[{"kind": "group", "app_id": "a0000000-0000-0000-0000-000000000001", "note_id": "noteGroup2", "fingerprint": "f3"}]'::jsonb, '{noteUngrp1}');
select is((select string_agg(note_id || ':' || fingerprint, ',') from public.trilium_links_of('11111111-1111-1111-1111-111111111111')), 'noteGroup2:f3', 'a new note replaces the old link; removed links go');

-- the end of a run: unfinished first write, then finished (checked as the owner of the database)
set local role postgres;
select public.finish_trilium_run('11111111-1111-1111-1111-111111111111', null, 6, false, 8);
select is((select full_push_pending::text || ' ' || push_remaining || ' ' || last_change_count || ' ' || (run_started_at is null)::text from public.trilium_connection where user_id = '11111111-1111-1111-1111-111111111111'),
  'true 8 6 true', 'an unfinished first write keeps waiting and says how much is left');
select public.finish_trilium_run('11111111-1111-1111-1111-111111111111', 'Trilium not reachable', null, false, null);
select is((select last_error || ' ' || last_change_count from public.trilium_connection where user_id = '11111111-1111-1111-1111-111111111111'), 'Trilium not reachable 6', 'a failed run shows the reason and keeps the last count');
select public.finish_trilium_run('11111111-1111-1111-1111-111111111111', null, 8, true, 0);
select is((select full_push_pending::text || ' ' || push_remaining || ' ' || coalesce(last_error, '-') from public.trilium_connection where user_id = '11111111-1111-1111-1111-111111111111'), 'false 0 -', 'the finished write clears the flag and the error');

-- Resync everything (the app), then a new root (the server) clears the links
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.request_trilium_resync() $$, 'A asks to resync everything');
select is((select full_push_pending::text || ' ' || push_mode from public.trilium_connection), 'true resync', 'the next sync rewrites the tree');
set local role service_role;
select is((select push_mode from public.trilium_jobs('11111111-1111-1111-1111-111111111111')), 'resync', 'trilium-sync sees the kind of write');
select public.store_trilium_root('11111111-1111-1111-1111-111111111111', 'rootNote02', 'New todos');
select is((select count(*) from public.trilium_links_of('11111111-1111-1111-1111-111111111111')), 0::bigint, 'a new root note starts without links');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*) from public.trilium_connection), 0::bigint, 'B sees nothing of A''s');

select * from finish();
rollback;
