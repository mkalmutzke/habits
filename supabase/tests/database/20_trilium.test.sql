-- Trilium connection (v4.0): saving, the private token, the root note, isolation.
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

select ok((select relrowsecurity from pg_class where oid = 'public.trilium_connection'::regclass), 'RLS is on for trilium_connection');

-- A saves a server and a token; the token can't be read back
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.connect_trilium('https://notes.example.com/', 'test-token-one') $$, 'A saves the connection');
select is((select server_url || ' ' || has_token from public.trilium_connection), 'https://notes.example.com true', 'A sees the server (trailing slash removed), not the token');
select throws_ok($$ select * from private.trilium_tokens $$, '42501', null, 'the token is not readable from the app');
select throws_ok($$ select public.connect_trilium('http://notes.example.com', 'x') $$, '23514', null, 'only https addresses');
select throws_ok($$ select public.connect_trilium('https://notes.example.com', '  ') $$, '23514', null, 'an empty token is refused');
select throws_ok($$ update public.trilium_connection set root_note_id = 'abcd1234' $$, '42501', null, 'the app cannot set the root note directly');
select throws_ok($$ select public.store_trilium_root('11111111-1111-1111-1111-111111111111', 'abcd1234', 'Todos') $$, '42501', null, 'the app cannot store a root note');

-- the server stores the checked root note
set local role service_role;
select lives_ok($$ select public.store_trilium_root('11111111-1111-1111-1111-111111111111', 'abcd1234', 'Todos') $$, 'trilium-sync stores the root note');
select is((select token from public.trilium_jobs('11111111-1111-1111-1111-111111111111')), 'test-token-one', 'trilium-sync gets the token');
select is((select count(*) from public.trilium_jobs()), 0::bigint, 'the scheduler skips connections that are switched off');
set local role postgres;
select is((select root_note_title || ' ' || full_push_pending from public.trilium_connection), 'Todos true', 'a new root note waits for a full write from the app');

-- A switches the sync on; B sees nothing of A's
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.trilium_connection set enabled = true;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*) from public.trilium_connection), 0::bigint, 'B sees none of A''s connection');
set local role service_role;
select is((select count(*) from public.trilium_jobs()), 1::bigint, 'the switched-on connection is a scheduler job');

select * from finish();
rollback;
