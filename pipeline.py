"""Run the whole F1IQ pipeline (Bronze -> Silver -> Gold) for one or more seasons.

Example::

    python pipeline.py --season 2025 --season 2026
    python pipeline.py --season 2026 --skip-ingest   # rebuild Silver/Gold only
"""

import argparse

from ingestion.ingest_season import ingest_season
from transformations import build_gold_results as gold
from transformations import build_silver_results as silver


def build_season(season: int) -> None:
    events = silver.read_bronze_events(season)
    results = silver.clean_results(silver.read_bronze_results(season, events))
    silver.write_silver(events, season, "events")
    silver.write_silver(results, season, "race_results")

    output_dir = gold.GOLD_ROOT / f"season={season}"
    output_dir.mkdir(parents=True, exist_ok=True)
    for name, frame in gold.build_all(events, results).items():
        gold.write_table(frame, output_dir, name)
    print(f"Season {season}: Silver and Gold rebuilt")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the F1IQ pipeline.")
    parser.add_argument("--season", type=int, action="append", required=True)
    parser.add_argument("--skip-ingest", action="store_true")
    parser.add_argument("--force", action="store_true", help="Re-download Bronze data")
    args = parser.parse_args()

    for season in args.season:
        if not args.skip_ingest:
            ingest_season(season, force=args.force)
        build_season(season)


if __name__ == "__main__":
    main()
