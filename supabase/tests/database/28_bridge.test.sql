-- Browsers with the extension and the bridge (v4.4): own rows only, the
-- check-in, and that two bridges see each other.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(15);

insert into auth.users (id, email, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'authenticated', 'authenticated');
create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select ok((select relrowsecurity from pg_class where oid = 'public.link_browsers'::regclass), 'RLS is on');
select ok(not has_function_privilege('anon', 'public.link_check_in(uuid, text, boolean, boolean)', 'execute'), 'signed out: no check-in');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.link_check_in('aaaaaaaa-0000-0000-0000-000000000001', 'Brave on Windows', true, false),
  '{"name": "Brave on Windows", "bridge": false, "other_bridges": [], "revision": 0}'::jsonb, 'the first check-in adds the browser');
select is(public.link_check_in('aaaaaaaa-0000-0000-0000-000000000002', 'Brave on Windows', false, true) ->> 'name', 'Brave on Windows 2', 'the same name gets a number');
select is(public.link_check_in('aaaaaaaa-0000-0000-0000-000000000001', 'Other', true, true) ->> 'name', 'Brave on Windows', 'a later check-in keeps the name');
select is((select sync_on from public.link_browsers where id = 'aaaaaaaa-0000-0000-0000-000000000001'), true, 'and notes the new state');

update public.link_browsers set name = 'Home PC', bridge = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is(public.link_check_in('aaaaaaaa-0000-0000-0000-000000000002', 'x', false, true) -> 'other_bridges', '["Home PC"]'::jsonb, 'the others hear about the bridge');
update public.link_browsers set bridge = true where id = 'aaaaaaaa-0000-0000-0000-000000000002';
select is(public.link_check_in('aaaaaaaa-0000-0000-0000-000000000001', 'x', true, true) - 'revision',
  '{"name": "Home PC", "bridge": true, "other_bridges": ["Brave on Windows 2"]}'::jsonb, 'two bridges see each other');
select throws_ok($$ update public.link_browsers set name = '  ' $$, '23514', null, 'an empty name: refused');
select throws_ok($$ update public.link_browsers set last_seen_at = now() $$, '42501', null, 'only name and bridge can be changed');
select throws_ok($$ insert into public.link_browsers (id, name) values (gen_random_uuid(), 'x') $$, '42501', null, 'new ones only through the check-in');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*) from public.link_browsers), 0::bigint, 'B sees no browsers of A');
select throws_ok($$ select public.link_check_in('aaaaaaaa-0000-0000-0000-000000000001', 'x', false, false) $$, '42501', null, 'B can''t check in as A''s browser');
delete from public.link_browsers;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*) from public.link_browsers), 2::bigint, 'B removed nothing of A');
delete from public.link_browsers where id = 'aaaaaaaa-0000-0000-0000-000000000002';
select is(public.link_check_in('aaaaaaaa-0000-0000-0000-000000000001', 'x', true, true) -> 'other_bridges', '[]'::jsonb, 'removed: one bridge left');

select * from finish();
rollback;
