"""Ingest lap-by-lap tracking data from OpenF1 into the Bronze layer.

FastF1's own timing source (livetiming.formula1.com) now needs an F1 TV login, so
the detailed data comes from OpenF1 (https://openf1.org), which serves the same
F1 timing feeds for free. Circuit corners and the track outline come from the
MultiViewer API that FastF1 also uses.

Bronze layout (one folder per round)::

    data/bronze/season=2025/round=01/openf1/
        meta.json                       OpenF1 meeting and session keys
        circuit.json                    corners, track outline, rotation, pit lane time loss
        <session>_drivers.parquet       session = qualifying, sprint or race
        <session>_laps.parquet          lap and sector times, speed traps, pit out laps
        <session>_stints.parquet        tyre compound and age for each stint
        <session>_pit.parquet           pit lane and stationary times
        <session>_weather.parquet       air and track temperature, humidity, rain, wind
        <session>_race_control.parquet  flags, safety cars, penalties
        <session>_position.parquet      position changes            (race and sprint)
        <session>_intervals.parquet     gap to leader and car ahead (race and sprint)
        race_positions.parquet          every car's X/Y at 1 Hz, for the race replay
        qualifying_telemetry.parquet    each driver's fastest qualifying lap: speed,
                                        throttle, brake, gear, RPM, DRS and X/Y by distance
"""

import argparse
import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import requests

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BRONZE_ROOT = PROJECT_ROOT / "data" / "bronze"

OPENF1_URL = "https://api.openf1.org/v1"
MULTIVIEWER_URL = "https://api.multiviewer.app/api/v1"
USER_AGENT = "F1IQ data pipeline"

SESSION_NAMES = {"Qualifying": "qualifying", "Sprint": "sprint", "Race": "race"}
COMMON_ENDPOINTS = ["drivers", "laps", "stints", "pit", "weather", "race_control"]
RACE_ENDPOINTS = ["position", "intervals"]
REPLAY_STEP_SECONDS = 1.0
MIN_SECONDS_BETWEEN_REQUESTS = 0.4
PARALLEL_DOWNLOADS = 4

_last_request = 0.0
_rate_lock = threading.Lock()


def get_json(url: str, params: dict | None = None, retries: int = 6) -> list | dict:
    """GET with a polite rate limit and retries for 429 and 5xx responses."""
    global _last_request
    for attempt in range(retries):
        with _rate_lock:
            wait = MIN_SECONDS_BETWEEN_REQUESTS - (time.monotonic() - _last_request)
            if wait > 0:
                time.sleep(wait)
            _last_request = time.monotonic()
        try:
            response = requests.get(url, params=params, timeout=120, headers={"User-Agent": USER_AGENT})
        except requests.RequestException as exc:
            print(f"    request error ({exc}); retrying")
            time.sleep(2 ** attempt)
            continue
        if response.status_code in (404, 422):
            # 404: nothing found. 422: the request was refused (e.g. too much data).
            if response.status_code == 422:
                print(f"    OpenF1 refused {url} {params}: {response.text[:200]}")
            return []
        if response.status_code == 429 or response.status_code >= 500:
            time.sleep(float(response.headers.get("Retry-After", 2 ** attempt * 2)))
            continue
        response.raise_for_status()
        return response.json()
    raise RuntimeError(f"Giving up on {url} {params}")


def openf1(endpoint: str, **params) -> pd.DataFrame:
    # OpenF1 uses operators in parameter names, e.g. "date>=": pass them through as-is.
    data = get_json(f"{OPENF1_URL}/{endpoint}", params=params)
    frame = pd.DataFrame(data if isinstance(data, list) else [])
    # Mini-sector segment lists are bulky and not used downstream.
    return frame.drop(columns=[c for c in frame.columns if c.startswith("segments_")])


def write_parquet(frame: pd.DataFrame, path: Path) -> None:
    """Write a raw OpenF1 table; columns that mix numbers and text become text.

    For example ``interval`` is a number of seconds, or "+1 LAP" for lapped cars.
    """
    frame = frame.copy()
    for column in frame.columns:
        if frame[column].dtype == object:
            values = frame[column].dropna()
            kinds = {type(v) for v in values}
            if len(kinds) > 1 or kinds & {list, dict}:
                frame[column] = frame[column].map(lambda v: None if v is None else str(v))
    frame.to_parquet(path, index=False)


def parse_dates(frame: pd.DataFrame, column: str = "date") -> pd.Series:
    return pd.to_datetime(frame[column], utc=True, format="ISO8601")


def match_meetings(schedule: pd.DataFrame, meetings: pd.DataFrame) -> dict[int, int]:
    """Map FastF1 round numbers to OpenF1 meeting keys (by name, then by date)."""
    if meetings.empty:
        return {}
    meetings = meetings.copy()
    if "is_cancelled" in meetings:
        meetings = meetings[~meetings["is_cancelled"].fillna(False).astype(bool)]
    meetings = meetings[~meetings["meeting_name"].str.contains("Testing", case=False, na=False)]
    meetings["start"] = parse_dates(meetings, "date_start")

    mapping = {}
    for _, event in schedule.iterrows():
        round_number = int(event["RoundNumber"])
        if round_number <= 0:
            continue
        event_date = pd.Timestamp(event["EventDate"])
        event_date = event_date.tz_localize("UTC") if event_date.tzinfo is None else event_date
        days_apart = (meetings["start"] - event_date).abs().dt.days
        same_name = meetings["meeting_name"].str.lower().eq(str(event["EventName"]).lower())
        candidates = meetings[same_name & (days_apart <= 6)]
        if candidates.empty:
            candidates = meetings[days_apart <= 4]
        if not candidates.empty:
            mapping[round_number] = int(candidates.iloc[0]["meeting_key"])
    return mapping


def resample_locations(locations: pd.DataFrame, t0: pd.Timestamp, step: float = REPLAY_STEP_SECONDS) -> pd.DataFrame:
    """Put every car's X/Y on one shared time grid: seconds since session start."""
    if locations.empty:
        return pd.DataFrame(columns=["driver_number", "t", "x", "y"])
    locations = locations.copy()
    locations["t"] = (parse_dates(locations) - t0).dt.total_seconds()
    locations = locations.dropna(subset=["x", "y"]).sort_values("t")
    grid = np.arange(np.floor(locations["t"].min()), np.ceil(locations["t"].max()) + step, step)
    frames = []
    for number, car in locations.groupby("driver_number"):
        t = car["t"].to_numpy()
        inside = grid[(grid >= t.min()) & (grid <= t.max())]
        frames.append(
            pd.DataFrame(
                {
                    "driver_number": int(number),
                    "t": inside,
                    "x": np.interp(inside, t, car["x"].to_numpy(dtype=float)),
                    "y": np.interp(inside, t, car["y"].to_numpy(dtype=float)),
                }
            )
        )
    return pd.concat(frames, ignore_index=True)


def merge_lap_telemetry(car: pd.DataFrame, location: pd.DataFrame, lap_start: pd.Timestamp) -> pd.DataFrame:
    """Join car data with interpolated X/Y and add distance travelled (m)."""
    car = car.copy()
    car["time_s"] = (parse_dates(car) - lap_start).dt.total_seconds()
    car = car.sort_values("time_s").drop_duplicates("time_s")
    loc_t = (parse_dates(location) - lap_start).dt.total_seconds().to_numpy()
    order = np.argsort(loc_t)
    car["x"] = np.interp(car["time_s"], loc_t[order], location["x"].to_numpy(dtype=float)[order])
    car["y"] = np.interp(car["time_s"], loc_t[order], location["y"].to_numpy(dtype=float)[order])
    speed_ms = car["speed"].to_numpy(dtype=float) / 3.6
    dt = np.diff(car["time_s"].to_numpy(), prepend=car["time_s"].iloc[0])
    car["distance_m"] = np.cumsum(speed_ms * dt)
    columns = ["time_s", "distance_m", "x", "y", "speed", "throttle", "brake", "n_gear", "rpm", "drs"]
    return car.reindex(columns=columns)


def fastest_lap_telemetry(session_key: int, laps: pd.DataFrame, drivers: pd.DataFrame) -> pd.DataFrame:
    if laps.empty:
        return pd.DataFrame()
    codes = dict(zip(drivers.get("driver_number", []), drivers.get("name_acronym", [])))
    timed = laps.dropna(subset=["lap_duration", "date_start"])
    if timed.empty:
        return pd.DataFrame()
    fastest = timed.loc[timed.groupby("driver_number")["lap_duration"].idxmin()]

    def download(lap) -> pd.DataFrame | None:
        start = pd.Timestamp(lap.date_start)
        start = start.tz_localize("UTC") if start.tzinfo is None else start.tz_convert("UTC")
        end = start + pd.Timedelta(seconds=float(lap.lap_duration))
        window = {
            "session_key": session_key,
            "driver_number": int(lap.driver_number),
            "date>": (start - pd.Timedelta(seconds=1)).isoformat(),
            "date<": (end + pd.Timedelta(seconds=1)).isoformat(),
        }
        car = openf1("car_data", **window)
        location = openf1("location", **window)
        if car.empty or location.empty:
            return None
        telemetry = merge_lap_telemetry(car, location, start)
        # Measure distance from the start line, not from the start of the download window.
        telemetry["distance_m"] -= np.interp(0.0, telemetry["time_s"], telemetry["distance_m"])
        telemetry = telemetry[(telemetry["time_s"] >= 0) & (telemetry["time_s"] <= lap.lap_duration)]
        telemetry.insert(0, "driver_number", int(lap.driver_number))
        telemetry.insert(1, "driver_code", codes.get(lap.driver_number, str(lap.driver_number)))
        telemetry.insert(2, "lap_number", int(lap.lap_number))
        telemetry.insert(3, "lap_time_s", float(lap.lap_duration))
        return telemetry

    with ThreadPoolExecutor(PARALLEL_DOWNLOADS) as pool:
        frames = [frame for frame in pool.map(download, fastest.itertuples()) if frame is not None]
    return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame()


def track_elevation(session_key: int, laps: pd.DataFrame) -> pd.DataFrame:
    """X, Y and Z (elevation) along the fastest lap of the session, for the 3D track."""
    timed = laps.dropna(subset=["lap_duration", "date_start"])
    if timed.empty:
        return pd.DataFrame()
    lap = timed.loc[timed["lap_duration"].idxmin()]
    start = pd.Timestamp(lap["date_start"])
    start = start.tz_localize("UTC") if start.tzinfo is None else start.tz_convert("UTC")
    end = start + pd.Timedelta(seconds=float(lap["lap_duration"]))
    location = openf1(
        "location", session_key=session_key, driver_number=int(lap["driver_number"]),
        **{"date>": start.isoformat(), "date<": end.isoformat()},
    )
    if location.empty or "z" not in location:
        return pd.DataFrame()
    location = location.assign(time_s=(parse_dates(location) - start).dt.total_seconds())
    return location[["time_s", "x", "y", "z"]].dropna().sort_values("time_s").reset_index(drop=True)


def backfill_elevation(season: int) -> None:
    """Fetch the elevation lap for rounds ingested before it was part of the pipeline."""
    for out_dir in sorted((BRONZE_ROOT / f"season={season}").glob("round=*/openf1")):
        target = out_dir / "track_elevation.parquet"
        laps_path = out_dir / "qualifying_laps.parquet"
        meta_path = out_dir / "meta.json"
        if target.exists() or not laps_path.exists() or not meta_path.exists():
            continue
        key = json.loads(meta_path.read_text())["sessions"]["qualifying"]["session_key"]
        elevation = track_elevation(int(key), pd.read_parquet(laps_path))
        if not elevation.empty:
            write_parquet(elevation, target)
            print(f"  {out_dir.parent.name}: elevation saved ({len(elevation)} points)")


def race_positions(session: dict, drivers: pd.DataFrame) -> pd.DataFrame:
    t0 = pd.Timestamp(session["date_start"]).tz_convert("UTC")

    def download(number) -> pd.DataFrame:
        # Ask for one hour at a time: OpenF1 refuses (422) very large responses, e.g.
        # for races with long red-flag delays.
        chunks = []
        start = t0 - pd.Timedelta(minutes=5)
        while start < t0 + pd.Timedelta(hours=4):
            end = start + pd.Timedelta(hours=1)
            chunk = openf1(
                "location",
                session_key=session["session_key"],
                driver_number=int(number),
                **{"date>": start.isoformat(), "date<": end.isoformat()},
            )
            if not chunk.empty:
                chunks.append(chunk[["driver_number", "date", "x", "y"]])
            start = end
        return pd.concat(chunks, ignore_index=True) if chunks else pd.DataFrame()

    with ThreadPoolExecutor(PARALLEL_DOWNLOADS) as pool:
        frames = [frame for frame in pool.map(download, drivers["driver_number"].unique()) if not frame.empty]
    if not frames:
        return pd.DataFrame()
    return resample_locations(pd.concat(frames, ignore_index=True), t0)


def save_circuit(circuit_key: int, season: int, out_dir: Path) -> None:
    path = out_dir / "circuit.json"
    if path.exists():
        return
    try:
        data = get_json(f"{MULTIVIEWER_URL}/circuits/{circuit_key}/{season}")
    except Exception as exc:  # noqa: BLE001
        print(f"    circuit info unavailable: {exc}")
        return
    if not data:
        return
    corners = [
        {
            "number": corner.get("number"),
            "letter": corner.get("letter") or "",
            "x": corner["trackPosition"]["x"],
            "y": corner["trackPosition"]["y"],
            "angle": corner.get("angle"),
            "distance": corner.get("length"),
        }
        for corner in data.get("corners", [])
    ]
    path.write_text(
        json.dumps(
            {
                "name": data.get("circuitName"),
                "rotation": data.get("rotation", 0),
                "corners": corners,
                "x": data.get("x", []),
                "y": data.get("y", []),
                "pit_loss": data.get("pitLoss"),
            }
        )
    )


def ingest_session(session: dict, session_type: str, out_dir: Path, force: bool) -> None:
    done_marker = out_dir / f"{session_type}.done"
    if done_marker.exists() and not force:
        print(f"  {session_type}: already ingested")
        return
    key = int(session["session_key"])
    endpoints = COMMON_ENDPOINTS + (RACE_ENDPOINTS if session_type in ("race", "sprint") else [])
    frames = {}
    for endpoint in endpoints:
        frames[endpoint] = openf1(endpoint, session_key=key)
        if not frames[endpoint].empty:
            write_parquet(frames[endpoint], out_dir / f"{session_type}_{endpoint}.parquet")

    if frames["laps"].empty:
        print(f"  {session_type}: no lap data on OpenF1 yet")
        return

    if session_type == "race":
        positions = race_positions(session, frames["drivers"])
        if not positions.empty:
            write_parquet(positions, out_dir / "race_positions.parquet")
    if session_type == "qualifying":
        telemetry = fastest_lap_telemetry(key, frames["laps"], frames["drivers"])
        if not telemetry.empty:
            write_parquet(telemetry, out_dir / "qualifying_telemetry.parquet")
        elevation = track_elevation(key, frames["laps"])
        if not elevation.empty:
            write_parquet(elevation, out_dir / "track_elevation.parquet")

    done_marker.touch()
    print(f"  {session_type}: saved {len(frames['laps'])} laps")


def ingest_season(season: int, force: bool = False, rounds: list[int] | None = None) -> None:
    season_dir = BRONZE_ROOT / f"season={season}"
    schedule_path = season_dir / "schedule.parquet"
    if not schedule_path.exists():
        raise FileNotFoundError(f"Missing {schedule_path}. Run ingest_season.py first.")
    schedule = pd.read_parquet(schedule_path)
    now = pd.Timestamp.now(tz="UTC")

    meetings = openf1("meetings", year=season)
    mapping = match_meetings(schedule, meetings)

    for _, event in schedule.iterrows():
        round_number = int(event["RoundNumber"])
        if round_number <= 0 or (rounds and round_number not in rounds):
            continue
        meeting_key = mapping.get(round_number)
        if meeting_key is None:
            print(f"Round {round_number}: no OpenF1 meeting found")
            continue
        out_dir = season_dir / f"round={round_number:02d}" / "openf1"
        out_dir.mkdir(parents=True, exist_ok=True)
        print(f"Round {round_number}: {event['EventName']} (OpenF1 meeting {meeting_key})")

        sessions = openf1("sessions", meeting_key=meeting_key)
        meta = {"meeting_key": meeting_key, "sessions": {}}
        for session in sessions.to_dict(orient="records"):
            session_type = SESSION_NAMES.get(session.get("session_name"))
            if session_type is None:
                continue
            meta["sessions"][session_type] = {
                "session_key": int(session["session_key"]),
                "date_start": session["date_start"],
                "date_end": session.get("date_end"),
            }
            if pd.Timestamp(session["date_end"]).tz_convert("UTC") > now:
                print(f"  {session_type}: not finished yet")
                continue
            session["date_start"] = pd.Timestamp(session["date_start"])
            ingest_session(session, session_type, out_dir, force)
        if not sessions.empty:
            meta["circuit_key"] = int(sessions.iloc[0]["circuit_key"])
            save_circuit(meta["circuit_key"], season, out_dir)
        (out_dir / "meta.json").write_text(json.dumps(meta, indent=2))

    backfill_elevation(season)
    print("OpenF1 ingestion complete")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest OpenF1 tracking data to Bronze.")
    parser.add_argument("--season", type=int, required=True)
    parser.add_argument("--round", type=int, action="append", dest="rounds")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    ingest_season(args.season, force=args.force, rounds=args.rounds)


if __name__ == "__main__":
    main()
