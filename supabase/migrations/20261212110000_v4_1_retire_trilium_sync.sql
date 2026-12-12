-- Version 4.1: the v4.0 Trilium sync is retired. The Trilium widgets
-- (20261212100000) read and write the database directly, so there is
-- nothing left to sync: the schedule, the triggers that marked a sync as due,
-- the sync's functions and its three tables go. The to-dos themselves are not
-- touched. The Edge Function `trilium-sync` is deleted separately
-- (`npx supabase functions delete trilium-sync`, owner, at the release).
-- Not rollback-safe: the stored ETAPI token and the note links are gone –
-- going back to v4.0 would need a new connection in Settings.

-- 1. stop the runs
select cron.unschedule(jobid) from cron.job where jobname = 'trilium-sync';

-- 2. a change in the app no longer marks a sync as due
drop trigger if exists todo_groups_trilium_due on public.todo_groups;
drop trigger if exists todo_lists_trilium_due on public.todo_lists;
drop trigger if exists todo_tasks_trilium_due on public.todo_tasks;
drop trigger if exists todo_steps_trilium_due on public.todo_steps;

-- 3. the sync's functions
drop function if exists private.mark_trilium_due();
drop function if exists private.trilium_due(public.trilium_connection);
drop function if exists public.apply_trilium_changes(uuid, jsonb);
drop function if exists public.claim_trilium_run(uuid);
drop function if exists public.confirm_trilium_deletes();
drop function if exists public.connect_trilium(text, text);
drop function if exists public.finish_trilium_run(uuid, text, integer, boolean, integer);
drop function if exists public.hold_trilium_run(uuid, integer);
drop function if exists public.request_trilium_resync();
drop function if exists public.store_trilium_links(uuid, jsonb, text[]);
drop function if exists public.store_trilium_root(uuid, text, text);
drop function if exists public.store_trilium_status(uuid, text, integer);
drop function if exists public.trilium_jobs(uuid);
drop function if exists public.trilium_jobs_due();
drop function if exists public.trilium_links_of(uuid);
drop function if exists public.trilium_todo_tree(uuid);

-- 4. its tables (the connection, the token, the note links)
drop table if exists private.trilium_links;
drop table if exists private.trilium_tokens;
drop table if exists public.trilium_connection;
