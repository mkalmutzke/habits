-- Version 4.0, step 38: the Trilium sync runs by itself (design "Trilium
-- sync", part 4): every 5 minutes, and within a minute after a change in the
-- app. A run that would delete more than 20 items waits until the owner
-- confirms it in Settings (the safety brake).
-- Additive only (rollback-safe): `select cron.unschedule('trilium-sync');` stops the runs.

alter table public.trilium_connection
  -- a to-do was changed in the app since the last run: sync at the next minute
  add column sync_due boolean not null default false,
  -- when the last run started (successful or not): the 5-minute rhythm
  add column last_attempt_at timestamptz,
  -- safety brake: the run stopped because it would delete this many items
  add column pending_deletes integer not null default 0,
  -- the owner confirmed those deletions: the next run may do them
  add column allow_deletes boolean not null default false;

-- A change made in the app (a signed-in user, not the sync itself, which
-- writes with server rights) marks the user's sync as due.
create or replace function private.mark_trilium_due()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    update public.trilium_connection c
       set sync_due = true
     where c.user_id = (select auth.uid()) and c.enabled and not c.sync_due;
  end if;
  return null;
end;
$$;
revoke all on function private.mark_trilium_due() from public, anon, authenticated, service_role;

create trigger todo_groups_trilium_due after insert or update or delete on public.todo_groups
  for each statement execute function private.mark_trilium_due();
create trigger todo_lists_trilium_due after insert or update or delete on public.todo_lists
  for each statement execute function private.mark_trilium_due();
create trigger todo_tasks_trilium_due after insert or update or delete on public.todo_tasks
  for each statement execute function private.mark_trilium_due();
create trigger todo_steps_trilium_due after insert or update or delete on public.todo_steps
  for each statement execute function private.mark_trilium_due();

-- The start of a run also clears "due" and starts the 5 minutes.
create or replace function public.claim_trilium_run(for_user uuid)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  update public.trilium_connection
     set run_started_at = now(), last_attempt_at = now(), sync_due = false
   where user_id = for_user
     and (run_started_at is null or run_started_at < now() - interval '5 minutes')
  returning true;
$$;

-- A finished run also ends a waiting safety brake and uses up a confirmation.
create or replace function public.finish_trilium_run(for_user uuid, sync_error text, change_count integer, push_done boolean, remaining integer)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.trilium_connection
     set run_started_at = null,
         last_error = left(sync_error, 200),
         last_sync_at = case when sync_error is null then now() else last_sync_at end,
         last_change_count = case when sync_error is null then coalesce(change_count, 0) else last_change_count end,
         full_push_pending = full_push_pending and not coalesce(push_done, false),
         push_remaining = case when coalesce(push_done, false) then 0 else coalesce(remaining, push_remaining) end,
         pending_deletes = case when sync_error is null then 0 else pending_deletes end,
         allow_deletes = case when sync_error is null then false else allow_deletes end
   where user_id = for_user;
$$;

-- The safety brake: the run stopped before changing anything.
create or replace function public.hold_trilium_run(for_user uuid, delete_count integer)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.trilium_connection
     set run_started_at = null, pending_deletes = greatest(delete_count, 1), allow_deletes = false, last_error = null
   where user_id = for_user;
$$;
revoke all on function public.hold_trilium_run(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.hold_trilium_run(uuid, integer) to service_role;

-- Settings → Trilium sync → "Delete them and sync" (after the owner checked).
create or replace function public.confirm_trilium_deletes()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.trilium_connection
     set allow_deletes = true
   where user_id = auth.uid() and pending_deletes > 0;
  if not found then
    raise exception 'confirm_trilium_deletes: nothing is waiting' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.confirm_trilium_deletes() from public, anon, authenticated, service_role;
grant execute on function public.confirm_trilium_deletes() to authenticated;

-- trilium_jobs also says whether deletions were confirmed.
drop function public.trilium_jobs(uuid);
create function public.trilium_jobs(only_user uuid default null)
returns table (user_id uuid, server_url text, token text, root_note_id text, enabled boolean, full_push_pending boolean, push_mode text, allow_deletes boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.user_id, c.server_url, t.token, c.root_note_id, c.enabled, c.full_push_pending, c.push_mode, c.allow_deletes
    from public.trilium_connection c
    join private.trilium_tokens t on t.user_id = c.user_id
   where (only_user is not null and c.user_id = only_user)
      or (only_user is null and c.enabled and c.root_note_id is not null);
$$;
revoke all on function public.trilium_jobs(uuid) from public, anon, authenticated, service_role;
grant execute on function public.trilium_jobs(uuid) to service_role;

-- Whose sync is due now: changed in the app, or 5 minutes since the last
-- run, and no run going on. Used by the scheduler and by trilium_jobs_due().
create or replace function private.trilium_due(c public.trilium_connection)
returns boolean
language sql
stable
set search_path = ''
as $$
  select c.enabled and c.root_note_id is not null and c.has_token
     and (c.run_started_at is null or c.run_started_at < now() - interval '5 minutes')
     and (c.sync_due or c.last_attempt_at is null or c.last_attempt_at < now() - interval '4 minutes 50 seconds');
$$;
revoke all on function private.trilium_due(public.trilium_connection) from public, anon, authenticated, service_role;

create or replace function public.trilium_jobs_due()
returns table (user_id uuid, server_url text, token text, root_note_id text, enabled boolean, full_push_pending boolean, push_mode text, allow_deletes boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.user_id, c.server_url, t.token, c.root_note_id, c.enabled, c.full_push_pending, c.push_mode, c.allow_deletes
    from public.trilium_connection c
    join private.trilium_tokens t on t.user_id = c.user_id
   where private.trilium_due(c)
   order by c.sync_due desc, c.last_attempt_at nulls first;
$$;
revoke all on function public.trilium_jobs_due() from public, anon, authenticated, service_role;
grant execute on function public.trilium_jobs_due() to service_role;

-- Every minute, but the Edge Function is only called when a sync is due
-- (same project address and token as send-reminders and calendar-sync).
select cron.schedule(
  'trilium-sync',
  '* * * * *',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/trilium-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_token')
    ),
    body := '{"action":"scheduled"}'::jsonb,
    timeout_milliseconds := 150000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'project_url')
    and exists (select 1 from public.trilium_connection c where private.trilium_due(c));
  $job$
);
