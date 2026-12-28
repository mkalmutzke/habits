-- Version 4.4: bookmarks and the reading list. The same rows are shown in the
-- app, in Trilium and – through the browser extension – in every Brave.
-- Same rules as the other tables: own rows only, explicit grants. Additive
-- only (rollback-safe).
--
-- Safety (the extension syncs both ways, so a mistake would spread):
--   * "Delete" only sets deleted_at; a daily job removes rows after 30 days.
--     The app may not delete rows for good (no delete grant).
--   * link_snapshot() returns everything in ONE answer – never half a list.
--   * apply_link_changes() makes all changes of one sync or none, and only if
--     nothing was changed since the snapshot it is based on.

-- ---------------------------------------------------------------------------
-- Bookmarks: a tree like the browser's. A top-level row names its area
-- (bookmarks bar, other, mobile), every other row its folder.
create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid,
  area text check (area in ('bar', 'other', 'mobile')),
  kind text not null check (kind in ('folder', 'link')),
  title text not null default '' check (char_length(title) <= 2000),
  url text check (char_length(url) between 1 and 100000),
  position double precision not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (parent_id, user_id) references public.bookmarks (id, user_id) on delete cascade,
  constraint bookmarks_place check ((parent_id is null) = (area is not null)),
  constraint bookmarks_url check ((kind = 'link') = (url is not null))
);
comment on table public.bookmarks is 'Bookmarks and their folders (v4.4), the same in the app and in every Brave with the extension.';
comment on column public.bookmarks.deleted_at is 'When it was deleted (kept 30 days, then removed by purge-deleted-links).';
create index bookmarks_user_id_idx on public.bookmarks (user_id);
create index bookmarks_parent_idx on public.bookmarks (parent_id, user_id);
create index bookmarks_deleted_idx on public.bookmarks (deleted_at) where deleted_at is not null;

-- The reading list: every address once per user (also while deleted).
create table public.reading_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  url text not null check (char_length(url) <= 20000 and url ~ '^https?://'),
  title text not null check (char_length(title) between 1 and 2000),
  -- empty = unread
  read_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.reading_items is 'Reading list (v4.4), the same in the app and in every Brave with the extension.';
-- md5, because an index entry can't hold a very long address
create unique index reading_items_url_idx on public.reading_items (user_id, md5(url));
create index reading_items_deleted_idx on public.reading_items (deleted_at) where deleted_at is not null;

-- A number per user that goes up with every change of the two tables, so the
-- extension can ask cheaply "did anything change?".
create table public.link_revisions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  revision bigint not null default 0
);
comment on table public.link_revisions is 'Goes up with every change of bookmarks or reading list (v4.4).';

alter table public.bookmarks enable row level security;
alter table public.reading_items enable row level security;
alter table public.link_revisions enable row level security;
create policy "Own bookmarks" on public.bookmarks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own reading items" on public.reading_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Read own link revision" on public.link_revisions for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.bookmarks, public.reading_items, public.link_revisions from public, anon, authenticated, service_role;
grant select, insert, update on table public.bookmarks, public.reading_items to authenticated;
grant select on table public.link_revisions to authenticated;

create trigger bookmarks_touch before update on public.bookmarks
  for each row execute function private.touch_updated_at();
create trigger reading_items_touch before update on public.reading_items
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- After every statement (not every row – an import writes thousands): the
-- number goes up by one and the open apps get one message.
create or replace function private.links_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
begin
  for owner_id in select distinct c.user_id from changed c loop
    if tg_op = 'DELETE' then
      -- (no insert: the account itself may be the thing being deleted)
      update public.link_revisions r set revision = r.revision + 1 where r.user_id = owner_id;
    else
      insert into public.link_revisions as r (user_id, revision) values (owner_id, 1)
        on conflict (user_id) do update set revision = r.revision + 1;
    end if;
    perform realtime.send(jsonb_build_object('table', tg_table_name), tg_op, 'user:' || owner_id::text, true);
  end loop;
  return null;
end;
$$;

create trigger bookmarks_inserted after insert on public.bookmarks
  referencing new table as changed for each statement execute function private.links_changed();
create trigger bookmarks_updated after update on public.bookmarks
  referencing new table as changed for each statement execute function private.links_changed();
create trigger bookmarks_deleted after delete on public.bookmarks
  referencing old table as changed for each statement execute function private.links_changed();
create trigger reading_items_inserted after insert on public.reading_items
  referencing new table as changed for each statement execute function private.links_changed();
create trigger reading_items_updated after update on public.reading_items
  referencing new table as changed for each statement execute function private.links_changed();
create trigger reading_items_deleted after delete on public.reading_items
  referencing old table as changed for each statement execute function private.links_changed();

-- A bookmark can only be in a folder that exists, isn't deleted and isn't
-- inside itself. (Runs after the statement, so one statement may add a folder
-- and its contents in any order.)
create or replace function private.check_bookmark_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  folder public.bookmarks;
begin
  if new.parent_id is null then return null; end if;
  select * into folder from public.bookmarks b where b.id = new.parent_id;
  if folder.kind is distinct from 'folder' then
    raise exception 'A bookmark can only be placed in a folder' using errcode = '23514';
  end if;
  if new.deleted_at is null and folder.deleted_at is not null then
    raise exception 'This folder was deleted' using errcode = '23514';
  end if;
  if new.kind = 'folder' and exists (
    with recursive up as (
      select b.id, b.parent_id from public.bookmarks b where b.id = new.parent_id
      union
      select b.id, b.parent_id from public.bookmarks b join up on b.id = up.parent_id
    )
    select 1 from up where up.id = new.id
  ) then
    raise exception 'A folder can''t be moved into itself' using errcode = '23514';
  end if;
  return null;
end;
$$;
create trigger bookmarks_place_new after insert on public.bookmarks
  for each row execute function private.check_bookmark_place();
create trigger bookmarks_place_moved after update of parent_id, deleted_at, kind on public.bookmarks
  for each row execute function private.check_bookmark_place();

-- ---------------------------------------------------------------------------
-- One change of the bookmarks at a time per user; returns the current number.
create or replace function private.lock_links(owner_id uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_revision bigint;
begin
  insert into public.link_revisions (user_id, revision) values (owner_id, 0) on conflict (user_id) do nothing;
  select r.revision into current_revision from public.link_revisions r where r.user_id = owner_id for update;
  return current_revision;
end;
$$;

-- Marks bookmarks as deleted; a folder takes everything in it along.
create or replace function private.delete_bookmarks(owner_id uuid, ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  with recursive down as (
    select b.id from public.bookmarks b where b.user_id = owner_id and b.id = any (ids)
    union
    select b.id from public.bookmarks b join down on b.parent_id = down.id where b.user_id = owner_id
  )
  update public.bookmarks b set deleted_at = now()
    from down where b.id = down.id and b.user_id = owner_id and b.deleted_at is null;
$$;

create or replace function public.delete_bookmarks(ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  perform private.lock_links(me);
  perform private.delete_bookmarks(me, ids);
end;
$$;

-- Brings a deleted bookmark back, a folder with what was deleted together
-- with it. If its own folder is gone, it returns to the top of that area.
create or replace function public.restore_bookmark(bookmark_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  item public.bookmarks;
  home_area text;
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  perform private.lock_links(me);
  select * into item from public.bookmarks b where b.id = bookmark_id and b.user_id = me;
  if item.deleted_at is null then return; end if;

  if exists (select 1 from public.bookmarks b where b.id = item.parent_id and b.deleted_at is not null) then
    with recursive up as (
      select b.id, b.parent_id, b.area from public.bookmarks b where b.id = item.parent_id
      union
      select b.id, b.parent_id, b.area from public.bookmarks b join up on b.id = up.parent_id
    )
    select up.area into home_area from up where up.area is not null;
    update public.bookmarks b
       set parent_id = null, area = coalesce(home_area, 'other'),
           position = 1 + coalesce((select max(o.position) from public.bookmarks o where o.user_id = me and o.area = coalesce(home_area, 'other')), 0)
     where b.id = item.id;
  end if;

  with recursive down as (
    select b.id from public.bookmarks b where b.id = item.id
    union
    select b.id from public.bookmarks b join down on b.parent_id = down.id where b.deleted_at = item.deleted_at
  )
  update public.bookmarks b set deleted_at = null from down where b.id = down.id and b.user_id = me;
end;
$$;

-- ---------------------------------------------------------------------------
-- For the extension: both lists and the number they belong to, in one answer.
-- Deleted reading items are included, because an address exists only once.
create or replace function public.link_snapshot()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'revision', coalesce((select r.revision from public.link_revisions r where r.user_id = auth.uid()), 0),
    'bookmarks', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'parent_id', b.parent_id, 'area', b.area, 'kind', b.kind,
                                          'title', b.title, 'url', b.url, 'position', b.position)
                       order by b.position, b.created_at, b.id)
        from public.bookmarks b where b.user_id = auth.uid() and b.deleted_at is null), '[]'::jsonb),
    'reading', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'url', r.url, 'title', r.title, 'read_at', r.read_at, 'deleted_at', r.deleted_at)
                       order by r.created_at, r.id)
        from public.reading_items r where r.user_id = auth.uid()), '[]'::jsonb)
  );
$$;

-- For the extension: all changes of one sync, or none. `expected_revision` is
-- the number of the snapshot the changes were worked out from; if anything
-- was changed since, the answer is HTTP 409 and the extension starts again.
--   changes: { bookmarks: [row…], delete_bookmarks: [id…],
--              reading: [row…], delete_reading: [id…] }   (all optional)
-- Returns the new number.
create or replace function public.apply_link_changes(expected_revision bigint, changes jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wanted integer;
  saved integer;
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if private.lock_links(me) <> expected_revision then
    raise exception 'The lists were changed in the meantime' using errcode = 'PT409';
  end if;

  if jsonb_array_length(coalesce(changes -> 'bookmarks', '[]'::jsonb)) > 0 then
    wanted := jsonb_array_length(changes -> 'bookmarks');
    insert into public.bookmarks as b (id, user_id, parent_id, area, kind, title, url, position)
    select n.id, me, n.parent_id, n.area, n.kind, n.title, n.url, n.position
      from jsonb_to_recordset(changes -> 'bookmarks')
        as n (id uuid, parent_id uuid, area text, kind text, title text, url text, position double precision)
    on conflict (id) do update
      set parent_id = excluded.parent_id, area = excluded.area, title = excluded.title, url = excluded.url,
          position = excluded.position, deleted_at = null
      where b.user_id = me;
    get diagnostics saved = row_count;
    if saved <> wanted then raise exception 'Not your bookmark' using errcode = '42501'; end if;
  end if;

  if jsonb_array_length(coalesce(changes -> 'delete_bookmarks', '[]'::jsonb)) > 0 then
    perform private.delete_bookmarks(me, array(select jsonb_array_elements_text(changes -> 'delete_bookmarks')::uuid));
  end if;

  if jsonb_array_length(coalesce(changes -> 'reading', '[]'::jsonb)) > 0 then
    wanted := jsonb_array_length(changes -> 'reading');
    insert into public.reading_items as r (id, user_id, url, title, read_at)
    select n.id, me, n.url, n.title, n.read_at
      from jsonb_to_recordset(changes -> 'reading') as n (id uuid, url text, title text, read_at timestamptz)
    on conflict (id) do update
      set title = excluded.title, read_at = excluded.read_at, deleted_at = null,
          created_at = case when r.deleted_at is null then r.created_at else now() end
      where r.user_id = me;
    get diagnostics saved = row_count;
    if saved <> wanted then raise exception 'Not your reading item' using errcode = '42501'; end if;
  end if;

  if jsonb_array_length(coalesce(changes -> 'delete_reading', '[]'::jsonb)) > 0 then
    update public.reading_items r set deleted_at = now()
     where r.user_id = me and r.deleted_at is null
       and r.id in (select jsonb_array_elements_text(changes -> 'delete_reading')::uuid);
  end if;

  return (select r.revision from public.link_revisions r where r.user_id = me);
end;
$$;

revoke all on function private.links_changed(), private.check_bookmark_place(), private.lock_links(uuid), private.delete_bookmarks(uuid, uuid[])
  from public, anon, authenticated, service_role;
revoke all on function public.delete_bookmarks(uuid[]), public.restore_bookmark(uuid), public.link_snapshot(), public.apply_link_changes(bigint, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.delete_bookmarks(uuid[]), public.restore_bookmark(uuid), public.link_snapshot(), public.apply_link_changes(bigint, jsonb)
  to authenticated;

-- Once a day: what was deleted more than 30 days ago goes for good.
select cron.schedule(
  'purge-deleted-links',
  '41 3 * * *',
  $job$
  delete from public.bookmarks b where b.deleted_at < now() - interval '30 days'
    and not exists (select 1 from public.bookmarks c where c.parent_id = b.id and (c.deleted_at is null or c.deleted_at >= now() - interval '30 days'));
  delete from public.reading_items where deleted_at < now() - interval '30 days';
  $job$
);
