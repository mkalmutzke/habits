# Habits

A personal app for **habits, to-dos and a shopping list**, mobile-first and installable on
Android. The start page "What's up?" shows a folded IBKR portfolio card (the day's move; holdings and
performance when opened; a daily morning news brief), the habits in groups (tap a day to tick it, again for a break that keeps the streak), the shopping list (folded) and every
open to-do; the Dawn page (called Week until v3.8) has your calendars for today and the next 6 days (v3.9) and the tasks due today, in the next 6 days or overdue. Icons in the header open Garmin (steps, resting heart rate, elevation and activities for 7 days or the month; since v4.3 IBKR, Garmin, Habits, Shopping, ToDo's and Calendar can each be a card on their page, an icon in the header that opens a window, or hidden – Settings → Sections and order)
and two daily briefs (job market, world news), written each morning by Claude scheduled tasks. What each brief covers – countries, job titles, regions, symbols, topics, number of items, its name and icon – is set in Settings → Daily briefs. Lists also holds your **bookmarks and reading list** (v4.4), kept the same in every Brave by the browser extension. Data lives in the cloud and updates live on
all your devices; reminders arrive by push, email or in the app.

**Live app:** https://habits.mkalmutzke.com/ – sign in with your email, then "Install app" /
"Add to Home Screen".

- How it's built: in the app, Settings → How it's built
- Step-by-step history: [`BUILD_LOG.md`](BUILD_LOG.md) · handoff for the next session: [`docs/NEXT_SESSION.md`](docs/NEXT_SESSION.md)

## Run it locally

You need **Node 24** and **Docker Desktop** (the database runs locally in Docker).

```bash
npm install
npm run db:start        # local Supabase: database, sign-in, Realtime, Edge Functions, Mailpit
npm run dev:push-keys   # once: a local push key pair for the Edge Functions and the app
npm run dev             # then open http://localhost:5173
```

The app needs two public settings in **`.env.development.local`** (not in Git):
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` – `npx supabase status` shows
the local values. Sign-in emails of the local stack appear in Mailpit
(http://127.0.0.1:54324). `.env.example` shows the format.

## Tests

```bash
npm run lint        # oxlint
npm test            # unit and component tests (Vitest)
npm run test:db     # database tests (pgTAP) against the local stack
npm run test:e2e    # end-to-end tests (Playwright + axe) against the local stack
npm run build       # production build into dist/
```

Every pull request runs all of them in GitHub Actions, plus `npm audit`, Semgrep and
gitleaks. The end-to-end tests refuse to run against anything but the local stack.

## Project structure

```
src/
  App.jsx, AppHeader.jsx   app shell: sign-in first, routes, fixed header, tab bar
  features/
    whatsup/               What's up?: IBKR card, Garmin card (optional), habits, shopping list, ToDo's
    portfolio/             IBKR card: newest snapshot, holdings, day move, TWR (read-only)
    habits/                week grid, habit groups, habit dialog (icons, group, daily reminder), streaks
    links/                 Lists → Bookmarks and Reading list, saving from the phone's Share menu
    browserExtension/      Settings → Browser extension: download and guide
    todos/                 sources, lists, groups, task details, deleted tasks
    dawn/, shopping/       Dawn page (due tasks; Week until v3.8), shopping list
    servers/               server health: window from the header icon, Settings → Servers, status rules
    calendar/              calendars on Dawn: the Calendar card, Settings → Calendars, the agenda
    garmin/                Garmin window from the header: 7 days or month, steps chart, resting heart rate, elevation, activities, Refresh
    briefs/                daily briefs (IBKR, Canada jobs, world news): windows, amber dot, Settings switches
    notifications/         reminders, push on this device, in-app pop-ups
    settings/, about/      Settings, "How it's built"
    account/               sign-in with an 8-digit code by email, change email
  shared/                  data layer (TanStack Query, live updates), UI, hooks, utils, styles
  storage/                 small per-device preferences (localStorage)
supabase/
  migrations/              tables, row level security, functions, scheduler
  functions/               Edge Functions: send-reminders, send-test-notification, ibkr-sync, garmin-sync, brief-ingest, server-ingest, calendar-sync
  tests/database/          pgTAP tests
extension/                 the browser extension (Brave): sync rules in src/sync/, windows in src/ui/
scripts/server-agent/      the server health agent and its installer (runs on your own server)
e2e/                       Playwright tests
docs/NEXT_SESSION.md      where the last session stopped (shown at every session start)
docs/briefs/               how the daily briefs are made, and the scheduled tasks' instructions
```

## Server health (v3.8)

Settings → Sections and order → **Server health** shows a server icon in the header; its dot is green
(all fine), amber (a limit crossed, a service stopped, the certificate ends within 14 days) or
red (no report for 15 minutes). Settings → **Servers** → *Add server* shows two things once:
the install command and the server's token. On the server (any Linux with systemd – netcup,
Hetzner or any other provider), run the command and paste the token when it asks; it is read
without showing it, so it never lands in the shell history. The agent
(`scripts/server-agent/habits-agent.sh`) then sends CPU, load, memory, disk, uptime, the
watched services, Docker containers, pending updates (Debian/Ubuntu) and the TLS certificate's
days left every 5 minutes to the Edge Function `server-ingest`. It only sends; it opens no port.
The database keeps only the token's fingerprint. Remove the agent with
`sudo sh habits-install.sh --remove`; *New token* in Settings makes the old one stop working.

## Calendars (v3.9)

Settings → **Calendars** → *Add calendar*: a name, a colour and the calendar's secret
address in iCal format (Google Calendar: Settings → your calendar → Integrate calendar;
iCloud and Outlook: the published calendar's `webcal://` or ICS link). Add as many as you
like (up to 10). The Edge Function `calendar-sync` reads them every 15 minutes and on
Refresh, keeps the events from yesterday to two weeks ahead, and Dawn shows today and the
next 6 days. Read-only. The address works like a password: it is kept in a private table the
app can't read back, only `https` addresses to real host names are fetched (checked again
after every redirect), and the function logs only counts. Repeating events, time zones
(also Outlook's Windows names), moved and cancelled dates are handled in
`supabase/functions/_shared/ical.js`, without extra packages.

## Browser extension (v4.4)

Settings → **Browser extension** has the download and a four-step guide. The toolbar button
saves the open page to Bookmarks or the Reading list. Switched on, the sync keeps Brave's
bookmarks (bar, other, mobile) and its reading list the same as in Habits, both ways: changes
in Brave go out after a second or two, changes from elsewhere arrive within a minute.

- **Where the folder goes:** Windows `C:\Users\<your name>\Habits` (not Documents or Desktop, because of
  OneDrive), Linux `~/Habits`. Android: not possible, Brave has no extensions there – use the app
  and Share → Habits.
- **First sync:** shows in numbers what will happen; it only adds.
- **Brave Sync** must be off for *Bookmarks* and *Reading list* – two syncs would fight. Until
  then a red "!" stays on the button and the sync is paused. The exception is the bridge:
- **Bridge (bookmarks on the phone):** Brave on Android has no extensions, but Brave Sync can carry
  its bookmarks to **one** computer whose extension passes them on to Habits, and back. Settings →
  Browser extension lists every Brave with the extension (name of your choice), switches the bridge
  on or off, and has the steps. With two bridges all of them pause, and the app and the extension
  warn until one is left. Table `link_browsers`, rule in `extension/src/sync/mode.js`.
- **Brake:** if more than 20 items, or all of them, would be deleted, it stops and asks.
- **Both changed the same thing:** Habits counts. Deleted here but changed there: it stays.
- **Import / Export** work without the sync; *Export to a file* writes the bookmarks HTML file
  every browser can import.

`extension/build.mjs` builds it before every `npm run build` / `npm run dev` into
`dist-extension/` (to load unpacked) and `public/extension/` (the download). A preview's
extension is called "Habits (test)" and talks to the test project. The sync rules are plain
functions with tests (`extension/src/sync/`); `e2e/extension.spec.js` runs the real extension
in two browsers. It can't read the pages you visit, only the current one when you click it.

## Environments and deployment

| | Frontend | Database |
|---|---|---|
| Local | `npm run dev` | Supabase in Docker |
| Test | Vercel preview of each branch (Vercel login) | Supabase project `habits-test` |
| Production | `main` → https://habits.mkalmutzke.com | live Supabase project |

Vercel builds every push (`npm run build`, Node from `engines` in `package.json`). The
public settings `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and
`VITE_VAPID_PUBLIC_KEY` are Vercel environment variables (Production and Preview have
their own). Server-side values (push key pair, Resend, `EMAIL_FROM`, `APP_URL`) are Edge
Function settings in each Supabase project; the scheduler needs the Vault entry
`project_url`.

Database changes are migrations in `supabase/migrations/`, applied with the Supabase CLI –
first to `habits-test`, to production only during a release. Check which
project the CLI is linked to before any `supabase db` command.
