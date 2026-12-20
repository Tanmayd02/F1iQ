"""Download Formula 1 results history (1950 to now) from the Jolpica (Ergast) API.

Only results and standings exist this far back; lap and telemetry data are only
available for recent seasons. Files are kept per season in data/history (small,
gzipped and committed), so later runs only refresh the latest two seasons.
Jolpica allows about 4 requests a second and 500 an hour, so we throttle and
stop cleanly when the hourly budget runs out.
"""
from __future__ import annotations

import argparse
import gzip
import json
import time
from datetime import date
from pathlib import Path

import requests

BASE = "https://api.jolpi.ca/ergast/f1"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "history"  # committed: small gzipped JSON, one file per season
PAGE = 100
MIN_INTERVAL = 1.0
HOURLY_BUDGET = 450

_last = 0.0
_calls = 0


class BudgetExhausted(RuntimeError):
    pass


def get(path: str, params: dict | None = None) -> dict:
    global _last, _calls
    if _calls >= HOURLY_BUDGET:
        raise BudgetExhausted("hourly request budget used up")
    for attempt in range(5):
        wait = MIN_INTERVAL - (time.monotonic() - _last)
        if wait > 0:
            time.sleep(wait)
        _last = time.monotonic()
        _calls += 1
        response = requests.get(f"{BASE}/{path}", params=params, timeout=60)
        if response.status_code == 429 or response.status_code >= 500:
            time.sleep(10 * (attempt + 1))
            continue
        response.raise_for_status()
        return response.json()["MRData"]
    raise RuntimeError(f"giving up on {path}")


def paged(path: str, table: str, key: str) -> list[dict]:
    """Fetch every page of a race table and merge rows of the same race."""
    races: dict[str, dict] = {}
    offset = 0
    while True:
        data = get(path, {"limit": PAGE, "offset": offset})
        for race in data[table][key]:
            rnd = race["round"]
            rows_key = next(k for k in race if k.endswith("Results"))
            if rnd in races:
                races[rnd][rows_key].extend(race[rows_key])
            else:
                races[rnd] = race
        offset += PAGE
        if offset >= int(data["total"]):
            break
    return sorted(races.values(), key=lambda r: int(r["round"]))


def standings(path: str) -> list[dict]:
    data = get(path, {"limit": PAGE})
    lists = data["StandingsTable"]["StandingsLists"]
    return lists[0][next(k for k in lists[0] if k.endswith("Standings"))] if lists else []


def ingest_season(season: int, force: bool = False) -> bool:
    target = OUT / f"{season}.json.gz"
    current = season >= date.today().year - 1
    if target.exists() and not force and not current:
        return False
    payload = {
        "season": season,
        "results": paged(f"{season}/results.json", "RaceTable", "Races"),
        "sprints": paged(f"{season}/sprint.json", "RaceTable", "Races") if season >= 2021 else [],
        "driver_standings": standings(f"{season}/driverStandings.json"),
        "constructor_standings": standings(f"{season}/constructorStandings.json") if season >= 1958 else [],
    }
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(gzip.compress(json.dumps(payload, separators=(",", ":")).encode(), mtime=0))
    return True


def run(start: int = 1950, end: int | None = None, force: bool = False) -> None:
    end = end or date.today().year
    for season in range(start, end + 1):
        try:
            fetched = ingest_season(season, force)
        except BudgetExhausted:
            print(f"Stopped at {season}: hourly request budget used. Run again later to continue.")
            return
        if fetched:
            print(f"History {season}: downloaded ({_calls} requests so far)", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", type=int, default=1950)
    parser.add_argument("--end", type=int, default=date.today().year)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    run(args.start, args.end, args.force)


if __name__ == "__main__":
    main()
