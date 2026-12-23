"""Rebuild site/js/blueprint/carlist.js: every Formula 1 car with its own Wikipedia page, 1950 to 2025.

Run by hand when the list needs refreshing (Wikipedia limits how fast it answers, so allow some minutes):

    python -m site_builder.car_list [cache.json]

Facts come from each page's info box. Anything that can't be read cleanly is left out.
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

API = "https://en.wikipedia.org/w/api.php"
AGENT = "F1iQ-site-build/1.0 (https://github.com/Tanmayd02/F1iQ)"
OUT = Path(__file__).resolve().parents[1] / "site" / "js" / "blueprint" / "carlist.js"
FIRST, LAST = 1950, 2025


def _ask(params: dict) -> dict:
    data = urllib.parse.urlencode({**params, "format": "json", "formatversion": "2"}).encode()
    for _ in range(40):
        try:
            request = urllib.request.Request(API, data=data, headers={"User-Agent": AGENT})
            with urllib.request.urlopen(request, timeout=60) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            time.sleep(min(int(error.headers.get("retry-after") or 20), 120) + 1)
    raise RuntimeError("Wikipedia kept asking us to slow down; try again later")


def fetch() -> dict[str, str]:
    """{page title: wikitext} for every car page, four seasons at a time."""
    pages: dict[str, str] = {}
    for start in range(FIRST, LAST + 1, 4):
        years = range(start, min(start + 4, LAST + 1))
        search = 'incategory:"' + "|".join(f"{y} Formula One season cars" for y in years) + '"'
        more: dict = {}
        while True:
            reply = _ask({"action": "query", "generator": "search", "gsrsearch": search, "gsrlimit": "50", "gsrnamespace": "0",
                          "prop": "revisions", "rvprop": "content", "rvslots": "main", **more})
            for page in reply.get("query", {}).get("pages", []):
                if page.get("revisions"):
                    pages[page["title"]] = page["revisions"][0]["slots"]["main"]["content"]
            more = reply.get("continue")
            if not more:
                break
            time.sleep(2)
    return pages


def info_box(text: str) -> dict[str, str]:
    """The fields of the page's first racing car box."""
    start = re.search(r"\{\{\s*(infobox )?racing car\b", text, re.I)
    if not start:
        return {}
    depth, i, fields, last = 0, start.start(), [], None
    while i < len(text):
        two = text[i:i + 2]
        if two in ("{{", "[["):
            depth += 1
            i += 2
            if depth == 1:
                last = i
            continue
        if two in ("}}", "]]"):
            depth -= 1
            if depth == 0:
                fields.append(text[last:i])
                break
            i += 2
            continue
        if text[i] == "|" and depth == 1:
            fields.append(text[last:i])
            last = i + 1
        i += 1
    box = {}
    for field in fields[1:]:
        key, _, value = field.partition("=")
        if value.strip():
            box[key.strip().lower().replace(" ", "_")] = value.strip()
    return box


def clean(value: str) -> str:
    """Wikitext to one plain line, keeping the first entry of a list."""
    value = re.sub(r"<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->|<small>.*?</small>", "", value, flags=re.S | re.I)
    value = re.sub(r"\{\{\s*(?:ubl|unbulleted list|plainlist|flatlist|hlist)\s*\|", "", value, flags=re.I)
    value = re.sub(r"\{\{\s*(?:nowrap|small)\s*\|([^{}]*)\}\}", r"\1", value, flags=re.I)
    value = re.sub(r"\{\{[^{}]*\}\}", "", value)
    value = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", value)
    value = re.split(r"<br\s*/?>|\n|\||;", value.strip(" *\n"), flags=re.I)[0]
    value = html.unescape(re.sub(r"<[^>]+>|'{2,}|[{}\[\]]", "", value))
    return re.sub(r"\s+", " ", re.sub(r"\(\s*\)", "", value)).strip(" ,*:")


LAYOUT = re.compile(r"\b(mid[- ]?engined?|(mid|longitudinally|mid-)[- ]*mounted|NA|N/A|naturally[- ]aspirated)\b\.?", re.I)


def engine_name(value: str) -> str:
    """The engine without where it sits and how it breathes, which some pages put in the same field."""
    kept = [part.strip(" ,.-:") for part in LAYOUT.sub("", clean(value)).split(",")]
    name = ", ".join(part for part in kept if part)
    return name if len(name) < 60 and re.search("[A-Za-z]", name) else ""


def count(value: str) -> int | None:
    """A number of wins or poles. Cars that raced elsewhere too give their Formula 1 count in brackets."""
    for_f1 = re.search(r"(\d+)\s*(?:<small>)?\s*\((?:\[\[)?(?:F1|Formula One|World Championship)", value or "", re.I)
    if for_f1:
        return int(for_f1.group(1))
    plain = re.match(r"\s*'*(\d+)\b", value or "")
    return int(plain.group(1)) if plain else None


def wheelbase(value: str) -> int | None:
    found = re.search(r"([\d,.]+)\s*\|?\s*(mm|cm|m|in)\b", re.sub(r"<ref.*?</ref>", "", value or "", flags=re.S))
    if not found:
        return None
    try:
        number = float(found.group(1).replace(",", ""))
    except ValueError:
        return None
    size = round(number * {"mm": 1, "cm": 10, "m": 1000, "in": 25.4}[found.group(2)])
    return size if 1900 <= size <= 3900 else None


def years(text: str) -> list[int]:
    found = re.findall(r"Category:\s*(\d{4}) Formula One season cars|\{\{\s*F1 cars (\d{4})", text)
    return sorted({y for pair in found for p in pair if p and FIRST <= (y := int(p)) <= LAST})


def rows(pages: dict[str, str]) -> list[dict]:
    out = []
    for title, text in pages.items():
        raced = years(text)
        if not raced:
            continue
        box = info_box(text)
        engine = engine_name(box.get("engine_name") or box.get("engine") or "")
        row = {
            "title": title, "years": raced, "team": clean(box.get("constructor", "")), "engine": engine,
            "designer": clean(box.get("designer", "")), "wins": count(box.get("wins", "")), "poles": count(box.get("poles", "")),
            "wheelbase": wheelbase(box.get("wheelbase", "")),
        }
        out.append({k: v for k, v in row.items() if v not in ("", None)})
    return sorted(out, key=lambda r: (r["years"][0], r["title"]))


def main() -> None:
    cache = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    pages = json.loads(cache.read_text()) if cache and cache.exists() else fetch()
    if cache and not cache.exists():
        cache.write_text(json.dumps(pages))
    found = rows(pages)
    lines = ",\n".join("  " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in found)
    OUT.write_text("// Made by site_builder/car_list.py from Wikipedia's car pages (CC BY-SA 4.0). Don't edit by hand.\n"
                   f"export const CAR_LIST = [\n{lines},\n];\n", encoding="utf-8")
    print(f"{len(found)} cars")


if __name__ == "__main__":
    main()
