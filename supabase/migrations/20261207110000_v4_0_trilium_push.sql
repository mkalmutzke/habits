-- Version 4.0, step 36: writing the to-do tree from the app into Trilium
-- (design "Trilium sync", part 2). trilium-sync keeps, per user, which
-- Trilium note belongs to which app item (private.trilium_links) and a
-- fingerprint of what it last wrote there, so a run only touches what
-- changed and a long first write can continue where it stopped.
-- Additive only (rollback-safe).

create table private.trilium_links (
  user_id uuid not null references public.trilium_connection (user_id) on delete cascade,
  -- what the note stands for; the fixed notes "Ungrouped", "No list" and a
  -- list's "✓ Done" have kind ungrouped / nolist / done
  kind text not null check (kind in ('group', 'list', 'task', 'step', 'ungrouped', 'nolist', 'done')),
  -- the app item (for done: the list; empty for ungrouped, nolist and the
  -- Done note of "No list")
  app_id uuid,
  note_id text not null check (note_id ~ '^[A-Za-z0-9_]{4,32}$'),
  -- what trilium-sync last wrote (title, parent, order, labels, text), hashed
  fingerprint text not null default '',
  synced_at timestamptz not null default now(),
  primary key (user_id, note_id)
);
create unique index trilium_links_item_idx on private.trilium_links (user_id, kind, coalesce(app_id, '00000000-0000-0000-0000-000000000000'::uuid));
comment on table private.trilium_links is 'v4.0: which Trilium note belongs to which app item (server only).';
revoke all on table private.trilium_links from public, anon, authenticated, service_role;

alter table public.trilium_connection
  -- 'root': a new root note – the tree is written into it, notes already there stay;
  -- 'resync': Resync everything – notes under the root that aren't in the app are deleted
  add column push_mode text not null default 'root' check (push_mode in ('root', 'resync')),
  -- items still to write when a long first write stopped (shown in Settings)
  add column push_remaining integer not null default 0,
  -- one run at a time per user; a run older than 5 minutes counts as ended
  add column run_started_at timestamptz;

-- A new root note starts with no links (the old tree is left alone).
create or replace function public.store_trilium_root(for_user uuid, note_id text, note_title text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from private.trilium_links where user_id = for_user;
  update public.trilium_connection
     set root_note_id = note_id, root_note_title = left(note_title, 200),
         full_push_pending = true, push_mode = 'root', push_remaining = 0, last_error = null
   where user_id = for_user;
end;
$$;

-- Settings → Trilium sync → Resync everything (after the warning).
create or replace function public.request_trilium_resync()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.trilium_connection
     set full_push_pending = true, push_mode = 'resync', push_remaining = 0
   where user_id = auth.uid() and root_note_id is not null;
  if not found then
    raise exception 'request_trilium_resync: no root note yet' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.request_trilium_resync() from public, anon, authenticated, service_role;
grant execute on function public.request_trilium_resync() to authenticated;

-- The start of a run: true when no other run of this user is going on.
create or replace function public.claim_trilium_run(for_user uuid)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  update public.trilium_connection
     set run_started_at = now()
   where user_id = for_user
     and (run_started_at is null or run_started_at < now() - interval '5 minutes')
  returning true;
$$;
revoke all on function public.claim_trilium_run(uuid) from public, anon, authenticated, service_role;
grant execute on function public.claim_trilium_run(uuid) to service_role;

-- The end of a run: the outcome, and whether the full write is finished.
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
         push_remaining = case when coalesce(push_done, false) then 0 else coalesce(remaining, push_remaining) end
   where user_id = for_user;
$$;
revoke all on function public.finish_trilium_run(uuid, text, integer, boolean, integer) from public, anon, authenticated, service_role;
grant execute on function public.finish_trilium_run(uuid, text, integer, boolean, integer) to service_role;

-- What trilium-sync writes: the user's groups, lists, open tasks, tasks done
-- in the last 7 days (design: done tasks leave Trilium after 7 days) and
-- their steps. Deleted tasks are left out.
create or replace function public.trilium_todo_tree(for_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with tasks as (
    select t.id, t.list_id, t.title, t.notes, t.due_date, t.important, t.repeat_rule, t.completed_at, t.position, t.updated_at
      from public.todo_tasks t
     where t.user_id = for_user and t.deleted_at is null
       and (t.completed_at is null or t.completed_at > now() - interval '7 days')
  )
  select jsonb_build_object(
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'position', g.position, 'updated_at', g.updated_at) order by g.position, g.created_at)
                          from public.todo_groups g where g.user_id = for_user), '[]'::jsonb),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'group_id', l.group_id, 'name', l.name, 'color', l.color, 'position', l.position, 'updated_at', l.updated_at) order by l.position, l.created_at)
                         from public.todo_lists l where l.user_id = for_user), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) order by t.position, t.id) from tasks t), '[]'::jsonb),
    'steps', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'task_id', s.task_id, 'title', s.title, 'done', s.done, 'position', s.position, 'updated_at', s.updated_at) order by s.position, s.created_at)
                         from public.todo_steps s join tasks t on t.id = s.task_id where s.user_id = for_user), '[]'::jsonb)
  );
$$;
revoke all on function public.trilium_todo_tree(uuid) from public, anon, authenticated, service_role;
grant execute on function public.trilium_todo_tree(uuid) to service_role;

-- The links of one user, and storing what a run wrote:
--   links:   [{ kind, app_id, note_id, fingerprint }] (added or changed)
--   removed: note IDs whose links go
create or replace function public.trilium_links_of(for_user uuid)
returns table (kind text, app_id uuid, note_id text, fingerprint text)
language sql
stable
security definer
set search_path = ''
as $$
  select l.kind, l.app_id, l.note_id, l.fingerprint from private.trilium_links l where l.user_id = for_user;
$$;
revoke all on function public.trilium_links_of(uuid) from public, anon, authenticated, service_role;
grant execute on function public.trilium_links_of(uuid) to service_role;

create or replace function public.store_trilium_links(for_user uuid, links jsonb, removed text[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from private.trilium_links l where l.user_id = for_user and l.note_id = any (coalesce(removed, '{}'));
  -- an item that got a new note loses its old link first
  delete from private.trilium_links l
   using jsonb_to_recordset(coalesce(links, '[]'::jsonb)) as n(kind text, app_id uuid, note_id text, fingerprint text)
   where l.user_id = for_user and l.kind = n.kind
     and coalesce(l.app_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(n.app_id, '00000000-0000-0000-0000-000000000000'::uuid)
     and l.note_id <> n.note_id;
  insert into private.trilium_links (user_id, kind, app_id, note_id, fingerprint, synced_at)
  select for_user, n.kind, n.app_id, n.note_id, coalesce(n.fingerprint, ''), now()
    from jsonb_to_recordset(coalesce(links, '[]'::jsonb)) as n(kind text, app_id uuid, note_id text, fingerprint text)
  on conflict (user_id, note_id) do update
     set kind = excluded.kind, app_id = excluded.app_id, fingerprint = excluded.fingerprint, synced_at = now();
end;
$$;
revoke all on function public.store_trilium_links(uuid, jsonb, text[]) from public, anon, authenticated, service_role;
grant execute on function public.store_trilium_links(uuid, jsonb, text[]) to service_role;

-- trilium_jobs also says which kind of full write is waiting (root / resync).
drop function public.trilium_jobs(uuid);
create function public.trilium_jobs(only_user uuid default null)
returns table (user_id uuid, server_url text, token text, root_note_id text, enabled boolean, full_push_pending boolean, push_mode text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.user_id, c.server_url, t.token, c.root_note_id, c.enabled, c.full_push_pending, c.push_mode
    from public.trilium_connection c
    join private.trilium_tokens t on t.user_id = c.user_id
   where (only_user is not null and c.user_id = only_user)
      or (only_user is null and c.enabled and c.root_note_id is not null);
$$;
revoke all on function public.trilium_jobs(uuid) from public, anon, authenticated, service_role;
grant execute on function public.trilium_jobs(uuid) to service_role;
