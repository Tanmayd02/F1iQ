import pytest
from fastapi.testclient import TestClient

from backend import main
from transformations import build_gold_results as gold


@pytest.fixture
def client(tmp_path, monkeypatch, silver_tables):
    events, results = silver_tables
    out = tmp_path / "season=2025"
    out.mkdir()
    for name, frame in gold.build_all(events, results).items():
        gold.write_table(frame, out, name)
    monkeypatch.setattr(main, "GOLD_ROOT", tmp_path)
    return TestClient(main.app)


def test_seasons(client):
    assert client.get("/seasons").json() == [2025]


def test_races_in_round_order(client):
    races = client.get("/seasons/2025/races").json()
    assert [race["round"] for race in races] == [1, 2]


def test_driver_standings(client):
    standings = client.get("/seasons/2025/driver-standings").json()
    assert standings[0]["driver_id"] == "bbb"
    assert standings[0]["total_points"] == 50


def test_race_and_sprint_results(client):
    race = client.get("/seasons/2025/races/abu_dhabi_grand_prix/results").json()
    assert [r["driver_code"] for r in race] == ["BBB", "AAA", "CCC"]
    sprint = client.get("/seasons/2025/races/abu_dhabi_grand_prix/sprint-results").json()
    assert sprint[0]["driver_code"] == "CCC"


def test_missing_race_is_404(client):
    assert client.get("/seasons/2025/races/nope/results").status_code == 404
    assert client.get("/seasons/1999/driver-standings").status_code == 404
