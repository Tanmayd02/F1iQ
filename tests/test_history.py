import gzip
import json

from site_builder import build_history


def result(driver, team, position, grid, points, status="Finished", fastest=False, given="A", family=None, born="1990-01-01"):
    row = {
        "position": str(position), "positionText": str(position) if status == "Finished" else "R", "points": str(points),
        "grid": str(grid), "laps": "50", "status": status,
        "Driver": {"driverId": driver, "givenName": given, "familyName": family or driver.title(), "dateOfBirth": born,
                   "nationality": "British", "code": driver[:3].upper(), "url": f"http://en.wikipedia.org/wiki/{driver}"},
        "Constructor": {"constructorId": team, "name": team.title(), "nationality": "British", "url": f"http://en.wikipedia.org/wiki/{team}"},
    }
    if fastest:
        row["FastestLap"] = {"rank": "1"}
    return row


def race(rnd, date, results):
    return {"round": str(rnd), "raceName": f"Race {rnd}", "date": date,
            "Circuit": {"circuitId": "c", "circuitName": "Circuit", "Location": {"country": "UK"}}, "Results": results}


def write_history(tmp_path, monkeypatch):
    history = tmp_path / "history"
    history.mkdir()
    season = {
        "season": "2000",
        "results": [
            race(1, "2000-03-01", [result("ann", "red", 1, 1, 10, fastest=True), result("bob", "red", 2, 2, 6), result("cat", "blue", 3, 3, 4)]),
            race(2, "2000-04-01", [result("bob", "red", 1, 5, 10), result("ann", "red", 2, 1, 6), result("cat", "blue", 3, 2, 4, status="Engine")]),
        ],
        "sprints": [],
        "driver_standings": [
            {"position": "1", "points": "16", "wins": "1", "Driver": {"driverId": "ann", "familyName": "Ann"}, "Constructors": [{"constructorId": "red", "name": "Red"}]},
            {"position": "2", "points": "16", "wins": "1", "Driver": {"driverId": "bob", "familyName": "Bob"}, "Constructors": [{"constructorId": "red", "name": "Red"}]},
            {"position": "3", "points": "8", "wins": "0", "Driver": {"driverId": "cat", "familyName": "Cat"}, "Constructors": [{"constructorId": "blue", "name": "Blue"}]},
        ],
        "constructor_standings": [],
    }
    (history / "2000.json.gz").write_bytes(gzip.compress(json.dumps(season).encode()))
    monkeypatch.setattr(build_history, "HISTORY", history)
    monkeypatch.setattr(build_history, "SITE", tmp_path / "site")
    return tmp_path / "site"


def test_profiles_and_history(tmp_path, monkeypatch):
    site = write_history(tmp_path, monkeypatch)
    build_history.main()
    ann = json.loads((site / "people" / "driver" / "ann.json").read_text())
    assert ann["stats"]["starts"] == 2
    assert ann["stats"]["wins"] == 1
    assert ann["stats"]["poles"] == 2
    assert ann["stats"]["fastest_laps"] == 1
    assert ann["titles"] == [2000]
    assert ann["wiki"] == "ann"
    assert any("hat-trick" in f for f in ann["facts"])
    bob = json.loads((site / "people" / "driver" / "bob.json").read_text())
    assert any("Won from P5" in f for f in bob["facts"])
    red = json.loads((site / "people" / "team" / "red.json").read_text())
    assert red["stats"]["one_twos"] == 2
    assert red["stats"]["wins"] == 2
    index = json.loads((site / "history" / "index.json").read_text())
    assert index["seasons"][0]["champion"] == "A Ann"
    season = json.loads((site / "history" / "2000.json").read_text())
    assert [p["id"] for p in season["races"][0]["podium"]] == ["ann", "bob", "cat"]


def test_classified_status():
    assert build_history.classified({"positionText": "3"})
    assert not build_history.classified({"positionText": "R"})
