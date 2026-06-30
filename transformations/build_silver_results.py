import argparse
import re
from pathlib import Path

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[1]
BRONZE_ROOT = PROJECT_ROOT / "data" / "bronze"
SILVER_ROOT = PROJECT_ROOT / "data" / "silver"


COLUMN_MAP = {
    "DriverNumber": "driver_number",
    "BroadcastName": "broadcast_name",
    "Abbreviation": "driver_code",
    "DriverId": "driver_id",
    "TeamName": "team_name",
    "TeamColor": "team_color",
    "TeamId": "team_id",
    "FirstName": "first_name",
    "LastName": "last_name",
    "FullName": "full_name",
    "HeadshotUrl": "headshot_url",
    "CountryCode": "country_code",
    "Position": "finish_position",
    "ClassifiedPosition": "classified_position",
    "GridPosition": "grid_position",
    "Time": "race_time",
    "Status": "status",
    "Points": "points",
    "Laps": "laps",
}


def slugify(value: str) -> str:
    value = value.lower().strip()
    value = re.sub(r"[^a-z0-9]+", "_", value)
    return value.strip("_")


def race_name_from_file(path: Path) -> str:
    name = path.stem
    if name.endswith("_results"):
        name = name[: -len("_results")]
    return name.replace("_", " ")


def read_bronze_results(season: int) -> pd.DataFrame:
    season_dir = BRONZE_ROOT / f"season={season}"
    files = sorted(season_dir.glob("*_results.parquet"))

    if not files:
        raise FileNotFoundError(f"No bronze result files found in {season_dir}")

    frames = []
    for file_path in files:
        frame = pd.read_parquet(file_path)
        if frame.empty:
            continue

        frame = frame.rename(columns=COLUMN_MAP)
        frame["season"] = season
        frame["race_name"] = race_name_from_file(file_path)
        frame["race_slug"] = frame["race_name"].map(slugify)
        frames.append(frame)

    if not frames:
        raise ValueError(f"Bronze files exist for {season}, but all result tables were empty")

    return pd.concat(frames, ignore_index=True)


def clean_results(results: pd.DataFrame) -> pd.DataFrame:
    keep_columns = [
        "season",
        "race_name",
        "race_slug",
        "driver_number",
        "driver_code",
        "driver_id",
        "first_name",
        "last_name",
        "full_name",
        "country_code",
        "team_id",
        "team_name",
        "team_color",
        "grid_position",
        "finish_position",
        "classified_position",
        "status",
        "points",
        "laps",
    ]

    cleaned = results.reindex(columns=keep_columns).copy()

    numeric_columns = ["grid_position", "finish_position", "points", "laps"]
    for column in numeric_columns:
        cleaned[column] = pd.to_numeric(cleaned[column], errors="coerce")

    text_columns = [
        "race_name",
        "race_slug",
        "driver_code",
        "driver_id",
        "first_name",
        "last_name",
        "full_name",
        "country_code",
        "team_id",
        "team_name",
        "team_color",
        "classified_position",
        "status",
    ]
    for column in text_columns:
        cleaned[column] = cleaned[column].fillna("").astype(str).str.strip()

    cleaned["driver_number"] = cleaned["driver_number"].astype(str).str.strip()
    cleaned["dnf_flag"] = cleaned["status"].str.lower().ne("finished") & ~cleaned[
        "status"
    ].str.startswith("+", na=False)

    cleaned = cleaned[~cleaned["race_name"].str.lower().str.contains("testing")]

    return cleaned.sort_values(["season", "race_name", "finish_position", "driver_code"])


def write_silver(results: pd.DataFrame, season: int) -> Path:
    output_dir = SILVER_ROOT / f"season={season}"
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / "race_results.parquet"
    results.to_parquet(output_path, index=False)
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Build cleaned Silver race results.")
    parser.add_argument("--season", type=int, required=True)
    args = parser.parse_args()

    bronze_results = read_bronze_results(args.season)
    silver_results = clean_results(bronze_results)
    output_path = write_silver(silver_results, args.season)

    print(f"Built Silver race results: {output_path}")
    print(f"Rows: {len(silver_results)}")


if __name__ == "__main__":
    main()
