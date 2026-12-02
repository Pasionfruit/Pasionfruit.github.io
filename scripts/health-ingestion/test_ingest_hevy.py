"""Tests for the pure parts of ingest_hevy.py. Run: python -m unittest test_ingest_hevy"""

import unittest
from datetime import timezone, timedelta
from unittest import mock

import ingest_hevy

CENTRAL = timezone(timedelta(hours=-6))


class ToRow(unittest.TestCase):
    def test_keys_the_row_by_local_start_minute(self):
        row = ingest_hevy.to_row(
            {"title": "Push Day", "start_time": "2026-12-02T00:30:45+00:00", "end_time": "2026-12-02T01:35:45+00:00"},
            CENTRAL,
        )
        # 00:30 UTC is the evening before in a UTC-6 zone, so the date follows the local clock.
        self.assertEqual(row["workout_id"], "2026-12-01T18:30")
        self.assertEqual(row["date"], "2026-12-01")

    def test_duration_in_minutes_and_hevy_type(self):
        row = ingest_hevy.to_row(
            {"title": "Legs", "start_time": "2026-12-02T10:00:00Z", "end_time": "2026-12-02T10:52:30Z"}, CENTRAL
        )
        self.assertEqual(row["duration_min"], "52.5")
        self.assertEqual(row["type"], "Hevy")
        self.assertEqual(row["title"], "Legs")

    def test_leaves_duration_empty_without_a_usable_end(self):
        for end in (None, "2026-12-02T09:00:00Z"):
            row = ingest_hevy.to_row({"start_time": "2026-12-02T10:00:00Z", "end_time": end}, CENTRAL)
            self.assertEqual(row["duration_min"], "")

    def test_skips_a_workout_with_no_start(self):
        self.assertIsNone(ingest_hevy.to_row({"title": "x"}))


class FetchWorkouts(unittest.TestCase):
    def pages(self, *pages):
        import io, json

        replies = [io.BytesIO(json.dumps(page).encode()) for page in pages]
        return mock.patch("urllib.request.urlopen", side_effect=replies)

    def test_stops_paging_once_it_reaches_older_workouts(self):
        from datetime import datetime

        since = datetime.fromisoformat("2026-11-25T00:00:00+00:00")
        recent = {"start_time": "2026-12-01T10:00:00Z"}
        old = {"start_time": "2026-11-01T10:00:00Z"}
        with self.pages({"page_count": 5, "workouts": [recent, old]}) as opened:
            found = ingest_hevy.fetch_workouts("key", since)
        self.assertEqual(found, [recent])
        self.assertEqual(opened.call_count, 1)

    def test_follows_pages_while_everything_is_recent(self):
        from datetime import datetime

        since = datetime.fromisoformat("2026-11-25T00:00:00+00:00")
        a = {"start_time": "2026-12-01T10:00:00Z"}
        b = {"start_time": "2026-11-30T10:00:00Z"}
        with self.pages({"page_count": 2, "workouts": [a]}, {"page_count": 2, "workouts": [b]}):
            self.assertEqual(ingest_hevy.fetch_workouts("key", since), [a, b])


if __name__ == "__main__":
    unittest.main()
