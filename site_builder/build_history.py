"""Build history, driver and team profile data for the site from the Jolpica dump.

Reads data/history/{season}.json.gz (see ingestion/ingest_history.py) and writes
(bios and photos are loaded from Wikipedia in the browser, by page title):

  site/data/history/index.json          every season: champions, races
  site/data/history/{season}.json       race winners and podiums, final standings
  site/data/people/drivers.json         every driver with headline career stats
  site/data/people/driver/{id}.json     full career, facts, bio, photo
  site/data/people/teams.json           every constructor with headline stats
  site/data/people/team/{id}.json       full history, facts, bio, photo
"""
from __future__ import annotations

import gzip
import json
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HISTORY = ROOT / "data" / "history"
SITE = ROOT / "site" / "data"


def load_seasons() -> list[dict]:
    paths = sorted(HISTORY.glob("*.json.gz"), key=lambda p: int(p.name.split(".")[0]))
    seasons = [json.loads(gzip.decompress(p.read_bytes())) for p in paths]
    for season in seasons:
        season["season"] = int(season["season"])
    return seasons


def age_on(birth: str | None, day: str) -> float | None:
    if not birth:
        return None
    b = date.fromisoformat(birth)
    d = date.fromisoformat(day)
    return (d - b).days / 365.25


def ordinal(n: int) -> str:
    suffix = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"


def classified(row: dict) -> bool:
    return row.get("positionText", "").isdigit()


def flatten(seasons: list[dict]) -> tuple[list[dict], dict, dict]:
    """One row per driver per race, plus driver and constructor info."""
    rows, drivers, teams = [], {}, {}
    for season in seasons:
        sprint_points = defaultdict(float)
        for race in season["sprints"]:
            for r in race["SprintResults"]:
                sprint_points[(race["round"], r["Driver"]["driverId"])] += float(r.get("points", 0))
        for race in season["results"]:
            winner_time = None
            for r in race["Results"]:
                d = r["Driver"]
                c = r["Constructor"]
                drivers[d["driverId"]] = d
                teams[c["constructorId"]] = c
                if r["position"] == "1":
                    winner_time = r.get("Time", {}).get("millis")
                rows.append({
                    "season": season["season"],
                    "round": int(race["round"]),
                    "race": race["raceName"],
                    "date": race["date"],
                    "circuit": race["Circuit"]["circuitName"],
                    "circuit_id": race["Circuit"]["circuitId"],
                    "country": race["Circuit"]["Location"]["country"],
                    "driver": d["driverId"],
                    "team": c["constructorId"],
                    "grid": int(r.get("grid") or 0),
                    "position": int(r["position"]),
                    "classified": classified(r),
                    "points": float(r.get("points", 0)) + sprint_points.get((race["round"], d["driverId"]), 0),
                    "status": r.get("status", ""),
                    "fastest_lap": r.get("FastestLap", {}).get("rank") == "1",
                    "laps": int(r.get("laps") or 0),
                })
    return rows, drivers, teams


def champions(seasons: list[dict]) -> tuple[dict, dict]:
    drivers, teams = {}, {}
    for season in seasons:
        if season["season"] < date.today().year or _season_complete(season):
            if season["driver_standings"]:
                drivers[season["season"]] = season["driver_standings"][0]["Driver"]["driverId"]
            if season["constructor_standings"]:
                teams[season["season"]] = season["constructor_standings"][0]["Constructor"]["constructorId"]
    return drivers, teams


def _season_complete(season: dict) -> bool:
    races = season["results"]
    return bool(races) and date.fromisoformat(races[-1]["date"]) < date.today() and len(races) >= 20


def wiki_title(url: str | None) -> str | None:
    if not url or "/wiki/" not in url:
        return None
    from urllib.parse import unquote
    return unquote(url.split("/wiki/", 1)[1]).replace("_", " ")


def driver_facts(did: str, info: dict, races: list[dict], rows_by_race: dict, titles: list[int], records: dict) -> list[str]:
    facts = []
    name = f"{info['givenName']} {info['familyName']}"
    wins = [r for r in races if r["position"] == 1]
    starts = len(races)
    if titles:
        label = "World Champion" if len(titles) == 1 else f"{len(titles)}-time World Champion"
        facts.append(f"{label} ({', '.join(map(str, titles))}).")
    if wins:
        first = wins[0]
        age = age_on(info.get("dateOfBirth"), first["date"])
        text = f"First win: {first['season']} {first['race']}"
        if age:
            text += f", aged {age:.0f}"
        text += f", in their {ordinal(races.index(first) + 1)} start."
        facts.append(text)
        circuits = Counter(r["circuit"] for r in wins).most_common(1)[0]
        if circuits[1] >= 2:
            facts.append(f"Most successful track: {circuits[0]}, with {circuits[1]} wins.")
        furthest = max(wins, key=lambda r: r["grid"] or 0)
        if furthest["grid"] and furthest["grid"] >= 5:
            facts.append(f"Won from P{furthest['grid']} on the grid at the {furthest['season']} {furthest['race']}.")
        streak = best = 0
        for r in races:
            streak = streak + 1 if r["position"] == 1 else 0
            best = max(best, streak)
        if best >= 3:
            facts.append(f"Longest winning streak: {best} races in a row.")
        hat_tricks = sum(1 for r in wins if r["grid"] == 1 and r["fastest_lap"])
        if hat_tricks:
            facts.append(f"{hat_tricks} hat-trick{'s' if hat_tricks > 1 else ''} (pole, win and fastest lap in one race).")
    elif starts >= 20:
        best = min((r["position"] for r in races if r["classified"]), default=None)
        if best:
            facts.append(f"Best finish: P{best} in {starts} starts.")
    for key, label in (("youngest_winner", "youngest race winner"), ("oldest_winner", "oldest race winner"), ("youngest_starter", "youngest driver to start a race")):
        rank = records[key].get(did)
        if rank and rank <= 10:
            facts.append(f"The {ordinal(rank)} {label} in F1 history." if rank > 1 else f"The {label} in F1 history.")
    for key, label in (("wins", "wins"), ("podiums", "podiums"), ("starts", "starts"), ("poles", "pole positions")):
        rank = records[key].get(did)
        if rank and rank <= 10:
            facts.append(f"{ordinal(rank)} on the all-time list for {label}." if rank > 1 else f"Holds the all-time record for {label}.")
    # Teammate record
    ahead = behind = 0
    for r in races:
        mates = [m for m in rows_by_race[(r["season"], r["round"])] if m["team"] == r["team"] and m["driver"] != did]
        for m in mates:
            if r["classified"] and m["classified"]:
                if r["position"] < m["position"]:
                    ahead += 1
                else:
                    behind += 1
    if ahead + behind >= 10:
        facts.append(f"Finished ahead of a teammate {ahead} times out of {ahead + behind} when both were classified.")
    team_names = list(dict.fromkeys(r["team_name"] for r in races))
    if len(team_names) > 1:
        facts.append(f"Raced for {len(team_names)} teams: {', '.join(team_names)}.")
    points = sum(r["points"] for r in races)
    if points and not wins:
        facts.append(f"Scored {points:g} career points.")
    return facts[:9]


def rank_map(values: dict[str, float], reverse: bool = True, minimum: float = 1) -> dict[str, int]:
    ordered = sorted(((v, k) for k, v in values.items() if v is not None and (not reverse or v >= minimum)), reverse=reverse)
    out, last, rank = {}, None, 0
    for i, (v, k) in enumerate(ordered):
        if v != last:
            rank = i + 1
            last = v
        out[k] = rank
    return out


def main() -> None:
    seasons = load_seasons()
    if not seasons:
        print("No history downloaded. Run ingestion/ingest_history.py first.")
        return
    rows, drivers, teams = flatten(seasons)
    champ_drivers, champ_teams = champions(seasons)
    rows_by_race = defaultdict(list)
    for r in rows:
        r["team_name"] = teams[r["team"]]["name"]
        rows_by_race[(r["season"], r["round"])].append(r)
    by_driver = defaultdict(list)
    by_team = defaultdict(list)
    for r in rows:
        by_driver[r["driver"]].append(r)
        by_team[r["team"]].append(r)

    # All-time records used for fun facts
    first_win, first_start, last_win = {}, {}, {}
    for did, races in by_driver.items():
        birth = drivers[did].get("dateOfBirth")
        wins = [r for r in races if r["position"] == 1]
        first_start[did] = age_on(birth, races[0]["date"])
        if wins:
            first_win[did] = age_on(birth, wins[0]["date"])
            last_win[did] = age_on(birth, wins[-1]["date"])
    records = {
        "youngest_winner": rank_map(first_win, reverse=False),
        "oldest_winner": rank_map(last_win, reverse=True, minimum=0),
        "youngest_starter": rank_map(first_start, reverse=False),
        "wins": rank_map({d: sum(r["position"] == 1 for r in rs) for d, rs in by_driver.items()}),
        "podiums": rank_map({d: sum(r["position"] <= 3 for r in rs) for d, rs in by_driver.items()}),
        "starts": rank_map({d: len(rs) for d, rs in by_driver.items()}),
        "poles": rank_map({d: sum(r["grid"] == 1 for r in rs) for d, rs in by_driver.items()}),
    }

    standings_pos = defaultdict(dict)
    team_standings_pos = defaultdict(dict)
    for season in seasons:
        for s in season["driver_standings"]:
            standings_pos[s["Driver"]["driverId"]][season["season"]] = {"position": int(s.get("position") or 0), "points": float(s["points"]), "wins": int(s["wins"])}
        for s in season["constructor_standings"]:
            team_standings_pos[s["Constructor"]["constructorId"]][season["season"]] = {"position": int(s.get("position") or 0), "points": float(s["points"]), "wins": int(s["wins"])}

    out_people = SITE / "people"
    (out_people / "driver").mkdir(parents=True, exist_ok=True)
    (out_people / "team").mkdir(parents=True, exist_ok=True)
    driver_index = []
    for did, races in by_driver.items():
        info = drivers[did]
        titles = sorted(int(s) for s, c in champ_drivers.items() if c == did)
        seasons_raced = sorted({r["season"] for r in races})
        stats = {
            "starts": len(races),
            "wins": sum(r["position"] == 1 for r in races),
            "podiums": sum(r["position"] <= 3 for r in races),
            "poles": sum(r["grid"] == 1 for r in races),
            "fastest_laps": sum(r["fastest_lap"] for r in races),
            "points": round(sum(r["points"] for r in races), 1),
            "titles": len(titles),
            "first_season": seasons_raced[0],
            "last_season": seasons_raced[-1],
        }
        name = f"{info['givenName']} {info['familyName']}"
        last_team = races[-1]["team"]
        driver_index.append({
            "id": did, "name": name, "code": info.get("code"), "number": info.get("permanentNumber"),
            "nationality": info.get("nationality"), "team": last_team, "team_name": teams[last_team]["name"],
            "wiki": wiki_title(info.get("url")), **stats,
        })
        per_season = []
        for season in seasons_raced:
            sr = [r for r in races if r["season"] == season]
            per_season.append({
                "season": season,
                "teams": list(dict.fromkeys(r["team_name"] for r in sr)),
                "team_ids": list(dict.fromkeys(r["team"] for r in sr)),
                "starts": len(sr), "wins": sum(r["position"] == 1 for r in sr), "podiums": sum(r["position"] <= 3 for r in sr),
                "poles": sum(r["grid"] == 1 for r in sr),
                **{f"champ_{k}": v for k, v in standings_pos[did].get(season, {}).items()},
            })
        wins = [{"season": r["season"], "round": r["round"], "race": r["race"], "team": r["team_name"], "grid": r["grid"]} for r in races if r["position"] == 1]
        profile = {
            "id": did, "name": name, "code": info.get("code"), "number": info.get("permanentNumber"),
            "nationality": info.get("nationality"), "born": info.get("dateOfBirth"),
            "wikipedia": info.get("url"), "wiki": wiki_title(info.get("url")),
            "stats": stats, "titles": titles, "seasons": per_season, "wins": wins,
            "facts": driver_facts(did, info, races, rows_by_race, titles, records),
            "teammates": sorted({m["driver"] for r in races for m in rows_by_race[(r["season"], r["round"])] if m["team"] == r["team"] and m["driver"] != did}),
        }
        (out_people / "driver" / f"{did}.json").write_text(json.dumps(profile, separators=(",", ":")))
    names = {d["id"]: d["name"] for d in driver_index}
    driver_index.sort(key=lambda d: (-d["last_season"], -d["wins"], -d["points"]))
    (out_people / "drivers.json").write_text(json.dumps({"drivers": driver_index}, separators=(",", ":")))

    team_index = []
    for tid, races in by_team.items():
        info = teams[tid]
        titles = sorted(int(s) for s, c in champ_teams.items() if c == tid)
        race_keys = sorted({(r["season"], r["round"]) for r in races})
        wins = [r for r in races if r["position"] == 1]
        one_twos = sum(1 for key in race_keys if {r["position"] for r in rows_by_race[key] if r["team"] == tid} >= {1, 2})
        driver_wins = Counter(r["driver"] for r in wins)
        driver_starts = Counter(r["driver"] for r in races)
        seasons_raced = sorted({r["season"] for r in races})
        stats = {
            "entries": len(race_keys), "wins": len(wins), "podiums": sum(r["position"] <= 3 for r in races),
            "poles": sum(1 for key in race_keys if any(r["grid"] == 1 for r in rows_by_race[key] if r["team"] == tid)),
            "one_twos": one_twos, "points": round(sum(r["points"] for r in races), 1), "titles": len(titles),
            "drivers": len(driver_starts), "first_season": seasons_raced[0], "last_season": seasons_raced[-1],
            "driver_titles": sum(1 for s, d in champ_drivers.items() if any(r["season"] == s and r["driver"] == d for r in races)),
        }
        facts = []
        if titles:
            facts.append(f"{len(titles)} Constructors' Championship{'s' if len(titles) > 1 else ''} ({', '.join(map(str, titles))}).")
        if stats["driver_titles"]:
            facts.append(f"Its drivers have won the Drivers' Championship {stats['driver_titles']} time{'s' if stats['driver_titles'] > 1 else ''}.")
        if wins:
            facts.append(f"First win: {wins[0]['season']} {wins[0]['race']} with {names[wins[0]['driver']]}.")
            top = driver_wins.most_common(1)[0]
            facts.append(f"Most wins for the team: {names[top[0]]} with {top[1]}.")
        if one_twos:
            facts.append(f"{one_twos} one-two finish{'es' if one_twos > 1 else ''}.")
        loyal = driver_starts.most_common(1)[0]
        facts.append(f"Most starts for the team: {names[loyal[0]]} with {loyal[1]}.")
        best_season = max(seasons_raced, key=lambda s: (sum(1 for r in wins if r["season"] == s), team_standings_pos[tid].get(s, {}).get("points", 0)))
        bw = sum(1 for r in wins if r["season"] == best_season)
        if bw >= 2:
            facts.append(f"Best season by wins: {best_season}, with {bw} wins.")
        if len(seasons_raced) > 1:
            facts.append(f"Raced in {len(seasons_raced)} seasons, from {seasons_raced[0]} to {seasons_raced[-1]}, with {stats['drivers']} different drivers.")
        else:
            facts.append(f"{seasons_raced[0]} is its only season, with {stats['drivers']} drivers.")
        per_season = []
        for season in seasons_raced:
            sr = [r for r in races if r["season"] == season]
            per_season.append({
                "season": season, "drivers": [names[d] for d in dict.fromkeys(r["driver"] for r in sr)],
                "driver_ids": list(dict.fromkeys(r["driver"] for r in sr)),
                "wins": sum(r["position"] == 1 for r in sr), "podiums": sum(r["position"] <= 3 for r in sr),
                **{f"champ_{k}": v for k, v in team_standings_pos[tid].get(season, {}).items()},
            })
        team_index.append({"id": tid, "name": info["name"], "nationality": info.get("nationality"), "wiki": wiki_title(info.get("url")), **stats})
        profile = {
            "id": tid, "name": info["name"], "nationality": info.get("nationality"), "wikipedia": info.get("url"),
            "wiki": wiki_title(info.get("url")), "stats": stats, "titles": titles, "facts": facts,
            "seasons": per_season,
            "top_drivers": [{"id": d, "name": names[d], "wins": driver_wins.get(d, 0), "starts": n} for d, n in sorted(driver_starts.items(), key=lambda x: (-driver_wins.get(x[0], 0), -x[1]))[:12]],
        }
        (out_people / "team" / f"{tid}.json").write_text(json.dumps(profile, separators=(",", ":")))
    team_index.sort(key=lambda t: (-t["last_season"], -t["titles"], -t["wins"]))
    (out_people / "teams.json").write_text(json.dumps({"teams": team_index}, separators=(",", ":")))

    out_history = SITE / "history"
    out_history.mkdir(parents=True, exist_ok=True)
    index = []
    for season in seasons:
        s = season["season"]
        races = []
        for race in season["results"]:
            res = sorted(race["Results"], key=lambda r: int(r["position"]))
            races.append({
                "round": int(race["round"]), "name": race["raceName"], "date": race["date"],
                "circuit": race["Circuit"]["circuitName"], "country": race["Circuit"]["Location"]["country"],
                "podium": [{"id": r["Driver"]["driverId"], "name": names[r["Driver"]["driverId"]], "team": r["Constructor"]["name"], "team_id": r["Constructor"]["constructorId"]} for r in res[:3]],
                "pole": next((names[r["Driver"]["driverId"]] for r in race["Results"] if r.get("grid") == "1"), None),
            })
        payload = {
            "season": int(s), "races": races,
            "drivers": [{"position": int(x.get("position") or 0), "id": x["Driver"]["driverId"], "name": names.get(x["Driver"]["driverId"], x["Driver"]["familyName"]),
                         "team": (x["Constructors"] or [{}])[-1].get("name"), "team_id": (x["Constructors"] or [{}])[-1].get("constructorId"),
                         "points": float(x["points"]), "wins": int(x["wins"])} for x in season["driver_standings"]],
            "teams": [{"position": int(x.get("position") or 0), "id": x["Constructor"]["constructorId"], "name": x["Constructor"]["name"],
                       "points": float(x["points"]), "wins": int(x["wins"])} for x in season["constructor_standings"]],
        }
        (out_history / f"{s}.json").write_text(json.dumps(payload, separators=(",", ":")))
        index.append({
            "season": int(s), "races": len(races),
            "champion": names.get(champ_drivers.get(s)), "champion_id": champ_drivers.get(s),
            "team_champion": teams.get(champ_teams.get(s), {}).get("name"), "team_champion_id": champ_teams.get(s),
            "leader": payload["drivers"][0]["name"] if payload["drivers"] else None,
        })
    (out_history / "index.json").write_text(json.dumps({"seasons": index[::-1]}, separators=(",", ":")))
    print(f"History: {len(seasons)} seasons, {len(driver_index)} drivers, {len(team_index)} teams")


if __name__ == "__main__":
    main()
