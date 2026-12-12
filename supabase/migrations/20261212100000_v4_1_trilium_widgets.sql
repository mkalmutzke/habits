-- Version 4.1: Trilium widgets – pages of the app shown inside Trilium
-- (embed.html). The owner switches them on in Settings → Trilium widgets;
-- they are off by default. While off, the embed pages load nothing.
--   trilium_widgets:      the switch
--   trilium_last_seen_at: when an embed page last opened (Settings shows
--                         "Connected · last used …")
-- trilium_widgets_check() is what an embed page asks first: it says whether
-- the switch is on and, only then, records "last used". The switch is a clear
-- on/off for the owner, not the security wall – that stays the sign-in with
-- the owner-only rules and the framing rule in vercel.json.
-- Additive only (rollback-safe).

alter table public.user_settings
  add column trilium_widgets boolean not null default false,
  add column trilium_last_seen_at timestamptz;
comment on column public.user_settings.trilium_widgets is 'v4.1: the Trilium widgets (embed pages) are switched on.';
comment on column public.user_settings.trilium_last_seen_at is 'v4.1: when an embed page last opened while switched on.';

-- Runs with the caller's rights: the owner-only rules on user_settings apply,
-- so it can only ever see and touch the caller's own row.
create or replace function public.trilium_widgets_check()
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with seen as (
    update public.user_settings
       set trilium_last_seen_at = now()
     where user_id = (select auth.uid()) and trilium_widgets
    returning true as ok
  )
  select coalesce((select ok from seen), false);
$$;
comment on function public.trilium_widgets_check() is 'v4.1: true if the caller''s Trilium widgets are switched on (then records "last used").';

revoke all on function public.trilium_widgets_check() from public, anon;
grant execute on function public.trilium_widgets_check() to authenticated;
