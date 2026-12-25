-- Version 4.3, step 64: every section can be off, an icon or a section
-- (owner, 25 Dec 2026) – as Garmin since v3.8, now also IBKR, Habits,
-- Calendar, Shopping and ToDo's.
--   'section' – a card on its page (What's up? or Dawn)
--   'icon'    – a button in the header that opens the same content in a window
--   'off'     – hidden; the data and the reminders keep running
-- The defaults are what the app shows today, so nothing changes until a
-- choice is made. Additive only (rollback-safe: an older app shows an IBKR or
-- Calendar "icon" as a card).

alter table public.user_settings
  drop constraint user_settings_ibkr_display_check,
  drop constraint user_settings_calendar_display_check,
  add constraint user_settings_ibkr_display_check check (ibkr_display in ('off', 'icon', 'section')),
  add constraint user_settings_calendar_display_check check (calendar_display in ('off', 'icon', 'section')),
  add column habits_display text not null default 'section' check (habits_display in ('off', 'icon', 'section')),
  add column shopping_display text not null default 'section' check (shopping_display in ('off', 'icon', 'section')),
  add column todos_display text not null default 'section' check (todos_display in ('off', 'icon', 'section'));
comment on column public.user_settings.ibkr_display is 'v3.8: IBKR as a card on What''s up? (section), v4.3: header icon + window (icon), or hidden (off).';
comment on column public.user_settings.calendar_display is 'v3.9: Calendar as a card on Dawn (section), v4.3: header icon + window (icon), or hidden (off).';
comment on column public.user_settings.habits_display is 'v4.3: Habits as a card on What''s up? (section), header icon + window (icon), or hidden (off).';
comment on column public.user_settings.shopping_display is 'v4.3: Shopping as a card on What''s up? (section), header icon + window (icon), or hidden (off).';
comment on column public.user_settings.todos_display is 'v4.3: ToDo''s as a card on What''s up? (section), header icon + window (icon), or hidden (off).';
