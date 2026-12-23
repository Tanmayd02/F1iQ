import pandas as pd

from transformations.build_tracking import build_fact_weather_summary


def test_zero_temperature_samples_are_ignored():
    weather = pd.DataFrame({
        "season": [2026] * 3, "round": [23] * 3, "race_slug": ["abu-dhabi"] * 3, "session_type": ["race"] * 3,
        "air_temperature": [25.4, 0.0, 26.8], "track_temperature": [28.3, 0.0, 32.8],
        "humidity": [50, 50, 50], "wind_speed": [1, 1, 1], "rainfall": [0, 0, 0],
    })
    summary = build_fact_weather_summary(weather).iloc[0]
    assert summary["track_temp_min"] == 28.3
    assert summary["air_temp_min"] == 25.4
    assert summary["track_temp_max"] == 32.8
