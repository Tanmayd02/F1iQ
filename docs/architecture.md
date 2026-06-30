# F1IQ Architecture

F1IQ follows a medallion architecture.

## Bronze

Bronze is the raw landing zone. Data here should be close to the FastF1 source data and should not be heavily cleaned.

Examples:

- `data/bronze/season=2025/Monaco_Grand_Prix_results.parquet`
- `data/bronze/monaco_2024_results.parquet`

## Silver

Silver is cleaned, typed, and standardized data.

For race results, Silver adds:

- `season`
- `race_name`
- `race_slug`
- consistent snake_case column names
- numeric positions, laps, and points
- a `dnf_flag`

## Gold

Gold is analytics-ready. These tables should be easy to query from SQL, FastAPI, Streamlit, notebooks, or ML training jobs.

Initial Gold tables:

- `fact_race_results`
- `dim_drivers`
- `dim_teams`
- `driver_standings`
- `team_standings`

## Why This Shape Matters

Real data teams separate raw data from cleaned data and analytics-ready data. This lets you reprocess safely when business logic changes without having to call the original API again.

