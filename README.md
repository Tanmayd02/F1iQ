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

Ingest one season into Bronze:

```powershell
python ingestion/ingest_season.py --season 2025
```

Build Silver:

```powershell
python transformations/build_silver_results.py --season 2025
```

Build Gold:

```powershell
python transformations/build_gold_results.py --season 2025
```

After this, inspect:

```text
data/gold/season=2025/fact_race_results.parquet
data/gold/season=2025/driver_standings.parquet
data/gold/season=2025/team_standings.parquet
```

## Run The API

```powershell
uvicorn backend.main:app --reload
```

Useful endpoints:

```text
http://127.0.0.1:8000/
http://127.0.0.1:8000/seasons/2025/driver-standings
http://127.0.0.1:8000/seasons/2025/team-standings
http://127.0.0.1:8000/seasons/2025/races/monaco_grand_prix/results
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
data/gold/season=2025/
```

## Learning Path

1. Bronze: collect raw data exactly as the source gives it.
2. Silver: clean names, types, and missing values.
3. Gold: create tables that answer business questions.
4. API: serve standings, race results, and driver comparisons.
5. ML: train simple prediction models from Gold tables.
6. GenAI: add a RAG assistant over race summaries and analytics tables.
