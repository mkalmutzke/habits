-- Trilium sync, part 4 (v4.0): runs by itself (due flag, 5 minutes, scheduler) and the safety brake.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

insert into auth.users (id, email, aud, role)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.due() returns boolean language sql as $$
  select exists (select 1 from public.trilium_jobs_due() j where j.user_id = '11111111-1111-1111-1111-111111111111');
$$;

select ok(exists (select 1 from cron.job where jobname = 'trilium-sync' and schedule = '* * * * *'), 'the scheduler looks every minute');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.connect_trilium('https://notes.example.com', 'test-token-one');
set local role service_role;
select public.store_trilium_root('11111111-1111-1111-1111-111111111111', 'rootNote01', 'Todos');
set local role postgres;
select ok(not pg_temp.due(), 'nothing is due while the sync is off');
update public.trilium_connection set enabled = true;
select ok(pg_temp.due(), 'switched on: the first sync is due');

set local role service_role;
select ok(public.claim_trilium_run('11111111-1111-1111-1111-111111111111'), 'a run starts');
set local role postgres;
select ok(not pg_temp.due(), 'not due while a run is going on');
set local role service_role;
select public.finish_trilium_run('11111111-1111-1111-1111-111111111111', null, 3, true, 0);
set local role postgres;
select ok(not pg_temp.due(), 'not due right after a run');

-- a change in the app marks it due; the sync's own changes don't
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.todo_tasks (id, title) values ('a0000000-0000-0000-0000-000000000003', 'New in the app');
set local role postgres;
select ok(pg_temp.due() and (select sync_due from public.trilium_connection), 'a change in the app makes the sync due');
update public.trilium_connection set sync_due = false;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select public.apply_trilium_changes('11111111-1111-1111-1111-111111111111',
  '[{"op":"upsert_task","id":"a0000000-0000-0000-0000-000000000003","list_id":null,"title":"Renamed in Trilium","notes":"","due_date":null,"important":false,"repeat_rule":null,"completed":false,"position":1}]');
set local role postgres;
select ok(not (select sync_due from public.trilium_connection), 'the sync’s own changes don’t make it due again');
update public.trilium_connection set last_attempt_at = now() - interval '6 minutes';
select ok(pg_temp.due(), 'due again after 5 minutes');

-- safety brake
set local role service_role;
select public.claim_trilium_run('11111111-1111-1111-1111-111111111111');
select public.hold_trilium_run('11111111-1111-1111-1111-111111111111', 34);
set local role postgres;
select is((select pending_deletes || ' ' || allow_deletes || ' ' || (run_started_at is null) from public.trilium_connection), '34 false true', 'held: 34 deletions wait, the run is released');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.confirm_trilium_deletes();
set local role service_role;
select is((select allow_deletes from public.trilium_jobs('11111111-1111-1111-1111-111111111111')), true, 'confirmed: the next run may delete');
select public.finish_trilium_run('11111111-1111-1111-1111-111111111111', null, 34, true, 0);
set local role postgres;
select is((select pending_deletes || ' ' || allow_deletes from public.trilium_connection), '0 false', 'a finished run uses the confirmation up');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.confirm_trilium_deletes() $$, 'P0002', null, 'nothing to confirm when nothing waits');
select throws_ok($$ select public.hold_trilium_run('11111111-1111-1111-1111-111111111111', 1) $$, '42501', null, 'the app cannot hold or release runs');

select * from finish();
rollback;
