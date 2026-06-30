import argparse
from pathlib import Path

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[1]
SILVER_ROOT = PROJECT_ROOT / "data" / "silver"
GOLD_ROOT = PROJECT_ROOT / "data" / "gold"


def read_silver_results(season: int) -> pd.DataFrame:
    input_path = SILVER_ROOT / f"season={season}" / "race_results.parquet"
    if not input_path.exists():
        raise FileNotFoundError(
            f"Missing {input_path}. Run build_silver_results.py first."
        )
    return pd.read_parquet(input_path)


def build_fact_race_results(results: pd.DataFrame) -> pd.DataFrame:
    columns = [
        "season",
        "race_name",
        "race_slug",
        "driver_id",
        "team_id",
        "grid_position",
        "finish_position",
        "classified_position",
        "status",
        "points",
        "laps",
        "dnf_flag",
    ]
    return results[columns].copy()


def build_dim_drivers(results: pd.DataFrame) -> pd.DataFrame:
    columns = [
        "driver_id",
        "driver_number",
        "driver_code",
        "first_name",
        "last_name",
        "full_name",
        "country_code",
    ]
    drivers = results[columns].drop_duplicates()
    drivers["name_length"] = drivers["full_name"].str.len()
    drivers = drivers.sort_values(["driver_code", "name_length"], ascending=[True, False])
    return drivers.drop_duplicates("driver_id").drop(columns="name_length").reset_index(drop=True)


def build_dim_teams(results: pd.DataFrame) -> pd.DataFrame:
    columns = ["team_id", "team_name", "team_color"]
    return (
        results[columns]
        .drop_duplicates("team_id")
        .sort_values("team_name")
        .reset_index(drop=True)
    )


def build_driver_standings(results: pd.DataFrame) -> pd.DataFrame:
    standings = (
        results.groupby(["season", "driver_id", "driver_code"], as_index=False)
        .agg(
            full_name=("full_name", lambda values: values.loc[values.str.len().idxmax()]),
            total_points=("points", "sum"),
            races_entered=("race_slug", "nunique"),
            wins=("finish_position", lambda values: (values == 1).sum()),
            podiums=("finish_position", lambda values: (values <= 3).sum()),
            dnfs=("dnf_flag", "sum"),
            avg_finish_position=("finish_position", "mean"),
        )
        .sort_values(["total_points", "wins", "podiums"], ascending=[False, False, False])
        .reset_index(drop=True)
    )
    standings["standing_position"] = standings.index + 1
    return standings


def build_team_standings(results: pd.DataFrame) -> pd.DataFrame:
    standings = (
        results.groupby(["season", "team_id", "team_name"], as_index=False)
        .agg(
            total_points=("points", "sum"),
            races_entered=("race_slug", "nunique"),
            wins=("finish_position", lambda values: (values == 1).sum()),
            podiums=("finish_position", lambda values: (values <= 3).sum()),
            dnfs=("dnf_flag", "sum"),
        )
        .sort_values(["total_points", "wins", "podiums"], ascending=[False, False, False])
        .reset_index(drop=True)
    )
    standings["standing_position"] = standings.index + 1
    return standings


def write_table(frame: pd.DataFrame, output_dir: Path, name: str) -> Path:
    output_path = output_dir / f"{name}.parquet"
    frame.to_parquet(output_path, index=False)
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Build Gold analytics tables.")
    parser.add_argument("--season", type=int, required=True)
    args = parser.parse_args()

    results = read_silver_results(args.season)
    output_dir = GOLD_ROOT / f"season={args.season}"
    output_dir.mkdir(parents=True, exist_ok=True)

    tables = {
        "fact_race_results": build_fact_race_results(results),
        "dim_drivers": build_dim_drivers(results),
        "dim_teams": build_dim_teams(results),
        "driver_standings": build_driver_standings(results),
        "team_standings": build_team_standings(results),
    }

    for name, frame in tables.items():
        output_path = write_table(frame, output_dir, name)
        print(f"Built {name}: {output_path} ({len(frame)} rows)")


if __name__ == "__main__":
    main()
