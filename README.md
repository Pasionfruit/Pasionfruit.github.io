# Pasionfruit.github.io

Personal website built with React + TypeScript + Vite.

## Site structure

The site has two faces, decided by which Google account is signed in.

### Public

Everything public lives on the home page as collapsible sections — there
are no separate section routes any more.

| Section | Anchor | Contents |
| --- | --- | --- |
| Experiences | `/#experiences` | Education, technical skills, professional history, resume downloads |
| Personal Sites | `/#personal-sites` | Deployed side projects, linked out for anyone to try |
| Gaming | `/#gaming` | Minecraft connection guide and live server status with a link to the control dashboard |
| Training | `/#training` | Today's planned workout, the Garmin training log, and the next event countdown — all read-only |

Sections start collapsed. The side menu links to each anchor, which expands the
target section and scrolls to it. Collapsed panels keep their content in the DOM
(hidden via the `hidden` attribute) rather than unmounting it, so `/` still ships
the full page to crawlers — it is the only indexed URL on the site.

### Private (admin Google account only)

Signing in as admin replaces the public site entirely — no sections, no
hamburger menu. The top bar becomes an icon nav and `/` lands on Tasks.

| Nav item | Route | Contents |
| --- | --- | --- |
| Calendar | `/admin/calendar` | The month and week ahead, with the weather, planned meals from POV Cooking and chores on the day they fall due. It is shared by both people. Opens on today with its events, meals and tasks showing; the day's tasks have the same add, edit, complete and delete controls as Upcoming on the task manager |
| Health | `/admin/health` | Verse of the day, the Training Log, daily wellness (collapsed by default, A–F health grade and trends), then the Training card (Garmin and Apple Health/Hevy workouts, with a link to the weekly reset) |
| Tasks | `/admin/tasks` | One flat All list, or Food, Training, Chores, Work and ETC, for today or tomorrow, with an hourly plan underneath that starts folded (see below). The page an admin starts on |
| Finance | `/admin/finance` | A high-level money glance from the finance app on the homelab: your net worth (household total beneath it), cash, investments, debt and income this month in one card, spending against usual, then recent transactions (7 a page, each with a Split button), the splits (who owes whom, ticked off as paid back), goals and the grocery list. Transactions, splits and goals fold away. Everything but net worth is household-wide |
| Overview | `/admin/overview` | A swipeable recap: the weather (foldable), last night's sleep, today's workouts, the next event countdown, the week (training sessions done of planned, tasks and chores due), and today's meals, tasks and chores. Headlines and TG and WW are folded at the bottom |

`/` and `/admin` redirect an admin to Tasks. `/admin/journal` and `/admin/personal` (the removed Journal page) also land on Tasks. `/training` and `/admin/training` redirect to Health, `/admin/news` to Overview, the retired Projects, Content and Boredom URLs (`/admin/projects`, `/admin/content`, `/admin/boredom`) to Health, `/tasks` to Tasks, and `/admin/ciara` to Overview. The
Work and System dashboards were removed; their old URLs land on Tasks.

Tasks and Calendar are modular pages: each holds one module with no page
title and no card frame (`AdminBarePage`). `/weekly-reset` is linked from the
Training card on the Health page.

`/weekly-reset` edits the workouts for today and the six days after it.
**Paste plan**, beside the edit pencil, opens the editor and accepts Markdown
`| Day | Morning | Evening |` tables, tab-separated copied tables, and stacked
mobile day cards with Morning / Evening (or AM / PM) labels. Afternoon is also
accepted for the second workout. Multiline cells may use quoted text, plain
bullet lines below the row, or `<br>`, along with `**bold**` text. Each weekday
lands on its next occurrence from today, so Monday–Sunday plans fill all seven
upcoming dates even when pasted midweek. The rows fill the editor for review before
**Save workouts** writes them. **Reset week** blanks both workouts on all seven
displayed dates; **Save workouts** saves those cleared values.

Dashboards use `AdminPage` rather than the public `PageFrame` — no hero card, no
back link, and no intro paragraph, since the icon bar is always on screen. Below
~768px the nav labels drop and the icons carry it.

The Home "Month View" is a compact month grid (day cells, dots for events, tap
for a dialog listing the day) so it fits a phone without horizontal scrolling.
Today is highlighted in the same `#00cccc` accent as the Tasks tab
selector.

**Who is viewing.** Profile has an Abe / Ciara picker. By default the site follows the
sign-in (Ciara's Google account is Ciara, anything else is Abe) and a manual pick overrides
it (`viewing-as` in localStorage). Tasks, chores, the hourly plan and Finance's net worth
follow the person; the pages remount on a switch. It is a view, not a lock.

**Accents.** Finance `#7dff95`, Food `#ffca83`, Health and Training `#87d1ff`, Overview and
Calendar mocha in light mode and `#c9ad95` in dark. Late tasks get a `#ff8080` warning icon
with Reschedule (today or a picked date). Dark mode is charcoal `#252525`. The variables are
`--accent-*` in `src/index.css`.

### Ace

Assistant Ace is a floating button in the bottom-right corner of every admin
page ([AceLauncher.tsx](src/admin/ace/AceLauncher.tsx)), not a card on Home. It
opens a chat panel — full screen on phones, above the tab bar — that answers
general questions as well as ones about Abe's own data: mail, calendar and
tasks; two weeks of Garmin sleep and recovery against his baseline; four weeks
of activities totalled per discipline; the training log; upcoming races; personal
records; and the mood journal. Quick prompts cover the morning and evening
briefings, a sleep check, a training-week plan, a mental-health check-in and
inbox triage.

The context is gathered when the panel first opens, not on page load, and
refreshed when it is reopened after 15 minutes. Today's conversation is kept in
`localStorage` and survives navigation and reloads; it starts fresh each day.
Setup for the model itself is in [docs/assistant-ace-setup.md](docs/assistant-ace-setup.md).

### News

`/admin/news` shows four cards, small to large: **Local**, **City**, **Nation**
and **International**. Nation and International are Google News's US and World
editions. Local and City follow the device location: the BigDataCloud lookup the
weather card already uses turns the position into a city (Tallahassee) and a
smaller area — the neighbourhood when there is one, otherwise the county (Leon
County) — each searched with its state over the last three days.

Google News RSS sends no CORS headers, so the feeds are read by
[workers/news](workers/news/worker.js) and returned as JSON. That Worker holds no
secrets: it checks the caller's bearer with the db Worker's `/auth/verify` over a
service binding, so `SESSION_SECRET` is not copied to a fourth place. Deploy the
db Worker before it (`cd workers/news && npx wrangler deploy`).

### Countdown events

The Next Event Countdown counts down to the soonest event still ahead and moves
on by itself once it passes — there is no "active" event to pick. An event is a
title and a date, stored in the `events` table of the `pasion-db` D1 database
(created by [workers/db/events.sql](workers/db/events.sql)) and served by the db
Worker: public reads, since the guest home page shows the countdown, and
admin-only writes. It used to be a Google Sheets tab with type, distance,
location, link and price columns; that tab was deleted.

### Garmin wellness

`ingest_garmin.py` writes one row per *activity* to `garmin_health`.
[ingest_garmin_wellness.py](scripts/health-ingestion/ingest_garmin_wellness.py)
writes one row per *day* to `garmin_wellness` — the passive metrics the watch
records: sleep stages and score, HRV, resting HR, body battery, stress,
respiration, steps, intensity minutes, VO2 max, training readiness, training
status, endurance score.

Create the sheet with this header row first:

```
date  sleep_score  sleep_duration_h  deep_sleep_h  rem_sleep_h  light_sleep_h
awake_h  resting_hr  hrv  body_battery_high  stress_avg
respiration_avg  steps  intensity_minutes  calories  vo2_max
training_readiness  training_status  endurance_score
```

Then:

```bash
cd scripts/health-ingestion
python ingest_garmin_wellness.py --days 7 --dry-run   # confirm it works
python ingest_garmin_wellness.py --days 30            # backfill
```

It makes several API calls per day of history and Garmin rate-limits hard, so it
sleeps a second between days and defaults to a 7-day window. Any metric your
watch does not record degrades to a blank cell rather than failing the day.

The data surfaces as **Daily wellness** on Health — sleep and recovery and the
day's activity on one card, by day or by week average. The Training Log contribution grid is also
derived from Garmin now — a day counts because an activity was recorded, so it is
read-only rather than something you tick off.

Access is gated by `AdminGate` in [src/App.tsx](src/App.tsx); guests are
redirected to `/`. The dashboards are `noindex` and never load ads.

### Retired

Removed along the way, with old URLs redirecting rather than 404ing:

- **Cooking** — superseded by the standalone POV Cooking site, linked from Personal Sites.
- **About Me** — the public cats, bucket list, countries, and backpack pages.
- **Studying** — the actuarial exam table, study plan, and pomodoro timer; later
  the Studying tab on Tasks of the Day and the weekly study plan on `/weekly-reset`.
- **Games lists and player leaderboards** — along with `scripts/gaming/sync_player_stats.py`,
  the `mc_player_stats` sheet reads, and the `updateMcPlayerStats` Apps Script action.

Because the three sections collapsed into the home page, `/` is now the only
indexed URL and the only one that loads AdSense. Previously the section pages
carried the ads; see `ROUTE_META` in [src/routeMeta.ts](src/routeMeta.ts) to change that.

## Local Setup


1. Install dependencies:

```bash
npm ci
```

2. Create `.env` at the project root and set your Sheets variables:

```env
VITE_SHEETS_SPREADSHEET_ID=REPLACE_WITH_YOUR_SPREADSHEET_ID
VITE_SHEETS_API_KEY=REPLACE_WITH_YOUR_GOOGLE_SHEETS_API_KEY
VITE_SHEETS_API_BASE_URL=https://script.google.com/macros/s/REPLACE_WITH_YOUR_DEPLOYMENT/exec
VITE_GOOGLE_CLIENT_ID=REPLACE_WITH_YOUR_GOOGLE_WEB_CLIENT_ID.apps.googleusercontent.com
VITE_TODOIST_API_TOKEN=REPLACE_WITH_YOUR_TODOIST_API_TOKEN
```

See `.env.example` for the full list including the Minecraft server manager.

3. Start development server:

```bash
npm run dev
```

4. Production build check:

```bash
npm run build
```

## PWA (iPhone + Desktop Install)

This app is now configured as a Progressive Web App with:

- A web app manifest at `/manifest.webmanifest`
- Service worker generated from `src/sw.ts` via `vite-plugin-pwa`
- iOS home screen support via Apple meta tags in `index.html`

### Cache behavior

- Static app assets: cached for fast startup and offline shell access.
- Google Sheets read requests (`https://sheets.googleapis.com`): stale-while-revalidate cache.
- Public CDN world atlas file (`https://cdn.jsdelivr.net`): cached.
- Todoist API and auth-sensitive write flows: network-only.

When offline, the app displays a banner and users should expect read-only cached experiences for supported routes.

### iPhone install steps

1. Deploy the latest `main` to GitHub Pages and open `https://pasionfruit.github.io` in Safari.
2. Tap Share -> Add to Home Screen.
3. Confirm the app icon/title, then launch it from the home screen.
4. Turn on Airplane Mode and re-open to confirm cached shell pages still load.
5. Turn network back on and refresh to sync live data.

### Validation checklist

1. Run `npm run build` and verify `dist/sw.js` and `dist/manifest.webmanifest` exist.
2. In browser DevTools (Application tab), verify Service Worker is activated.
3. Verify no installability warnings for manifest icons and start URL.

## Google Sheets API Setup (Apps Script)

Reads go through the Sheets API v4; writes go through the Apps Script Web App.
The tab names and column ranges are listed in
[src/data/sheets/client.ts](src/data/sheets/client.ts).

Two tabs are new with the admin dashboards and must be created by hand:

| Tab | Header row |
| --- | --- |
| `journal_entries` | `journal_id`, `entry_date`, `title`, `mood`, `body`, `gratitude`, `prompt`, `reflection`, `tags`, `created_at` |
| `work_items` | `work_id`, `project`, `item`, `status`, `due_date`, `priority`, `notes`, `link` |

Their write handlers (`createJournalEntry`, `updateWorkItem`, and the rest) are in
[updated_code.gs](updated_code.gs) — redeploy the Apps Script Web App after adding
the tabs, or the dashboards will load empty and saving will report an unknown action.

Older read endpoints still expected:

- `polls`
- `bucket_list`
- `countries`

Expected URL shape:

- `{VITE_SHEETS_API_BASE_URL}/polls`
- `{VITE_SHEETS_API_BASE_URL}/bucket_list`
- `{VITE_SHEETS_API_BASE_URL}/countries`

Accepted response shapes:

1. Array response:

```json
[
  { "poll_id": "1", "question": "..." }
]
```

2. Wrapped response:

```json
{
  "data": [
    { "poll_id": "1", "question": "..." }
  ]
}
```

### Minimum Apps Script Steps

1. Create a Google Sheet with tabs named exactly:
   - `polls`
   - `bucket_list`
   - `countries`
2. Add header row matching schema fields.
3. Create Apps Script project linked to that Sheet.
4. Implement `doGet(e)` routing by path/table name.
5. Deploy as Web App and copy the deployed URL.
6. Put that URL in `VITE_SHEETS_API_BASE_URL`.

### Apps Script Authorization

If your web app returns an error like `You do not have permission to call UrlFetchApp.fetch`, the script has not been authorized for external HTTP requests yet.

1. In Apps Script, save your `Code.gs`.
2. Run a helper that directly calls `UrlFetchApp.fetch` so Apps Script requests the missing scope immediately:

```javascript
function authorizeExternalRequest() {
  const response = UrlFetchApp.fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=invalid-token',
    { muteHttpExceptions: true }
  )
  Logger.log(response.getResponseCode())
}
```

3. Accept the Google authorization prompt for external requests.
4. Remove the helper if you do not want to keep it.
5. Deploy a new Web App version after authorization.

If you use a manifest file, the required scope is:

```json
{
  "oauthScopes": [
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/spreadsheets"
  ]
}
```

### Apps Script Performance

Apps Script writes can feel slow if every admin action re-validates the Google ID token against `tokeninfo`. Cache successful token verification results for a short window to remove that extra roundtrip from repeated actions.

Example replacement for `verifyGoogleIdToken(idToken)`:

```javascript

```

## Environment Files

- `.env.example` contains the template variable.
- `.env` is for local development.
- For production (GitHub Actions), provide the same variable during build.

## GitHub Pages + Actions

If deploying via GitHub Actions, ensure the build step receives `VITE_SHEETS_API_BASE_URL`.

Example build step snippet:

```yaml
- name: Build
  run: npm run build
  env:
    VITE_SHEETS_API_BASE_URL: ${{ vars.VITE_SHEETS_API_BASE_URL }}
```

Then set repository variable:

- Settings -> Secrets and variables -> Actions -> Variables
- Name: `VITE_SHEETS_API_BASE_URL`
- Value: your Apps Script Web App URL

## Viewing the admin dashboards locally

### Without any setup

`npm run dev`, then open `/login`. In development the login page shows a **Local
dev sign-in** block with a button per account — click "Abe (full admin)" and you
land on `/admin` with all six dashboards reachable.

This mints an unsigned token in your browser and nothing more. The app decides
who is admin by reading the `email` claim out of a Google ID token client-side;
the real check is server-side, where Apps Script re-verifies the token against
Google's `tokeninfo` endpoint before touching a sheet. So the shortcut unlocks
the *UI* only — saves still fail with "Invalid token" until you sign in for real.

The block is wrapped in `import.meta.env.DEV`, which Vite replaces with `false`
when building, so none of it reaches production.

With no `.env`, the dashboards render their own empty and error states: Sheets
reads fail (Journal, Training), Todoist shows its missing-token
message, and Gmail and Calendar show connect panels. That is enough to work on
layout and navigation. Fill in `.env` when you need live data.

### With a real `.env`

Copy `.env.example` to `.env` and fill in the values. Every one already exists —
the deploy workflow reads them from repository settings:

| Variable | Where to find it |
| --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Settings → Secrets and variables → Actions → Variables, or Google Cloud Console → Credentials |
| `VITE_SHEETS_SPREADSHEET_ID` | The `/d/<id>/` segment of the spreadsheet URL |
| `VITE_SHEETS_API_KEY` | Google Cloud Console → Credentials → API keys |
| `VITE_SHEETS_API_BASE_URL` | Apps Script → Deploy → Manage deployments → the `/exec` URL |
| `VITE_TODOIST_API_TOKEN` | Todoist → Settings → Integrations → Developer |

Values stored as Actions **variables** are readable in the repo settings UI;
anything stored as a **secret** cannot be read back and has to be regenerated at
the source. `.env` is gitignored.

Only `VITE_TODOIST_API_TOKEN` needs a dev-server restart to take effect — it
configures a proxy in `vite.config.ts` rather than being read in the browser.

## Tasks page and its local server

The Tasks tab has five types, **Food**, **Training**, **Chores**, **Work** and **ETC**,
for today or tomorrow. Pills with an icon filter it to one type (All, Training,
Chores, Work, Food, ETC), on the same line as Today and Tomorrow; the filter also narrows the hourly plan. Under All, a type with
nothing in it stays out of the way. All is a single flat list: meals, workouts, due chores, then your tasks, with Done folded below. Every row, meals and workouts included, drags by the six-dot grip at its left (arrow keys work too); the order is kept on that device, and tasks' order is also saved on the server. One **Add task** button adds a task of any type: it
starts on the type being filtered (Work under All) and, on Tomorrow, due tomorrow.

- **Food** shows the day's meals from the POV Cooking meal plan.
- **Training** shows the day's workouts from the Training tab, checked off by
  whatever was recorded: Garmin, and Hevy through Apple Health. Tomorrow is the plan alone.
- **Chores** shows the recurring chores that are due (tomorrow is a look ahead; ticking
  stamps today).
- **Repeating tasks.** Type it naturally ("water plants every 2 weeks", "pay rent monthly", "gym every mon wed") or set a repeat; ticking a repeating task moves it to its next date instead of closing it. Units are day, week (optionally chosen weekdays), month and year.
- **Late tasks** show a warning icon and a red date, with Reschedule to today or a picked date.
- **Work** and **ETC** (whatever fits nowhere else) are tasks only. Food, Training and Chores also hold one-off tasks of their own.
- Today shows tasks due today, overdue, or undated; Tomorrow shows what is due tomorrow.

**Hourly plan.** Under the sections, a timeline (6 AM to 10 PM, wider if a block needs it).
Click an hour or **Add block** to set a block: pick something the day already holds (a task,
a meal, a workout, a due chore) or type your own, then a start (15-minute steps) and a
length. A block that schedules a task shares its done state, so ticking either ticks both.
Blocks cannot overlap; the server says which one is in the way. Deleting a task removes its blocks. The plan folds away, with a "Now: ..." summary when closed.

Those one-off tasks and the hourly plan are not in Todoist. They live in `services/tasks/data/`
on the desktop, served by a small dependency-free Node server:

```bash
cp services/tasks/.env.example services/tasks/.env   # then fill it in
npm run tasks:server                                 # http://127.0.0.1:4177
```

- There is no login on this server: it is reachable only on the homelab PC and over
  the tailnet, and that is the gate. It refuses any browser request whose `Origin`
  is not in `ALLOWED_ORIGINS`, so a random website cannot write to it.
- Today's meals come from the POV Cooking API's `GET /service/meal-plan/day`,
  which needs `SERVICE_TOKEN` set on that API and the same value here as
  `POV_SERVICE_TOKEN`. The token stays on the desktop and never enters the bundle.
- It runs in Docker on the homelab PC (`docker compose -f services/tasks/docker-compose.yml up -d --build`),
  behind the `ts-tasks` Tailscale sidecar at `https://tasks.<tailnet>.ts.net`; set that as the repo
  variable `VITE_TASKS_API_URL` for the deployed site. Without it the site calls
  `http://127.0.0.1:4177`, which is `npm run tasks:server` on the same PC (a phone cannot reach that).
- Each task, chore and block has an `owner` (`abe` or `ciara`); the site sends an `X-Person` header and the server returns that person's list. Anything saved before this belongs to Abe.
- Tasks, blocks and recurring chores are three JSON files (`tasks.json`, `blocks.json`, `chores.json`) in the data volume.
- **Chores** are kept here, not in the db Worker or Todoist: a name, a category and "every N days" from the day it was last done. Under Tasks, pick the Chores filter and open **Manage recurring chores** to add, edit or delete them; they also show on the Calendar on the day they next fall due. To bring them over from Todoist once:
  ```bash
  td task list --all --filter recurring --json --full > recurring.json
  node services/tasks/import-todoist.js recurring.json           # preview, writes nothing
  node services/tasks/import-todoist.js recurring.json --write   # create them
  ```
  Plain intervals import ("every week" is 7 days, "every 2 weeks" 14). A day of the week or month is flagged `~`: the chore keeps its next due date but forgets which day. Yearly dates (birthdays) are left out. Re-running never overwrites a chore already imported.
- The Finance tab reads `GET /finance/summary`, which fetches the finance app's `/api/overview`
  (`FINANCE_API_URL`, `http://host.docker.internal:8340` in the compose file) server to server and
  passes on only a trimmed summary: no accounts, history or error text. Read-only. `/finance/transactions` and `/finance/goals` do the same for recent transactions (account digits scrubbed) and goals. Splitting is the one write: `/finance/splits` (GET, POST to flag a purchase) and `PATCH`/`DELETE /finance/splits/:id` pass only checked, rebuilt input to the finance app's own splits, with the `X-Finance` header it requires.  and `/food/groceries` passes on POV Cooking's `GET /service/grocery-list` (that route has to be deployed on POV first, or the card shows an error).
- If the server is off the page says so; Training and Chores still load, the plan is disabled.
- Dated Todoist items (birthdays, anniversaries) were imported once as yearly or monthly ETC tasks on Abe's list; bills and the repeating chores were left out. Todoist itself was not changed.
- The home dashboard cards still read Todoist.

### On your phone

1. Install Tailscale on the phone and sign in to the same tailnet as the homelab PC.
2. Open the site (the deployed address) in Safari and sign in with Google. To install it as an app, Share, then Add to Home Screen.
3. Profile, **Tasks server address**: enter `https://tasks.<tailnet>.ts.net` and tap **Save and check**. It says Connected when the phone can reach the server. The address is kept on that device only, so the repo variable `VITE_TASKS_API_URL` is not needed for a phone (it is still the default for devices that never saved one).
4. The origin you open the site from must be in `ALLOWED_ORIGINS` in `services/tasks/.env`.

To try unpublished changes on the phone, run `npm run dev:phone` on the PC and open `http://<PC LAN address>:5173` on the same Wi-Fi, after adding that origin to `ALLOWED_ORIGINS` and restarting the tasks container.

The **Grocery list** on Finance adds, ticks, renames and removes items on the POV Cooking list through the tasks server (`/food/groceries`, which POV serves at `/service/grocery-list`).

## Journal

Past entries sit behind a password; **New entry** does not, so writing never
needs it. Set `VITE_JOURNAL_PASSWORD_SHA256` (a GitHub secret, plus `.env` for
local dev) to the SHA-256 of the password — `.env.example` has the one-liner.
It is a privacy screen for an unlocked device, not a security boundary: reads
already need the admin sign-in, the entries are still fetched for the mood
card, and the hash ships in the public bundle. Leaving the page re-locks it.

Beyond the entry list, the Journal dashboard has:

- **Verse of the day (KJV)** — from a local list in
  [src/admin/journal/verses.ts](src/admin/journal/verses.ts), picked by local
  calendar day. Kept offline rather than fetched: the KJV is public domain, the
  site is a PWA that has to work without a network, and a free Bible API is one
  more thing that can go down. It repeats once past the list length; add verses
  to lengthen the cycle.
- **Mood tracker** — the last 30 days as one bar per day, coloured and sized by
  mood, with a breakdown and average. Gaps are days with no entry.
- **Gratitude prompts** — three "grateful for" lines plus a reflection question
  that rotates daily
  ([src/admin/journal/prompts.ts](src/admin/journal/prompts.ts)). The question
  text is saved with the entry, so an old entry keeps the prompt it was written
  against rather than being re-labelled by whatever falls on that date later.

The gratitude fields need three new columns on the `journal_entries` sheet
(`gratitude`, `prompt`, `reflection`) and a redeployed Apps Script. Existing
entries without them still load; the fields simply render empty.

## Mobile layout

Every route is checked at 360, 390, 412, and 768px wide, for both the guest and
admin shells, with editors and collapsed sections opened so hidden layout gets
measured too. The check fails on horizontal page overflow or touch targets under
24x24 CSS px.

```bash
npm install --no-save playwright-core   # not a project dependency
npm run dev                             # in another terminal
BASE=http://localhost:5173 node scripts/mobile-audit.mjs
```

It drives the locally installed Chrome, so no browser download is needed; set
`CHROME_PATH` if Chrome lives somewhere unusual.

Notes on the responsive behaviour:

- The admin icon nav drops its labels below 768px and scrolls horizontally
  rather than widening the top bar. The brand wordmark hides too, leaving the
  mark.
- The calendar week is a 7-column grid on desktop and a day list below 960px,
  so the week never has to be scrolled sideways.
- The Journal editor stacks its paired fields below 512px.

## Gmail and calendar integrations

Both are built but not connected. The dashboards render a panel naming exactly
what is missing instead of an empty list, so a blank inbox is never mistaken for
a quiet one.

Everything below is read and written by the Apps Script Web App, which runs as
the account that owns it and re-verifies the admin ID token before touching
anything. No Google API scopes live on the site's OAuth client, and no access
token is ever issued to the browser.

**Required `oauthScopes` in `appsscript.json`:**

```json
"oauthScopes": [
  "https://www.googleapis.com/auth/script.external_request",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/calendar.readonly"
]
```

`oauthScopes` **replaces** automatic scope detection rather than adding to it —
every scope the script needs has to be in that list, including the two Sheets
ones, or writes break.

After changing it: run `authorizeGmail` from the editor once and accept the
prompt, then **Deploy → Manage deployments → pencil → New version → Deploy**.
Confirm with `ping`, which echoes `SCRIPT_BUILD` so you can tell whether the
code you pasted is actually live.

### Gmail

- **Read** — inbox threads, capped at 25. The body is read inside Apps Script
  only to cut a 140-character preview; the full text never leaves the script.
- **Archive** — `gmail.modify`. Removes the INBOX label only; mail stays in All
  Mail and is recoverable. "Clear inbox" archives everything currently listed.
- **Draft replies** — `gmail.compose`. Picks a canned opener from
  [replyTemplates.ts](src/admin/mail/replyTemplates.ts), saves it as a Gmail
  draft, and opens the thread.

**There is no send capability, by design.** The script never calls `send()`, so
a bug or a mis-tap cannot email anyone from your address. Drafts are finished
and sent in Gmail.

### Calendars

`CalendarApp` reads every Google calendar the owner can see. Apple is a
published iCloud `.ics` feed fetched server-side by `UrlFetchApp` — which is
what makes it work at all: iCloud serves those feeds without CORS headers, so a
browser cannot fetch one directly.

To link Apple Calendar:

1. iPhone → Calendar → the calendar's ⓘ → **Public Calendar** on → copy the link.
2. Change the `webcal://` prefix to `https://`.
3. Apps Script → **Project Settings → Script Properties** → add
   `APPLE_CALENDAR_ICS_URL` with that link.

Until that property is set, the card shows Google events and a panel with these
steps. Recurrence rules are not expanded, so a repeating Apple event appears on
its first date only.

`VITE_APPLE_CALENDAR_ICS_URL` in `.env` is no longer used — the URL lives in
Script Properties now, where the browser never sees it.

### Email summarisation (not built)

Summarising mail into to-dos and generating reply drafts is deferred pending a
self-hosted model. Note that neither GitHub Pages nor Apps Script can reach
`localhost`, so that will need either a tunnel with auth in front of it or a
local batch job that pushes results to the datastore.

## Mobile layout

Every route is checked at 360, 390, 412, and 768px wide, for both the guest and
admin shells, with editors and collapsed sections opened so hidden layout gets
measured too. The check fails on horizontal page overflow or touch targets under
24x24 CSS px.

```bash
npm install --no-save playwright-core   # not a project dependency
npm run dev                             # in another terminal
BASE=http://localhost:5173 node scripts/mobile-audit.mjs
```

It drives the locally installed Chrome, so no browser download is needed; set
`CHROME_PATH` if Chrome lives somewhere unusual.

Notes on the responsive behaviour:

- The admin icon nav drops its labels below 768px and scrolls horizontally
  rather than widening the top bar. The brand wordmark hides too, leaving the
  mark.
- The calendar week is a 7-column grid on desktop and a day list below 960px,
  so the week never has to be scrolled sideways.
- The Journal editor stacks its paired fields below 512px.

## Gmail and calendar integrations

Both are built but not connected. The dashboards render a panel naming exactly
what is missing instead of an empty list, so a blank inbox is never mistaken for
a quiet one.

- **Gmail** — read by the Apps Script Web App, not the browser. The script runs
  as the account that owns it and re-verifies the admin ID token before touching
  the mailbox, so no Gmail scope is needed on the site's OAuth client and no
  access token is ever issued to the browser. To enable it:

  1. Apps Script editor → **Project Settings** → tick *Show `appsscript.json`*.
  2. Set `oauthScopes` to the full list in the **Required `oauthScopes`** block
     above. `gmail.readonly` alone lists the inbox but cannot archive or draft —
     with only that scope the Archive button fails with a scope error.
  3. Run `authorizeGmail` once and accept the new permission prompt.
  4. **Deploy → Manage deployments** → edit → **New version** → Deploy.

  Reads are inbox-only and capped at 25 threads. The message body is read inside
  Apps Script solely to cut a 140-character preview; the full text never leaves
  the script. Archive and draft-reply are the only writes; nothing is ever sent.

  This deliberately avoids the browser OAuth route: `gmail.readonly` is a
  *restricted* scope, and requesting it from a published web client triggers
  Google app verification plus an annual third-party security assessment.

- **Google Calendar** ([src/admin/integrations/calendars.ts](src/admin/integrations/calendars.ts)) —
  same story with `calendar.readonly` and `google-calendar-access-token`.
- **Apple Calendar** — no public API. The route is a published calendar's `.ics`
  URL, but iCloud serves those without CORS headers, so it has to come through a
  proxy (the existing Cloudflare Worker is the natural place). Point
  `VITE_APPLE_CALENDAR_ICS_URL` at the proxied URL and the parser in
  `calendars.ts` handles the rest. Recurrence rules are not expanded.

## Troubleshooting

1. Blank cards but no app crash:
   - Check browser network tab for failing `/polls`, `/bucket_list`, `/countries` calls.
   - Verify `VITE_SHEETS_API_BASE_URL` is set and correct.
2. Write actions feel slow:
  - Add `CacheService` token verification caching in Apps Script.
  - The frontend already applies optimistic updates and then refreshes in the background.
3. Old data after deploy:
   - Confirm Actions build used the variable.
   - Hard refresh browser cache.
