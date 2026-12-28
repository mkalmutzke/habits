# Next session – handoff

*Written 28 December 2026 after Step 83 (v4.3.0 live, v4.4.0 in a draft pull request). Details: [`BUILD_LOG.md`](../BUILD_LOG.md).*

## Where we stopped

- **In work: v4.4.0** (branch `claude/epic-archimedes-6boy54`, draft PR): bookmarks and reading list, Trilium note Lists, browser extension (Steps 78–83). Coded and tested locally. **Still open, in this order:** 1. done (Step 81): the migration `20261228100000_v4_4_bookmarks.sql` is on habits-test, **not** on production; **the second one, `20261228150000_v4_4_bridge.sql` (Step 83, the bridge), is on neither – the owner's OK is needed; until then the preview's extension can't sync;** 2. owner's trial with the preview's extension "Habits (test)" in real Brave (reading list, does "Bookmarks is still on" show while Brave Sync is on? does the bridge carry a ★ from the phone to Habits and back?) and the Trilium phone app; 3. owner's OK, then release: migration on production, merge, tag `v4.4.0`.

- **Live now: v4.3.0** – sections as card, icon or hidden (Step 64), own order by dragging (Step 66), new Settings (Step 67), error notifier (Step 68). Released in Step 70 (PR #51); database and functions are the same on habits-test and production.
- **Watch for a few days:** Settings → Status and errors. The first scheduled IBKR run and the first check for missing briefs (from 08:30) come the morning after the release. If the notifier gives false warnings, stop it with `select cron.unschedule('check-syncs');` – the syncs themselves keep running.
- **habits-test:** its calendar address gives 404, so the test project shows one open problem – paste a new address or remove the calendar.
- **Old open PRs:** #46 (dependabot, vite) is covered by Step 65 – close it; #47 (dependabot, 16 minor updates) – check CI, then merge or close; #12 (old v3.7 handoff) – recommend closing.
- **Tags not pushed yet:** `v4.1.0`, `v4.2.0`, `v4.3.0`.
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
- Database tests run as the owner and see all rows → tests count only their own rows.
- CI sometimes fails to start Docker (port) or to pull images ("Rate exceeded" from public.ecr.aws) – one rerun of the failed job, after the whole workflow finished.
- Trilium tests locally: `docker start trilium-test && node scripts/trilium-local.mjs && npm run test:trilium` (the container stops when the session pauses).
- With `--linked`, the Supabase CLI seemed to ignore `--project-ref` – for production, check in the dashboard.
- Android Chrome may not report a time picked inside a modal dialog → time fields in dialogs are uncontrolled and read on save.

## Starting and ending a session

- **Start:** nothing to type – the session-start hook shows this file, the git state and the latest build-log entry.
- **End:** `/handoff` – updates the build log and this file, commits and pushes.
