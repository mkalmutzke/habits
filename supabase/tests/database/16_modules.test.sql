-- Sections (v3.8 modules; v4.3: off / icon / section for all) – defaults and allowed values.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(15);

insert into auth.users (id, email, aud, role)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated');

select set_config('role', 'authenticated', true),
       set_config('request.jwt.claims', json_build_object('sub', '11111111-1111-1111-1111-111111111111', 'role', 'authenticated')::text, true);

insert into public.user_settings (user_id) values ('11111111-1111-1111-1111-111111111111');
select is((select ibkr_display from public.user_settings), 'section', 'IBKR shows as a card to start with');
select is((select garmin_display from public.user_settings), 'icon', 'Garmin shows as an icon to start with');
update public.user_settings set garmin_display = 'section', ibkr_display = 'off';
select is((select garmin_display || ' ' || ibkr_display from public.user_settings), 'section off', 'the user can change both');
select throws_ok($$ update public.user_settings set garmin_display = 'popup' $$, '23514', null, 'unknown Garmin choices are refused');
-- v4.3: every section has the same three choices
select is((select habits_display || ' ' || shopping_display || ' ' || todos_display from public.user_settings), 'section section section', 'Habits, Shopping and ToDo''s show as cards to start with');
select lives_ok($$ update public.user_settings set ibkr_display = 'icon', calendar_display = 'icon', habits_display = 'icon', shopping_display = 'icon', todos_display = 'off' $$, 'every section can be an icon or off');
select throws_ok($$ update public.user_settings set ibkr_display = 'popup' $$, '23514', null, 'unknown IBKR choices are refused');
select throws_ok($$ update public.user_settings set calendar_display = 'popup' $$, '23514', null, 'unknown Calendar choices are refused');
select throws_ok($$ update public.user_settings set habits_display = 'popup' $$, '23514', null, 'unknown Habits choices are refused');
select throws_ok($$ update public.user_settings set todos_display = null $$, '23502', null, 'a choice can''t be empty');

-- v4.3: own order of the sections
select is((select section_order from public.user_settings), '{}'::text[], 'the usual order to start with');
select lives_ok($$ update public.user_settings set section_order = '{todos,habits,ibkr,garmin,shopping,due,calendar}' $$, 'the user can save an own order');
select throws_ok($$ update public.user_settings set section_order = array_fill('x'::text, array[21]) $$, '23514', null, 'too long orders are refused');
select throws_ok($$ update public.user_settings set section_order = array['habits', null] $$, '23514', null, 'an empty name is refused');
select throws_ok($$ update public.user_settings set section_order = array[repeat('x', 500)] $$, '23514', null, 'very long names are refused');

select * from finish();
rollback;
