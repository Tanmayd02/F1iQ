import pytest

from transformations.build_silver_results import result_group


@pytest.mark.parametrize(
    "classified, status, expected",
    [
        ("1", "Finished", "finished"),
        ("12", "Lapped", "finished"),
        ("15", "+1 Lap", "finished"),
        ("R", "Retired", "dnf"),
        ("N", "Retired", "dnf"),
        ("D", "Disqualified", "dsq"),
        ("E", "Excluded", "dsq"),
        ("W", "Did not start", "dns"),
        ("", "Lapped", "finished"),
        ("", "Engine", "dnf"),
    ],
)
def test_result_group(classified, status, expected):
    assert result_group(classified, status) == expected


def test_lapped_finishers_are_not_dnf(silver_tables):
    _, results = silver_tables
    lapped = results[results["status"].isin(["Lapped", "+1 Lap"])]
    assert not lapped.empty
    assert not lapped["dnf_flag"].any()


def test_only_retirements_are_dnf(silver_tables):
    _, results = silver_tables
    dnfs = results[results["dnf_flag"]]
    assert set(dnfs["classified_position"]) == {"R"}


def test_events_are_in_round_order(silver_tables):
    events, results = silver_tables
    assert events["round"].tolist() == [1, 2]
    assert events["race_name"].tolist() == ["Zandvoort Grand Prix", "Abu Dhabi Grand Prix"]
    assert results["round"].is_monotonic_increasing
    assert events["is_sprint_weekend"].tolist() == [False, True]


def test_results_complete():
    import pandas as pd

    from ingestion.ingest_season import results_complete

    assert not results_complete(None)
    assert not results_complete(pd.DataFrame())
    assert not results_complete(pd.DataFrame({"Abbreviation": ["VER"], "Position": [1.0], "Points": [float("nan")]}))
    assert results_complete(pd.DataFrame({"Abbreviation": ["VER"], "Position": [1.0], "Points": [25.0]}))
