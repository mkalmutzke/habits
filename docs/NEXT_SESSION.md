# Next session – handoff

*Written 25 December 2026 after Step 69 (v4.3.0 built, not live yet). Details: [`BUILD_LOG.md`](../BUILD_LOG.md).*

## Where we stopped

- **Built, waiting for the release: v4.3.0** on `release/v4.3` – sections as card, icon or hidden (Step 64), own order by dragging (Step 66), new Settings (Step 67), error notifier (Step 68), version (Step 69). PRs: #48 and #49 merged, #50 = step 3; steps 4 and 5 follow from the same working branch, one PR each. Check the open PRs first.
- **Release (needs the owner's OK), in this order:** three migrations `20261226…` on habits-test, then production → deploy `calendar-sync`, `garmin-sync`, `ibkr-sync` → merge `release/v4.3` into `main`. Full list: Step 69.
- **Not testable from the cloud container:** the 5-minute check with real Garmin and IBKR answers. After the release look at Settings → Status and errors; if something is wrong, stop the check with `select cron.unschedule('check-syncs');`.
- **Live now:** v4.2.0 (Trilium pages, habit pictures). The two-way Trilium sync of v4.0 was removed in v4.1.
- **Old open PRs:** #46 (dependabot, vite) is covered by Step 65 – close after the release; #47 (dependabot, 16 minor updates) – check CI, then merge or close; #12 (old v3.7 handoff) – recommend closing.
- **Tags not pushed yet:** `v4.1.0`, `v4.2.0`, then `v4.3.0`.
- **Next topic:** per-user connections for IBKR/Garmin + invite screen (owner: invite-only) – the biggest step, with a security review.
- **CodeQL** scans only PRs into `main` (so it first runs on the release PR): text from outside is turned into plain text with a character scanner, not with regex replacements (Steps 40–41).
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
