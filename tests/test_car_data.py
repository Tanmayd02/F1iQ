"""The Garage's generated files: how FIA upgrade forms and Commons photos are read."""

import json
from pathlib import Path

from site_builder import car_photos, car_updates

GARAGE = Path(__file__).resolve().parents[1] / "site" / "garage"


def test_part_of_uses_the_most_specific_part():
    assert car_updates.part_of("Floor Body / Diffuser") == "diffuser"
    assert car_updates.part_of("Front Wing Endplate") == "front-wing"
    assert car_updates.part_of("Rear Corner") == "brake-ducts"
    assert car_updates.part_of("Coke/Engine Cover") == "sidepods"
    assert car_updates.part_of("Something new") == "other"


def test_reasons_of_reads_the_fia_categories():
    assert car_updates.reasons_of("Performance - Local Load") == ["load"]
    assert car_updates.reasons_of("Circuit specific - Cooling Range") == ["cooling"]
    assert car_updates.reasons_of("") == ["other"]


def test_excerpt_keeps_whole_words():
    assert car_updates.excerpt("One sentence here. Another one.") == "One sentence here."
    short = car_updates.excerpt("word " * 100, limit=22)
    assert short == "word word word word…"


def test_pdf_url_handles_the_race_with_a_long_name():
    assert car_updates.pdf_url("2026-01").endswith("2026_australian_grand_prix_-_car_presentation_submissions.pdf")
    assert "grand_prix_in_malaysia_-_" in car_updates.pdf_url("2026-16")


def test_a_photo_of_two_cars_is_left_out():
    assert car_photos.car_of(["Category:Ferrari SF-26"], 2026) == "ferrari"
    assert car_photos.car_of(["Category:Ferrari SF-26", "Category:Mercedes W17"], 2026) is None


def test_a_photo_belongs_to_the_weekend_it_was_taken_on():
    races = [{"round": 1, "name": "Australian Grand Prix", "date": "2026-03-08"}]
    assert car_photos.round_of("", "2026-03-06 14:00", races) == 1
    assert car_photos.round_of("", "2026-03-20", races) is None
    assert car_photos.round_of("2026 Australian Grand Prix", "", races) == 1


def test_published_files_are_complete():
    for year, races in ((2025, 24), (2026, 23)):
        data = json.loads((GARAGE / f"updates-{year}.json").read_text(encoding="utf-8"))
        assert data["season"] == year
        assert [r["round"] for r in data["rounds"]] == sorted({r["round"] for r in data["rounds"]})
        assert data["rounds"][-1]["round"] <= races
        assert all(i["change"] and i["component"] for r in data["rounds"] for i in r["items"])
