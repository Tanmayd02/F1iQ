import argparse
import os
import re
from pathlib import Path

import fastf1


PROJECT_ROOT = Path(__file__).resolve().parents[1]
CACHE_DIR = PROJECT_ROOT / "cache"
BRONZE_ROOT = PROJECT_ROOT / "data" / "bronze"


def safe_file_name(value: str) -> str:
    value = value.strip().replace(" ", "_")
    value = re.sub(r"[^\w.-]+", "_", value)
    return value.strip("_")


def ingest_season(season: int) -> None:
    CACHE_DIR.mkdir(exist_ok=True)
    fastf1.Cache.enable_cache(str(CACHE_DIR))

    schedule = fastf1.get_event_schedule(season)
    print(f"Found {len(schedule)} events for {season}")

    season_dir = BRONZE_ROOT / f"season={season}"
    season_dir.mkdir(parents=True, exist_ok=True)

    for _, event in schedule.iterrows():
        race_name = str(event["EventName"])
        event_format = str(event.get("EventFormat", "")).lower()

        if "testing" in race_name.lower() or "testing" in event_format:
            print(f"\nSkipping non-race event: {race_name}")
            continue

        try:
            print(f"\nLoading: {race_name}")
            session = fastf1.get_session(season, race_name, "R")
            session.load()

            output_path = season_dir / f"{safe_file_name(race_name)}_results.parquet"
            session.results.to_parquet(output_path)

            print(f"Saved: {output_path.name}")
        except Exception as exc:
            print(f"Failed: {race_name}")
            print(exc)

    print("\nSeason ingestion complete")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest a Formula 1 season to Bronze.")
    parser.add_argument("--season", type=int, required=True)
    args = parser.parse_args()

    ingest_season(args.season)


if __name__ == "__main__":
    main()
    
