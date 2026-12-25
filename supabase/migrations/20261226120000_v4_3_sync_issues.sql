-- Version 4.3, step 4: the error notifier (owner: "whenever a section, an
-- Edge Function, a calendar sync, a server sync … is not responding or has
-- error status codes, I want to get notified in the app").
--   sync_issues – one row per problem, from the first failure until it works
--                 again (resolved_at); kept 30 days as the error log.
--   sync_runs   – when each background job last ran and last worked.
-- Who writes them:
--   1. the syncs themselves: report_sync() after every run, good or bad;
--   2. triggers, where the result is already stored (one calendar, emails);
--   3. private.check_syncs(), every 5 minutes: it reads the answers to the
--      scheduler's calls, so a function that crashes, times out or is gone is
--      noticed too, and it looks for silent servers and missing briefs.
-- The app only reads, and sets seen_at ("Got it").
-- Additive only (rollback-safe).

create table public.sync_issues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  service text not null check (service in ('calendars', 'garmin', 'ibkr', 'reminders', 'servers', 'briefs')),
  -- which one, when a service has several: a calendar, a server, a brief ('' = the whole service)
  target text not null default '' check (char_length(target) <= 60),
  label text not null default '' check (char_length(label) <= 60),
  -- the HTTP status or a short word: 404, timeout, no report …
  code text not null default 'error' check (char_length(code) <= 40),
  -- one technical line for the details, never personal content
  message text not null default '' check (char_length(message) <= 200),
  tries integer not null default 1,
  started_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  seen_at timestamptz,
  resolved_at timestamptz
);
comment on table public.sync_issues is 'v4.3: what is or was broken (syncs, servers, briefs), kept 30 days; server-written, the app sets seen_at.';
-- at most one open problem per thing
create unique index sync_issues_open_idx on public.sync_issues (user_id, service, target) where resolved_at is null;
create index sync_issues_user_idx on public.sync_issues (user_id, started_at desc);

create trigger sync_issues_broadcast after insert or update or delete on public.sync_issues
  for each row execute function private.broadcast_change();

alter table public.sync_issues enable row level security;
create policy "Read own problems" on public.sync_issues for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Mark own problems as seen" on public.sync_issues for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on table public.sync_issues from public, anon, authenticated, service_role;
grant select on table public.sync_issues to authenticated;
grant update (seen_at) on table public.sync_issues to authenticated;

-- Times only, nothing about any user – so every signed-in user may read it.
create table public.sync_runs (
  service text primary key check (service in ('calendars', 'garmin', 'ibkr', 'reminders', 'checks')),
  last_run_at timestamptz not null default now(),
  last_ok_at timestamptz
);
comment on table public.sync_runs is 'v4.3: when each background job last ran and last worked (server-written).';
alter table public.sync_runs enable row level security;
create policy "Read the job times" on public.sync_runs for select to authenticated using (true);
revoke all on table public.sync_runs from public, anon, authenticated, service_role;
grant select on table public.sync_runs to authenticated;

-- The scheduler's calls, to match them with their answers (net._http_response).
create table private.sync_requests (
  request_id bigint primary key,
  service text not null,
  asked_at timestamptz not null default now(),
  checked boolean not null default false
);
comment on table private.sync_requests is 'v4.3: calls of the scheduler to the Edge Functions, kept 1 day.';
create index sync_requests_open_idx on private.sync_requests (asked_at) where not checked;
revoke all on table private.sync_requests from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- A failure: opens a problem, or counts one more try on the open one.
-- `counted` = false for things that are looked at, not tried (servers, briefs).
create function private.open_issue(for_user uuid, in_service text, in_target text, in_label text, in_code text, in_message text, since timestamptz default now(), counted boolean default true)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.sync_issues as i (user_id, service, target, label, code, message, started_at)
  values (for_user, in_service, in_target, left(coalesce(in_label, ''), 60), left(coalesce(nullif(in_code, ''), 'error'), 40), left(coalesce(in_message, ''), 200), since)
  on conflict (user_id, service, target) where resolved_at is null do update set
    label = excluded.label, code = excluded.code, message = excluded.message, last_at = now(), tries = i.tries + 1
  where counted;
$$;

-- It works again (for one user, or for everyone).
create function private.close_issue(for_user uuid, in_service text, in_target text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.sync_issues i set resolved_at = now(), last_at = now()
   where i.resolved_at is null and i.service = in_service and i.target = in_target
     and (for_user is null or i.user_id = for_user);
$$;

-- Whom a broken job concerns. IBKR, Garmin and the briefs belong to the owner
-- account (the single allowlisted one, as in store_garmin_data); no exception
-- here when there isn't exactly one – then nobody is told.
create function private.sync_users(in_service text)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select min(u.id::text)::uuid
    from auth.users u
    join private.allowed_emails a on a.email = lower(u.email)
   where in_service in ('garmin', 'ibkr', 'briefs') and a.pending_until is null
  having count(*) = 1
  union
  select s.user_id from public.calendar_sources s where in_service = 'calendars' and s.enabled
  union
  select r.user_id from public.todo_reminders r where in_service = 'reminders'
  union
  select r.user_id from public.habit_reminders r where in_service = 'reminders';
$$;

-- The result of one run of a job: no code = it worked.
create function private.note_run(in_service text, failed_code text, failed_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sync_runs as r (service, last_run_at, last_ok_at)
  values (in_service, now(), case when failed_code is null then now() end)
  on conflict (service) do update set last_run_at = now(), last_ok_at = coalesce(excluded.last_ok_at, r.last_ok_at);
  if failed_code is null then
    perform private.close_issue(null, in_service, '');
  else
    perform private.open_issue(u, in_service, '', '', failed_code, failed_message) from private.sync_users(in_service) u;
  end if;
end;
$$;

-- Called by calendar-sync, garmin-sync and ibkr-sync at the end of every run.
create function public.report_sync(sync_service text, failed_code text default null, failed_message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if sync_service is null or sync_service not in ('calendars', 'garmin', 'ibkr', 'reminders') then
    raise exception 'report_sync: unknown service';
  end if;
  perform private.note_run(sync_service, failed_code, failed_message);
end;
$$;
revoke all on function public.report_sync(text, text, text) from public, anon, authenticated;
grant execute on function public.report_sync(text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- One calendar: its last read is already stored in calendar_sources.
create function private.note_calendar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.close_issue(old.user_id, 'calendars', old.id::text);
  elsif new.enabled and new.last_error is not null then
    -- renaming a calendar is not one more try
    if new.last_sync_at is distinct from old.last_sync_at or new.enabled is distinct from old.enabled then
      perform private.open_issue(new.user_id, 'calendars', new.id::text, new.name,
        coalesce(substring(new.last_error from 'HTTP (\d{3})'), case when new.last_error ~ 'in time' then 'timeout' else 'not readable' end), new.last_error);
    end if;
  else
    perform private.close_issue(new.user_id, 'calendars', new.id::text);
  end if;
  return null;
end;
$$;
create trigger calendar_sources_issue after update or delete on public.calendar_sources
  for each row execute function private.note_calendar();

-- Reminder emails: the mail service refused one, or accepts them again.
create function private.note_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.result = 'failed' then
    perform private.open_issue(new.user_id, 'reminders', 'email', 'Email', coalesce(substring(new.detail from 'email (\d{3})'), 'error'), 'The mail service did not accept a reminder email.');
  else
    perform private.close_issue(new.user_id, 'reminders', 'email');
  end if;
  return null;
end;
$$;
create trigger notification_log_issue after insert on public.notification_log
  for each row when (new.channel = 'email' and new.result in ('sent', 'failed')) execute function private.note_email();

-- ---------------------------------------------------------------------------
-- The scheduler's calls, now in one function that notes them. Same project
-- address and scheduler token as before (both in the Vault).
create function private.call_sync(in_service text, function_name text, timeout_ms integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  address text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  request bigint;
begin
  if address is null then
    return;
  end if;
  request := net.http_post(
    url := address || '/functions/v1/' || function_name,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := timeout_ms
  );
  -- the numbers can start again after a restart of the database
  insert into private.sync_requests (request_id, service) values (request, in_service)
  on conflict (request_id) do update set service = excluded.service, asked_at = now(), checked = false;
end;
$$;

-- Same names, same times: cron.schedule replaces the jobs.
select cron.schedule('send-reminders', '* * * * *', $$select private.call_sync('reminders', 'send-reminders', 20000)$$);
select cron.schedule('ibkr-sync', '30 5 * * 2-6', $$select private.call_sync('ibkr', 'ibkr-sync', 140000)$$);
select cron.schedule('ibkr-sync-retry', '30 7 * * 2-6', $$select private.call_sync('ibkr', 'ibkr-sync', 140000)$$);
select cron.schedule('garmin-sync', '7,37 * * * *', $$select private.call_sync('garmin', 'garmin-sync', 120000)$$);
select cron.schedule('calendar-sync', '4,19,34,49 * * * *', $$select private.call_sync('calendars', 'calendar-sync', 120000)$$);

-- ---------------------------------------------------------------------------
-- Every 5 minutes: did the functions answer, do the servers report, did
-- today's briefs arrive?
create function private.check_syncs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  call record;
  answer jsonb;
  item record;
begin
  for call in
    select q.request_id, q.service, h.id is not null as answered, h.status_code, h.timed_out, h.content
      from private.sync_requests q
      left join net._http_response h on h.id = q.request_id and h.created >= q.asked_at - interval '1 minute'
     where not q.checked and (h.id is not null or q.asked_at < now() - interval '4 minutes')
     order by q.asked_at
  loop
    begin
      answer := call.content::jsonb;
    exception when others then
      answer := null; -- an error page instead of JSON
    end;
    update private.sync_requests set checked = true where request_id = call.request_id;
    -- the function has already noted its result itself, or isn't set up
    if answer ->> 'reported' = 'true' or answer ->> 'skipped' = 'not set up' then
      continue;
    end if;
    if call.status_code between 200 and 299 then
      perform private.note_run(call.service, null, null);
    else
      perform private.note_run(call.service,
        case when call.status_code is not null then call.status_code::text when call.timed_out then 'timeout' else 'no answer' end,
        'The Edge Function did not answer as expected.');
    end if;
  end loop;

  -- servers: no report for 15 minutes (one that never reported is still being set up)
  for item in select s.id, s.user_id, s.name, s.last_report_at from public.servers s where s.last_report_at is not null
  loop
    if item.last_report_at < now() - interval '15 minutes' then
      perform private.open_issue(item.user_id, 'servers', item.id::text, item.name, 'no report', 'The health agent has stopped reporting.', item.last_report_at, false);
    else
      perform private.close_issue(item.user_id, 'servers', item.id::text);
    end if;
  end loop;
  update public.sync_issues i set resolved_at = now()
   where i.resolved_at is null and i.service = 'servers' and not exists (select 1 from public.servers s where s.id::text = i.target);

  -- briefs: ready at 08:00, so missing from 08:30 on (the owner's clock). A
  -- kind that has never arrived isn't set up. IBKR: Tuesday to Saturday.
  for item in
    select b.user_id, b.kind, b.for_day, l.at::date as today,
           case b.kind when 'ibkr' then coalesce(s.brief_ibkr_on, true) when 'jobs' then coalesce(s.brief_jobs_on, true) else coalesce(s.brief_world_on, true) end as is_on,
           l.at::time >= time '08:30' and (b.kind <> 'ibkr' or extract(isodow from l.at) between 2 and 6) as is_due
      from public.briefs b
      left join public.user_settings s on s.user_id = b.user_id
     cross join lateral (select now() at time zone coalesce(s.time_zone, 'UTC') as at) l
  loop
    if not item.is_on or item.for_day >= item.today then
      perform private.close_issue(item.user_id, 'briefs', item.kind);
    elsif item.is_due then
      perform private.open_issue(item.user_id, 'briefs', item.kind, '', 'missing', 'Last one: ' || to_char(item.for_day, 'YYYY-MM-DD'), now(), false);
    end if;
  end loop;

  perform private.note_run('checks', null, null);
end;
$$;

revoke all on function private.open_issue(uuid, text, text, text, text, text, timestamptz, boolean), private.close_issue(uuid, text, text),
  private.sync_users(text), private.note_run(text, text, text), private.note_calendar(), private.note_email(),
  private.call_sync(text, text, integer), private.check_syncs() from public, anon, authenticated, service_role;

select cron.schedule('check-syncs', '*/5 * * * *', $$select private.check_syncs()$$);
select cron.schedule(
  'cleanup-sync-issues',
  '37 3 * * *',
  $job$
  delete from public.sync_issues where resolved_at < now() - interval '30 days';
  delete from private.sync_requests where asked_at < now() - interval '1 day';
  $job$
);
