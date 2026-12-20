"""Build Gold analytics tables from Silver.

Standings include both Grand Prix and Sprint points, and every table that lists
races is ordered by round number (calendar order), not by name.
"""

import argparse
from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
SILVER_ROOT = PROJECT_ROOT / "data" / "silver"
GOLD_ROOT = PROJECT_ROOT / "data" / "gold"

FACT_COLUMNS = [
    "season",
    "round",
    "race_name",
    "race_slug",
    "driver_id",
    "driver_code",
    "full_name",
    "team_id",
    "team_name",
    "grid_position",
    "finish_position",
    "classified_position",
    "status",
    "result_group",
    "points",
    "laps",
    "dnf_flag",
]


def read_silver(season: int, name: str) -> pd.DataFrame:
    input_path = SILVER_ROOT / f"season={season}" / f"{name}.parquet"
    if not input_path.exists():
        raise FileNotFoundError(f"Missing {input_path}. Run build_silver_results.py first.")
    return pd.read_parquet(input_path)


def session_results(results: pd.DataFrame, session_type: str) -> pd.DataFrame:
    frame = results[results["session_type"].eq(session_type)]
    return frame.sort_values(["round", "finish_position"]).reset_index(drop=True)


def build_fact_race_results(results: pd.DataFrame) -> pd.DataFrame:
    return session_results(results, "race").reindex(columns=FACT_COLUMNS)


def build_fact_sprint_results(results: pd.DataFrame) -> pd.DataFrame:
    return session_results(results, "sprint").reindex(columns=FACT_COLUMNS)


def build_dim_events(events: pd.DataFrame, results: pd.DataFrame) -> pd.DataFrame:
    dim = events.copy()
    completed = set(results.loc[results["session_type"].eq("race"), "round"].unique())
    dim["has_results"] = dim["round"].isin(completed)
    return dim.sort_values("round").reset_index(drop=True)


def build_dim_drivers(results: pd.DataFrame) -> pd.DataFrame:
    """One row per driver. The team is the one they drove for most recently."""
    latest = results.sort_values(["round", "session_type"]).groupby("driver_id").tail(1)
    columns = [
        "driver_id",
        "driver_number",
        "driver_code",
        "first_name",
        "last_name",
        "full_name",
        "country_code",
        "team_id",
        "team_name",
        "team_color",
    ]
    return latest[columns].sort_values("driver_code").reset_index(drop=True)


def build_dim_teams(results: pd.DataFrame) -> pd.DataFrame:
    latest = results.sort_values("round").groupby("team_id").tail(1)
    return latest[["team_id", "team_name", "team_color"]].sort_values("team_name").reset_index(drop=True)


def _points_by(results: pd.DataFrame, key: list[str]) -> pd.DataFrame:
    points = (
        results.pivot_table(index=key, columns="session_type", values="points", aggfunc="sum", fill_value=0.0)
        .reindex(columns=["race", "sprint"], fill_value=0.0)
        .rename(columns={"race": "race_points", "sprint": "sprint_points"})
        .reset_index()
    )
    points.columns.name = None
    points["total_points"] = points["race_points"] + points["sprint_points"]
    return points


def _race_stats(races: pd.DataFrame, key: list[str]) -> pd.DataFrame:
    return races.groupby(key, as_index=False).agg(
        races_entered=("round", "nunique"),
        wins=("finish_position", lambda values: int((values == 1).sum())),
        podiums=("finish_position", lambda values: int((values <= 3).sum())),
        dnfs=("dnf_flag", "sum"),
    )


def _rank(standings: pd.DataFrame) -> pd.DataFrame:
    standings = standings.sort_values(
        ["total_points", "wins", "podiums"], ascending=[False, False, False]
    ).reset_index(drop=True)
    standings["standing_position"] = standings.index + 1
    return standings


def build_driver_standings(results: pd.DataFrame) -> pd.DataFrame:
    races = results[results["session_type"].eq("race")]
    key = ["season", "driver_id"]

    points = _points_by(results, key)
    stats = _race_stats(races, key)
    stats = stats.merge(
        races.groupby(key, as_index=False).agg(
            avg_finish_position=("finish_position", "mean"),
            avg_grid_position=("grid_position", lambda v: v[v > 0].mean()),
        ),
        on=key,
    )
    names = build_dim_drivers(results)[["driver_id", "driver_code", "full_name", "team_id", "team_name"]]

    standings = points.merge(stats, on=key, how="left").merge(names, on="driver_id", how="left")
    standings[["races_entered", "wins", "podiums", "dnfs"]] = (
        standings[["races_entered", "wins", "podiums", "dnfs"]].fillna(0).astype(int)
    )
    return _rank(standings)


def build_team_standings(results: pd.DataFrame) -> pd.DataFrame:
    races = results[results["session_type"].eq("race")]
    key = ["season", "team_id"]
    points = _points_by(results, key)
    stats = _race_stats(races, key)
    names = build_dim_teams(results)[["team_id", "team_name", "team_color"]]
    standings = points.merge(stats, on=key, how="left").merge(names, on="team_id", how="left")
    standings[["races_entered", "wins", "podiums", "dnfs"]] = (
        standings[["races_entered", "wins", "podiums", "dnfs"]].fillna(0).astype(int)
    )
    return _rank(standings)


def build_standings_progression(results: pd.DataFrame, entity: str = "driver") -> pd.DataFrame:
    """Cumulative points and championship position after every round."""
    key = "driver_id" if entity == "driver" else "team_id"
    per_round = (
        results.groupby(["season", "round", key], as_index=False)["points"].sum()
        .rename(columns={"points": "round_points"})
    )
    rounds = sorted(per_round["round"].unique())
    entities = per_round[key].unique()
    grid = pd.MultiIndex.from_product([rounds, entities], names=["round", key]).to_frame(index=False)
    grid["season"] = per_round["season"].iloc[0]
    progression = grid.merge(per_round, on=["season", "round", key], how="left")
    progression["round_points"] = progression["round_points"].fillna(0.0)
    progression = progression.sort_values([key, "round"])
    progression["cumulative_points"] = progression.groupby(key)["round_points"].cumsum()
    progression["position"] = (
        progression.groupby("round")["cumulative_points"].rank(method="min", ascending=False).astype(int)
    )
    return progression.sort_values(["round", "position"]).reset_index(drop=True)


def build_all(events: pd.DataFrame, results: pd.DataFrame) -> dict[str, pd.DataFrame]:
    return {
        "dim_events": build_dim_events(events, results),
        "fact_race_results": build_fact_race_results(results),
        "fact_sprint_results": build_fact_sprint_results(results),
        "dim_drivers": build_dim_drivers(results),
        "dim_teams": build_dim_teams(results),
        "driver_standings": build_driver_standings(results),
        "team_standings": build_team_standings(results),
        "driver_standings_progression": build_standings_progression(results, "driver"),
        "team_standings_progression": build_standings_progression(results, "team"),
    }


def write_table(frame: pd.DataFrame, output_dir: Path, name: str) -> Path:
    output_path = output_dir / f"{name}.parquet"
    frame.to_parquet(output_path, index=False)
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Build Gold analytics tables.")
    parser.add_argument("--season", type=int, required=True)
    args = parser.parse_args()

    events = read_silver(args.season, "events")
    results = read_silver(args.season, "race_results")
    output_dir = GOLD_ROOT / f"season={args.season}"
    output_dir.mkdir(parents=True, exist_ok=True)

    for name, frame in build_all(events, results).items():
        output_path = write_table(frame, output_dir, name)
        print(f"Built {name}: {output_path} ({len(frame)} rows)")


if __name__ == "__main__":
    main()
