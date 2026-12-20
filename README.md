# F1IQ

F1IQ is a beginner-friendly Formula 1 analytics platform for learning modern data engineering.

The first version runs locally with Python, Pandas, and Parquet. Later versions can add Spark, Databricks, Delta Lake, ML models, RAG, FastAPI, and a Streamlit UI.

## Current Architecture

```text
FastF1 API
  -> data/bronze   raw race result parquet files
  -> data/silver   cleaned race result records
  -> data/gold     analytics tables for apps, SQL, and ML
```

## Project Layout

```text
backend/              FastAPI service, added later
data/bronze/          Raw data from FastF1
data/silver/          Cleaned and standardized data
data/gold/            Analytics-ready tables
docs/                 Learning notes and architecture docs
ingestion/            Scripts that collect data
transformations/      Scripts that clean and model data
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
```

### How results are classified

`result_group` is one of `finished`, `dnf`, `dsq` or `dns`, based on FastF1's official
`ClassifiedPosition`. A lapped car ("Lapped", "+1 Lap") is a finisher, not a DNF.

## Run The Tests

```powershell
pip install -r requirements-dev.txt
python -m pytest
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
