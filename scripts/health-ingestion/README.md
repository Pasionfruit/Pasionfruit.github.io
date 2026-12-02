# Health Data Ingestion Scripts

Sync Garmin, Ringconn, and Apple Health data into Google Sheets so the Training Data Analysis page can read and display it.

## One-time setup

### 1. Python environment
```bash
cd scripts/health-ingestion
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 2. Google service account
The scripts write to Sheets using a **service account** (separate from the web app's public API key).

1. Go to [Google Cloud Console](https://console.cloud.google.com) → APIs & Services → Credentials
2. Click **Create Credentials** → **Service Account** → fill in a name → Done
3. Click the new service account → **Keys** tab → **Add Key** → JSON → download the file
4. In Google Cloud Console, enable the **Google Sheets API** for your project
5. **Share your spreadsheet** with the service account email (looks like `name@project.iam.gserviceaccount.com`) — give it **Editor** access

### 3. Config file
```bash
cp config.env.example config.env
# Edit config.env with your paths and credentials
```

### 4. Sheet tabs

**The Garmin tabs create themselves.** `ingest_garmin.py` and
`ingest_garmin_wellness.py` call `ensure_worksheet`, which adds the tab with its
header row if it is missing — so deleting a Garmin tab costs a re-run, not a
hand-rebuilt header. They also backfill the header row on a tab that exists but
is empty, which otherwise writes blank rows silently.

The Ringconn and Apple tabs still have to be made by hand.

Headers, for reference or manual creation:

**`garmin_health`** (row 1) — one row per activity:
```
date  activity_type  title  distance_mi  duration_min  avg_hr  max_hr  calories  tss  activity_id
```
`activity_id` is Garmin's id for the activity and the key the API sync upserts
on, so two workouts on one day keep a row each. The sync adds the column itself
if it is missing and keeps it formatted as plain text.

**`garmin_prs`** (row 1) — one row per personal record, written by
`ingest_garmin.py --api` in the same login as the activities:
```
type_id  value  activity_type  activity_id  activity_name  date  pool_unit
```
`type_id` is Garmin's PR type and the upsert key, so each record updates in
place when it is beaten. `value` is raw: seconds for a time (1K, mile, 5K, 10K,
half, marathon, fastest swim), meters for a distance or climb, a count for
steps. The site maps ids to labels in `src/admin/garmin/prs.ts`. A failed PR
fetch is logged as a warning and never fails the activity sync.

**`garmin_wellness`** (row 1) — one row per day, the passive metrics:
```
date  sleep_score  sleep_duration_h  deep_sleep_h  rem_sleep_h  light_sleep_h  awake_h  resting_hr  hrv  body_battery_high  stress_avg  respiration_avg  steps  intensity_minutes  calories  vo2_max  training_readiness  training_status  endurance_score
```

**`ringconn_health`** (row 1):
```
date  sleep_score  sleep_duration_h  deep_sleep_h  rem_sleep_h  light_sleep_h  resting_hr  hrv  skin_temp_c  steps  calories
```

**`apple_health`** (row 1):
```
date  steps  resting_hr  hrv_sdnn  active_calories  basal_calories  sleep_h  weight_kg
```

---

## Usage

### Garmin — CSV mode (manual refresh)

1. In Garmin Connect account settings, set units to **Statute (Imperial)** so Distance exports in miles
2. Go to [connect.garmin.com](https://connect.garmin.com) → Activities → export icon → **Export to CSV**
3. Run:
```bash
python ingest_garmin.py --file ~/Downloads/activities.csv
# Preview without writing:
python ingest_garmin.py --file ~/Downloads/activities.csv --dry-run
```

### Garmin — API mode (ongoing automation)

Pulls directly from Garmin Connect — no manual CSV export needed.

```bash
# Last 30 days (default)
python ingest_garmin.py --api

# Specific date range
python ingest_garmin.py --api --since 2025-01-01

# Preview without writing
python ingest_garmin.py --api --since 2025-06-01 --dry-run
```

Requires `GARMIN_EMAIL` and `GARMIN_PASSWORD` in `config.env`.

**To automate daily:** add a cron job (Mac/Linux) or Task Scheduler entry (Windows):
```
# cron: run every day at 6 AM
0 6 * * * cd /path/to/scripts/health-ingestion && .venv/bin/python ingest_garmin.py --api
```

### Workouts from Apple Health (Hevy strength sessions, anything the watch missed)

Hevy writes each workout to Apple Health. An iPhone Shortcut pushes them to the db Worker's `apple_workouts` table, and the site adds them to the training records (Workouts view, Training of the Day). A workout that matches a Garmin row on the same date with a similar duration (within 20%, at least 5 minutes) is dropped, so a session counts once. Hevy's Apple Health data is a summary: type, duration, energy. No sets or reps.

One-time server setup (from `workers/db`):
```bash
npx wrangler d1 execute pasion-db --remote --file=workouts.sql
npx wrangler secret put WORKOUT_INGEST_KEY      # any long random string, not the RingConn one
npx wrangler deploy
```

Shortcut (Automation → Time of Day, **Run Immediately**; see the unlock note under RingConn). **Find Health Samples** → Type **Workouts**, Start Date is in the last 2 days. **Repeat with Each** result, then **Get Contents of URL**:
- URL `https://db.abepasion.workers.dev/db/apple_workouts`, Method `POST`
- Header `Authorization: Bearer <WORKOUT_INGEST_KEY>`
- JSON body keys:
  - `workout_id`: Start Date formatted `yyyy-MM-dd'T'HH:mm` (must be identical every run, it is the row's key)
  - `date`: Start Date formatted `yyyy-MM-dd`
  - `type`: Workout Type, `title`: Name if it has one
  - `duration_min`: Duration in minutes
  - `calories`: Active Energy in kcal, `distance_mi`: Distance in miles
  - `avg_hr` / `max_hr`: leave out unless you add a heart-rate lookup

Re-sending a workout replaces its row, so overlapping days are safe.

#### Hevy API sync (replaces the Shortcut)

`ingest_hevy.py` reads Hevy's API and writes into the same `apple_workouts` table, keyed by the
workout's start minute in this PC's local time, so it replaces what the Shortcut sent rather than
doubling it. A session keeps its Hevy name on the site ("Push Day (Hevy)"). The API gives a title, start
and end, so duration only: no calories or heart rate, and no sets or reps are copied.

Add to `config.env` (never commit it): `HEVY_API_KEY` (Hevy app, Settings, Developer; needs Hevy Pro)
and `WORKOUT_INGEST_KEY` (the Worker's secret, set as above). Then:
```bash
python ingest_hevy.py --dry-run        # list what the last 7 days would send
python ingest_hevy.py --days 120       # one-time backfill
python -m unittest test_ingest_hevy    # tests
```
`garmin-sync.cmd` runs it at 09:00 and 21:00 with the Garmin sync. With no `HEVY_API_KEY` it skips
without failing, so it stays quiet until the key is added.

### Ringconn
1. Open the Ringconn app → Profile → Export Data → CSV
2. Transfer the file to your computer
3. Run:
```bash
python ingest_ringconn.py --file ~/Downloads/ringconn_export.csv
```
> **Note:** If you see "unmapped columns" in the output, the script found columns it doesn't recognize. You can add them to `_COL_MAP` in `ingest_ringconn.py` to capture additional metrics.

### Ringconn — automatic, from Apple Health (no CSV)
RingConn writes to Apple Health; an iPhone Shortcut pushes each day to the db Worker's `ringconn_health` table, and the site merges it with the sheet's older rows (D1 wins on a shared date).

One-time server setup (from `workers/db`):
```bash
npx wrangler d1 execute pasion-db --remote --file=ringconn.sql
npx wrangler secret put RINGCONN_INGEST_KEY      # any long random string
npx wrangler deploy
```

Shortcut (Shortcuts app → Automation → Time of Day, e.g. 9:00, **Run Immediately**). For each of yesterday and today, build one request:
1. **Find Health Samples** per metric, date = that day: Resting Heart Rate, Heart Rate Variability, Steps (sum), Active Energy (sum), Sleeping Wrist Temperature, Sleep Analysis (sum hours per stage: Core → `light_sleep_h`, Deep, REM; total → `sleep_duration_h`).
2. **Get Contents of URL**
   - URL `https://db.abepasion.workers.dev/db/ringconn_health`, Method `POST`
   - Header `Authorization: Bearer <RINGCONN_INGEST_KEY>`
   - Request Body JSON with the keys `date` (`yyyy-MM-dd`), `sleep_duration_h`, `deep_sleep_h`, `rem_sleep_h`, `light_sleep_h`, `resting_hr`, `hrv`, `skin_temp_c`, `steps`, `calories`. Leave `sleep_score` out.

**Unlock note:** iOS encrypts Health data while the phone is locked, so a Shortcut that fires on a locked phone reads nothing and posts blanks. Time the automation for when the phone is usually unlocked (or use a "when I open an app / charger connected" trigger), and check Shortcuts → Automation that it is still enabled.

Each POST replaces the whole day's row, so send every metric each time, or a missing one blanks the stored value. Apple Health has no RingConn sleep score, so that column stays empty for these days.

### Food from Cronometer (via Apple Health)

Cronometer writes each day's nutrition to Apple Health (Cronometer → Settings → Integrations → Apple Health, allow writing nutrition). An iPhone Shortcut pushes the day's totals to the db Worker's `nutrition_daily` table, and the Projects check-in shows them and uses them in the charts and patterns. Days Cronometer sends nothing fall back to anything typed by hand.

One-time server setup (from `workers/db`):
```bash
npx wrangler d1 execute pasion-db --remote --file=nutrition.sql
npx wrangler secret put NUTRITION_INGEST_KEY      # any long random string, not another ingest key
npx wrangler deploy
```

Shortcut (Automation → Time of Day, e.g. 9:30 PM and 9:00 AM, **Run Immediately**; see the unlock note under RingConn). For each of yesterday and today:
1. **Find Health Samples** per metric, date = that day, summed: Dietary Energy, Protein, Carbohydrates, Sugar, and Added Sugar if Apple Health lists it (Browse → Nutrition).
2. **Get Contents of URL**
   - URL `https://db.abepasion.workers.dev/db/nutrition_daily`, Method `POST`
   - Header `Authorization: Bearer <NUTRITION_INGEST_KEY>`
   - Request Body JSON with the keys `date` (`yyyy-MM-dd`), `calories`, `protein_g`, `carbs_g`, `sugar_g`, `added_sugar_g`. Leave out any key Apple Health does not have; an empty value never overwrites a stored one.

Added sugar is used for the sugar patterns when present, otherwise total sugar.

### Apple Health
1. iPhone → Health app → tap your profile picture (top-right) → **Export All Health Data**
2. The export creates a `.zip`. Unzip it — you'll find `export.xml` inside.
3. Run (large files take 5–15 minutes):
```bash
python ingest_apple_health.py --file ~/Downloads/apple_health_export/export.xml

# Import only recent data (faster for incremental updates):
python ingest_apple_health.py --file export.xml --since 2024-01-01
```

---

## How upsert works

Each script uses `date` as the primary key. Running a script twice with the same file will **update** existing rows rather than create duplicates.

For Garmin, if you have multiple activities on the same date, the last one in the source wins. The `title` column helps distinguish them visually on the web app.

---

## Verifying data

After running the scripts, open the web app → **Training** → **Training Data Analysis** → **Health Data** card. You should see record counts and a preview table for each source. If a source shows "No data found", check that:
- The sheet tab name matches exactly (`garmin_health`, `ringconn_health`, `apple_health`)
- The header row in the sheet tab matches the schema above (note: `distance_mi`, not `distance_km`)
- The spreadsheet is shared with your service account email
