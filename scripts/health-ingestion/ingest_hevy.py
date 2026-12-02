"""
Copy Hevy workouts into the db Worker's apple_workouts table.

The site already merges that table into the training records (Workouts view,
the Tasks tab's workout check-off), dropping any workout the Garmin watch also
recorded. This script feeds it straight from Hevy's API, so a lifting session
shows up without the iPhone Shortcut, which stopped sending.

  python ingest_hevy.py               last 7 days
  python ingest_hevy.py --days 60     a longer catch-up
  python ingest_hevy.py --dry-run     print what would be sent, send nothing

Needs, in config.env:
  HEVY_API_KEY         Hevy app -> Settings -> Developer (Hevy Pro). Unset: the
                       script says so and exits 0, so a sync run without it is
                       not reported as a failure.
  WORKOUT_INGEST_KEY   the same key as the Worker secret; it can write this one table
  DB_WORKER_URL        optional, defaults to https://db.abepasion.workers.dev

Rows are keyed by the workout's start minute in this PC's local time
(yyyy-MM-ddTHH:mm), the same key the Shortcut used, so re-running a day replaces
its rows and a session the Shortcut also sent is not doubled. Hevy's API has no
calories or heart rate for a workout, so those stay empty.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv  # type: ignore[import]

for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass

HEVY_URL = "https://api.hevyapp.com/v1/workouts"
DEFAULT_WORKER = "https://db.abepasion.workers.dev"
PAGE_SIZE = 10  # Hevy's maximum


def parse_time(value: str) -> datetime:
    """Hevy's ISO timestamps ("2026-12-01T17:02:11+00:00" or "...Z") as aware datetimes."""
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def to_row(workout: dict, tz=None) -> dict | None:
    """One Hevy workout as an apple_workouts row, or None when it has no usable start."""
    started = workout.get("start_time")
    if not started:
        return None
    start = parse_time(started).astimezone(tz)
    row = {
        "workout_id": start.strftime("%Y-%m-%dT%H:%M"),
        "date": start.strftime("%Y-%m-%d"),
        # "Hevy" in the type is how the site tells a lifting session from other Apple Health rows.
        "type": "Hevy",
        "title": str(workout.get("title") or "").strip(),
        "duration_min": "",
        "distance_mi": "",
        "calories": "",
        "avg_hr": "",
        "max_hr": "",
    }
    ended = workout.get("end_time")
    if ended:
        minutes = (parse_time(ended) - parse_time(started)).total_seconds() / 60
        if minutes > 0:
            row["duration_min"] = f"{minutes:.1f}"
    return row


def fetch_workouts(api_key: str, since: datetime) -> list[dict]:
    """Every workout started on or after `since`, newest first, paging until older ones appear."""
    found: list[dict] = []
    page = 1
    while True:
        request = urllib.request.Request(
            f"{HEVY_URL}?page={page}&pageSize={PAGE_SIZE}",
            headers={"api-key": api_key, "Accept": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            data = json.load(response)
        workouts = data.get("workouts") or []
        reached_older = False
        for workout in workouts:
            started = workout.get("start_time")
            if started and parse_time(started) < since:
                reached_older = True
                continue
            found.append(workout)
        if reached_older or not workouts or page >= int(data.get("page_count") or 1):
            return found
        page += 1


def send_row(worker_url: str, ingest_key: str, row: dict) -> None:
    request = urllib.request.Request(
        f"{worker_url.rstrip('/')}/db/apple_workouts",
        data=json.dumps(row).encode("utf-8"),
        method="POST",
        headers={"Authorization": f"Bearer {ingest_key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=30):
        pass


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--days", type=int, default=7, help="how far back to look (default 7)")
    parser.add_argument("--dry-run", action="store_true", help="print the rows, send nothing")
    args = parser.parse_args()

    load_dotenv(Path(__file__).parent / "config.env")
    api_key = os.getenv("HEVY_API_KEY", "").strip()
    if not api_key:
        print("HEVY_API_KEY is not set in config.env; skipping the Hevy sync.")
        return 0
    ingest_key = os.getenv("WORKOUT_INGEST_KEY", "").strip()
    if not ingest_key and not args.dry_run:
        print("WORKOUT_INGEST_KEY is not set in config.env.", file=sys.stderr)
        return 1
    worker_url = os.getenv("DB_WORKER_URL", "").strip() or DEFAULT_WORKER

    since = datetime.now(timezone.utc) - timedelta(days=args.days)
    try:
        workouts = fetch_workouts(api_key, since)
    except urllib.error.HTTPError as error:
        print(f"Hevy answered {error.code}; check HEVY_API_KEY (the API needs Hevy Pro).", file=sys.stderr)
        return 1
    except (urllib.error.URLError, TimeoutError) as error:
        print(f"Could not reach Hevy: {error}", file=sys.stderr)
        return 1

    rows = [row for row in (to_row(workout) for workout in workouts) if row]
    print(f"Hevy: {len(rows)} workout(s) in the last {args.days} days.")
    failed = 0
    for row in rows:
        label = f"{row['workout_id']} {row['title'] or 'Workout'} ({row['duration_min'] or '?'} min)"
        if args.dry_run:
            print(f"  would send {label}")
            continue
        try:
            send_row(worker_url, ingest_key, row)
            print(f"  sent {label}")
        except (urllib.error.URLError, TimeoutError) as error:
            failed += 1
            print(f"  FAILED {label}: {error}", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
