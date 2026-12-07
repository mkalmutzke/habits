-- Version 4.0, step 34: the connection to the owner's Trilium notes (design
-- "Trilium sync", Step 33). Settings → Trilium sync saves the server address
-- and an ETAPI token, and the root note the to-do tree is synced under. The
-- token works like a password, so – like the calendar addresses – it is kept
-- in a private table the app can't read back; the app only writes it through
-- connect_trilium(). The Edge Function trilium-sync checks the root note in
-- Trilium and stores it (server rights). Syncing the to-dos comes in the next
-- steps. Additive only (rollback-safe).

create table public.trilium_connection (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  server_url text not null check (server_url ~ '^https://[^/]+$' and char_length(server_url) <= 200),
  has_token boolean not null default false,
  root_note_id text check (root_note_id ~ '^[A-Za-z0-9_]{4,32}$'),
  root_note_title text check (char_length(root_note_title) <= 200),
  -- the sync runs only when this is on (and a root note is set)
  enabled boolean not null default false,
  last_sync_at timestamptz,
  last_change_count integer not null default 0,
  -- a short reason when the last action or sync failed
  last_error text check (char_length(last_error) <= 200),
  -- true after a new root note: the next sync writes the whole tree from the app
  full_push_pending boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.trilium_connection is 'v4.0: the user''s Trilium server, root note and sync status (one row per user).';

create table private.trilium_tokens (
  user_id uuid primary key references public.trilium_connection (user_id) on delete cascade,
  token text not null check (char_length(token) between 1 and 500)
);
comment on table private.trilium_tokens is 'v4.0: the ETAPI token of each user''s Trilium (never readable by the app).';

create trigger trilium_connection_touch before update on public.trilium_connection
  for each row execute function private.touch_updated_at();
create trigger trilium_connection_broadcast after insert or update or delete on public.trilium_connection
  for each row execute function private.broadcast_change();

alter table public.trilium_connection enable row level security;
create policy "Own Trilium connection" on public.trilium_connection for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on table public.trilium_connection from public, anon, authenticated, service_role;
revoke all on table private.trilium_tokens from public, anon, authenticated, service_role;
grant select, delete on table public.trilium_connection to authenticated;
grant update (enabled) on table public.trilium_connection to authenticated;

-- Settings → Trilium sync → Save: the server address (https, host only) and
-- the token. A new token clears the last error. The root note stays.
create or replace function public.connect_trilium(server text, token text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clean_server text := rtrim(btrim(coalesce(server, '')), '/');
  clean_token text := btrim(coalesce(token, ''));
begin
  if me is null then
    raise exception 'connect_trilium: not signed in' using errcode = '42501';
  end if;
  if clean_server !~ '^https://[^/]+$' then
    raise exception 'connect_trilium: the server address must start with https://' using errcode = '23514';
  end if;
  if clean_token = '' then
    raise exception 'connect_trilium: the token is empty' using errcode = '23514';
  end if;
  insert into public.trilium_connection (user_id, server_url, has_token, last_error)
  values (me, clean_server, true, null)
  on conflict (user_id) do update set server_url = excluded.server_url, has_token = true, last_error = null;
  insert into private.trilium_tokens (user_id, token) values (me, clean_token)
  on conflict (user_id) do update set token = excluded.token;
end;
$$;
revoke all on function public.connect_trilium(text, text) from public, anon, authenticated, service_role;
grant execute on function public.connect_trilium(text, text) to authenticated;

-- What trilium-sync reads for one user (or, for the scheduler later, everyone
-- with the sync switched on): server, token and root note.
create or replace function public.trilium_jobs(only_user uuid default null)
returns table (user_id uuid, server_url text, token text, root_note_id text, enabled boolean, full_push_pending boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.user_id, c.server_url, t.token, c.root_note_id, c.enabled, c.full_push_pending
    from public.trilium_connection c
    join private.trilium_tokens t on t.user_id = c.user_id
   where (only_user is not null and c.user_id = only_user)
      or (only_user is null and c.enabled and c.root_note_id is not null);
$$;
revoke all on function public.trilium_jobs(uuid) from public, anon, authenticated, service_role;
grant execute on function public.trilium_jobs(uuid) to service_role;

-- trilium-sync found the root note in Trilium: store it. The next sync then
-- writes the whole tree from the app into it (design: changing the root).
create or replace function public.store_trilium_root(for_user uuid, note_id text, note_title text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.trilium_connection
     set root_note_id = note_id, root_note_title = left(note_title, 200),
         full_push_pending = true, last_error = null
   where user_id = for_user;
$$;
revoke all on function public.store_trilium_root(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.store_trilium_root(uuid, text, text) to service_role;

-- The outcome of an action or a sync: with sync_error the reason is shown;
-- without, the time and number of changes.
create or replace function public.store_trilium_status(for_user uuid, sync_error text default null, change_count integer default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.trilium_connection
     set last_error = left(sync_error, 200),
         last_sync_at = case when change_count is null then last_sync_at else now() end,
         last_change_count = coalesce(change_count, last_change_count)
   where user_id = for_user;
$$;
revoke all on function public.store_trilium_status(uuid, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.store_trilium_status(uuid, text, integer) to service_role;
