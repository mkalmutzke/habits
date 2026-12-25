-- Version 4.3, step 66: own order of the sections on What's up? and Dawn
-- (owner, 25 Dec 2026). The names of the sections in their order, for both
-- pages together; empty = the usual order. The app ignores names it doesn't
-- know and puts sections that are missing at their usual place.
-- Additive only (rollback-safe: an older app ignores it).

alter table public.user_settings
  add column section_order text[] not null default '{}'
    check (cardinality(section_order) <= 20 and array_position(section_order, null) is null and length(array_to_string(section_order, ',')) <= 400);
comment on column public.user_settings.section_order is 'v4.3: order of the sections on What''s up? and Dawn (section names); empty = the usual order.';
