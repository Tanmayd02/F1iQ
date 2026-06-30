from pathlib import Path

import pandas as pd
from fastapi import FastAPI, HTTPException


PROJECT_ROOT = Path(__file__).resolve().parents[1]
GOLD_ROOT = PROJECT_ROOT / "data" / "gold"

app = FastAPI(title="F1IQ API", version="0.1.0")


def read_gold_table(season: int, table_name: str) -> pd.DataFrame:
    table_path = GOLD_ROOT / f"season={season}" / f"{table_name}.parquet"
    if not table_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Gold table not found: {table_path}. Build Gold first.",
        )
    return pd.read_parquet(table_path)


@app.get("/")
def health_check() -> dict[str, str]:
    return {"status": "ok", "project": "F1IQ"}


@app.get("/seasons/{season}/driver-standings")
def driver_standings(season: int) -> list[dict]:
    standings = read_gold_table(season, "driver_standings")
    return standings.to_dict(orient="records")


@app.get("/seasons/{season}/team-standings")
def team_standings(season: int) -> list[dict]:
    standings = read_gold_table(season, "team_standings")
    return standings.to_dict(orient="records")


@app.get("/seasons/{season}/races/{race_slug}/results")
def race_results(season: int, race_slug: str) -> list[dict]:
    results = read_gold_table(season, "fact_race_results")
    race_results_frame = results[results["race_slug"].eq(race_slug)]

    if race_results_frame.empty:
        raise HTTPException(
            status_code=404,
            detail=f"No race results found for season={season}, race_slug={race_slug}",
        )

    return race_results_frame.sort_values("finish_position").to_dict(orient="records")
