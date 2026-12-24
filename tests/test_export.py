import math

import numpy as np
import pandas as pd

from site_builder import export_site_data as export


def test_clean_makes_json_safe():
    data = export.clean({"a": float("nan"), "b": np.int64(3), "c": [np.float64(1.23456), None], "d": np.bool_(True)})
    assert data == {"a": None, "b": 3, "c": [1.235, None], "d": True}


def test_resample_lap_starts_at_the_line():
    time_s = np.arange(-1, 10, 0.25)
    lap = pd.DataFrame(
        {
            "time_s": time_s,
            "distance_m": (time_s + 1) * 50,  # 50 m/s, counted from 1 s before the line
            "lap_time_s": 9.0,
            "lap_number": 3,
            "speed": 180.0,
            "throttle": 100.0,
            "brake": 0.0,
            "n_gear": 7.0,
            "rpm": 11000.0,
            "x": time_s * 10,
            "y": 0.0,
        }
    )
    out = export.resample_lap(lap, step=50)
    assert out["d"][:3] == [0.0, 50.0, 100.0]
    assert out["t"][0] == 0.0
    assert math.isclose(out["t"][2], 2.0)


def _race_laps():
    rows = []
    for code, base in (("AAA", 80.0), ("BBB", 81.0)):
        for lap in range(1, 31):
            compound = "MEDIUM" if lap <= 15 else "HARD"
            age = lap if lap <= 15 else lap - 15
            wear = 0.1 if compound == "MEDIUM" else 0.05
            rows.append(
                {
                    "driver_code": code,
                    "lap_number": lap,
                    "compound": compound,
                    "tyre_age": age,
                    "lap_time_s": base + (0.5 if compound == "HARD" else 0) + wear * (age - 1) - 0.03 * (lap - 1),
                    "is_clean": lap not in (1, 15, 16),
                }
            )
    return pd.DataFrame(rows)


def test_strategy_model_recovers_wear_and_pit_loss():
    laps = _race_laps()
    stints = pd.DataFrame(
        {
            "session_type": ["race"] * 4,
            "driver_code": ["AAA", "AAA", "BBB", "BBB"],
            "stint": [1, 2, 1, 2],
            "compound": ["MEDIUM", "HARD", "MEDIUM", "HARD"],
            "laps": [15, 15, 15, 15],
        }
    )
    pits = pd.DataFrame({"lane_duration": [21.0, 23.0]})
    model = export.strategy_model(2026, 1, laps, stints, pits, circuit={})
    assert model["laps"] == 30
    assert math.isclose(model["compounds"]["MEDIUM"]["deg"], 0.1, abs_tol=1e-6)
    assert math.isclose(model["compounds"]["HARD"]["deg"], 0.05, abs_tol=1e-6)
    assert model["pit_loss_s"] == 22.0
    assert model["actual_strategies"]["AAA"] == [{"compound": "MEDIUM", "laps": 15}, {"compound": "HARD", "laps": 15}]
    assert model["driver_base_s"]["BBB"] > model["driver_base_s"]["AAA"]


def test_pit_crews_ignore_sprints_and_rank_by_the_middle_stop(monkeypatch):
    tables = {
        "fact_pit_stops": pd.DataFrame(
            [
                ("race", 1, "AAA", 2.4), ("race", 1, "BBB", 2.6), ("race", 2, "AAA", 31.0),
                ("race", 1, "CCC", 3.0), ("race", 2, "CCC", None), ("sprint", 2, "CCC", 1.9),
            ],
            columns=["session_type", "round", "driver_code", "stop_duration"],
        ),
        "fact_race_results": pd.DataFrame(
            [(r, c, t) for r in (1, 2) for c, t in (("AAA", "Red"), ("BBB", "Red"), ("CCC", "Blue"))],
            columns=["round", "driver_code", "team_name"],
        ),
    }
    monkeypatch.setattr(export, "read_gold", lambda season, name: tables[name])
    crews = export.pit_crews(2026)
    assert [(c["team"], c["stops"], c["median"], c["best"], c["slow"]) for c in crews] == [
        ("Red", 3, 2.6, 2.4, 1),
        ("Blue", 1, 3.0, 3.0, 0),
    ]
