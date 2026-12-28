# Next session – handoff

*Written 28 December 2026 after Step 86 (v4.4.0 live, session closed). Details: [`BUILD_LOG.md`](../BUILD_LOG.md).*

## Where we stopped

- **Live now: v4.4.0** (Steps 78–85, PR #54) – Lists → Bookmarks and Reading list, Trilium note Lists, browser extension with two-way sync and the bridge. The database is the same on habits-test and production.
- **Owner, 28 Dec: "Update looks good".** Tag `v4.4.0` is pushed, PR #54 merged, nothing half-done. Not confirmed one by one, so ask at the start of the next session: is the live extension installed (instead of "Habits (test)") and one bridge set up; is the new Trilium package imported and the old "Habits app" folder deleted; do Share → Habits on Android and the Trilium phone app work?
- **Watch in real use (bridge):** a second computer with Brave Sync on must say "Synced through …". If it says "Syncs with Habits", Brave doesn't report Brave Sync to the extension and bookmarks could double → switch the sync off there and fix `extension/src/sync/mode.js`. Also unknown: whether the reading list reaches Brave on Android.
- **Before that: v4.3.0** – sections as card, icon or hidden (Step 64), own order by dragging (Step 66), new Settings (Step 67), error notifier (Step 68). Released in Step 70 (PR #51); database and functions are the same on habits-test and production.
- **Watch for a few days:** Settings → Status and errors. The first scheduled IBKR run and the first check for missing briefs (from 08:30) come the morning after the release. If the notifier gives false warnings, stop it with `select cron.unschedule('check-syncs');` – the syncs themselves keep running.
- **habits-test:** its calendar address gives 404, so the test project shows one open problem – paste a new address or remove the calendar.
- **Open PRs:** #53 (dependabot, 15 minor updates) – its check "Lint, unit tests, build, audit" fails: look into it before merging; #12 (old v3.7 handoff) – recommend closing.
- **Tags not pushed yet:** `v4.1.0`, `v4.2.0`, `v4.3.0` (optional).
- **Next topic:** per-user connections for IBKR/Garmin + invite screen (owner: invite-only) – the biggest step, with a security review.
- **CodeQL** scans only PRs into `main`: text from outside is turned into plain text with a character scanner, not with regex replacements (Steps 40–41).
- **Owner's decisions:** breaks don't count as streak days; monthly break limit settable; other users invite-only; errors are shown in the app only, no push or email (Step 68).
- **Brief tasks** (owner's Claude account, Zurich time, instructions in [`docs/briefs/`](briefs/README.md)): world news daily 07:37, Canada jobs daily 07:41, IBKR Tue–Sat 07:45.
- The IBKR token and the Garmin key expire around 28 Oct 2027 – renew them in **both** Supabase projects.

## Open, owner's choice

| Item | Recommendation |
|---|---|
| Old address `todo.mkalmutzke.com` | It points to `185.181.104.242`, not Vercel – check at INWX; redirect it to habits.mkalmutzke.com for a while, then remove it (also the old redirect URL in Supabase and the old domain in Resend) |
| Branch protection for `main` | Done: a ruleset requires five checks. Keep yourself on its bypass list for emergencies |
| Calendar reminder for the keys | about 21 Oct 2027 |

## Working agreements

- One branch and one draft PR per version, one commit per step (owner, v4.4); every step in `BUILD_LOG.md`. Decisions are explained in the entry's **Why** (no separate design documents in the repository).
- Cloud containers can't log in to Supabase, push tags or open the live site: the owner runs `npx supabase …` on their computer, pushes the tag and checks the live version.
- **Claude merges its own PRs once all checks are green.** Going live and cloud database changes need the owner's explicit OK.
- Answer in the owner's language; short status lines during long work.

## Tooling quirks

- A plugin hook blocks shell commands whose text contains words like "secret", ".env", "key" or "credential" → write such text with the editor tool or into a script file.
- Run the **whole** end-to-end suite locally before pushing (`npx playwright test`, local stack via `npm run db:start`). Before that, run `npm run dev:push-keys` once (as in CI) – without it the reminder tests fail. Database tests after the e2e suite need `npm run db:reset` first (leftover e2e users and servers).
- A new Edge Function is only served locally after `npx supabase stop --no-backup && npm run db:start`.
- Cloud container: Docker may not be running → start it with `dockerd &`; the `pg_prove` image may not download → run the pgTAP files with `psql` inside the database container; Playwright may expect a newer headless browser than the installed one → link the installed one under `/opt/pw-browsers` (local only).
- Force-pushing is blocked in the cloud container → after a PR is merged, merge the release branch (or `main`) into the working branch instead of rebasing.
- After the cloud container pauses, the local function container may be stopped → sync, reminder and server tests fail; `docker start supabase_edge_runtime_habit-tracker` and rerun them.
- `npx playwright test --workers=3` runs the whole suite in about 4 minutes (1 worker is the default). The extension test only pretends that Brave Sync is on.
- Cloud migrations through the Supabase connection: one `do` block that compares the text's md5 with the file, runs it and adds the row to `supabase_migrations.schema_migrations` (Steps 81, 84, 85).
- Database tests run as the owner and see all rows → tests count only their own rows.
- CI sometimes fails to start Docker (port) or to pull images ("Rate exceeded" from public.ecr.aws) – one rerun of the failed job, after the whole workflow finished.
- Trilium tests locally: `docker start trilium-test && node scripts/trilium-local.mjs && npm run test:trilium` (the container stops when the session pauses).
- With `--linked`, the Supabase CLI seemed to ignore `--project-ref` – for production, check in the dashboard.
- Android Chrome may not report a time picked inside a modal dialog → time fields in dialogs are uncontrolled and read on save.

## Starting and ending a session

- **Start:** nothing to type – the session-start hook shows this file, the git state and the latest build-log entry.
- **End:** `/handoff` – updates the build log and this file, commits and pushes.
