-- The error notifier (v4.3): what opens and closes a problem, who sees it.
begin;
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(28);

insert into auth.users (id, email, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', 'authenticated', 'authenticated');
-- A is the owner account (IBKR, Garmin, briefs)
delete from private.allowed_emails;
insert into private.allowed_emails (email) values ('a@test.local');
delete from private.sync_requests;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
-- A's problems as "service target code tries", open ones only
create function pg_temp.open_ones(which text) returns text language sql as $$
  select string_agg(code || ' ×' || tries, ', ' order by code) from public.sync_issues
   where user_id = '11111111-1111-1111-1111-111111111111' and service = which and resolved_at is null;
$$;
create function pg_temp.answer(number bigint, which text, status integer, body text, timeout boolean default false) returns void language sql as $$
  insert into private.sync_requests (request_id, service) values (number, which);
  insert into net._http_response (id, status_code, content, timed_out) values (number, status, body, timeout);
$$;

select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.sync_issues'::regclass, 'public.sync_runs'::regclass)), 'RLS is on');

-- a sync reports its own result
set local role service_role;
select public.report_sync('garmin', '401', 'Garmin token: HTTP 401');
select public.report_sync('garmin', '401', 'Garmin token: HTTP 401');
select throws_ok($$ select public.report_sync('nonsense') $$, 'P0001', null, 'only known services');
set local role postgres;
select is(pg_temp.open_ones('garmin'), '401 ×2', 'one problem, two tries');
select is((select count(*) from public.sync_issues where user_id = '22222222-2222-2222-2222-222222222222'), 0::bigint, 'Garmin concerns only the owner');
select ok((select last_ok_at is null from public.sync_runs where service = 'garmin'), 'it ran, but never worked');

-- "Got it" is the only thing the app may change
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.sync_issues set seen_at = now();
select ok((select seen_at is not null from public.sync_issues), 'A marks the problem as seen');
select throws_ok($$ update public.sync_issues set resolved_at = now() $$, '42501', null, 'the app cannot resolve a problem');
select throws_ok($$ delete from public.sync_issues $$, '42501', null, 'the app cannot delete the log');
select throws_ok($$ select public.report_sync('garmin') $$, '42501', null, 'the app cannot report');
select ok((select count(*) from public.sync_runs) > 0, 'the job times are readable');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*) from public.sync_issues), 0::bigint, 'B sees none of A''s problems');
set local role postgres;

select public.report_sync('garmin');
select ok((select resolved_at is not null from public.sync_issues where service = 'garmin'), 'fixed after a good run');
select public.report_sync('garmin', '500', 'x');
select is((select count(*) from public.sync_issues where service = 'garmin'), 2::bigint, 'a new failure is a new problem');

-- one calendar
insert into public.calendar_sources (id, user_id, name) values ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Work');
select public.store_calendar_events('33333333-3333-3333-3333-333333333333', null, 'No calendar at this address (HTTP 404).');
update public.calendar_sources set name = 'Office' where id = '33333333-3333-3333-3333-333333333333';
select is(pg_temp.open_ones('calendars'), '404 ×1', 'a calendar that can''t be read; renaming is no try');
select public.store_calendar_events('33333333-3333-3333-3333-333333333333', '[]'::jsonb);
select is(pg_temp.open_ones('calendars'), null, 'read again');

-- emails
insert into public.notification_log (user_id, channel, result, detail) values ('11111111-1111-1111-1111-111111111111', 'email', 'failed', 'email 403 {"message":"x"}');
select is(pg_temp.open_ones('reminders'), '403 ×1', 'the mail service refuses emails');
insert into public.notification_log (user_id, channel, result) values ('11111111-1111-1111-1111-111111111111', 'email', 'sent');
select is(pg_temp.open_ones('reminders'), null, 'emails work again');

-- the check: answers of the functions
select public.report_sync('garmin');
select pg_temp.answer(900001, 'garmin', 500, '{"error":"x","reported":true}');
select pg_temp.answer(900002, 'ibkr', 503, '<html>busy</html>');
select private.check_syncs();
select is(pg_temp.open_ones('garmin'), null, 'already reported by the function itself: not counted twice');
select is(pg_temp.open_ones('ibkr'), '503 ×1', 'a function that crashes is noticed');
select private.check_syncs();
select is(pg_temp.open_ones('ibkr'), '503 ×1', 'an answer is only looked at once');
select pg_temp.answer(900003, 'ibkr', null, null, true);
insert into private.sync_requests (request_id, service, asked_at) values (900004, 'calendars', now() - interval '10 minutes');
select private.check_syncs();
select is(pg_temp.open_ones('ibkr') || ' / ' || pg_temp.open_ones('calendars'), 'timeout ×2 / no answer ×1', 'a time-out and no answer at all');
select pg_temp.answer(900005, 'ibkr', 200, '{"stored":"2026-12-24"}');
select private.check_syncs();
select is(pg_temp.open_ones('ibkr'), null, 'a good answer closes the problem');

-- servers and briefs
insert into public.servers (id, user_id, name, last_report_at) values
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'vps-1', now() - interval '20 minutes'),
  ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'new', null);
-- a time zone in which it is afternoon now, so today's briefs are due
insert into public.user_settings (user_id, time_zone)
  select '11111111-1111-1111-1111-111111111111', name from pg_timezone_names
   where name like 'Etc/GMT%' and extract(hour from now() at time zone name) between 12 and 14 limit 1
  on conflict (user_id) do update set time_zone = excluded.time_zone;
insert into public.briefs (user_id, kind, for_day, content) values ('11111111-1111-1111-1111-111111111111', 'world', current_date - 3, '{}');
select private.check_syncs();
select private.check_syncs();
select is(pg_temp.open_ones('servers'), 'no report ×1', 'a silent server – not the one still being set up');
select is((select started_at from public.sync_issues where service = 'servers' and target like '44444444%'), (select last_report_at from public.servers where id = '44444444-4444-4444-4444-444444444444'), 'since its last report');
select is(pg_temp.open_ones('briefs'), 'missing ×1', 'today''s brief is missing');
update public.servers set last_report_at = now() where name = 'vps-1';
update public.user_settings set brief_world_on = false where user_id = '11111111-1111-1111-1111-111111111111';
select private.check_syncs();
select is(coalesce(pg_temp.open_ones('servers'), '') || coalesce(pg_temp.open_ones('briefs'), ''), '', 'the server reports, the brief is switched off');
select ok((select last_ok_at = now() from public.sync_runs where service = 'checks'), 'the check notes its own run');
select is((select count(*) from cron.job where command like '%private.call_sync%'), 5::bigint, 'five calls through call_sync');

select * from finish();
rollback;
