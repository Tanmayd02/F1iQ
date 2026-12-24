# F1IQ

F1IQ is a beginner-friendly Formula 1 analytics platform for learning modern data engineering.

It covers the 2025 and 2026 seasons and publishes an interactive tracker website on
GitHub Pages: standings, lap-by-lap timing, sectors and speed traps, tyre strategies,
pit stops, gaps, weather, a 2D race replay and a 3D race view with every car on the
real track (with elevation), multi-driver qualifying lap comparisons, season
head-to-heads, a strategy simulator, championship what-ifs, and driver and team
profiles with results history back to 1950.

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
- **Jolpica** (the Ergast successor) gives results and standings back to 1950 for the
  history pages and driver and team careers (`ingestion/ingest_history.py`, kept in
  `data/history/`). Lap data only exists for recent seasons.
- **Wikipedia** bios and freely licensed photos are loaded in the visitor's browser,
  with credits shown next to each photo.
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
site_builder/         Exports Gold tables, telemetry and history to JSON for the site
data/history/         Results history since 1950 (gzipped JSON, committed)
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
python ingestion/ingest_history.py      # once; results history since 1950
python site_builder/build_history.py
python -m http.server 8000 --directory site
```

Then open http://localhost:8000. Pages:

- **Home**: the champion or current leader, the last race, championship progression (points or gap to the
  leader), standings, teammate battles and the calendar.
- **Analysis**: the season in one page: a pace map (qualifying against race speed), which teams found speed,
  every result in a grid, places won and lost, pit crews and teammate qualifying gaps.
- **Drivers** and **Teams**: the current grid and every driver and team since 1950, with
  career stats, records and fun facts worked out from the results, a Wikipedia bio and
  photo, and (for teams) a 3D car in the team's colours. Each driver also has a
  season page with qualifying, race positions and points against their teammate.
- **Garage**: the cars themselves. It opens on four sections, with a menu for the rest.
  - **Cars**: all 21 cars of 2025 and 2026. Each has a technical sheet (every value says whether it is official,
    reported, set by the rules or not disclosed), a power unit diagram, blueprint, liveries, upgrades, results and photos.
  - **Liveries**: every special and test livery we could source, a side-by-side comparison, and what each team wore at each race.
  - **Blueprints**: four views with parts to tap, a map of the season's upgrades, and a 3D car that pulls apart.
    The outline is our own illustration, not team CAD.
  - **Evolution**: every upgrade the teams declared to the FIA, by race, part and reason.
  - **Compare**, **Engines** and **Since 1950**: any two cars side by side, who powered whom, and about 750 historic cars.
  - **3D cars**: 2026 cars use the detailed models in `site/assets/cars` (credits in `site/assets/LICENSES.md`), split into
    parts by `site/js/garage/realmodel.js`. The blueprints in `site/assets/blueprints` are drawn from the same models:
    after adding a model to `site/js/garage/models.js`, run `node tools/car_drawings.mjs NAME`.
  - **Rule eras**: one blueprint for each of the 15 sets of rules since 1950 (`site/js/blueprint/`; rebuild the car
    list with `python -m site_builder.car_list`).
  - **Rulebook**: the 2025 and 2026 regulations in plain words, each linked to its FIA article
    (`site/js/regs/regdata.js`; update it when the FIA publishes a new issue).

  Code is in `site/js/garage/` and `site/js/views/garage/`, styles in `site/css/garage.css`. Car facts and their sources are in
  `site/js/cars/cardata.js` and `site/js/garage/specs.js`. The files in `site/garage/` are generated:

  ```powershell
  python -m site_builder.car_updates cache/fia --fetch   # FIA car presentation documents -> updates-YYYY.json
  python -m site_builder.car_photos                      # freely licensed Commons photos -> photos.json
  ```
- **Compare**: two or more drivers' fastest qualifying laps raced on the track map, with
  video recording, plus a whole-season **head-to-head** (qualifying gap, race pace, tyre wear).
- **History**: every season since 1950 with podiums, poles and final standings.
- **What if?**: change any race's top ten and see the championship change.
- **Search** (`/` or Ctrl+K): any driver, team, race or season.
- **Race**: results and how the race was won, lap times, positions, gaps, tyres and pit stops, sectors and speed traps,
  weather, **3D view** (every car on the real track with elevation; TV, chase, onboard
  with a live dashboard, helicopter and free cameras), **race replay** (all cars on the
  track map, zoom and pan, click a lap on any chart to jump there), and the
  **strategy simulator** (try your own stints, add a safety car, or let it find the fastest
  strategy, or drag pit stops on a timeline; the model is fitted from that race's lap times).

The sums behind the analysis pages are in `site/js/analysis/` and have no page code in them, so they can be tested:

- `laps.js` lines up qualifying laps. The feed gives speed a few times a second, and adding it up into distance
  drifts by dozens of metres, so laps are pinned to the official sector times and then to each corner.
- `stats.js` has pace, tyre wear, race trace and race story numbers. Qualifying gaps always compare the same part of qualifying.
- `motion.js` turns once-a-second car positions into smooth movement for the replay and the 3D view.

## Publish To GitHub Pages

`.github/workflows/site.yml` runs every day and on demand. It downloads any new sessions
(keeping raw downloads in the Actions cache), rebuilds Silver and Gold, commits updated
Gold tables, exports the site data and publishes `site/` to the `gh-pages` branch.

GitHub Pages serves the `gh-pages` branch (Settings > Pages > Deploy from a branch).
The site is at https://tanmayd02.github.io/F1iQ/.

## Publish To Cloudflare Pages

The same built site on the `gh-pages` branch can also be served by Cloudflare Pages (free, commercial use allowed):

1. In the Cloudflare dashboard go to Workers & Pages > Create > Pages > Connect to Git and pick this repository.
2. Set the production branch to `gh-pages`, framework preset "None", build command empty, build output directory `/`.
3. Deploy. Every daily data refresh pushes to `gh-pages`, and Cloudflare redeploys automatically.

`site/_headers` sets cache rules on Cloudflare; GitHub Pages ignores it.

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
