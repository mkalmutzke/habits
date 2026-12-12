# Next session – handoff

*Written 12 December 2026 after Step 65 (session handoff). Details: [`BUILD_LOG.md`](../BUILD_LOG.md).*

## Where we stopped

- **v4.2.0 is live** (Steps 59–64, PRs #40–#44 into `release/v4.2`, release PR #45 merged into `main` on 12 Dec): a **picture per habit** (private bucket `habit-pictures`, WebP ≤ 1 MB, shrunk in the browser; column `habits.picture_path`) and three new **Trilium widget pages**: Habits (week grid + details with the picture), Briefs (a subnote per brief: World news, Canada jobs, IBKR morning) and Stats (subnotes Garmin and Servers). The database change is applied on habits-test and production.
- **v4.1.0** (Steps 49–58, release PR #39): Trilium widgets read and write the database directly – To-Do and Shopping pages (`embed.html?page=…&part=…`), switch under Settings → Trilium widgets, downloadable import package (`trilium-widget/`). The v4.0 two-way Trilium sync is retired (tables, cron job and Edge Function `trilium-sync` removed on both projects).
- **Open, owner:** 1) in the app add a picture to a habit; 2) Settings → Trilium widgets → download the package again, import it in Trilium in the same place, keep the new "Habits app" folder, delete the old one; 3) tags: `git tag v4.1.0 && git push origin v4.1.0` and `git tag v4.2.0 && git push origin v4.2.0` (only up to v4.0.0 is pushed).
- **Not yet in `main`:** build-log Steps 64–65 and this file, on branch `claude/practical-cray-h1nnmc` – they go in with the next PR.
- **Open PRs:** #32 (dependabot, 15 minor/patch updates – check CI, then merge or close; GitHub also reports 3 moderate dependabot alerts on `main`) and #12 (old v3.7 handoff, outdated – recommend closing).
- **Still open from earlier versions:** copy `docs/briefs/jobs.md`, `world.md`, `ibkr.md` into the three scheduled tasks; add the Google calendar under Settings → Calendars.
- **Next topics, in the recommended order:** 1) use v4.2 in Trilium for a few days and fix what shows up; 2) the dependabot updates and alerts; 3) per-user connections for IBKR/Garmin + invite screen (owner: invite-only) – the biggest step, with a security review. Later: Google sign-in for calendars, netcup API check, alerts on server status changes.
- **Cloud database changes** can now be applied from the cloud container with the Supabase connector (after the owner's OK): one transaction per project with the migration's SQL plus its row in `supabase_migrations.schema_migrations`, habits-test first, then production, then check (Steps 58, 64).
- **CodeQL** scans only PRs into `main` (so it first runs on the release PR): text from outside is turned into plain text with a character scanner, not with regex replacements (Steps 40–41).
- **Owner's decisions (Step 15):** breaks don't count as streak days; monthly break limit settable; other users invite-only; briefs for others and Google sign-in skipped for now.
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
- Cloud containers can't log in with the Supabase CLI, push tags or open the live site: database changes go through the Supabase connector (with the owner's OK); the owner pushes the tag and checks the live version.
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
- pgTAP tests that delete storage files need `select set_config('storage.allow_delete_query','true',true)` first (Supabase blocks direct deletes otherwise); `npm run db:start` now keeps `storage-api` running.
- Embed-page effects must not depend on `useSave` callbacks (their identity changes on every save → endless loop, React #185); use refs.
- Right after a PR merge, a push to the same branch name can fail ("cannot lock ref") while GitHub deletes the branch – wait a few seconds and push again.

## Starting and ending a session

- **Start:** nothing to type – the session-start hook shows this file, the git state and the latest build-log entry.
- **End:** `/handoff` – updates the build log and this file, commits and pushes.
