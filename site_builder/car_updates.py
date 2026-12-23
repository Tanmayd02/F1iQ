"""Rebuild site/garage/updates-YEAR.json: every car upgrade the teams declared to the FIA.

Before each Grand Prix the FIA publishes "Car Presentation Submissions", where every team lists the
parts it changed and why. This reads those PDFs into small records that link back to the exact page.

    pip install pdfplumber
    python -m site_builder.car_updates FOLDER [--fetch]

FOLDER holds the PDFs as 2026-01.pdf (year, round). --fetch downloads the missing ones first.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "garage"
FIA = "https://www.fia.com/system/files/decision-document/{}_{}_-_car_presentation_submissions.pdf"

# The FIA's name for each race, in calendar order.
EVENTS = {
    2025: "australian chinese japanese bahrain saudi_arabian miami emilia-romagna monaco spanish canadian austrian british "
          "belgian hungarian dutch italian azerbaijan singapore united_states mexico_city sao_paulo las_vegas qatar abu_dhabi",
    2026: "australian chinese japanese miami canadian monaco barcelona-catalunya austrian british belgian hungarian dutch "
          "italian spanish azerbaijan bahrain_grand_prix_in_malaysia singapore united_states mexico_city sao_paulo las_vegas qatar abu_dhabi",
}
TEAMS = [("mclaren", "mclaren"), ("ferrari", "ferrari"), ("racing bulls|cash app", "racing-bulls"), ("red bull", "red-bull"),
         ("mercedes", "mercedes"), ("aston", "aston-martin"), ("alpine", "alpine"), ("haas", "haas"), ("williams", "williams"),
         ("sauber", "sauber"), (r"\baudi", "audi"), ("cadillac", "cadillac")]

# Which part of the blueprint a declared component belongs to. First match wins.
PARTS = [
    ("diffuser", r"diffuser"), ("rear-wing", r"rear wing|beam|rear brace|rv tail|rear tail|^tail$"),
    ("front-wing", r"front wing|edge wing"), ("nose", r"nose"),
    ("front-suspension", r"front suspension"), ("rear-suspension", r"rear suspension"),
    ("brake-ducts", r"corner|drum|wheel bodywork"), ("floor", r"floor"),
    ("halo", r"halo"), ("cockpit", r"mirror|roll hoop"), ("power-unit", r"tailpipe|exhaust"),
    ("rear-structure", r"impact structure|ris fairing|crash structure"),
    ("sidepods", r"sidepod|coke|engine cover|louvre|bodywork"),
]
# Why the team changed it, using the FIA's own categories.
REASONS = [
    ("load", r"local load"), ("flow", r"flow"), ("drag", r"drag"), ("cooling", r"cooling"), ("balance", r"balance"),
    ("reliability", r"reliab"), ("setup", r"mechanical"), ("structure", r"structur"), ("other", r"."),
]

# Pages the reader can't handle: one slide is a picture, one table has merged cells.
BY_HAND = {
    ("2026-01", "williams"): [
        (1, 10, "Coke/Engine Cover", "Circuit specific - Cooling Range", "New engine cover exit reducing the rear exit area", "Smaller exit panels to optimise the cooling air flow for Melbourne."),
        (2, 10, "Front Wing Endplate", "Performance - Flow Conditioning", "New front wing endplate dive plane geometry", "An alternative profile to the launch car."),
        (3, 10, "Floor", "Performance - Local Load", "New floor winglet and cutout ahead of the rear tyres", ""),
        (4, 10, "Rear Wing", "Performance - Flow Conditioning", "New winglets and rear wing pillar extensions", "Offered as optional parts."),
    ],
    ("2026-04", "ferrari"): [
        (8, 10, "Beam Wing", "Performance - Flow Conditioning", "Updated inboard connection", ""),
        (9, 10, "Rear tail", "Performance - Local Load", "Revised tail devices and profiles", ""),
    ],
}


def pdf_url(event: str) -> str:
    year, number = map(int, event.split("-"))
    slug = EVENTS[year].split()[number - 1]
    return FIA.format(year, slug if "grand_prix" in slug else f"{slug}_grand_prix")


def part_of(component: str) -> str:
    return next((part for part, pattern in PARTS if re.search(pattern, component, re.I)), "other")


def reasons_of(text: str) -> list[str]:
    found = [key for key, pattern in REASONS[:-1] if re.search(pattern, text, re.I)]
    return found or ["other"]


def excerpt(text: str, limit: int = 230) -> str:
    """The team's opening sentence, shortened at a word if it runs long."""
    text = " ".join(text.split()).replace("- ", "-") if "- " in text and " - " not in text else " ".join(text.split())
    first = re.split(r"(?<=[a-z\d)]\.) (?=[A-Z])", text)[0]
    if len(first) <= limit:
        return first
    return first[:limit].rsplit(" ", 1)[0].rstrip(",;:") + "…"


def _team(text: str) -> str | None:
    for line in text.split("\n")[:5]:
        for pattern, team in TEAMS:
            if re.search(pattern, line, re.I):
                return team
    return None


def _crop(page, x0, x1, top, bottom) -> str:
    box = (max(0, x0), max(0, top), min(page.width, x1), min(page.height, bottom))
    return " ".join((page.crop(box).extract_text(x_tolerance=1.5, y_tolerance=3) or "").split())


def read_pdf(path: Path) -> list[dict]:
    """Rows of the tables: number, component, reason, geometric difference, explanation."""
    import pdfplumber

    rows, team = [], None
    with pdfplumber.open(path) as pdf:
        for number, page in enumerate(pdf.pages[1:], 2):
            text = page.extract_text() or ""
            if "resentation" in text[:90]:
                team = _team(text)
                if re.search(r"no updates?\b", text, re.I):
                    continue
            shapes = page.rects + page.lines
            edges = [(r["x0"], r["x1"], (r["top"] + r["bottom"]) / 2) for r in shapes if r["bottom"] - r["top"] < 2 and r["x1"] - r["x0"] > 8]
            columns: list[float] = []
            for x in sorted((r["x0"] + r["x1"]) / 2 for r in shapes if r["x1"] - r["x0"] < 2 and r["bottom"] - r["top"] > 8):
                if not columns or x - columns[-1] > 6:
                    columns.append(x)
            words = page.extract_words()
            for word in words:
                line = [w for w in words if abs(w["top"] - word["top"]) < 4]
                if not re.fullmatch(r"\d{1,2}", word["text"]) or word["x0"] >= 190 or any(w["x0"] < word["x0"] for w in line if abs(w["top"] - word["top"]) < 3):
                    continue
                if any(w["text"] == "Atlassian" for w in line):  # the page number in Williams' footer
                    continue
                y = (word["top"] + word["bottom"]) / 2
                cells = []
                for a, b in zip(columns, columns[1:]):
                    ys = [e[2] for e in edges if (e[0] <= a + 4 and e[1] >= b - 4) or (e[0] >= a - 3 and e[1] <= b + 3 and e[1] - e[0] > .75 * (b - a))]
                    above, below = [v for v in ys if v < y], [v for v in ys if v > y]
                    cells.append(_crop(page, a, b, max(above), min(below)) if above and below else "")
                if len(cells) == 5 and cells[1]:
                    rows.append({"team": team, "n": int(word["text"]), "page": number, "cells": cells[1:]})
    return rows


def record(team: str, n: int, page: int, component: str, reason: str, change: str, why: str) -> dict:
    item = {"team": team, "n": n, "page": page, "component": component[:1].upper() + component[1:], "part": part_of(component),
            "reasons": reasons_of(reason), "change": excerpt(change, 200)}
    if re.search(r"circuit", reason, re.I):
        item["circuit"] = True
    if why and why.lower() != "see above":
        item["why"] = excerpt(why)
    return item


def build(folder: Path, year: int) -> dict:
    rounds = []
    for number in range(1, len(EVENTS[year].split()) + 1):
        event = f"{year}-{number:02}"
        by_hand = {team: items for (e, team), items in BY_HAND.items() if e == event}
        done = {(team, i[0]) for team, items in by_hand.items() for i in items}
        items = [record(r["team"], r["n"], r["page"], *r["cells"]) for r in read_pdf(folder / f"{event}.pdf") if (r["team"], r["n"]) not in done]
        items += [record(team, *i) for team, extra in by_hand.items() for i in extra]
        items.sort(key=lambda i: (i["team"], i["page"], i["n"]))
        rounds.append({"round": number, "url": pdf_url(event), "items": items})
    return {"season": year, "rounds": rounds}


def fetch(folder: Path) -> None:
    for year, names in EVENTS.items():
        for number in range(1, len(names.split()) + 1):
            event = f"{year}-{number:02}"
            path = folder / f"{event}.pdf"
            if not path.exists():
                request = urllib.request.Request(pdf_url(event), headers={"User-Agent": "Mozilla/5.0"})
                try:
                    with urllib.request.urlopen(request, timeout=90) as response:
                        path.write_bytes(response.read())
                except urllib.error.HTTPError as error:
                    print(f"{event}: {error}")


def main() -> None:
    folder = Path(sys.argv[1])
    if "--fetch" in sys.argv:
        folder.mkdir(parents=True, exist_ok=True)
        fetch(folder)
    OUT.mkdir(parents=True, exist_ok=True)
    for year in EVENTS:
        data = build(folder, year)
        (OUT / f"updates-{year}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(year, sum(len(r["items"]) for r in data["rounds"]), "upgrades")


if __name__ == "__main__":
    main()
