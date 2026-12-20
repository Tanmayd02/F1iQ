from pathlib import Path

import pandas as pd
from fastapi import FastAPI, HTTPException

PROJECT_ROOT = Path(__file__).resolve().parents[1]
GOLD_ROOT = PROJECT_ROOT / "data" / "gold"

app = FastAPI(title="F1IQ API", version="0.2.0")


def available_seasons() -> list[int]:
    seasons = []
    for path in GOLD_ROOT.glob("season=*"):
        try:
            seasons.append(int(path.name.split("=", 1)[1]))
        except ValueError:
            continue
    return sorted(seasons)


def read_gold_table(season: int, table_name: str) -> pd.DataFrame:
    table_path = GOLD_ROOT / f"season={season}" / f"{table_name}.parquet"
    if not table_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Gold table not found: season={season}/{table_name}. Build Gold first.",
        )
    return pd.read_parquet(table_path)


def records(frame: pd.DataFrame) -> list[dict]:
    # NaN is not valid JSON, so send null instead.
    return frame.astype(object).where(frame.notna(), None).to_dict(orient="records")


@app.get("/")
def health_check() -> dict[str, str]:
    return {"status": "ok", "project": "F1IQ"}


@app.get("/seasons")
def seasons() -> list[int]:
    return available_seasons()


@app.get("/seasons/{season}/races")
def races(season: int) -> list[dict]:
    return records(read_gold_table(season, "dim_events").sort_values("round"))


@app.get("/seasons/{season}/driver-standings")
def driver_standings(season: int) -> list[dict]:
    return records(read_gold_table(season, "driver_standings"))


@app.get("/seasons/{season}/team-standings")
def team_standings(season: int) -> list[dict]:
    return records(read_gold_table(season, "team_standings"))


def _session_results(season: int, race_slug: str, table: str) -> list[dict]:
    results = read_gold_table(season, table)
    frame = results[results["race_slug"].eq(race_slug)]
    if frame.empty:
        raise HTTPException(
            status_code=404,
            detail=f"No results found for season={season}, race_slug={race_slug}",
        )
    return records(frame.sort_values("finish_position"))


@app.get("/seasons/{season}/races/{race_slug}/results")
def race_results(season: int, race_slug: str) -> list[dict]:
    return _session_results(season, race_slug, "fact_race_results")


@app.get("/seasons/{season}/races/{race_slug}/sprint-results")
def sprint_results(season: int, race_slug: str) -> list[dict]:
    return _session_results(season, race_slug, "fact_sprint_results")


def _tracking(season: int, race_slug: str, table: str, session_type: str | None) -> list[dict]:
    frame = read_gold_table(season, table)
    frame = frame[frame["race_slug"].eq(race_slug)]
    if session_type:
        frame = frame[frame["session_type"].eq(session_type)]
    if frame.empty:
        raise HTTPException(status_code=404, detail=f"No {table} for season={season}, race_slug={race_slug}")
    return records(frame)


@app.get("/seasons/{season}/races/{race_slug}/laps")
def laps(season: int, race_slug: str, session_type: str = "race", driver_code: str | None = None) -> list[dict]:
    rows = _tracking(season, race_slug, "fact_laps", session_type)
    return [row for row in rows if driver_code is None or row["driver_code"] == driver_code]


@app.get("/seasons/{season}/races/{race_slug}/stints")
def stints(season: int, race_slug: str, session_type: str = "race") -> list[dict]:
    return _tracking(season, race_slug, "fact_stints", session_type)


@app.get("/seasons/{season}/races/{race_slug}/pit-stops")
def pit_stops(season: int, race_slug: str, session_type: str = "race") -> list[dict]:
    return _tracking(season, race_slug, "fact_pit_stops", session_type)


@app.get("/seasons/{season}/races/{race_slug}/session-summary")
def session_summary(season: int, race_slug: str, session_type: str = "race") -> list[dict]:
    """Best lap and sectors, ideal lap, speed traps, race pace and consistency per driver."""
    return _tracking(season, race_slug, "fact_session_summary", session_type)
