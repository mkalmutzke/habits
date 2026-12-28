// The tables of the database, for "How it's built" → Database. Kept in one
// place so it's easy to keep current; a test checks that every table the app
// loads (src/shared/data/tables.js) is described here.
export const DATABASE_TABLES = [
  { group: 'Habits', name: 'habits', what: 'Your habits', columns: 'name · subtitle (v3.1) · emoji · position (v3.3: drag to reorder) · group_id (v3.6)', since: 'v2' },
  { group: 'Habits', name: 'habit_groups', what: 'Groups of habits (Sport, Dog, …); habits without a group are in the default group', columns: 'name · position', since: 'v3.6' },
  { group: 'Habits', name: 'habit_completions', what: 'One row per habit and ticked day – done or a break (v3.8)', columns: 'habit_id · day · status', since: 'v2' },
  { group: 'Habits', name: 'habit_reminders', what: 'Daily reminder of a habit – only if not done that day', columns: 'habit_id · remind_time · channels · starts_on · last_sent_on', since: 'v3' },
  { group: 'To-dos', name: 'todo_groups', what: 'Groups (folders) of lists', columns: 'name · collapsed · position', since: 'v2' },
  { group: 'To-dos', name: 'todo_lists', what: 'Your lists', columns: 'name · color · group_id · show_in_all (v3.3) · position', since: 'v2' },
  { group: 'To-dos', name: 'todo_tasks', what: 'Tasks; deleted ones are kept 10 days, completed ones 360 days', columns: 'title · list_id · due_date · important · repeat_rule · completed_at · deleted_at', since: 'v2' },
  { group: 'To-dos', name: 'todo_steps', what: 'Steps of a task', columns: 'task_id · title · done', since: 'v2' },
  { group: 'To-dos', name: 'todo_reminders', what: 'One reminder per task, at a moment', columns: 'task_id · remind_at · channels · status', since: 'v2' },
  { group: 'What’s up?', name: 'shopping_items', what: 'The shopping list', columns: 'title · ticked_at · position', since: 'v3' },
  { group: 'Bookmarks', name: 'bookmarks', what: 'Bookmarks and their folders, the same in every Brave with the extension; deleted ones are kept 30 days', columns: 'parent_id / area · kind · title · url · position · deleted_at', since: 'v4.4' },
  { group: 'Bookmarks', name: 'reading_items', what: 'The reading list; deleted pages are kept 30 days', columns: 'url · title · read_at · deleted_at', since: 'v4.4' },
  { group: 'Bookmarks', name: 'link_revisions', what: 'A number that goes up with every change of the two tables, so the browser extension knows when to sync', columns: 'revision', since: 'v4.4' },
  { group: 'Bookmarks', name: 'link_browsers', what: 'Every browser with the extension: the name you gave it, and whether it is the bridge to Brave Sync', columns: 'name · bridge · brave_sync · sync_on · last_seen_at', since: 'v4.4' },
  { group: 'IBKR', name: 'portfolio_snapshots', what: 'One snapshot of your IBKR portfolio per trading day (kept 400 days), written by the server', columns: 'as_of · nav · cash · day_change · day_twr · twr (YTD)', since: 'v3.4' },
  { group: 'IBKR', name: 'portfolio_positions', what: 'The holdings of a snapshot (kept 7 days), in CHF', columns: 'symbol · quantity · value_base · prev_close_price · cost_basis_base', since: 'v3.4' },
  { group: 'Garmin', name: 'garmin_days', what: 'One Garmin daily summary per day (kept 365 days), written by the server', columns: 'day · steps · step_goal · resting_hr', since: 'v3.5' },
  { group: 'Garmin', name: 'garmin_activities', what: 'Your Garmin activities (kept 365 days), written by the server', columns: 'day · activity_type · moving_s · duration_s · distance_m · elevation_gain_m (v3.7)', since: 'v3.5' },
  { group: 'Briefs', name: 'briefs', what: 'The latest daily brief of each kind (IBKR, Canada jobs, world news), written by the server', columns: 'kind · for_day · content · seen_on', since: 'v3.6' },
  { group: 'Servers', name: 'servers', what: 'Your servers whose health agent reports here, with their warning limits; the agent token is kept only as a fingerprint, in a private table', columns: 'name · provider · cpu_warn · memory_warn · disk_warn · last_report_at', since: 'v3.8' },
  { group: 'Servers', name: 'server_reports', what: 'Health reports every 5 minutes, kept 2 days, written by the server (server-ingest)', columns: 'server_id · reported_at · cpu · load · memory · disk · uptime · services · containers · updates · cert_days', since: 'v3.8' },
  { group: 'Calendars', name: 'calendar_sources', what: 'Your calendars (name, colour, on/off, last read); the secret iCal address is kept in a private table the app can’t read back', columns: 'name · color · enabled · last_sync_at · last_error · event_count', since: 'v3.9' },
  { group: 'Calendars', name: 'calendar_events', what: 'Events from yesterday to two weeks ahead, written by the server (calendar-sync, every 15 minutes)', columns: 'source_id · all_day · starts_at/ends_at or start_day/end_day · title · location', since: 'v3.9' },
  { group: 'Errors', name: 'sync_issues', what: 'What is or was broken – syncs, servers, briefs – from the first failure until it works again (kept 30 days), written by the server', columns: 'service · target · code · message · tries · started_at · seen_at · resolved_at', since: 'v4.3' },
  { group: 'Errors', name: 'sync_runs', what: 'When each background job last ran and last worked (times only), written by the server', columns: 'service · last_run_at · last_ok_at', since: 'v4.3' },
  { group: 'You', name: 'user_settings', what: 'Time zone, reminder channels, quiet hours, show deleted tasks, name of the default habit group, daily briefs on/off, breaks per habit and month, which sections show, how and in which order, the brief settings, the Trilium widgets switch', columns: 'time_zone · inapp_on · email_on · quiet_start/end · show_deleted_tasks · default_habit_group · brief_*_on (v3.6) · habit_break_limit · ibkr_display · garmin_display · server_display (v3.8) · brief_prefs · calendar_display (v3.9) · trilium_widgets · trilium_last_seen_at (v4.1) · habits_display · shopping_display · todos_display · section_order (v4.3)', since: 'v2' },
  { group: 'You', name: 'push_subscriptions', what: 'Devices with push switched on', columns: 'endpoint · device_label · last_used_at', since: 'v2' },
  { group: 'You', name: 'notification_log', what: 'What the server sent (kept 30 days)', columns: 'channel · result · task_id / habit_id', since: 'v2' },
]

// How the tables hang together (shown under the list).
export const RELATIONS = [
  'habit_groups → habits → habit_completions, habit_reminders',
  'todo_groups → todo_lists → todo_tasks → todo_steps, todo_reminders',
  'portfolio_snapshots → portfolio_positions',
  'garmin_days, garmin_activities (one row per day / per activity)',
  'briefs (one row per kind – only the latest)',
  'servers → server_reports (v3.8)',
  'calendar_sources → calendar_events (v3.9)',
  'bookmarks → bookmarks (a folder and what is in it), reading_items (v4.4)',
  'every table → your account (user_id), deleted with it',
]
