"""Export Gold tables and Bronze telemetry as small JSON files for the static site.

Output (site/data/)::

    index.json                       seasons and their calendars
    <season>/season.json             standings, points progression, drivers, teams
    <season>/<round>/race.json       results, laps, gaps, tyres, pit stops, sectors, weather,
                                     and the strategy model for the what-if simulator
    <season>/<round>/replay.json     every car's position at 1 Hz, track outline, corners
    <season>/<round>/quali.json      fastest qualifying lap telemetry of every driver

The site is static (GitHub Pages), so everything it shows is pre-computed here.
"""

import argparse
import json
import math
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from transformations.build_tracking import clean_weather

PROJECT_ROOT = Path(__file__).resolve().parents[1]
GOLD_ROOT = PROJECT_ROOT / "data" / "gold"
SILVER_ROOT = PROJECT_ROOT / "data" / "silver"
BRONZE_ROOT = PROJECT_ROOT / "data" / "bronze"
SITE_DATA = PROJECT_ROOT / "site" / "data"

QUALI_DISTANCE_STEP_M = 10.0
DEFAULT_PIT_LOSS_S = 22.0
COMPOUNDS = ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"]


# --------------------------------------------------------------------------- helpers

def clean(value):
    """Make a value JSON friendly: NaN -> None, numpy -> python, round floats."""
    if isinstance(value, dict):
        return {str(k): clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    if isinstance(value, np.ndarray):
        return [clean(v) for v in value.tolist()]
    if isinstance(value, (np.bool_, bool)):
        return bool(value)
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        if math.isnan(value) or math.isinf(value):
            return None
        return round(float(value), 3)
    if isinstance(value, pd.Timestamp):
        return value.isoformat()
    if value is pd.NA or value is pd.NaT:
        return None
    return value


def write_json(path: Path, data) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(clean(data), separators=(",", ":"), ensure_ascii=False)
    path.write_text(text, encoding="utf-8")
    return len(text)


def read_gold(season: int, name: str) -> pd.DataFrame:
    path = GOLD_ROOT / f"season={season}" / f"{name}.parquet"
    return pd.read_parquet(path) if path.exists() else pd.DataFrame()


def records(frame: pd.DataFrame, columns: list[str]) -> list[dict]:
    if frame.empty:
        return []
    return frame.reindex(columns=columns).to_dict(orient="records")


def color(value) -> str:
    text = str(value or "").strip().lstrip("#")
    return f"#{text}" if len(text) in (3, 6) else "#888888"


def available_seasons() -> list[int]:
    seasons = []
    for path in GOLD_ROOT.glob("season=*"):
        if (path / "driver_standings.parquet").exists():
            seasons.append(int(path.name.split("=")[1]))
    return sorted(seasons)


# --------------------------------------------------------------------------- season

def driver_info(season: int) -> dict[str, dict]:
    drivers = read_gold(season, "dim_drivers")
    info = {}
    for row in drivers.itertuples():
        info[row.driver_code] = {
            "code": row.driver_code,
            "number": row.driver_number,
            "name": row.full_name,
            "team": row.team_name,
            "color": color(row.team_color),
        }
    # OpenF1 team colours are more up to date for the latest season.
    laps = read_gold(season, "fact_laps")
    if not laps.empty:
        latest = laps.sort_values("round").groupby("driver_code").tail(1)
        for row in latest.itertuples():
            if row.driver_code in info and isinstance(row.team_color, str) and row.team_color:
                info[row.driver_code]["color"] = color(row.team_color)
    return info


def export_season(season: int) -> dict:
    events = read_gold(season, "dim_events")
    races = read_gold(season, "fact_race_results")
    driver_standings = read_gold(season, "driver_standings")
    team_standings = read_gold(season, "team_standings")
    progression = read_gold(season, "driver_standings_progression")
    team_progression = read_gold(season, "team_standings_progression")
    drivers = driver_info(season)
    tracked_rounds = set(read_gold(season, "fact_laps").get("round", pd.Series(dtype=int)).unique())

    team_colors = {}
    for d in drivers.values():
        team_colors.setdefault(d["team"], d["color"])

    winners = races[races["finish_position"].eq(1)].set_index("round")["driver_code"].to_dict()
    calendar = []
    for event in events.itertuples():
        calendar.append(
            {
                "round": event.round,
                "name": event.race_name,
                "slug": event.race_slug,
                "country": event.country,
                "location": event.location,
                "date": event.event_date.date().isoformat() if pd.notna(event.event_date) else None,
                "sprint": bool(event.is_sprint_weekend),
                "has_results": bool(event.has_results),
                "has_tracking": int(event.round) in tracked_rounds,
                "winner": winners.get(event.round),
                "track": track_outline(season, int(event.round), 90),
            }
        )

    code_by_id = {}
    if not driver_standings.empty:
        code_by_id = driver_standings.set_index("driver_id")["driver_code"].to_dict()
    rounds = sorted(progression["round"].unique().tolist()) if not progression.empty else []
    driver_series = {}
    for driver_id, group in progression.groupby("driver_id"):
        code = code_by_id.get(driver_id, driver_id)
        driver_series[code] = {
            "points": group.sort_values("round")["cumulative_points"].tolist(),
            "position": group.sort_values("round")["position"].tolist(),
        }
    team_names = team_standings.set_index("team_id")["team_name"].to_dict() if not team_standings.empty else {}
    team_series = {}
    for team_id, group in team_progression.groupby("team_id"):
        team_series[team_names.get(team_id, team_id)] = {
            "points": group.sort_values("round")["cumulative_points"].tolist(),
        }

    data = {
        "season": season,
        "calendar": calendar,
        "drivers": drivers,
        "team_colors": team_colors,
        "driver_standings": records(
            driver_standings,
            ["standing_position", "driver_code", "full_name", "team_name", "total_points", "race_points",
             "sprint_points", "wins", "podiums", "dnfs", "races_entered", "avg_finish_position", "avg_grid_position"],
        ),
        "team_standings": records(
            team_standings,
            ["standing_position", "team_name", "total_points", "race_points", "sprint_points", "wins", "podiums", "dnfs"],
        ),
        "progression": {"rounds": rounds, "drivers": driver_series, "teams": team_series},
        "head_to_head": head_to_head(season),
        "driver_rounds": driver_rounds(season),
        "pit_crews": pit_crews(season),
    }
    write_json(SITE_DATA / str(season) / "season.json", data)
    return {"season": season, "calendar": calendar}


def driver_rounds(season: int) -> dict[str, list[dict]]:
    """Every driver's weekend, round by round: qualifying, grid, finish and points."""
    races = read_gold(season, "fact_race_results")
    sprints = read_gold(season, "fact_sprint_results")
    quali = read_gold(season, "fact_qualifying_results")
    if races.empty:
        return {}
    summary = read_gold(season, "fact_session_summary")
    stints = read_gold(season, "fact_stints")
    pace = {}
    if not summary.empty:
        race_summary = summary[summary["session_type"] == "race"]
        pace = race_summary.set_index(["round", "driver_code"])[
            ["median_clean_lap_s", "top_speed_trap", "consistency_s", "laps_led"]].to_dict("index")
    deg = {}
    if not stints.empty:
        race_stints = stints[(stints["session_type"] == "race") & stints["deg_s_per_lap"].notna() & (stints["laps"] >= 8)]
        deg = race_stints.groupby(["round", "driver_code"])["deg_s_per_lap"].median().to_dict()
    quali_time = quali.set_index(["round", "driver_code"])["best_s"].to_dict() if not quali.empty else {}
    quali_parts = quali.set_index(["round", "driver_code"])[["q1_s", "q2_s", "q3_s"]].to_dict("index") if not quali.empty else {}
    sprint_points = sprints.groupby(["round", "driver_code"])["points"].sum().to_dict() if not sprints.empty else {}
    sprint_pos = sprints.set_index(["round", "driver_code"])["finish_position"].to_dict() if not sprints.empty else {}
    quali_pos = quali.set_index(["round", "driver_code"])["position"].to_dict() if not quali.empty else {}
    out: dict[str, list[dict]] = {}
    for row in races.sort_values("round").itertuples():
        key = (row.round, row.driver_code)
        out.setdefault(row.driver_code, []).append(
            {
                "round": row.round,
                "team": row.team_name,
                "quali": quali_pos.get(key),
                "grid": row.grid_position,
                "finish": row.finish_position,
                "classified": row.classified_position,
                "status": row.status,
                "result": row.result_group,
                "points": row.points,
                "sprint_finish": sprint_pos.get(key),
                "sprint_points": sprint_points.get(key, 0.0),
                "quali_s": quali_time.get(key),
                **{part: quali_parts.get(key, {}).get(part) for part in ("q1_s", "q2_s", "q3_s")},
                "pace_s": pace.get(key, {}).get("median_clean_lap_s"),
                "speed_trap": pace.get(key, {}).get("top_speed_trap"),
                "deg_s": round(float(deg[key]), 3) if key in deg else None,
                "consistency_s": pace.get(key, {}).get("consistency_s"),
                "laps_led": pace.get(key, {}).get("laps_led"),
            }
        )
    return out


def pit_crews(season: int) -> list[dict]:
    """Every team's Grand Prix stops: how fast the crew usually is, its best stop and how many went wrong."""
    pits = read_gold(season, "fact_pit_stops")
    races = read_gold(season, "fact_race_results")
    if pits.empty or races.empty:
        return []
    teams = races.set_index(["round", "driver_code"])["team_name"].to_dict()
    pits = pits[pits["session_type"].eq("race")].copy()
    pits["team"] = [teams.get(key) for key in zip(pits["round"], pits["driver_code"])]
    pits["stop_duration"] = pd.to_numeric(pits["stop_duration"], errors="coerce")
    pits = pits[pits["team"].notna() & pits["stop_duration"].gt(1.5)]
    crews = []
    for team, group in pits.groupby("team"):
        best = group.loc[group["stop_duration"].idxmin()]
        crews.append({
            "team": team,
            "stops": len(group),
            "median": round(float(group["stop_duration"].median()), 2),
            "best": float(best["stop_duration"]),
            "best_round": int(best["round"]),
            "best_driver": best["driver_code"],
            "slow": int(group["stop_duration"].gt(5).sum()),
        })
    return sorted(crews, key=lambda c: c["median"])


def head_to_head(season: int) -> list[dict]:
    """Teammate battles: qualifying and race head-to-head counts."""
    races = read_gold(season, "fact_race_results")
    quali = read_gold(season, "fact_qualifying_results")
    if races.empty:
        return []
    battles = {}
    for (round_number, team), group in races.groupby(["round", "team_name"]):
        if len(group) != 2:
            continue
        a, b = sorted(group["driver_code"])
        key = (team, a, b)
        entry = battles.setdefault(key, {"team": team, "a": a, "b": b, "race_a": 0, "race_b": 0, "quali_a": 0, "quali_b": 0})
        pos = group.set_index("driver_code")["finish_position"]
        if pos[a] < pos[b]:
            entry["race_a"] += 1
        elif pos[b] < pos[a]:
            entry["race_b"] += 1
        if not quali.empty:
            q = quali[quali["round"].eq(round_number)].set_index("driver_code")["position"]
            if a in q and b in q and pd.notna(q[a]) and pd.notna(q[b]):
                if q[a] < q[b]:
                    entry["quali_a"] += 1
                else:
                    entry["quali_b"] += 1
    # Leave out one-off pairings with stand-in drivers.
    battles = [b for b in battles.values() if b["race_a"] + b["race_b"] >= 3]
    return sorted(battles, key=lambda e: e["team"])


# --------------------------------------------------------------------------- race

def session_laps(laps: pd.DataFrame) -> dict:
    """Columnar lap data per driver (compact JSON)."""
    out = {}
    for code, group in laps.sort_values("lap_number").groupby("driver_code"):
        out[code] = {
            "lap": group["lap_number"].tolist(),
            "time": group["lap_time_s"].tolist(),
            "s1": group["s1_s"].tolist(),
            "s2": group["s2_s"].tolist(),
            "s3": group["s3_s"].tolist(),
            "st": group["speed_trap"].tolist(),
            "pos": group["position"].tolist() if "position" in group else [],
            "gap": group["gap_to_leader_s"].tolist() if "gap_to_leader_s" in group else [],
            "int": group["interval_s"].tolist() if "interval_s" in group else [],
            "down": group["laps_down"].tolist() if "laps_down" in group else [],
            "tyre": [c[0] if isinstance(c, str) and c else None for c in group["compound"]],
            "age": group["tyre_age"].tolist(),
            "pit": [bool(v) for v in (group["is_pit_in_lap"] | group["is_pit_out_lap"])],
            "clean": group["is_clean"].tolist(),
        }
    return out


def lap_status(laps: pd.DataFrame) -> dict:
    if laps.empty:
        return {}
    status = laps.groupby("lap_number")["track_status"].agg(lambda v: v.mode().iloc[0])
    return {int(k): v for k, v in status.items() if v != "GREEN"}


def strategy_model(season: int, round_number: int, race_laps: pd.DataFrame, stints: pd.DataFrame,
                   pits: pd.DataFrame, circuit: dict) -> dict:
    """Parameters for the in-browser what-if strategy simulator.

    lap_time = driver_base + compound_offset + deg * tyre_age - fuel * (lap - 1)
    plus the pit lane time loss for every stop. Fitted from this race's clean laps.
    """
    if race_laps.empty:
        return {}
    clean_laps = race_laps[race_laps["is_clean"] & race_laps["compound"].notna()].copy()
    total_laps = int(race_laps["lap_number"].max())
    fuel = 0.03

    compounds = {}
    if not clean_laps.empty:
        clean_laps["fuel_corrected"] = clean_laps["lap_time_s"] + fuel * (clean_laps["lap_number"] - 1)
        driver_median = clean_laps.groupby("driver_code")["fuel_corrected"].transform("median")
        clean_laps["relative"] = clean_laps["fuel_corrected"] - driver_median
        # Skip the opening laps: cars are in traffic and the field is still sorting itself out.
        settled = clean_laps[clean_laps["lap_number"] > 3]
        for compound, group in settled.groupby("compound"):
            if compound not in COMPOUNDS or len(group) < 8:
                continue
            age = group["tyre_age"].astype(float) - 1
            # Least squares: relative pace = offset + wear * (tyre age - 1)
            if age.nunique() > 2:
                deg, offset = np.polyfit(age, group["relative"].astype(float), 1)
            else:
                deg, offset = 0.05, float(group["relative"].mean())
            if not 0.0 <= deg <= 0.3:
                deg = float(np.clip(deg, 0.0, 0.3))
                offset = float((group["relative"] - deg * age).mean())
            compounds[compound] = {
                "offset": float(offset),
                "deg": float(deg),
                "max_stint": int(group["tyre_age"].max()),
                "laps_used": int(len(group)),
            }

    drivers = {}
    if not clean_laps.empty:
        for code, group in clean_laps.groupby("driver_code"):
            drivers[code] = float(group["fuel_corrected"].median())

    pit_loss = None
    if circuit.get("pit_loss") and circuit["pit_loss"].get("normal"):
        try:
            pit_loss = float(circuit["pit_loss"]["normal"])
        except (TypeError, ValueError):
            pit_loss = None
    if pit_loss is None and not pits.empty:
        lane = pd.to_numeric(pits["lane_duration"], errors="coerce").dropna()
        lane = lane[(lane > 10) & (lane < 40)]
        if len(lane):
            pit_loss = float(lane.median())

    actual = {}
    race_stints = stints[stints["session_type"].eq("race")] if not stints.empty else stints
    for code, group in race_stints.groupby("driver_code"):
        actual[code] = [
            {"compound": row.compound, "laps": int(row.laps)} for row in group.sort_values("stint").itertuples()
        ]
    totals = {}
    finished = race_laps.groupby("driver_code")["lap_number"].max()
    for code, group in race_laps.groupby("driver_code"):
        if finished.get(code) == total_laps and group["lap_time_s"].notna().sum() >= total_laps - 1:
            totals[code] = float(group["lap_time_s"].sum())

    return {
        "laps": total_laps,
        "fuel_s_per_lap": fuel,
        "pit_loss_s": pit_loss or DEFAULT_PIT_LOSS_S,
        "sc_pit_loss_s": float(circuit.get("pit_loss", {}).get("sc") or 0) or None,
        "compounds": compounds,
        "driver_base_s": drivers,
        "actual_strategies": actual,
        "actual_race_time_s": totals,
    }


def track_outline(season: int, round_number: int, points: int) -> dict | None:
    """A light copy of the track outline for backgrounds and thumbnails."""
    circuit = load_circuit(season, round_number)
    xs, ys = circuit.get("x") or [], circuit.get("y") or []
    lap_path = BRONZE_ROOT / f"season={season}" / f"round={round_number:02d}" / "openf1" / "track_elevation.parquet"
    if len(xs) < 10 and lap_path.exists():
        # New circuits have no published map yet: draw the path of the fastest qualifying lap.
        lap = pd.read_parquet(lap_path).sort_values("time_s")
        xs, ys = lap["x"].tolist(), lap["y"].tolist()
    if len(xs) < 10:
        return None
    index = np.linspace(0, len(xs) - 1, min(points, len(xs))).round().astype(int)
    return {
        "x": [int(xs[i]) for i in index],
        "y": [int(ys[i]) for i in index],
        "rotation": circuit.get("rotation", 0),
        "name": circuit.get("name"),
    }


def load_circuit(season: int, round_number: int) -> dict:
    path = BRONZE_ROOT / f"season={season}" / f"round={round_number:02d}" / "openf1" / "circuit.json"
    return json.loads(path.read_text()) if path.exists() else {}


def export_race(season: int, round_number: int, drivers: dict) -> int:
    events = read_gold(season, "dim_events").set_index("round")
    event = events.loc[round_number]

    def results_for(table: str) -> list[dict]:
        frame = read_gold(season, table)
        frame = frame[frame["round"].eq(round_number)].sort_values("finish_position")
        return records(frame, ["finish_position", "classified_position", "driver_code", "full_name", "team_name",
                               "grid_position", "status", "result_group", "points", "laps"])

    quali = read_gold(season, "fact_qualifying_results")
    quali = quali[quali["round"].eq(round_number)] if not quali.empty else quali

    laps = read_gold(season, "fact_laps")
    laps = laps[laps["round"].eq(round_number)] if not laps.empty else laps
    stints = read_gold(season, "fact_stints")
    stints = stints[stints["round"].eq(round_number)] if not stints.empty else stints
    pits = read_gold(season, "fact_pit_stops")
    pits = pits[pits["round"].eq(round_number)] if not pits.empty else pits
    summary = read_gold(season, "fact_session_summary")
    summary = summary[summary["round"].eq(round_number)] if not summary.empty else summary
    weather = read_gold(season, "fact_weather_summary")
    weather = weather[weather["round"].eq(round_number)] if not weather.empty else weather

    sessions = {}
    for session_type in ("race", "sprint", "qualifying"):
        s_laps = laps[laps["session_type"].eq(session_type)] if not laps.empty else laps
        if s_laps.empty:
            continue
        s_summary = summary[summary["session_type"].eq(session_type)]
        sessions[session_type] = {
            "laps": session_laps(s_laps),
            "status": lap_status(s_laps),
            "summary": records(
                s_summary,
                ["driver_code", "team_name", "laps", "best_lap_s", "best_s1_s", "best_s2_s", "best_s3_s",
                 "ideal_lap_s", "lap_left_on_table_s", "top_speed_trap", "top_speed_i1", "top_speed_i2",
                 "median_clean_lap_s", "consistency_s", "clean_laps", "pit_stops", "laps_led"],
            ),
            "stints": records(
                stints[stints["session_type"].eq(session_type)] if not stints.empty else stints,
                ["driver_code", "stint", "compound", "lap_start", "lap_end", "laps", "tyre_age_start",
                 "avg_clean_lap_s", "deg_s_per_lap"],
            ),
            "pits": records(
                pits[pits["session_type"].eq(session_type)] if not pits.empty else pits,
                ["driver_code", "lap_number", "stop_number", "lane_duration", "stop_duration",
                 "compound_before", "compound_after"],
            ),
            "weather": (weather[weather["session_type"].eq(session_type)].iloc[0].to_dict()
                        if not weather.empty and weather["session_type"].eq(session_type).any() else None),
        }

    weather_series = {}
    silver_weather_path = SILVER_ROOT / f"season={season}" / "weather.parquet"
    if silver_weather_path.exists():
        w = pd.read_parquet(silver_weather_path)
        w = w[w["round"].eq(round_number) & w["session_type"].eq("race")]
        w = clean_weather(w).dropna(subset=["track_temperature", "air_temperature"], how="all")
        if not w.empty:
            w = w.sort_values("date")
            start = pd.to_datetime(w["date"].iloc[0], utc=True, format="ISO8601")
            minutes = (pd.to_datetime(w["date"], utc=True, format="ISO8601") - start).dt.total_seconds() / 60
            weather_series = {
                "minute": minutes.round(1).tolist(),
                "track": w["track_temperature"].tolist(),
                "air": w["air_temperature"].tolist(),
                "rain": w["rainfall"].tolist(),
            }

    race_laps = laps[laps["session_type"].eq("race")] if not laps.empty else laps
    circuit = load_circuit(season, round_number)
    round_drivers = {code: drivers.get(code, {"code": code, "name": code, "team": "", "color": "#888"})
                     for code in set(laps.get("driver_code", pd.Series(dtype=str)).dropna())}
    for code, info in list(round_drivers.items()):
        team_color = laps.loc[laps["driver_code"].eq(code), "team_color"].dropna()
        if len(team_color):
            round_drivers[code] = {**info, "color": color(team_color.iloc[0]),
                                   "team": laps.loc[laps["driver_code"].eq(code), "team_name"].iloc[0]}

    data = {
        "season": season,
        "round": round_number,
        "name": event["race_name"],
        "official_name": event.get("official_name"),
        "location": event["location"],
        "country": event["country"],
        "date": event["event_date"].date().isoformat() if pd.notna(event["event_date"]) else None,
        "sprint_weekend": bool(event["is_sprint_weekend"]),
        "drivers": round_drivers or drivers,
        "track": track_outline(season, round_number, 260),
        "results": {"race": results_for("fact_race_results"), "sprint": results_for("fact_sprint_results")},
        "qualifying": records(quali, ["position", "driver_code", "full_name", "team_name", "q1_s", "q2_s", "q3_s",
                                      "best_s", "gap_to_pole_s"]),
        "sessions": sessions,
        "weather_series": weather_series,
        "strategy": {
            **strategy_model(season, round_number, race_laps, stints, pits, circuit),
            "wet": bool(sessions.get("race", {}).get("weather") and sessions["race"]["weather"].get("rain"))
            or bool(race_laps.get("compound", pd.Series(dtype=str)).isin(["INTERMEDIATE", "WET"]).any()),
        },
        "has_replay": (BRONZE_ROOT / f"season={season}" / f"round={round_number:02d}" / "openf1" / "race_positions.parquet").exists(),
        "has_quali_telemetry": (BRONZE_ROOT / f"season={season}" / f"round={round_number:02d}" / "openf1" / "qualifying_telemetry.parquet").exists(),
        "has_3d": (BRONZE_ROOT / f"season={season}" / f"round={round_number:02d}" / "openf1" / "track_elevation.parquet").exists(),
    }
    return write_json(SITE_DATA / str(season) / f"{round_number:02d}" / "race.json", data)


# --------------------------------------------------------------------------- replay

def export_replay(season: int, round_number: int) -> int:
    base = BRONZE_ROOT / f"season={season}" / f"round={round_number:02d}" / "openf1"
    path = base / "race_positions.parquet"
    if not path.exists():
        return 0
    positions = pd.read_parquet(path)
    drivers = pd.read_parquet(base / "race_drivers.parquet") if (base / "race_drivers.parquet").exists() else pd.DataFrame()
    codes = dict(zip(drivers.get("driver_number", []), drivers.get("name_acronym", [])))
    meta = json.loads((base / "meta.json").read_text())
    t0 = pd.Timestamp(meta["sessions"]["race"]["date_start"]).tz_convert("UTC")

    # Lap end times (seconds since session start) let the replay show the lap counter,
    # live positions and gaps.
    laps = read_gold(season, "fact_laps")
    laps = laps[laps["round"].eq(round_number) & laps["session_type"].eq("race")]
    lap_ends = {}
    race_start = None
    for code, group in laps.sort_values("lap_number").groupby("driver_code"):
        starts = (pd.to_datetime(group["lap_start"]).dt.tz_localize("UTC") - t0).dt.total_seconds()
        ends = (pd.to_datetime(group["lap_end"]).dt.tz_localize("UTC") - t0).dt.total_seconds()
        # Lap 1 has no official lap time; it ends when lap 2 starts.
        ends = ends.fillna(starts.shift(-1).reset_index(drop=True).set_axis(ends.index))
        first_start = starts.iloc[0] if len(starts) else None
        if first_start is not None and not math.isnan(first_start):
            race_start = first_start if race_start is None else min(race_start, first_start)
        lap_ends[code] = ends.round(2).tolist()

    race_end = max((max([e for e in v if e is not None and not math.isnan(e)], default=0) for v in lap_ends.values()), default=None)
    start = (race_start or 0) - 60
    end = (race_end or positions["t"].max()) + 60
    positions = positions[(positions["t"] >= start) & (positions["t"] <= end)]

    cars = {}
    for number, group in positions.groupby("driver_number"):
        group = group.sort_values("t")
        code = codes.get(number, str(number))
        cars[code] = {
            "t0": float(group["t"].iloc[0]),
            "x": group["x"].round().astype(int).tolist(),
            "y": group["y"].round().astype(int).tolist(),
        }

    race_control_path = base / "race_race_control.parquet"
    events = []
    if race_control_path.exists():
        rc = pd.read_parquet(race_control_path)
        rc = rc[rc["category"].isin(["SafetyCar", "Flag"]) & ~rc["flag"].isin(["BLUE"])]
        for row in rc.itertuples():
            t = (pd.Timestamp(row.date).tz_convert("UTC") - t0).total_seconds()
            if start <= t <= end:
                events.append({"t": t, "message": row.message, "flag": row.flag, "category": row.category})

    circuit = load_circuit(season, round_number)
    data = {
        "step": 1.0,
        "start": start,
        "end": end,
        "race_start": race_start,
        "cars": cars,
        "lap_ends": lap_ends,
        "events": events,
        "track": {"x": circuit.get("x", []), "y": circuit.get("y", [])},
        "corners": [{"n": f"{c['number']}{c.get('letter') or ''}", "x": c["x"], "y": c["y"]}
                    for c in circuit.get("corners", [])],
        "rotation": circuit.get("rotation", 0),
    }
    return write_json(SITE_DATA / str(season) / f"{round_number:02d}" / "replay.json", data)


# --------------------------------------------------------------------------- qualifying

def resample_lap(lap: pd.DataFrame, step: float = QUALI_DISTANCE_STEP_M) -> dict:
    lap = lap.sort_values("time_s").drop_duplicates("time_s")
    distance = lap["distance_m"].to_numpy(dtype=float)
    time_s = lap["time_s"].to_numpy(dtype=float)
    # Distance starts at the line: rebase it to the distance at time 0.
    distance = distance - np.interp(0.0, time_s, distance)
    keep = distance >= 0
    distance, lap = distance[keep], lap[keep]
    grid = np.arange(0, distance.max(), step)

    def channel(name, decimals=1):
        values = pd.to_numeric(lap[name], errors="coerce").to_numpy(dtype=float)
        if np.isnan(values).all():
            return []
        valid = ~np.isnan(values)
        return np.round(np.interp(grid, distance[valid], values[valid]), decimals).tolist()

    return {
        "lap_time": float(lap["lap_time_s"].iloc[0]),
        "lap": int(lap["lap_number"].iloc[0]),
        "d": grid.tolist(),
        "t": channel("time_s", 3),
        "speed": channel("speed", 0),
        "throttle": channel("throttle", 0),
        "brake": channel("brake", 0),
        "gear": channel("n_gear", 0),
        "rpm": channel("rpm", 0),
        "drs": channel("drs", 0) if "drs" in lap else [],
        "x": channel("x", 0),
        "y": channel("y", 0),
    }


def export_quali(season: int, round_number: int) -> int:
    base = BRONZE_ROOT / f"season={season}" / f"round={round_number:02d}" / "openf1"
    path = base / "qualifying_telemetry.parquet"
    if not path.exists():
        return 0
    telemetry = pd.read_parquet(path)
    laps = {}
    for code, lap in telemetry.groupby("driver_code"):
        if len(lap) < 50:
            continue
        laps[code] = resample_lap(lap)
    circuit = load_circuit(season, round_number)
    data = {
        "step_m": QUALI_DISTANCE_STEP_M,
        "laps": laps,
        "corners": [{"n": f"{c['number']}{c.get('letter') or ''}", "x": c["x"], "y": c["y"],
                     "d": c.get("distance")} for c in circuit.get("corners", [])],
        "rotation": circuit.get("rotation", 0),
    }
    return write_json(SITE_DATA / str(season) / f"{round_number:02d}" / "quali.json", data)


# --------------------------------------------------------------------------- 3D track

def export_track3d(season: int, round_number: int, step_m: float = 12.0) -> int:
    """Closed 3D centre line of the track (metres) from the fastest qualifying lap."""
    path = BRONZE_ROOT / f"season={season}" / f"round={round_number:02d}" / "openf1" / "track_elevation.parquet"
    if not path.exists():
        return 0
    lap = pd.read_parquet(path).sort_values("time_s")
    xyz = lap[["x", "y", "z"]].to_numpy(dtype=float) / 10.0  # OpenF1 units are decimetres
    keep = np.r_[True, np.hypot(*np.diff(xyz[:, :2], axis=0).T) > 0.5]
    xyz = xyz[keep]
    if len(xyz) < 50:
        return 0
    seg = np.hypot(*np.diff(xyz[:, :2], axis=0).T)
    dist = np.r_[0, np.cumsum(seg)]
    grid = np.arange(0, dist[-1], step_m)
    out = np.column_stack([np.interp(grid, dist, xyz[:, i]) for i in range(3)])
    # Smooth the GPS noise, wrapping round the lap.
    kernel = np.ones(5) / 5
    padded = np.vstack([out[-2:], out, out[:2]])
    out = np.column_stack([np.convolve(padded[:, i], kernel, mode="valid") for i in range(3)])
    z = out[:, 2]
    z = np.convolve(np.r_[z[-4:], z, z[:4]], np.ones(9) / 9, mode="valid")
    circuit = load_circuit(season, round_number)
    data = {
        "x": np.round(out[:, 0], 1).tolist(),
        "y": np.round(out[:, 1], 1).tolist(),
        "z": np.round(z - z.min(), 1).tolist(),
        "length_m": round(float(dist[-1])),
        "rotation": circuit.get("rotation", 0),
        "corners": [{"n": f"{c['number']}{c.get('letter') or ''}", "x": c["x"] / 10.0, "y": c["y"] / 10.0}
                    for c in circuit.get("corners", [])],
    }
    return write_json(SITE_DATA / str(season) / f"{round_number:02d}" / "track3d.json", data)


# --------------------------------------------------------------------------- main

def export(seasons: list[int]) -> None:
    index = []
    for season in seasons:
        summary = export_season(season)
        drivers = driver_info(season)
        index.append(summary)
        for event in summary["calendar"]:
            if not event["has_results"]:
                continue
            round_number = event["round"]
            sizes = [
                export_race(season, round_number, drivers),
                export_replay(season, round_number),
                export_quali(season, round_number),
                export_track3d(season, round_number),
            ]
            print(f"{season} R{round_number:02d}: race {sizes[0] // 1024} KB, replay {sizes[1] // 1024} KB, "
                  f"quali {sizes[2] // 1024} KB")
    write_json(
        SITE_DATA / "index.json",
        {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
         "seasons": sorted(index, key=lambda s: -s["season"])},
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Export JSON data for the static site.")
    parser.add_argument("--season", type=int, action="append", help="Default: every season with Gold data")
    args = parser.parse_args()
    export(args.season or available_seasons())


if __name__ == "__main__":
    main()
