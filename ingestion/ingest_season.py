"""Ingest one Formula 1 season's results from FastF1 into the Bronze layer.

Bronze layout::

    data/bronze/season=2025/schedule.parquet
    data/bronze/season=2025/round=01/qualifying_results.parquet
    data/bronze/season=2025/round=01/race_results.parquet
    data/bronze/season=2025/round=01/sprint_results.parquet   (sprint weekends only)

Lap-by-lap tracking data (sectors, tyres, pit stops, telemetry, car positions)
comes from OpenF1, see ``ingest_openf1.py``.

Bronze keeps the data as close to the source as possible. Cleaning happens in Silver.
"""

import argparse
import time
from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
CACHE_DIR = PROJECT_ROOT / "cache"
BRONZE_ROOT = PROJECT_ROOT / "data" / "bronze"

# FastF1 session identifiers for the sessions we keep results for.
RESULT_SESSIONS = {
    "qualifying": "Q",
    "sprint": "S",
    "race": "R",
}

RETRIES = 3
RETRY_WAIT_SECONDS = 5


def results_complete(results: pd.DataFrame | None, session_name: str = "race") -> bool:
    """Results are usable when every driver has a position (and points, for races).

    FastF1 returns an empty or half-filled table when a source is temporarily
    unavailable; saving that would freeze bad data into Bronze.
    """
    if results is None or results.empty:
        return False
    required = ["Abbreviation", "Position"]
    if session_name != "qualifying":
        required.append("Points")
    for column in required:
        if column not in results or results[column].isna().all():
            return False
    return True


def round_dir(season_dir: Path, round_number: int) -> Path:
    return season_dir / f"round={round_number:02d}"


def is_sprint_weekend(event: pd.Series) -> bool:
    return "sprint" in str(event.get("EventFormat", "")).lower()


def has_happened(event: pd.Series, now: pd.Timestamp | None = None) -> bool:
    """True when the race of the event is in the past."""
    now = now or pd.Timestamp.now(tz="UTC")
    race_date = event.get("Session5DateUtc")
    if race_date is None or pd.isna(race_date):
        race_date = event.get("EventDate")
    if race_date is None or pd.isna(race_date):
        return False
    race_date = pd.Timestamp(race_date)
    if race_date.tzinfo is None:
        race_date = race_date.tz_localize("UTC")
    return race_date < now


def sessions_for_event(event: pd.Series) -> list[str]:
    sessions = ["qualifying", "race"]
    if is_sprint_weekend(event):
        sessions.insert(1, "sprint")
    return sessions


def save_schedule(schedule: pd.DataFrame, season_dir: Path) -> Path:
    season_dir.mkdir(parents=True, exist_ok=True)
    output_path = season_dir / "schedule.parquet"
    schedule = pd.DataFrame(schedule).copy()
    # Make every column parquet friendly (FastF1 mixes types in some columns).
    for column in schedule.columns:
        if schedule[column].dtype == object:
            schedule[column] = schedule[column].astype(str)
    schedule.to_parquet(output_path, index=False)
    return output_path


def load_results(fastf1, season: int, round_number: int, session_name: str) -> pd.DataFrame | None:
    for attempt in range(1, RETRIES + 1):
        try:
            session = fastf1.get_session(season, round_number, RESULT_SESSIONS[session_name])
            session.load(laps=False, telemetry=False, weather=False, messages=False)
            results = pd.DataFrame(session.results)
            if results_complete(results, session_name):
                return results
        except Exception as exc:  # noqa: BLE001 - keep going with the next attempt
            print(f"  {session_name}: attempt {attempt} failed: {exc}")
        time.sleep(RETRY_WAIT_SECONDS * attempt)
    return None


def ingest_event(fastf1, season: int, event: pd.Series, season_dir: Path, force: bool) -> None:
    round_number = int(event["RoundNumber"])
    out_dir = round_dir(season_dir, round_number)
    out_dir.mkdir(parents=True, exist_ok=True)

    for session_name in sessions_for_event(event):
        output_path = out_dir / f"{session_name}_results.parquet"
        if output_path.exists() and not force:
            print(f"  {session_name}: already ingested")
            continue
        results = load_results(fastf1, season, round_number, session_name)
        if results is None:
            print(f"  {session_name}: no complete results available, will retry next run")
            continue
        results.to_parquet(output_path)
        print(f"  {session_name}: saved {output_path.relative_to(PROJECT_ROOT)}")


def ingest_season(season: int, force: bool = False, rounds: list[int] | None = None) -> None:
    import fastf1

    CACHE_DIR.mkdir(exist_ok=True)
    fastf1.Cache.enable_cache(str(CACHE_DIR))
    fastf1.set_log_level("ERROR")

    schedule = fastf1.get_event_schedule(season, include_testing=False)
    season_dir = BRONZE_ROOT / f"season={season}"
    save_schedule(schedule, season_dir)
    print(f"Found {len(schedule)} events for {season}")

    for _, event in schedule.iterrows():
        round_number = int(event["RoundNumber"])
        if rounds and round_number not in rounds:
            continue
        if not has_happened(event):
            print(f"Round {round_number}: {event['EventName']} has not happened yet")
            continue
        print(f"Round {round_number}: {event['EventName']}")
        ingest_event(fastf1, season, event, season_dir, force)

    print("Season results ingestion complete")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest a Formula 1 season's results to Bronze.")
    parser.add_argument("--season", type=int, required=True)
    parser.add_argument("--round", type=int, action="append", dest="rounds",
                        help="Only ingest this round (repeatable)")
    parser.add_argument("--force", action="store_true",
                        help="Download again even if the Bronze file exists")
    args = parser.parse_args()

    ingest_season(args.season, force=args.force, rounds=args.rounds)


if __name__ == "__main__":
    main()
