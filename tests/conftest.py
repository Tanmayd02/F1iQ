import pandas as pd
import pytest

from transformations import build_silver_results as silver


def bronze_row(code, team, position, classified, status, points, grid=1, laps=50):
    return {
        "DriverNumber": str(abs(hash(code)) % 99),
        "Abbreviation": code,
        "DriverId": code.lower(),
        "TeamName": team.title(),
        "TeamColor": "ff0000",
        "TeamId": team,
        "FirstName": code.title(),
        "LastName": code,
        "FullName": f"{code.title()} {code}",
        "CountryCode": "GBR",
        "Position": position,
        "ClassifiedPosition": classified,
        "GridPosition": grid,
        "Status": status,
        "Points": points,
        "Laps": laps,
    }


@pytest.fixture
def schedule():
    # Deliberately out of alphabetical order: round 1 is "Zandvoort", round 2 is "Abu Dhabi".
    return pd.DataFrame(
        {
            "RoundNumber": [1, 2],
            "EventName": ["Zandvoort Grand Prix", "Abu Dhabi Grand Prix"],
            "OfficialEventName": ["Z GP", "AD GP"],
            "Country": ["Netherlands", "UAE"],
            "Location": ["Zandvoort", "Yas Marina"],
            "EventFormat": ["conventional", "sprint_qualifying"],
            "EventDate": pd.to_datetime(["2025-03-01", "2025-03-15"]),
        }
    )


@pytest.fixture
def silver_tables(schedule):
    events = silver.clean_events(schedule, 2025)
    rows = []

    def add(round_number, session_type, *bronze_rows):
        event = events[events["round"].eq(round_number)].iloc[0]
        for row in bronze_rows:
            row = {silver.COLUMN_MAP.get(k, k): v for k, v in row.items()}
            row.update(season=2025, round=round_number, race_name=event["race_name"],
                       race_slug=event["race_slug"], session_type=session_type)
            rows.append(row)

    add(1, "race",
        bronze_row("AAA", "alpha", 1, "1", "Finished", 25, grid=2),
        bronze_row("BBB", "beta", 2, "2", "Lapped", 18, grid=1),
        bronze_row("CCC", "alpha", 3, "R", "Retired", 0, grid=3, laps=10))
    add(2, "sprint",
        bronze_row("CCC", "alpha", 1, "1", "Finished", 8),
        bronze_row("BBB", "beta", 2, "2", "Finished", 7),
        bronze_row("AAA", "alpha", 3, "3", "Finished", 6))
    add(2, "race",
        bronze_row("BBB", "beta", 1, "1", "Finished", 25),
        bronze_row("AAA", "alpha", 2, "2", "+1 Lap", 18),
        bronze_row("CCC", "alpha", 3, "D", "Disqualified", 0))
    results = silver.clean_results(pd.DataFrame(rows))
    return events, results
