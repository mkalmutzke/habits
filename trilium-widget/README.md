# Trilium widgets (v4.1, v4.2, v4.4)

Pages of the Habits app shown inside Trilium, reading and writing the Habits
database directly. Trilium only gets **data**: a folder note "Habits app" with
one **Web View** note per widget. Nothing in this folder runs inside Trilium.

| Widget   | Web View address                                         |
|----------|----------------------------------------------------------|
| To-Do    | `https://habits.mkalmutzke.com/embed.html?page=todos`    |
| Shopping | `https://habits.mkalmutzke.com/embed.html?page=shopping` |
| Habits   | `https://habits.mkalmutzke.com/embed.html?page=habits`   |
| Briefs   | `https://habits.mkalmutzke.com/embed.html?page=briefs` – all briefs as tabs; subnotes World news, Canada jobs, IBKR morning add `&part=world`, `jobs`, `ibkr` |
| Stats    | `https://habits.mkalmutzke.com/embed.html?page=stats` – Garmin and Servers side by side; subnotes add `&part=garmin`, `servers` |
| Lists    | `https://habits.mkalmutzke.com/embed.html?page=lists` – bookmarks and reading list (v4.4); subnotes Bookmarks and Reading list add `&part=bookmarks`, `reading` |

## Files

- `widgets.json` – the single source: the app's address, the Trilium address
  that may show the pages (also in `vercel.json`, checked by a test), the
  folder and the notes.
- `package.js` – the notes in Trilium's export format; `zip.js` – a tiny zip
  writer; `build.mjs` – writes `public/trilium/habits-trilium-widgets.zip`
  before every `npm run build` / `npm run dev` (not committed).
- `package.test.js` – unit tests (`npm test`); `package.real.js` – imports the
  package into a real Trilium in Docker (`npm run test:trilium`).

## Setting it up (the same guide is in the app)

1. In the Habits app: **Settings → Trilium widgets**, switch on, then
   **Download habits-trilium-widgets.zip**.
2. In Trilium: right-click the note where the widgets should go →
   **Import into note** → choose the file → **Import**.
3. Open **To-Do** and sign in with your email and the code you get – once in
   the Trilium desktop app, once per browser.
4. Back in Settings → Trilium widgets the status says **Connected**.

Switched off, every widget only shows "Trilium widgets are switched off".
The pages may only be shown inside `https://notes.mkalmutzke.com` (and the
Trilium desktop app, and since v4.4 the Trilium phone app, whose pages come
from `https://localhost` inside the app); every other page of the app can't be
shown in a frame.

On a narrow screen (the phone app) the pages show one column at a time.

**New notes after an update:** import the package again, then delete the old
"Habits app" folder. Nothing is lost – the notes only show the app's pages.
