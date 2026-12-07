-- Version 4.0, step 37: the Trilium sync both ways (design "Trilium sync",
-- part 3). trilium-sync now also reads what was changed in Trilium and brings
-- it into the app. For that it keeps, per link, the state both sides agreed
-- on at the last sync (to see which side changed what) and the ID of the
-- note's text in Trilium (to fetch only text that changed).
-- Additive only (rollback-safe).

alter table private.trilium_links
  -- title, parent, labels and text as last synced (see _shared/triliumState.js)
  add column state jsonb,
  -- Trilium's blobId of the note's text at the last sync (tasks)
  add column blob_id text check (blob_id is null or char_length(blob_id) <= 64);

drop function public.trilium_links_of(uuid);
create function public.trilium_links_of(for_user uuid)
returns table (kind text, app_id uuid, note_id text, fingerprint text, state jsonb, blob_id text, synced_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select l.kind, l.app_id, l.note_id, l.fingerprint, l.state, l.blob_id, l.synced_at
    from private.trilium_links l where l.user_id = for_user;
$$;
revoke all on function public.trilium_links_of(uuid) from public, anon, authenticated, service_role;
grant execute on function public.trilium_links_of(uuid) to service_role;

-- links: [{ kind, app_id, note_id, fingerprint, state, blob_id }]; removed: note IDs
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
   using jsonb_to_recordset(coalesce(links, '[]'::jsonb)) as n(kind text, app_id uuid, note_id text)
   where l.user_id = for_user and l.kind = n.kind
     and coalesce(l.app_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(n.app_id, '00000000-0000-0000-0000-000000000000'::uuid)
     and l.note_id <> n.note_id;
  insert into private.trilium_links (user_id, kind, app_id, note_id, fingerprint, state, blob_id, synced_at)
  select for_user, n.kind, n.app_id, n.note_id, coalesce(n.fingerprint, ''), n.state, n.blob_id, now()
    from jsonb_to_recordset(coalesce(links, '[]'::jsonb)) as n(kind text, app_id uuid, note_id text, fingerprint text, state jsonb, blob_id text)
  on conflict (user_id, note_id) do update
     set kind = excluded.kind, app_id = excluded.app_id, fingerprint = excluded.fingerprint,
         state = excluded.state, blob_id = excluded.blob_id, synced_at = now();
end;
$$;
revoke all on function public.store_trilium_links(uuid, jsonb, text[]) from public, anon, authenticated, service_role;
grant execute on function public.store_trilium_links(uuid, jsonb, text[]) to service_role;

-- The tree as before, plus the user's "today" (for the next date of a
-- repeating task ticked off in Trilium).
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
                         from public.todo_steps s join tasks t on t.id = s.task_id where s.user_id = for_user), '[]'::jsonb),
    'today', (private.local_now(for_user))::date
  );
$$;
revoke all on function public.trilium_todo_tree(uuid) from public, anon, authenticated, service_role;
grant execute on function public.trilium_todo_tree(uuid) to service_role;

-- What changed in Trilium, into the app (trilium-sync works out the changes;
-- see _shared/triliumMerge.js). One call, so all of a run's changes happen
-- together or not at all. Every change only touches rows of for_user:
--   upsert_group   { id, name, position }
--   upsert_list    { id, name, group_id, color, position }
--   upsert_task    { id, list_id, title, notes, due_date, important, repeat_rule, completed, position }
--                  (also brings back a deleted task)
--   upsert_step    { id, task_id, title, done, position }
--   complete_repeating { id, next_id, next_due }  ticked off in Trilium: done, and the next task
--   delete_group / delete_list / delete_step { id }; delete_task { id } (deleted, kept 10 days)
create or replace function public.apply_trilium_changes(for_user uuid, changes jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c jsonb;
  item uuid;
begin
  for c in select value from jsonb_array_elements(coalesce(changes, '[]'::jsonb)) loop
    item := (c ->> 'id')::uuid;
    case c ->> 'op'
      when 'upsert_group' then
        insert into public.todo_groups as g (id, user_id, name, position)
        values (item, for_user, left(c ->> 'name', 60), coalesce((c ->> 'position')::double precision, 0))
        on conflict (id) do update
           set name = excluded.name, position = excluded.position
         where g.user_id = for_user;
      when 'upsert_list' then
        insert into public.todo_lists as l (id, user_id, group_id, name, color, position)
        values (item, for_user, (c ->> 'group_id')::uuid, left(c ->> 'name', 60), coalesce(c ->> 'color', 'amber'),
                coalesce((c ->> 'position')::double precision, 0))
        on conflict (id) do update
           set group_id = excluded.group_id, name = excluded.name, color = excluded.color, position = excluded.position
         where l.user_id = for_user;
      when 'upsert_task' then
        insert into public.todo_tasks as t (id, user_id, list_id, title, notes, due_date, important, repeat_rule, completed_at, position)
        values (item, for_user, (c ->> 'list_id')::uuid, left(c ->> 'title', 255), left(coalesce(c ->> 'notes', ''), 10000),
                (c ->> 'due_date')::date, coalesce((c ->> 'important')::boolean, false), nullif(c -> 'repeat_rule', 'null'::jsonb),
                case when (c ->> 'completed')::boolean then now() end, coalesce((c ->> 'position')::double precision, 0))
        on conflict (id) do update
           set list_id = excluded.list_id, title = excluded.title, notes = excluded.notes, due_date = excluded.due_date,
               important = excluded.important, repeat_rule = excluded.repeat_rule, position = excluded.position,
               completed_at = case when excluded.completed_at is null then null else coalesce(t.completed_at, excluded.completed_at) end,
               deleted_at = null
         where t.user_id = for_user;
      when 'upsert_step' then
        insert into public.todo_steps as s (id, user_id, task_id, title, done, position)
        values (item, for_user, (c ->> 'task_id')::uuid, left(c ->> 'title', 255), coalesce((c ->> 'done')::boolean, false),
                coalesce((c ->> 'position')::double precision, 0))
        on conflict (id) do update
           set task_id = excluded.task_id, title = excluded.title, done = excluded.done, position = excluded.position
         where s.user_id = for_user;
      when 'complete_repeating' then
        -- the app's own function (done + next task + its steps and reminder), for this user's task only
        if exists (select 1 from public.todo_tasks t where t.id = item and t.user_id = for_user and t.completed_at is null and t.repeat_rule is not null) then
          perform public.complete_repeating_task(item, (c ->> 'next_id')::uuid, (c ->> 'next_due')::date);
        end if;
      when 'delete_group' then
        delete from public.todo_groups g where g.id = item and g.user_id = for_user;
      when 'delete_list' then
        delete from public.todo_lists l where l.id = item and l.user_id = for_user;
      when 'delete_task' then
        update public.todo_tasks t set deleted_at = now() where t.id = item and t.user_id = for_user and t.deleted_at is null;
      when 'delete_step' then
        delete from public.todo_steps s where s.id = item and s.user_id = for_user;
      else
        raise exception 'apply_trilium_changes: unknown change %', c ->> 'op' using errcode = '22023';
    end case;
  end loop;
end;
$$;
revoke all on function public.apply_trilium_changes(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.apply_trilium_changes(uuid, jsonb) to service_role;
