-- Trilium sync, part 3 (v4.0): changes from Trilium into the app, links with their base state.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

insert into auth.users (id, email, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'authenticated', 'authenticated');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- A connects and has a list with a repeating task; B has a task too
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.connect_trilium('https://notes.example.com', 'test-token-one');
insert into public.todo_lists (id, name) values ('a0000000-0000-0000-0000-000000000002', 'Project X');
insert into public.todo_tasks (id, list_id, title, due_date, repeat_rule) values
  ('a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Weekly call', '2026-12-10', '{"freq":"weekly","interval":1}');
insert into public.todo_steps (task_id, title) values ('a0000000-0000-0000-0000-000000000003', 'A step');
select throws_ok($$ select public.apply_trilium_changes('11111111-1111-1111-1111-111111111111', '[]') $$, '42501', null, 'the app cannot call apply_trilium_changes');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
insert into public.todo_tasks (id, title) values ('b0000000-0000-0000-0000-000000000001', 'B task');

set local role service_role;
select ok(public.trilium_todo_tree('11111111-1111-1111-1111-111111111111') ? 'today', 'the tree says which day it is for the user');

select public.apply_trilium_changes('11111111-1111-1111-1111-111111111111', $j$[
  {"op":"upsert_group","id":"a0000000-0000-0000-0000-000000000010","name":"Garden","position":2},
  {"op":"upsert_list","id":"a0000000-0000-0000-0000-000000000011","name":"Spring","group_id":"a0000000-0000-0000-0000-000000000010","color":"teal","position":1},
  {"op":"upsert_task","id":"a0000000-0000-0000-0000-000000000012","list_id":"a0000000-0000-0000-0000-000000000011","title":"Cut the hedge","notes":"before May","due_date":"2026-12-20","important":true,"repeat_rule":null,"completed":false,"position":1},
  {"op":"upsert_step","id":"a0000000-0000-0000-0000-000000000013","task_id":"a0000000-0000-0000-0000-000000000012","title":"buy shears","done":false,"position":1},
  {"op":"upsert_task","id":"a0000000-0000-0000-0000-000000000003","list_id":"a0000000-0000-0000-0000-000000000002","title":"Weekly call (renamed)","notes":"","due_date":"2026-12-10","important":false,"repeat_rule":{"freq":"weekly","interval":1},"completed":false,"position":1},
  {"op":"complete_repeating","id":"a0000000-0000-0000-0000-000000000003","next_id":"a0000000-0000-0000-0000-000000000014","next_due":"2026-12-17"}
]$j$);
set local role postgres;
select is((select l.group_id from public.todo_lists l where l.id = 'a0000000-0000-0000-0000-000000000011'), 'a0000000-0000-0000-0000-000000000010'::uuid, 'a new list in a new group');
select is((select t.notes || ' / ' || t.due_date || ' / ' || t.important from public.todo_tasks t where t.id = 'a0000000-0000-0000-0000-000000000012'), 'before May / 2026-12-20 / true', 'a new task with its text and labels');
select is((select count(*)::int from public.todo_steps s where s.task_id = 'a0000000-0000-0000-0000-000000000012'), 1, 'a new step');
select ok((select t.completed_at is not null and t.title = 'Weekly call (renamed)' from public.todo_tasks t where t.id = 'a0000000-0000-0000-0000-000000000003'), 'renamed and ticked off');
select is((select t.due_date::text || ' ' || (t.completed_at is null) from public.todo_tasks t where t.id = 'a0000000-0000-0000-0000-000000000014'), '2026-12-17 true', 'the next task of the repeating one');
select is((select count(*)::int from public.todo_steps s where s.task_id = 'a0000000-0000-0000-0000-000000000014'), 1, 'with its steps');

set local role service_role;
select public.apply_trilium_changes('11111111-1111-1111-1111-111111111111', $j$[
  {"op":"delete_task","id":"a0000000-0000-0000-0000-000000000012"},
  {"op":"delete_group","id":"a0000000-0000-0000-0000-000000000010"},
  {"op":"upsert_task","id":"b0000000-0000-0000-0000-000000000001","list_id":null,"title":"Hijacked","notes":"","due_date":null,"important":false,"repeat_rule":null,"completed":false,"position":1},
  {"op":"delete_task","id":"b0000000-0000-0000-0000-000000000001"}
]$j$);
set local role postgres;
select ok((select t.deleted_at is not null from public.todo_tasks t where t.id = 'a0000000-0000-0000-0000-000000000012'), 'a task deleted in Trilium is deleted (kept 10 days)');
select is((select l.group_id from public.todo_lists l where l.id = 'a0000000-0000-0000-0000-000000000011'), null, 'a deleted group leaves its lists without a group');
select is((select t.title || ' ' || (t.deleted_at is null) from public.todo_tasks t where t.id = 'b0000000-0000-0000-0000-000000000001'), 'B task true', 'another user’s task is never touched');

set local role service_role;
select public.apply_trilium_changes('11111111-1111-1111-1111-111111111111', $j$[
  {"op":"upsert_task","id":"a0000000-0000-0000-0000-000000000012","list_id":"a0000000-0000-0000-0000-000000000011","title":"Cut the hedge","notes":"","due_date":null,"important":false,"repeat_rule":null,"completed":false,"position":1}
]$j$);
select throws_ok($$ select public.apply_trilium_changes('11111111-1111-1111-1111-111111111111', '[{"op":"drop_everything","id":"a0000000-0000-0000-0000-000000000012"}]') $$, '22023', null, 'unknown changes are refused');
set local role postgres;
select ok((select t.deleted_at is null from public.todo_tasks t where t.id = 'a0000000-0000-0000-0000-000000000012'), 'an edit in Trilium brings a deleted task back');

-- links keep their base state and the text's blob ID
set local role service_role;
select public.store_trilium_root('11111111-1111-1111-1111-111111111111', 'rootNote01', 'Todos');
select public.store_trilium_links('11111111-1111-1111-1111-111111111111',
  '[{"kind":"task","app_id":"a0000000-0000-0000-0000-000000000012","note_id":"noteTask01","fingerprint":"","state":{"title":"Cut the hedge"},"blob_id":"blob01"}]', '{}');
select is((select l.state ->> 'title' || ' ' || l.blob_id from public.trilium_links_of('11111111-1111-1111-1111-111111111111') l), 'Cut the hedge blob01', 'links keep their state and blob ID');

select * from finish();
rollback;
