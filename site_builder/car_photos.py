"""Rebuild site/garage/photos.json: freely licensed Commons photos of the 2025 and 2026 cars, with credits.

    python -m site_builder.car_photos [cache.json]

Only names and credits are saved. The pictures themselves load from Wikimedia Commons in the browser.
Commons limits how fast it answers, so allow some minutes.
"""
from __future__ import annotations

import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://commons.wikimedia.org/w/api.php"
AGENT = "F1iQ-site-build/1.0 (https://github.com/Tanmayd02/F1iQ)"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "garage" / "photos.json"
SEASONS = (2025, 2026)

# How each car is written in its Commons category.
CARS = {
    2025: {"mclaren": "MCL39", "mercedes": "W16", "red-bull": "RB21", "ferrari": "SF-25", "williams": "FW47", "racing-bulls": "VCARB 02",
           "aston-martin": "AMR25", "haas": "VF-25", "sauber": "C45", "alpine": "A525"},
    2026: {"mclaren": "MCL40", "mercedes": "W17", "red-bull": "RB22", "ferrari": "SF-26", "williams": "FW48", "racing-bulls": "VCARB 03",
           "aston-martin": "AMR26", "haas": "VF-26", "audi": "R26", "alpine": "A526", "cadillac": "MAC-26"},
}
FREE = re.compile(r"^(CC BY(-SA)? [\d.]+( \w\w)?|CC0|Public domain)$")
WIDTHS = 960  # a photo must be at least this wide


def _ask(params: dict) -> dict:
    data = urllib.parse.urlencode({**params, "format": "json", "formatversion": "2"}).encode()
    for _ in range(60):
        try:
            with urllib.request.urlopen(urllib.request.Request(API, data=data, headers={"User-Agent": AGENT}), timeout=60) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            time.sleep(min(int(error.headers.get("retry-after") or 20), 120) + 1)
    raise RuntimeError("Commons kept asking us to slow down; try again later")


def download() -> dict:
    pages: dict = {}
    for season in SEASONS:
        query = {"action": "query", "generator": "search", "gsrnamespace": "6", "gsrlimit": "50",
                 "gsrsearch": f'deepcategory:"{season} Formula One season cars"', "prop": "imageinfo|categories",
                 "iiprop": "url|size|extmetadata", "iiextmetadatafilter": "Artist|LicenseShortName|LicenseUrl|DateTimeOriginal",
                 "cllimit": "500", "clshow": "!hidden"}
        more: dict = {}
        while True:
            data = _ask({**query, **more})
            for page in data.get("query", {}).get("pages", []):
                entry = pages.setdefault(page["title"], {"categories": []})
                entry["categories"] += [c["title"] for c in page.get("categories", [])]
                if page.get("imageinfo"):
                    entry["info"] = page["imageinfo"][0]
            if "continue" not in data:
                break
            more = data["continue"]
    return pages


def car_of(categories: list[str], season: int) -> str | None:
    """The one car a photo shows. Photos of several cars are left out."""
    text = " | ".join(categories)
    found = [car for car, chassis in CARS[season].items() if re.search(rf"\b{re.escape(chassis)}\b", text)]
    return found[0] if len(found) == 1 else None


def round_of(text: str, day: str, races: list[dict]) -> int | None:
    """The race weekend a photo is from: its date when that falls inside one, or the race it is filed under."""
    if re.match(r"\d{4}-\d\d-\d\d", day):
        taken = time.mktime(time.strptime(day[:10], "%Y-%m-%d"))
        for race in races:
            gap = (time.mktime(time.strptime(race["date"], "%Y-%m-%d")) - taken) / 86400
            if -1.1 < gap < 4.1:
                return race["round"]
    return next((race["round"] for race in races if race["name"].lower() in text.lower()), None)


def select(pages: dict, calendars: dict[int, list[dict]], per_race: int = 3, most: int = 24) -> dict:
    out: dict = {}
    for title, page in pages.items():
        info = page.get("info")
        meta = {k: str(v["value"]) for k, v in (info or {}).get("extmetadata", {}).items()}
        licence = meta.get("LicenseShortName", "")
        if not info or not FREE.match(licence) or info["width"] < WIDTHS or info["width"] < info["height"]:
            continue
        if re.search(r"safety car|sphere|helmet|pit ?wall|crowd|podium|garage|steering", title, re.I):
            continue
        text = " | ".join([title, *page["categories"]])
        years = [s for s in SEASONS if str(s) in text]
        season = years[0] if len(years) == 1 else next((s for s in SEASONS if meta.get("DateTimeOriginal", "").startswith(str(s))), None)
        car = season and car_of(page["categories"], season)
        if not car:
            continue
        number = round_of(text, meta.get("DateTimeOriginal", ""), calendars[season])
        artist = html.unescape(re.sub(r"<[^>]+>", "", meta.get("Artist", ""))).strip()
        path = re.search(r"/commons/(\w/\w\w)/", info["url"])
        if not artist or not path or not number:
            continue
        photo = {"f": f"{path[1][2:]}/{title[5:].replace(' ', '_')}", "r": number, "a": " ".join(artist.split())[:80], "l": licence}
        if meta.get("LicenseUrl"):
            photo["u"] = meta["LicenseUrl"].replace("http://", "https://")
        out.setdefault(f"{season}/{car}", []).append(photo)
    for key, photos in out.items():
        photos.sort(key=lambda p: (p["r"], p["f"]))
        seen: dict = {}
        kept = []
        for photo in photos:
            seen[photo["r"]] = seen.get(photo["r"], 0) + 1
            if seen[photo["r"]] <= per_race and not re.search(r"cropped", photo["f"]):
                kept.append(photo)
        # Spread the choice over the season when there are too many.
        step = max(1, len(kept) / most)
        out[key] = [kept[int(i * step)] for i in range(min(most, len(kept)))]
    return dict(sorted(out.items()))


def main() -> None:
    cache = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    pages = json.loads(cache.read_text()) if cache and cache.exists() else download()
    if cache and not cache.exists():
        cache.write_text(json.dumps(pages))
    index = json.loads((ROOT / "site" / "data" / "index.json").read_text())
    calendars = {s["season"]: s["calendar"] for s in index["seasons"]}
    photos = select(pages, calendars)
    OUT.write_text(json.dumps(photos, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(sum(map(len, photos.values())), "photos of", len(photos), "cars")


if __name__ == "__main__":
    main()
