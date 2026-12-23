"""Build Silver and Gold tracking tables from the OpenF1 Bronze data.

Silver (data/silver/season=YYYY/):
    laps.parquet           one row per driver per lap, for qualifying, sprint and race
    stints.parquet         tyre stints
    pit_stops.parquet      pit lane and stationary times
    weather.parquet        weather samples (about one a minute)

Gold (data/gold/season=YYYY/):
    fact_laps                  laps with sector times, speed traps, tyre, position and gaps
    fact_stints                stints with average pace and estimated tyre degradation
    fact_pit_stops             pit stops with the tyre change
    fact_session_summary       per driver and session: best lap and sectors, ideal lap,
                               top speed, race pace, consistency, positions gained
    fact_weather_summary       per session: air and track temperature range, rain
    fact_qualifying_results    Q1, Q2 and Q3 times

Tyre temperatures are not published by F1, so tyre behaviour is estimated from lap
times: ``deg_s_per_lap`` is how much slower each lap gets on that set, after
removing the effect of burning fuel.
"""

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BRONZE_ROOT = PROJECT_ROOT / "data" / "bronze"
SILVER_ROOT = PROJECT_ROOT / "data" / "silver"
GOLD_ROOT = PROJECT_ROOT / "data" / "gold"

SESSION_TYPES = ("qualifying", "sprint", "race")
# A car gets roughly this much faster every lap as fuel burns off (seconds per lap).
FUEL_EFFECT_S_PER_LAP = 0.03
# Laps slower than this multiple of the driver's median are not "clean" pace laps.
CLEAN_LAP_THRESHOLD = 1.07


# --------------------------------------------------------------------------- helpers

def _read(path: Path) -> pd.DataFrame:
    return pd.read_parquet(path) if path.exists() else pd.DataFrame()


def _utc(values: pd.Series) -> pd.Series:
    return pd.to_datetime(values, utc=True, format="ISO8601").astype("datetime64[ns, UTC]")


def parse_gap(value) -> float:
    """OpenF1 gaps are seconds, or text like "+1 LAP" for lapped cars (returned as NaN)."""
    if value is None:
        return np.nan
    try:
        return float(value)
    except (TypeError, ValueError):
        return np.nan


def laps_down(value) -> int:
    text = str(value or "").upper()
    if "LAP" in text:
        digits = "".join(ch for ch in text if ch.isdigit())
        return int(digits or 1)
    return 0


def neutralised_laps(race_control: pd.DataFrame) -> dict[int, str]:
    """Map lap number -> 'SC', 'VSC' or 'RED' for laps run under neutralisation."""
    status: dict[int, str] = {}
    if race_control.empty or "message" not in race_control:
        return status
    messages = race_control.sort_values("date") if "date" in race_control else race_control
    active, since = None, None
    for row in messages.itertuples():
        lap = int(row.lap_number) if pd.notna(getattr(row, "lap_number", np.nan)) else None
        text = str(row.message).upper()
        flag = str(getattr(row, "flag", "") or "").upper()
        if lap is None:
            continue
        if "VSC DEPLOYED" in text or "VIRTUAL SAFETY CAR DEPLOYED" in text:
            active, since = "VSC", lap
        elif "SAFETY CAR DEPLOYED" in text:
            active, since = "SC", lap
        elif flag == "RED":
            active, since = "RED", lap
        elif active and ("VSC ENDING" in text or "IN THIS LAP" in text or flag == "GREEN" and active == "RED"):
            for neutral_lap in range(since, lap + 1):
                status.setdefault(neutral_lap, active)
            active = None
    if active:
        status.setdefault(since, active)
    return status


# --------------------------------------------------------------------------- silver

def round_dirs(season: int) -> list[tuple[int, Path]]:
    season_dir = BRONZE_ROOT / f"season={season}"
    found = []
    for path in sorted(season_dir.glob("round=*/openf1")):
        found.append((int(path.parent.name.split("=")[1]), path))
    return found


def align_pits_and_stints(raw: dict[str, pd.DataFrame]) -> dict[str, pd.DataFrame]:
    """Make pit stops and stints agree with the lap timing.

    OpenF1's ``pit.lap_number`` and stint boundaries are sometimes a few laps off.
    The pit stop's timestamp and the laps flagged as pit-out laps are reliable, so
    the stop is placed on the lap that was running at that moment (the out lap)
    and stints are re-cut at the out laps when the number of stints matches.
    """
    laps = raw["laps"]
    if laps.empty:
        return raw
    raw = dict(raw)
    starts = laps.assign(lap_start=_utc(laps["date_start"]))[["driver_number", "lap_number", "lap_start"]].dropna()

    pits = raw["pit"]
    if not pits.empty and "date" in pits:
        pits = pits.copy()
        pits["at"] = _utc(pits["date"])
        fixed = []
        for row in pits.itertuples():
            driver = starts[starts["driver_number"].eq(row.driver_number) & (starts["lap_start"] <= row.at)]
            fixed.append(int(driver["lap_number"].max()) if not driver.empty else row.lap_number)
        raw["pit"] = pits.assign(lap_number=fixed).drop(columns="at")

    stints = raw["stints"]
    if not stints.empty and "is_pit_out_lap" in laps:
        out_laps = laps[laps["is_pit_out_lap"].fillna(False).astype(bool) & (laps["lap_number"] > 1)]
        last_lap = laps.groupby("driver_number")["lap_number"].max()
        aligned = []
        for number, group in stints.sort_values("stint_number").groupby("driver_number"):
            outs = sorted(out_laps.loc[out_laps["driver_number"].eq(number), "lap_number"].astype(int))
            group = group.copy()
            if len(outs) == len(group) - 1:
                bounds = [1, *outs]
                group["lap_start"] = bounds
                group["lap_end"] = [*(b - 1 for b in outs), int(last_lap.get(number, group["lap_end"].max()))]
            aligned.append(group)
        raw["stints"] = pd.concat(aligned, ignore_index=True)
    return raw


def build_session_laps(raw: dict[str, pd.DataFrame], session_type: str) -> pd.DataFrame:
    laps = raw["laps"]
    if laps.empty:
        return pd.DataFrame()
    raw = align_pits_and_stints(raw)
    drivers = raw["drivers"]
    laps = laps.copy()
    laps["lap_start"] = _utc(laps["date_start"])
    laps["lap_time_s"] = pd.to_numeric(laps["lap_duration"], errors="coerce")
    laps["lap_end"] = (laps["lap_start"] + pd.to_timedelta(laps["lap_time_s"], unit="s")).astype("datetime64[ns, UTC]")

    frame = pd.DataFrame(
        {
            "session_type": session_type,
            "driver_number": laps["driver_number"].astype(int),
            "lap_number": laps["lap_number"].astype(int),
            "lap_start": laps["lap_start"],
            "lap_end": laps["lap_end"],
            "lap_time_s": laps["lap_time_s"],
            "s1_s": pd.to_numeric(laps.get("duration_sector_1"), errors="coerce"),
            "s2_s": pd.to_numeric(laps.get("duration_sector_2"), errors="coerce"),
            "s3_s": pd.to_numeric(laps.get("duration_sector_3"), errors="coerce"),
            "speed_i1": pd.to_numeric(laps.get("i1_speed"), errors="coerce"),
            "speed_i2": pd.to_numeric(laps.get("i2_speed"), errors="coerce"),
            "speed_trap": pd.to_numeric(laps.get("st_speed"), errors="coerce"),
            "is_pit_out_lap": laps.get("is_pit_out_lap", False).fillna(False).astype(bool),
        }
    )

    if not drivers.empty:
        names = drivers.drop_duplicates("driver_number").set_index("driver_number")
        frame["driver_code"] = frame["driver_number"].map(names["name_acronym"])
        frame["team_name"] = frame["driver_number"].map(names["team_name"])
        frame["team_color"] = frame["driver_number"].map(names["team_colour"])
    else:
        frame["driver_code"] = frame["driver_number"].astype(str)
        frame["team_name"] = ""
        frame["team_color"] = ""

    # In-laps: the lap before the lap on which the stop happened (the out lap).
    pits = raw["pit"]
    pit_keys = set()
    if not pits.empty:
        pit_keys = set(zip(pits["driver_number"].astype(int), pits["lap_number"].astype(int) - 1))
    frame["is_pit_in_lap"] = [
        (number, lap) in pit_keys for number, lap in zip(frame["driver_number"], frame["lap_number"])
    ]

    # Tyre compound and age from stints.
    frame["stint"] = np.nan
    frame["compound"] = None
    frame["tyre_age"] = np.nan
    stints = raw["stints"]
    if not stints.empty:
        for stint in stints.itertuples():
            if pd.isna(stint.lap_start):
                continue
            end = stint.lap_end if pd.notna(stint.lap_end) else frame["lap_number"].max()
            mask = (
                frame["driver_number"].eq(int(stint.driver_number))
                & frame["lap_number"].between(int(stint.lap_start), int(end))
            )
            frame.loc[mask, "stint"] = stint.stint_number
            frame.loc[mask, "compound"] = stint.compound
            age0 = stint.tyre_age_at_start if pd.notna(stint.tyre_age_at_start) else 0
            frame.loc[mask, "tyre_age"] = age0 + frame.loc[mask, "lap_number"] - int(stint.lap_start) + 1

    # Position and gaps at the end of each lap (as-of join on time).
    frame = frame.sort_values("lap_end")
    timed = frame["lap_end"].notna()
    for name, columns in (("position", ["position"]), ("intervals", ["gap_to_leader", "interval"])):
        source = raw.get(name, pd.DataFrame())
        if source.empty:
            for column in columns:
                frame[column] = np.nan
            continue
        source = source.copy()
        source["at"] = _utc(source["date"])
        source["driver_number"] = source["driver_number"].astype(int)
        source = source.sort_values("at")[["at", "driver_number", *columns]]
        joined = pd.merge_asof(
            frame.loc[timed, ["lap_end", "driver_number"]].reset_index(),
            source,
            left_on="lap_end",
            right_on="at",
            by="driver_number",
            direction="backward",
        ).set_index("index")
        for column in columns:
            frame[column] = joined[column]

    if "gap_to_leader" in frame:
        frame["laps_down"] = frame["gap_to_leader"].map(laps_down)
        frame["gap_to_leader_s"] = frame["gap_to_leader"].map(parse_gap)
        frame["interval_s"] = frame["interval"].map(parse_gap)
        frame = frame.drop(columns=["gap_to_leader", "interval"])

    neutral = neutralised_laps(raw["race_control"]) if session_type != "qualifying" else {}
    frame["track_status"] = frame["lap_number"].map(neutral).fillna("GREEN")
    return frame.sort_values(["driver_number", "lap_number"]).reset_index(drop=True)


def mark_clean_laps(laps: pd.DataFrame) -> pd.DataFrame:
    laps = laps.copy()
    median = laps.groupby(["round", "session_type", "driver_number"])["lap_time_s"].transform("median")
    laps["is_clean"] = (
        laps["lap_time_s"].notna()
        & ~laps["is_pit_out_lap"]
        & ~laps["is_pit_in_lap"]
        & laps["track_status"].eq("GREEN")
        & (laps["lap_number"] > 1)
        & (laps["lap_time_s"] <= median * CLEAN_LAP_THRESHOLD)
    )
    return laps


def load_round(path: Path) -> dict[str, dict[str, pd.DataFrame]]:
    sessions = {}
    for session_type in SESSION_TYPES:
        raw = {
            name: _read(path / f"{session_type}_{name}.parquet")
            for name in ("drivers", "laps", "stints", "pit", "weather", "race_control", "position", "intervals")
        }
        if not raw["laps"].empty:
            sessions[session_type] = raw
    return sessions


def build_silver_tracking(season: int, events: pd.DataFrame) -> dict[str, pd.DataFrame]:
    slugs = events.set_index("round")["race_slug"].to_dict()
    laps, stints, pits, weather = [], [], [], []
    for round_number, path in round_dirs(season):
        for session_type, raw in load_round(path).items():
            raw = align_pits_and_stints(raw)
            keys = {"season": season, "round": round_number, "race_slug": slugs.get(round_number, "")}
            session_laps = build_session_laps(raw, session_type)
            if session_laps.empty:
                continue
            laps.append(session_laps.assign(**keys))
            codes = session_laps.drop_duplicates("driver_number").set_index("driver_number")["driver_code"]
            if not raw["stints"].empty:
                frame = raw["stints"].copy()
                frame["driver_code"] = frame["driver_number"].map(codes)
                stints.append(frame.assign(session_type=session_type, **keys))
            if not raw["pit"].empty:
                frame = raw["pit"].copy()
                frame["driver_code"] = frame["driver_number"].map(codes)
                pits.append(frame.assign(session_type=session_type, **keys))
            if not raw["weather"].empty:
                weather.append(raw["weather"].assign(session_type=session_type, **keys))

    def concat(frames: list[pd.DataFrame]) -> pd.DataFrame:
        return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame()

    silver = {
        "laps": concat(laps),
        "stints": concat(stints),
        "pit_stops": concat(pits),
        "weather": concat(weather),
    }
    if not silver["laps"].empty:
        silver["laps"] = mark_clean_laps(silver["laps"])
    for name in ("stints", "pit_stops", "weather"):
        frame = silver[name]
        drop = [c for c in ("meeting_key", "session_key") if c in frame]
        silver[name] = frame.drop(columns=drop)
    return silver


def build_silver_qualifying(season: int, events: pd.DataFrame) -> pd.DataFrame:
    frames = []
    for event in events.itertuples():
        path = BRONZE_ROOT / f"season={season}" / f"round={event.round:02d}" / "qualifying_results.parquet"
        if not path.exists():
            continue
        raw = pd.read_parquet(path)
        frame = pd.DataFrame(
            {
                "season": season,
                "round": event.round,
                "race_slug": event.race_slug,
                "driver_id": raw["DriverId"].astype(str),
                "driver_code": raw["Abbreviation"].astype(str),
                "full_name": raw["FullName"].astype(str),
                "team_name": raw["TeamName"].astype(str),
                "position": pd.to_numeric(raw["Position"], errors="coerce"),
            }
        )
        for q in ("Q1", "Q2", "Q3"):
            frame[f"{q.lower()}_s"] = pd.to_timedelta(raw[q]).dt.total_seconds() if q in raw else np.nan
        frame["best_s"] = frame[["q1_s", "q2_s", "q3_s"]].min(axis=1)
        frames.append(frame)
    if not frames:
        return pd.DataFrame()
    quali = pd.concat(frames, ignore_index=True)
    pole = quali.groupby("round")["best_s"].transform("min")
    quali["gap_to_pole_s"] = quali["best_s"] - pole
    return quali.sort_values(["round", "position"]).reset_index(drop=True)


# --------------------------------------------------------------------------- gold

def degradation_slope(stint_laps: pd.DataFrame) -> float:
    """Seconds lost per lap of tyre age, after correcting for fuel burn."""
    clean = stint_laps[stint_laps["is_clean"]]
    if len(clean) < 4:
        return np.nan
    corrected = clean["lap_time_s"] + FUEL_EFFECT_S_PER_LAP * (clean["lap_number"] - 1)
    slope, _ = np.polyfit(clean["tyre_age"].astype(float), corrected.astype(float), 1)
    return float(slope)


def build_fact_stints(laps: pd.DataFrame) -> pd.DataFrame:
    racing = laps[laps["session_type"].isin(["race", "sprint"]) & laps["stint"].notna()]
    if racing.empty:
        return pd.DataFrame()
    rows = []
    keys = ["season", "round", "race_slug", "session_type", "driver_number", "driver_code", "team_name", "stint"]
    for key, group in racing.groupby(keys, dropna=False):
        clean = group[group["is_clean"]]
        rows.append(
            dict(
                zip(keys, key),
                compound=group["compound"].dropna().iloc[0] if group["compound"].notna().any() else None,
                lap_start=int(group["lap_number"].min()),
                lap_end=int(group["lap_number"].max()),
                laps=int(len(group)),
                tyre_age_start=float(group["tyre_age"].min()),
                avg_clean_lap_s=float(clean["lap_time_s"].mean()) if len(clean) else np.nan,
                best_lap_s=float(group["lap_time_s"].min()),
                deg_s_per_lap=degradation_slope(group),
            )
        )
    return pd.DataFrame(rows).sort_values(["round", "session_type", "driver_code", "stint"]).reset_index(drop=True)


def build_fact_pit_stops(pit_stops: pd.DataFrame, laps: pd.DataFrame) -> pd.DataFrame:
    if pit_stops.empty:
        return pd.DataFrame()
    stops = pit_stops.copy()
    tyres = laps[["round", "session_type", "driver_number", "lap_number", "compound"]]
    # OpenF1 records a stop on the lap that contains it (the out lap), so the old
    # tyres are the ones used on the lap before.
    before = tyres.assign(lap_number=tyres["lap_number"] + 1).rename(columns={"compound": "compound_before"})
    after = tyres.rename(columns={"compound": "compound_after"})
    keys = ["round", "session_type", "driver_number", "lap_number"]
    stops = stops.merge(before, on=keys, how="left").merge(after, on=keys, how="left")
    columns = [
        "season", "round", "race_slug", "session_type", "driver_number", "driver_code", "lap_number",
        "lane_duration", "stop_duration", "compound_before", "compound_after",
    ]
    stops = stops.reindex(columns=columns)
    stops["stop_number"] = stops.sort_values("lap_number").groupby(["round", "session_type", "driver_number"]).cumcount() + 1
    return stops.sort_values(["round", "session_type", "lap_number"]).reset_index(drop=True)


def build_fact_session_summary(laps: pd.DataFrame, results: pd.DataFrame | None = None) -> pd.DataFrame:
    keys = ["season", "round", "race_slug", "session_type", "driver_number", "driver_code", "team_name"]
    summary = laps.groupby(keys, as_index=False, dropna=False).agg(
        laps=("lap_number", "count"),
        best_lap_s=("lap_time_s", "min"),
        best_s1_s=("s1_s", "min"),
        best_s2_s=("s2_s", "min"),
        best_s3_s=("s3_s", "min"),
        top_speed_trap=("speed_trap", "max"),
        top_speed_i1=("speed_i1", "max"),
        top_speed_i2=("speed_i2", "max"),
        pit_stops=("is_pit_in_lap", "sum"),
    )
    summary["ideal_lap_s"] = summary[["best_s1_s", "best_s2_s", "best_s3_s"]].sum(axis=1, min_count=3)
    summary["lap_left_on_table_s"] = summary["best_lap_s"] - summary["ideal_lap_s"]

    clean = laps[laps["is_clean"]]
    pace = clean.groupby(keys, as_index=False, dropna=False).agg(
        median_clean_lap_s=("lap_time_s", "median"),
        consistency_s=("lap_time_s", "std"),
        clean_laps=("lap_time_s", "count"),
    )
    summary = summary.merge(pace, on=keys, how="left")

    if "position" in laps:
        led = laps[laps["position"].eq(1)].groupby(keys, dropna=False).size().rename("laps_led").reset_index()
        summary = summary.merge(led, on=keys, how="left")
        summary["laps_led"] = summary["laps_led"].fillna(0).astype(int)

    # Fastest driver in each sector, per session.
    for sector in ("best_s1_s", "best_s2_s", "best_s3_s", "best_lap_s", "ideal_lap_s"):
        best = summary.groupby(["round", "session_type"])[sector].transform("min")
        summary[f"{sector[:-2]}_gap_s"] = summary[sector] - best

    return summary.sort_values(["round", "session_type", "best_lap_s"]).reset_index(drop=True)


def clean_weather(weather: pd.DataFrame) -> pd.DataFrame:
    """Blank out sensor glitches: the timing feed sometimes sends 0 °C for a sample."""
    weather = weather.copy()
    for col in ("air_temperature", "track_temperature"):
        if col in weather:
            values = pd.to_numeric(weather[col], errors="coerce")
            weather[col] = values.where(values > 0)
    return weather


def build_fact_weather_summary(weather: pd.DataFrame) -> pd.DataFrame:
    if weather.empty:
        return pd.DataFrame()
    weather = clean_weather(weather)
    return weather.groupby(["season", "round", "race_slug", "session_type"], as_index=False).agg(
        air_temp_min=("air_temperature", "min"),
        air_temp_max=("air_temperature", "max"),
        track_temp_min=("track_temperature", "min"),
        track_temp_max=("track_temperature", "max"),
        track_temp_avg=("track_temperature", "mean"),
        humidity_avg=("humidity", "mean"),
        wind_speed_avg=("wind_speed", "mean"),
        rain=("rainfall", lambda v: bool((pd.to_numeric(v, errors="coerce") > 0).any())),
    )


def build_gold_tracking(silver: dict[str, pd.DataFrame], qualifying: pd.DataFrame) -> dict[str, pd.DataFrame]:
    laps = silver["laps"]
    gold = {}
    if not laps.empty:
        fact_laps = laps.copy()
        fact_laps["lap_start"] = fact_laps["lap_start"].dt.tz_convert(None)
        fact_laps["lap_end"] = fact_laps["lap_end"].dt.tz_convert(None)
        gold["fact_laps"] = fact_laps
        gold["fact_stints"] = build_fact_stints(laps)
        gold["fact_pit_stops"] = build_fact_pit_stops(silver["pit_stops"], laps)
        gold["fact_session_summary"] = build_fact_session_summary(laps)
    gold["fact_weather_summary"] = build_fact_weather_summary(silver["weather"])
    gold["fact_qualifying_results"] = qualifying
    return {name: frame for name, frame in gold.items() if frame is not None and not frame.empty}


def build_season(season: int) -> dict[str, pd.DataFrame]:
    events = pd.read_parquet(SILVER_ROOT / f"season={season}" / "events.parquet")
    silver = build_silver_tracking(season, events)
    silver_dir = SILVER_ROOT / f"season={season}"
    for name, frame in silver.items():
        if not frame.empty:
            frame.to_parquet(silver_dir / f"{name}.parquet", index=False)

    qualifying = build_silver_qualifying(season, events)
    gold = build_gold_tracking(silver, qualifying)
    gold_dir = GOLD_ROOT / f"season={season}"
    gold_dir.mkdir(parents=True, exist_ok=True)
    for name, frame in gold.items():
        frame.to_parquet(gold_dir / f"{name}.parquet", index=False)
        print(f"Built {name}: {len(frame)} rows")
    return gold


def main() -> None:
    parser = argparse.ArgumentParser(description="Build Silver and Gold tracking tables.")
    parser.add_argument("--season", type=int, required=True)
    args = parser.parse_args()
    build_season(args.season)


if __name__ == "__main__":
    main()
