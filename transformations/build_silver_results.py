"""Build cleaned Silver tables from Bronze.

Silver outputs (per season):

- ``events.parquet``: one row per round, in calendar order
- ``race_results.parquet``: race and sprint results, with a ``session_type`` column
"""

import argparse
import re
from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BRONZE_ROOT = PROJECT_ROOT / "data" / "bronze"
SILVER_ROOT = PROJECT_ROOT / "data" / "silver"

SESSION_TYPES = ("race", "sprint")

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

RESULT_COLUMNS = [
    "season",
    "round",
    "race_name",
    "race_slug",
    "session_type",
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
    "result_group",
    "points",
    "laps",
    "dnf_flag",
]

# ClassifiedPosition codes used by FastF1 for non-classified results.
#   R = retired, N = not classified, D = disqualified, E = excluded,
#   W = withdrawn (did not start), F = failed to qualify
DNF_CODES = {"R", "N"}
DSQ_CODES = {"D", "E"}
DNS_CODES = {"W", "F"}


def slugify(value: str) -> str:
    value = value.lower().strip()
    value = re.sub(r"[^a-z0-9]+", "_", value)
    return value.strip("_")


def result_group(classified_position: str, status: str) -> str:
    """Group a result as finished, dnf, dsq or dns.

    A driver who is lapped ("Lapped", "+1 Lap") still finished the race, so
    we use the official classification first and only fall back to the status text.
    """
    code = str(classified_position or "").strip().upper()
    if code.isdigit():
        return "finished"
    if code in DNF_CODES:
        return "dnf"
    if code in DSQ_CODES:
        return "dsq"
    if code in DNS_CODES:
        return "dns"

    text = str(status or "").strip().lower()
    if text in {"finished", "lapped"} or text.startswith("+"):
        return "finished"
    if "disqualified" in text or "excluded" in text:
        return "dsq"
    if "did not start" in text or "withdrew" in text or "not qualify" in text:
        return "dns"
    return "dnf"


def read_bronze_events(season: int) -> pd.DataFrame:
    schedule_path = BRONZE_ROOT / f"season={season}" / "schedule.parquet"
    if not schedule_path.exists():
        raise FileNotFoundError(f"Missing {schedule_path}. Run ingest_season.py first.")
    return clean_events(pd.read_parquet(schedule_path), season)


def clean_events(schedule: pd.DataFrame, season: int) -> pd.DataFrame:
    events = pd.DataFrame(
        {
            "season": season,
            "round": pd.to_numeric(schedule["RoundNumber"], errors="coerce"),
            "race_name": schedule["EventName"].astype(str).str.strip(),
            "official_name": schedule.get("OfficialEventName", schedule["EventName"]).astype(str),
            "country": schedule.get("Country", pd.Series("", index=schedule.index)).astype(str),
            "location": schedule.get("Location", pd.Series("", index=schedule.index)).astype(str),
            "event_format": schedule.get("EventFormat", pd.Series("", index=schedule.index)).astype(str),
            "event_date": pd.to_datetime(schedule.get("EventDate"), errors="coerce"),
        }
    )
    events = events[events["round"].fillna(0) > 0].copy()
    events["round"] = events["round"].astype(int)
    events["race_slug"] = events["race_name"].map(slugify)
    events["is_sprint_weekend"] = events["event_format"].str.lower().str.contains("sprint")
    return events.sort_values("round").reset_index(drop=True)


def read_bronze_results(season: int, events: pd.DataFrame) -> pd.DataFrame:
    season_dir = BRONZE_ROOT / f"season={season}"
    frames = []
    for _, event in events.iterrows():
        event_dir = season_dir / f"round={int(event['round']):02d}"
        for session_type in SESSION_TYPES:
            path = event_dir / f"{session_type}_results.parquet"
            if not path.exists():
                continue
            frame = pd.read_parquet(path)
            if frame.empty:
                continue
            frame = frame.rename(columns=COLUMN_MAP)
            frame["season"] = season
            frame["round"] = int(event["round"])
            frame["race_name"] = event["race_name"]
            frame["race_slug"] = event["race_slug"]
            frame["session_type"] = session_type
            frames.append(frame)

    if not frames:
        raise FileNotFoundError(f"No bronze result files found in {season_dir}")
    return pd.concat(frames, ignore_index=True)


def clean_results(results: pd.DataFrame) -> pd.DataFrame:
    cleaned = results.reindex(columns=RESULT_COLUMNS).copy()

    for column in ["round", "grid_position", "finish_position", "points", "laps"]:
        cleaned[column] = pd.to_numeric(cleaned[column], errors="coerce")
    cleaned["points"] = cleaned["points"].fillna(0.0)

    text_columns = [
        "race_name",
        "race_slug",
        "session_type",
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
    cleaned["result_group"] = [
        result_group(code, status)
        for code, status in zip(cleaned["classified_position"], cleaned["status"])
    ]
    cleaned["dnf_flag"] = cleaned["result_group"].eq("dnf")

    cleaned = cleaned[~cleaned["race_name"].str.lower().str.contains("testing")]
    return cleaned.sort_values(
        ["season", "round", "session_type", "finish_position", "driver_code"]
    ).reset_index(drop=True)


def write_silver(frame: pd.DataFrame, season: int, name: str) -> Path:
    output_dir = SILVER_ROOT / f"season={season}"
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / f"{name}.parquet"
    frame.to_parquet(output_path, index=False)
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Build cleaned Silver tables.")
    parser.add_argument("--season", type=int, required=True)
    args = parser.parse_args()

    events = read_bronze_events(args.season)
    results = clean_results(read_bronze_results(args.season, events))

    print(f"Built Silver events: {write_silver(events, args.season, 'events')} ({len(events)} rows)")
    print(f"Built Silver results: {write_silver(results, args.season, 'race_results')} ({len(results)} rows)")


if __name__ == "__main__":
    main()
