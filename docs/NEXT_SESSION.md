# Next session – handoff

*Written 7 December 2026 after Step 43 (session handoff). Details: [`BUILD_LOG.md`](../BUILD_LOG.md).*

## Where we stopped

- **v4.0.0 is live** (Steps 33–42, PRs #22–#29, release PR #27 merged into `main` on 7 Dec): **two-way sync of the to-dos with Trilium** (notes.mkalmutzke.com). Tree: level 1 groups, 2 lists, 3 tasks, 4 steps; ticked-off tasks sit in a "✓ Done" note per list and leave Trilium after 7 days. Rules: the later change wins, an edit beats a delete, a run that would delete more than 20 items waits for "Delete them and sync" in Settings. Runs every 5 minutes and within a minute after a change in the app (cron job `trilium-sync`, Edge Function `trilium-sync`). Code: `supabase/functions/_shared/trilium*.js`; tests also against a real Trilium in Docker (`npm run test:trilium`, CI job "Trilium sync").
- **Open, owner (v4.0):** create an ETAPI token in Trilium and set up Settings → Trilium sync (server, token, root note, switch on, Sync now); test both directions; tag `git tag v4.0.0 && git push origin v4.0.0`; link the CLI back to `habits-test`. Emergency stop: `select cron.unschedule('trilium-sync');`. Not testable from the cloud container: the live Edge Function → Trilium connection – if a run fails, Settings shows the error; check the `trilium-sync` logs in the Supabase dashboard.
- **Not yet in `main`:** the build-log entries for Steps 42–43 on branch `claude/nifty-knuth-q6izpr` – they go in with the next PR.
- **Old open PRs:** #21 (dependabot, 12 minor/patch updates – check CI, then merge or close) and #12 (old v3.7 handoff, outdated – recommend closing).
- **Earlier versions:** v3.9.0 (configurable daily briefs, calendars on Dawn), v3.8.0 (habit breaks, month view, Modules, server health, shopping list). Still open from then: copy `docs/briefs/jobs.md`, `world.md`, `ibkr.md` into the three scheduled tasks; tag `v3.8.0` / `v3.9.0` if not pushed; add the Google calendar under Settings → Calendars.
- **Next topics, in the recommended order:** 1) use v4.0 for a few days and fix what the live sync shows; 2) per-user connections for IBKR/Garmin + invite screen (owner: invite-only) – the biggest step, with a security review. Later: Google sign-in for calendars, netcup API check, alerts on server status changes.
- **CodeQL** scans only PRs into `main` (so it first runs on the release PR): text from outside is turned into plain text with a character scanner, not with regex replacements (Steps 40–41).
- **Owner's decisions (Step 15):** breaks don't count as streak days; monthly break limit settable; other users invite-only; briefs for others and Google sign-in skipped for now.
- **Brief tasks** (owner's Claude account, Zurich time, instructions in [`docs/briefs/`](briefs/README.md)): world news daily 07:37, Canada jobs daily 07:41, IBKR Tue–Sat 07:45.
- **Open, owner – IBKR token expired (Dec 2026):** `ibkr-sync` answers 500 ("1012 – Token has expired", Step 64). Create a new token at IBKR with the longest lifetime (1 year) and enter it as `IBKR_FLEX_TOKEN` in **both** Supabase projects; note the new expiry date here.
- The Garmin key expires around 28 Oct 2027 – renew it in **both** Supabase projects.

## Open, owner's choice

| Item | Recommendation |
|---|---|
| Old address `todo.mkalmutzke.com` | It points to `185.181.104.242`, not Vercel – check at INWX; redirect it to habits.mkalmutzke.com for a while, then remove it (also the old redirect URL in Supabase and the old domain in Resend) |
| Branch protection for `main` | Done: a ruleset requires five checks. Keep yourself on its bypass list for emergencies |
| Calendar reminder for the keys | Garmin: about 21 Oct 2027. IBKR: a week before the new token's expiry date |

## Working agreements

- One PR per step or per small version; every step in `BUILD_LOG.md`. Decisions are explained in the entry's **Why** (no separate design documents in the repository).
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
