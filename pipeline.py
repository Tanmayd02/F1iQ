"""Run the whole F1IQ pipeline (Bronze -> Silver -> Gold) for one or more seasons.

Results come from FastF1; laps, tyres, pit stops, gaps and telemetry from OpenF1.

Example::

    python pipeline.py --season 2025 --season 2026
    python pipeline.py --season 2026 --skip-ingest   # rebuild Silver/Gold only
    python pipeline.py --season 2025 --season 2026 --export-site
"""

import argparse
from concurrent.futures import ProcessPoolExecutor

from ingestion import ingest_openf1
from ingestion.ingest_season import ingest_season
from transformations import build_gold_results as gold
from transformations import build_silver_results as silver
from transformations import build_tracking as tracking


def ingest(season: int, force: bool, skip_tracking: bool) -> None:
    ingest_season(season, force=force)
    if not skip_tracking:
        ingest_openf1.ingest_season(season, force=force)


def build_season(season: int) -> bool:
    events = silver.read_bronze_events(season)
    try:
        bronze_results = silver.read_bronze_results(season, events)
    except FileNotFoundError:
        print(f"Season {season}: no results yet, skipping")
        return False
    results = silver.clean_results(bronze_results)
    silver.write_silver(events, season, "events")
    silver.write_silver(results, season, "race_results")

    output_dir = gold.GOLD_ROOT / f"season={season}"
    output_dir.mkdir(parents=True, exist_ok=True)
    for name, frame in gold.build_all(events, results).items():
        gold.write_table(frame, output_dir, name)
    tracking.build_season(season)
    print(f"Season {season}: Silver and Gold rebuilt")
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the F1IQ pipeline.")
    parser.add_argument("--season", type=int, action="append", required=True)
    parser.add_argument("--skip-ingest", action="store_true")
    parser.add_argument("--skip-tracking", action="store_true",
                        help="Only download results, not OpenF1 lap and telemetry data")
    parser.add_argument("--force", action="store_true", help="Re-download Bronze data")
    parser.add_argument("--export-site", action="store_true", help="Also export JSON for the static site")
    args = parser.parse_args()
    seasons = sorted(set(args.season))

    if not args.skip_ingest:
        # Seasons download in parallel: most of the time is spent waiting on the APIs.
        with ProcessPoolExecutor(max_workers=len(seasons)) as pool:
            futures = {s: pool.submit(ingest, s, args.force, args.skip_tracking) for s in seasons}
            for season, future in futures.items():
                try:
                    future.result()
                except Exception as exc:  # noqa: BLE001 - one season failing should not block the others
                    print(f"Season {season}: ingestion failed: {exc}")

    built = []
    for season in seasons:
        try:
            if build_season(season):
                built.append(season)
        except FileNotFoundError as exc:
            print(f"Season {season}: skipped ({exc})")

    if args.export_site:
        from site_builder.export_site_data import export

        export(built)


if __name__ == "__main__":
    main()
