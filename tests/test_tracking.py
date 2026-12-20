import numpy as np
import pandas as pd
import pytest

from ingestion import ingest_openf1
from transformations import build_tracking as tracking

T0 = pd.Timestamp("2026-03-08T04:00:00Z")


def iso(seconds: float) -> str:
    return (T0 + pd.Timedelta(seconds=seconds)).isoformat()


@pytest.fixture
def raw_race():
    """Two drivers, 6 laps. Car 1 pits on lap 3 (stop recorded on lap 3); VSC on laps 4-5."""
    laps = []
    for number, base in ((1, 90.0), (2, 91.0)):
        t = 0.0
        for lap in range(1, 7):
            duration = base + (20.0 if (number == 1 and lap == 3) else 0.0) + 0.1 * lap
            laps.append(
                {
                    "driver_number": number,
                    "lap_number": lap,
                    "date_start": iso(t),
                    "lap_duration": None if lap == 1 else duration,
                    "duration_sector_1": 30.0,
                    "duration_sector_2": 30.0 + number,
                    "duration_sector_3": duration - 60.0 - number,
                    "i1_speed": 250 + number,
                    "i2_speed": 260,
                    "st_speed": 300 + number,
                    "is_pit_out_lap": number == 1 and lap == 3,
                }
            )
            t += duration
    raw = {
        "laps": pd.DataFrame(laps),
        "drivers": pd.DataFrame(
            {"driver_number": [1, 2], "name_acronym": ["AAA", "BBB"], "team_name": ["A", "B"], "team_colour": ["f00", "00f"]}
        ),
        "stints": pd.DataFrame(
            {
                "driver_number": [1, 1, 2],
                "stint_number": [1, 2, 1],
                # OpenF1 sometimes puts the stint change a lap or two late.
                "lap_start": [1, 4, 1],
                "lap_end": [3, 6, 6],
                "compound": ["SOFT", "HARD", "MEDIUM"],
                "tyre_age_at_start": [0, 0, 2],
            }
        ),
        # Reported on lap 5, but the timestamp is during lap 3 (the out lap).
        "pit": pd.DataFrame({"driver_number": [1], "lap_number": [5], "date": [iso(90.1 + 90.2 + 5)],
                             "lane_duration": [21.0], "stop_duration": [2.4]}),
        "race_control": pd.DataFrame(
            {
                "date": [iso(300), iso(400)],
                "lap_number": [4, 5],
                "category": ["SafetyCar", "SafetyCar"],
                "flag": [None, None],
                "message": ["VSC DEPLOYED", "VSC ENDING"],
            }
        ),
        "position": pd.DataFrame(
            {"date": [iso(0), iso(0), iso(200)], "driver_number": [1, 2, 1], "position": [1, 2, 2]}
        ),
        "intervals": pd.DataFrame(
            {
                "date": [iso(100), iso(100), iso(500)],
                "driver_number": [1, 2, 2],
                "gap_to_leader": [0.0, "1.5", "+1 LAP"],
                "interval": [0.0, 1.5, 0.8],
            }
        ),
        "weather": pd.DataFrame(),
    }
    return raw


def test_parse_gap_and_laps_down():
    assert tracking.parse_gap("1.25") == 1.25
    assert np.isnan(tracking.parse_gap("+1 LAP"))
    assert np.isnan(tracking.parse_gap(None))
    assert tracking.laps_down("+2 LAPS") == 2
    assert tracking.laps_down("+1 LAP") == 1
    assert tracking.laps_down(3.4) == 0


def test_neutralised_laps():
    messages = pd.DataFrame(
        {
            "date": [iso(1), iso(2), iso(3), iso(4), iso(5)],
            "lap_number": [5, 7, 20, 22, 30],
            "flag": [None, None, None, None, "RED"],
            "message": [
                "SAFETY CAR DEPLOYED",
                "SAFETY CAR IN THIS LAP",
                "VSC DEPLOYED",
                "VSC ENDING",
                "RED FLAG",
            ],
        }
    )
    status = tracking.neutralised_laps(messages)
    assert [status[lap] for lap in (5, 6, 7)] == ["SC", "SC", "SC"]
    assert [status[lap] for lap in (20, 21, 22)] == ["VSC", "VSC", "VSC"]
    assert status[30] == "RED"
    assert 8 not in status


def test_build_session_laps(raw_race):
    laps = tracking.build_session_laps(raw_race, "race")
    car1 = laps[laps["driver_code"].eq("AAA")].set_index("lap_number")

    assert car1.loc[2, "compound"] == "SOFT"
    assert car1.loc[3, "compound"] == "HARD"
    assert car1.loc[3, "tyre_age"] == 1
    assert car1.loc[2, "is_pit_in_lap"]
    assert not car1.loc[3, "is_pit_in_lap"]
    assert car1.loc[3, "is_pit_out_lap"]
    assert car1.loc[4, "track_status"] == "VSC"
    assert car1.loc[6, "track_status"] == "GREEN"

    car2 = laps[laps["driver_code"].eq("BBB")].set_index("lap_number")
    # Used tyres: two laps old at the start of the stint.
    assert car2.loc[1, "tyre_age"] == 3
    assert car2.loc[6, "laps_down"] == 1
    assert np.isnan(car2.loc[6, "gap_to_leader_s"])
    assert car2.loc[2, "gap_to_leader_s"] == 1.5
    # Position as of the end of the lap.
    assert car1.loc[2, "position"] == 1
    assert car1.loc[3, "position"] == 2


def test_clean_laps_and_summary(raw_race):
    laps = tracking.build_session_laps(raw_race, "race").assign(season=2026, round=1, race_slug="x")
    laps = tracking.mark_clean_laps(laps)
    clean = laps[laps["is_clean"]]
    assert not clean["lap_number"].eq(1).any()
    assert not clean["track_status"].ne("GREEN").any()
    assert not ((clean["driver_code"] == "AAA") & clean["lap_number"].isin([2, 3])).any()

    summary = tracking.build_fact_session_summary(laps).set_index("driver_code")
    assert summary.loc["AAA", "best_s1_s"] == 30.0
    assert summary.loc["AAA", "pit_stops"] == 1
    assert summary.loc["BBB", "top_speed_trap"] == 302
    assert summary.loc["AAA", "ideal_lap_s"] == pytest.approx(
        summary.loc["AAA", ["best_s1_s", "best_s2_s", "best_s3_s"]].sum()
    )
    assert summary["best_lap_gap_s"].min() == 0


def test_pit_stops_have_tyre_change(raw_race):
    laps = tracking.build_session_laps(raw_race, "race").assign(season=2026, round=1, race_slug="x")
    aligned = tracking.align_pits_and_stints(raw_race)
    assert aligned["pit"].loc[0, "lap_number"] == 3
    pits = aligned["pit"].assign(season=2026, round=1, race_slug="x", session_type="race", driver_code="AAA")
    stops = tracking.build_fact_pit_stops(pits, laps)
    assert stops.loc[0, "compound_before"] == "SOFT"
    assert stops.loc[0, "compound_after"] == "HARD"
    assert stops.loc[0, "stop_number"] == 1


def test_degradation_slope_removes_fuel_effect():
    ages = np.arange(1, 11)
    # 0.1 s/lap tyre loss, minus 0.03 s/lap from burning fuel.
    stint = pd.DataFrame(
        {
            "lap_number": ages + 10,
            "tyre_age": ages,
            "lap_time_s": 90 + 0.1 * ages - tracking.FUEL_EFFECT_S_PER_LAP * (ages + 9),
            "is_clean": True,
        }
    )
    assert tracking.degradation_slope(stint) == pytest.approx(0.1)
    assert np.isnan(tracking.degradation_slope(stint.head(3)))


def test_match_meetings_by_name_and_date():
    schedule = pd.DataFrame(
        {
            "RoundNumber": [1, 2],
            "EventName": ["Australian Grand Prix", "Bahrain Grand Prix"],
            "EventDate": pd.to_datetime(["2026-03-08", "2026-10-04"]),
        }
    )
    meetings = pd.DataFrame(
        {
            "meeting_key": [10, 11, 12],
            "meeting_name": ["Australian Grand Prix", "Bahrain Grand Prix", "Bahrain Grand Prix"],
            "date_start": ["2026-03-06T00:00:00+00:00", "2026-04-10T00:00:00+00:00", "2026-10-02T00:00:00+00:00"],
            "is_cancelled": [False, True, False],
        }
    )
    assert ingest_openf1.match_meetings(schedule, meetings) == {1: 10, 2: 12}


def test_resample_locations_shared_grid():
    locations = pd.DataFrame(
        {
            "driver_number": [1, 1, 2, 2],
            "date": [iso(0), iso(2), iso(0.5), iso(2.5)],
            "x": [0.0, 20.0, 100.0, 120.0],
            "y": [0.0, 0.0, 0.0, 0.0],
        }
    )
    out = ingest_openf1.resample_locations(locations, T0)
    car1 = out[out["driver_number"].eq(1)]
    assert car1["t"].tolist() == [0.0, 1.0, 2.0]
    assert car1["x"].tolist() == [0.0, 10.0, 20.0]
    assert out[out["driver_number"].eq(2)]["t"].tolist() == [1.0, 2.0]


def test_merge_lap_telemetry_distance():
    car = pd.DataFrame(
        {
            "date": [iso(s) for s in (0, 1, 2)],
            "speed": [360.0, 360.0, 360.0],
            "throttle": [100, 100, 100],
            "brake": [0, 0, 0],
            "n_gear": [8, 8, 8],
            "rpm": [11000, 11000, 11000],
            "drs": [0, 0, 0],
        }
    )
    location = pd.DataFrame({"date": [iso(0), iso(2)], "x": [0.0, 200.0], "y": [0.0, 0.0]})
    merged = ingest_openf1.merge_lap_telemetry(car, location, T0)
    assert merged["distance_m"].tolist() == [0.0, 100.0, 200.0]
    assert merged["x"].tolist() == [0.0, 100.0, 200.0]


def test_write_parquet_mixed_columns(tmp_path):
    frame = pd.DataFrame({"gap": [1.5, "+1 LAP", None]})
    path = tmp_path / "x.parquet"
    ingest_openf1.write_parquet(frame, path)
    assert pd.read_parquet(path)["gap"].tolist()[:2] == ["1.5", "+1 LAP"]
