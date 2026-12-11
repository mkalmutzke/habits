-- Version 4.1, Step 44: the shopping list synced both ways with one Trilium
-- note holding a checkbox list. It uses the Trilium connection of v4.0 (server
-- and token in trilium_connection / private.trilium_tokens). One row per user
-- keeps the note, the switch, the status and what the last sync wrote into
-- the note (`base`), which the next run compares the note with. The Edge
-- Function trilium-sync does the work with server rights; the app can only
-- read its row and switch the sync on or off. Runs every 15 minutes and within
-- a minute after a change in the app.
-- Additive only (rollback-safe): `select cron.unschedule('trilium-shopping');` stops the runs.

create table public.trilium_shopping_sync (
  user_id uuid primary key default auth.uid() references public.trilium_connection (user_id) on delete cascade,
  note_id text check (note_id ~ '^[A-Za-z0-9_]{4,32}$'),
  note_title text check (char_length(note_title) <= 200),
  enabled boolean not null default false,
  -- the shopping list was changed in the app since the last run: sync at the next minute
  sync_due boolean not null default false,
  run_started_at timestamptz,
  -- when the last run started (successful or not): the 15-minute rhythm
  last_attempt_at timestamptz,
  last_sync_at timestamptz,
  last_change_count integer not null default 0,
  last_error text check (char_length(last_error) <= 200),
  -- something the owner should know about the last run (e.g. the note was emptied)
  notice text check (char_length(notice) <= 200),
  -- what the last run wrote into the note: { synced_at, entries: [{ id, title }] }
  base jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.trilium_shopping_sync is 'v4.1: the shopping list''s Trilium note and sync status (one row per user).';

create trigger trilium_shopping_sync_touch before update on public.trilium_shopping_sync
  for each row execute function private.touch_updated_at();
create trigger trilium_shopping_sync_broadcast after insert or update or delete on public.trilium_shopping_sync
  for each row execute function private.broadcast_change();

alter table public.trilium_shopping_sync enable row level security;
create policy "Own shopping sync" on public.trilium_shopping_sync for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on table public.trilium_shopping_sync from public, anon, authenticated, service_role;
grant select on table public.trilium_shopping_sync to authenticated;
grant update (enabled) on table public.trilium_shopping_sync to authenticated;

-- trilium-sync found the note in Trilium: store it. A new note starts without
-- a base (lines already in it are taken in as new items) and syncs soon.
create or replace function public.store_shopping_note(for_user uuid, note_id text, note_title text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.trilium_shopping_sync (user_id, note_id, note_title, sync_due)
  values (for_user, note_id, left(note_title, 200), true)
  on conflict (user_id) do update
     set note_id = excluded.note_id, note_title = excluded.note_title, base = null,
         last_error = null, notice = null, sync_due = true;
$$;

-- Whose shopping sync is due now: changed in the app, or 15 minutes since the
-- last run, and no run going on.
create or replace function private.shopping_due(s public.trilium_shopping_sync)
returns boolean
language sql
stable
set search_path = ''
as $$
  select s.enabled and s.note_id is not null
     and exists (select 1 from public.trilium_connection c where c.user_id = s.user_id and c.has_token)
     and (s.run_started_at is null or s.run_started_at < now() - interval '5 minutes')
     and (s.sync_due or s.last_attempt_at is null or s.last_attempt_at < now() - interval '14 minutes 50 seconds');
$$;
revoke all on function private.shopping_due(public.trilium_shopping_sync) from public, anon, authenticated, service_role;

-- What trilium-sync reads: server, token, note and base – for one user, or
-- for everyone whose sync is due.
create or replace function public.shopping_jobs(only_user uuid)
returns table (user_id uuid, server_url text, token text, note_id text, enabled boolean, base jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, c.server_url, t.token, s.note_id, s.enabled, s.base
    from public.trilium_shopping_sync s
    join public.trilium_connection c on c.user_id = s.user_id
    join private.trilium_tokens t on t.user_id = s.user_id
   where s.user_id = only_user;
$$;

create or replace function public.shopping_jobs_due()
returns table (user_id uuid, server_url text, token text, note_id text, enabled boolean, base jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, c.server_url, t.token, s.note_id, s.enabled, s.base
    from public.trilium_shopping_sync s
    join public.trilium_connection c on c.user_id = s.user_id
    join private.trilium_tokens t on t.user_id = s.user_id
   where private.shopping_due(s)
   order by s.sync_due desc, s.last_attempt_at nulls first;
$$;

-- The start of a run: one at a time (a run that hangs is released after 5 minutes).
create or replace function public.claim_shopping_run(for_user uuid)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  update public.trilium_shopping_sync
     set run_started_at = now(), last_attempt_at = now(), sync_due = false
   where user_id = for_user
     and (run_started_at is null or run_started_at < now() - interval '5 minutes')
  returning true;
$$;

-- The end of a run. Success: the new base (its time set here, after the
-- run's own changes), the time and number of changes; error: only the reason.
create or replace function public.finish_shopping_run(for_user uuid, sync_error text, change_count integer, new_base jsonb, run_notice text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.trilium_shopping_sync
     set run_started_at = null,
         last_error = left(sync_error, 200),
         last_sync_at = case when sync_error is null then now() else last_sync_at end,
         last_change_count = case when sync_error is null then coalesce(change_count, 0) else last_change_count end,
         base = case when sync_error is null and new_base is not null then jsonb_set(new_base, '{synced_at}', to_jsonb(now())) else base end,
         notice = case when sync_error is null then left(run_notice, 200) else notice end
   where user_id = for_user;
$$;

-- The shopping list of one user, ticked items too (the sync compares it with the note).
create or replace function public.shopping_items_of(for_user uuid)
returns table (id uuid, title text, "position" double precision, ticked_at timestamptz, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.title, i.position, i.ticked_at, i.updated_at
    from public.shopping_items i
   where i.user_id = for_user
   order by i.position;
$$;

-- Trilium's changes to the shopping list of one user:
--   { op: 'tick', id }  { op: 'rename', id, title }  { op: 'add', id, title, position }
create or replace function public.apply_shopping_changes(for_user uuid, changes jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  change jsonb;
  clean text;
begin
  for change in select * from jsonb_array_elements(coalesce(changes, '[]'::jsonb)) loop
    clean := left(btrim(coalesce(change ->> 'title', '')), 200);
    case change ->> 'op'
      when 'tick' then
        update public.shopping_items set ticked_at = now()
         where id = (change ->> 'id')::uuid and user_id = for_user and ticked_at is null;
      when 'rename' then
        if clean <> '' then
          update public.shopping_items set title = clean
           where id = (change ->> 'id')::uuid and user_id = for_user;
        end if;
      when 'add' then
        if clean <> '' then
          insert into public.shopping_items (id, user_id, title, position)
          values ((change ->> 'id')::uuid, for_user, clean, coalesce((change ->> 'position')::double precision, 0))
          on conflict (id) do nothing;
        end if;
      else
        raise exception 'apply_shopping_changes: unknown change %', change ->> 'op' using errcode = '22023';
    end case;
  end loop;
end;
$$;

revoke all on function public.store_shopping_note(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.shopping_jobs(uuid) from public, anon, authenticated, service_role;
revoke all on function public.shopping_jobs_due() from public, anon, authenticated, service_role;
revoke all on function public.claim_shopping_run(uuid) from public, anon, authenticated, service_role;
revoke all on function public.finish_shopping_run(uuid, text, integer, jsonb, text) from public, anon, authenticated, service_role;
revoke all on function public.apply_shopping_changes(uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.shopping_items_of(uuid) from public, anon, authenticated, service_role;
grant execute on function public.store_shopping_note(uuid, text, text) to service_role;
grant execute on function public.shopping_jobs(uuid) to service_role;
grant execute on function public.shopping_jobs_due() to service_role;
grant execute on function public.claim_shopping_run(uuid) to service_role;
grant execute on function public.finish_shopping_run(uuid, text, integer, jsonb, text) to service_role;
grant execute on function public.apply_shopping_changes(uuid, jsonb) to service_role;
grant execute on function public.shopping_items_of(uuid) to service_role;

-- A change made in the app (a signed-in user, not the sync, which writes with
-- server rights) makes the user's shopping sync due.
create or replace function private.mark_shopping_due()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    update public.trilium_shopping_sync s
       set sync_due = true
     where s.user_id = (select auth.uid()) and s.enabled and not s.sync_due;
  end if;
  return null;
end;
$$;
revoke all on function private.mark_shopping_due() from public, anon, authenticated, service_role;

create trigger shopping_items_trilium_due after insert or update or delete on public.shopping_items
  for each statement execute function private.mark_shopping_due();

-- Every minute, but the Edge Function is only called when a shopping sync is
-- due (same project address and token as trilium-sync and send-reminders).
select cron.schedule(
  'trilium-shopping',
  '* * * * *',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/trilium-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_token')
    ),
    body := '{"action":"shopping-scheduled"}'::jsonb,
    timeout_milliseconds := 150000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'project_url')
    and exists (select 1 from public.trilium_shopping_sync s where private.shopping_due(s));
  $job$
);
