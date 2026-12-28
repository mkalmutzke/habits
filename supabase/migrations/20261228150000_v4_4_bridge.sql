-- Version 4.4: the browsers with the Habits extension, and which one is the
-- bridge (owner). The bridge is the one Brave that syncs with Habits while
-- Brave Sync stays on; Brave Sync then carries everything to the phone.
-- Two bridges would change the same bookmarks twice, so the extension pauses
-- in both until only one is left. Additive only (rollback-safe).
create table public.link_browsers (
  -- made by the extension, one per browser profile
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  bridge boolean not null default false,
  -- what the browser told us at its last check-in
  brave_sync boolean not null default false,
  sync_on boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
comment on table public.link_browsers is 'Browsers with the Habits extension (v4.4): their name, and whether one is the bridge to Brave Sync.';
create index link_browsers_user_id_idx on public.link_browsers (user_id);

alter table public.link_browsers enable row level security;
create policy "Own browsers" on public.link_browsers for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on table public.link_browsers from public, anon, authenticated, service_role;
-- (new rows come only from link_check_in)
grant select, delete on table public.link_browsers to authenticated;
grant update (name, bridge) on table public.link_browsers to authenticated;

create trigger link_browsers_broadcast after insert or update or delete on public.link_browsers
  for each row execute function private.broadcast_change();

-- The extension says "I'm here" once a minute and before every sync, and gets
-- back its name, whether it is the bridge, the names of other bridges, and the
-- number that tells whether the lists changed. It writes only when something
-- is new or the last time is ten minutes ago.
create or replace function public.link_check_in(browser_id uuid, browser_name text, uses_brave_sync boolean, is_syncing boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  item public.link_browsers;
  free_name text := left(btrim(browser_name), 36);
  number integer := 1;
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select * into item from public.link_browsers b where b.id = browser_id;
  if item.id is null then
    -- a second "Brave on Windows" becomes "Brave on Windows 2"
    while exists (select 1 from public.link_browsers b where b.user_id = me and b.name = free_name) loop
      number := number + 1;
      free_name := left(btrim(browser_name), 36) || ' ' || number;
    end loop;
    insert into public.link_browsers (id, user_id, name, brave_sync, sync_on)
      values (browser_id, me, free_name, uses_brave_sync, is_syncing) returning * into item;
  elsif item.user_id <> me then
    raise exception 'Not your browser' using errcode = '42501';
  elsif item.brave_sync <> uses_brave_sync or item.sync_on <> is_syncing or item.last_seen_at < now() - interval '10 minutes' then
    update public.link_browsers b set brave_sync = uses_brave_sync, sync_on = is_syncing, last_seen_at = now() where b.id = browser_id;
  end if;
  return jsonb_build_object(
    'name', item.name,
    'bridge', item.bridge,
    'other_bridges', coalesce((select jsonb_agg(b.name order by b.created_at, b.id) from public.link_browsers b where b.user_id = me and b.bridge and b.id <> browser_id), '[]'::jsonb),
    'revision', coalesce((select r.revision from public.link_revisions r where r.user_id = me), 0)
  );
end;
$$;
revoke all on function public.link_check_in(uuid, text, boolean, boolean) from public, anon, authenticated, service_role;
grant execute on function public.link_check_in(uuid, text, boolean, boolean) to authenticated;
