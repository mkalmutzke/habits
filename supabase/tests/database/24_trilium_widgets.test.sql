-- Trilium widgets (v4.1): the switch, the gate function, isolation.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(17);

insert into auth.users (id, email, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'authenticated', 'authenticated');
insert into public.user_settings (user_id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select is((select trilium_widgets from public.user_settings where user_id = '11111111-1111-1111-1111-111111111111'), false, 'the widgets are off by default');

-- off: the gate says no and records nothing
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.trilium_widgets_check(), false, 'switched off: the gate says no');
select is((select trilium_last_seen_at from public.user_settings), null, 'switched off: no "last used" is recorded');

-- on: the gate says yes and records "last used"
update public.user_settings set trilium_widgets = true;
select is(public.trilium_widgets_check(), true, 'switched on: the gate says yes');
select isnt((select trilium_last_seen_at from public.user_settings), null, 'switched on: "last used" is recorded');

-- "last used" is written at most every 5 minutes: each write is a live
-- update to every open page, which checks again – without the pause the
-- check would set off itself over and over
update public.user_settings set trilium_last_seen_at = now() - interval '2 minutes';
select is(public.trilium_widgets_check(), true, 'checked again soon: still on');
select is((select trilium_last_seen_at from public.user_settings), now() - interval '2 minutes', 'checked again within 5 minutes: "last used" is not written again');
update public.user_settings set trilium_last_seen_at = now() - interval '10 minutes';
select public.trilium_widgets_check();
select is((select trilium_last_seen_at from public.user_settings), now(), 'after 5 minutes: "last used" is written again');

-- B: still off, and A's row is never touched by B's check
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.trilium_widgets_check(), false, 'B''s widgets stay off');
select is((select count(*) from public.user_settings where user_id = '11111111-1111-1111-1111-111111111111'), 0::bigint, 'B can''t see A''s settings');

-- a user without a settings row gets "off", not an error
set local role postgres;
delete from public.user_settings where user_id = '22222222-2222-2222-2222-222222222222';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.trilium_widgets_check(), false, 'no settings row: off');

-- not signed in: not allowed at all
set local role anon;
select throws_ok($$ select public.trilium_widgets_check() $$, '42501', null, 'anon can''t call the gate');

-- v4.1: the v4.0 sync is gone
set local role postgres;
select hasnt_table('public', 'trilium_connection', 'the sync connection table is gone');
select hasnt_table('private', 'trilium_tokens', 'the stored ETAPI tokens are gone');
select hasnt_table('private', 'trilium_links', 'the note links are gone');
select is((select count(*) from cron.job where jobname = 'trilium-sync'), 0::bigint, 'the sync no longer runs every minute');
select is((select count(*) from pg_trigger where tgname like '%trilium%'), 0::bigint, 'no trigger marks a sync as due');

select * from finish();
rollback;
