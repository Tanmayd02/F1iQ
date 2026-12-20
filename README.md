# F1IQ

F1IQ is a beginner-friendly Formula 1 analytics platform for learning modern data engineering.

It covers the 2025 and 2026 seasons and publishes an interactive tracker website on
GitHub Pages: standings, lap-by-lap timing, sectors and speed traps, tyre strategies,
pit stops, gaps, weather, a race replay with every car on the track map, a
two-driver qualifying lap comparison, and a what-if strategy simulator.

The first version runs locally with Python, Pandas, and Parquet. Later versions can add Spark, Databricks, Delta Lake, ML models, RAG, FastAPI, and a Streamlit UI.

## Current Architecture

```text
FastF1 (results)  +  OpenF1 (laps, tyres, pits, gaps, telemetry, positions)
  -> data/bronze   raw downloads, one folder per round (not committed)
  -> data/silver   cleaned records
  -> data/gold     analytics tables for apps, SQL, and ML (committed)
  -> site/data     small JSON files for the static website (built in CI)
```

### Data sources

- **FastF1** gives official results (race, sprint, qualifying) through the Ergast/Jolpica API.
- **OpenF1** (https://openf1.org) gives the lap-by-lap timing feed: lap and sector times,
  speed traps, tyre stints, pit stops, positions, gaps, weather, race control messages,
  car telemetry and car positions. FastF1's own source for this
  (livetiming.formula1.com) now needs an F1 TV login, so OpenF1 is used instead.
- **MultiViewer** gives circuit corners, the track outline and pit lane time loss.
- Tyre temperatures are not published by F1. Tyre wear is estimated from lap times
  (`deg_s_per_lap`, fuel corrected), and track temperature comes from the weather feed.

## Project Layout

```text
backend/              FastAPI service
data/bronze/          Raw data from FastF1
data/silver/          Cleaned and standardized data
data/gold/            Analytics-ready tables
docs/                 Learning notes and architecture docs
ingestion/            Scripts that collect data (FastF1 results, OpenF1 tracking)
transformations/      Scripts that clean and model data
site/                 Static tracker website (GitHub Pages)
site_builder/         Exports Gold tables and telemetry to JSON for the site
pipeline.py           Runs everything for one or more seasons
streamlit_app.py      Beginner dashboard over Gold tables
```

## Setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Run The Local Pipeline

Run everything (Bronze -> Silver -> Gold) for one or more seasons:

```powershell
python pipeline.py --season 2025 --season 2026
```

Ingestion is incremental: rounds already in Bronze are skipped, so re-running after a
race weekend only downloads the new round. Use `--force` to download everything again,
or `--skip-ingest` to rebuild Silver and Gold only.

You can still run each step on its own:

```powershell
python ingestion/ingest_season.py --season 2025
python transformations/build_silver_results.py --season 2025
python transformations/build_gold_results.py --season 2025
```

After this, inspect:

```text
data/gold/season=2025/dim_events.parquet                     calendar, in round order
data/gold/season=2025/fact_race_results.parquet              Grand Prix results
data/gold/season=2025/fact_sprint_results.parquet            Sprint results
data/gold/season=2025/driver_standings.parquet               race + sprint points
data/gold/season=2025/team_standings.parquet
data/gold/season=2025/driver_standings_progression.parquet   points after every round
data/gold/season=2025/fact_qualifying_results.parquet        Q1, Q2, Q3 and gap to pole
data/gold/season=2025/fact_laps.parquet                      every lap: sectors, speed traps,
                                                             tyre and age, position, gaps
data/gold/season=2025/fact_stints.parquet                    stints with pace and tyre wear
data/gold/season=2025/fact_pit_stops.parquet                 stop times and tyre changes
data/gold/season=2025/fact_session_summary.parquet           best sectors, ideal lap, top speed,
                                                             race pace and consistency
data/gold/season=2025/fact_weather_summary.parquet           air and track temperature, rain
```

A first full download of a season takes about an hour, mostly waiting on the APIs.

### How results are classified

`result_group` is one of `finished`, `dnf`, `dsq` or `dns`, based on FastF1's official
`ClassifiedPosition`. A lapped car ("Lapped", "+1 Lap") is a finisher, not a DNF.

## Run The Tests

```powershell
pip install -r requirements-dev.txt
python -m pytest
node --test tests/site/*.test.mjs
```

## Run The API

```powershell
uvicorn backend.main:app --reload
```

Useful endpoints:

```text
http://127.0.0.1:8000/
http://127.0.0.1:8000/seasons
http://127.0.0.1:8000/seasons/2025/races
http://127.0.0.1:8000/seasons/2025/driver-standings
http://127.0.0.1:8000/seasons/2025/team-standings
http://127.0.0.1:8000/seasons/2025/races/monaco_grand_prix/results
http://127.0.0.1:8000/seasons/2025/races/miami_grand_prix/sprint-results
```

## Run The Website Locally

```powershell
python site_builder/export_site_data.py
python -m http.server 8000 --directory site
```

Then open http://localhost:8000. Pages:

- **Season**: standings (Grand Prix + Sprint points), championship progression, teammate
  head-to-head, calendar.
- **Drivers**: one driver's season, qualifying against race positions, points against their teammate.
- **Race**: results, lap times, positions, gaps, tyres and pit stops, sectors and speed traps,
  weather, **race replay** (all cars on the track map), **quali compare** (two drivers'
  fastest laps on the map with speed, throttle, brake, gear and gap traces), and the
  **strategy simulator** (try your own stints, add a safety car, or let it find the fastest
  strategy; the model is fitted from that race's lap times).

## Publish To GitHub Pages

`.github/workflows/site.yml` runs every day and on demand. It downloads any new sessions
(keeping raw downloads in the Actions cache), rebuilds Silver and Gold, commits updated
Gold tables, exports the site data and publishes `site/` to the `gh-pages` branch.

GitHub Pages serves the `gh-pages` branch (Settings > Pages > Deploy from a branch).
The site is at https://tanmayd02.github.io/F1iQ/.

## Run The Streamlit App

```powershell
streamlit run streamlit_app.py
```

## Deploy To Streamlit Community Cloud

Use these settings when creating the app from GitHub:

```text
Repository: Tanmayd02/F1iQ
Branch: master
Main file path: streamlit_app.py
```

The deployed app reads the small Gold parquet tables committed under:

```text
data/gold/season=<year>/
```

## Learning Path

1. Bronze: collect raw data exactly as the source gives it.
2. Silver: clean names, types, and missing values.
3. Gold: create tables that answer business questions.
4. API: serve standings, race results, and driver comparisons.
5. ML: train simple prediction models from Gold tables.
6. GenAI: add a RAG assistant over race summaries and analytics tables.
