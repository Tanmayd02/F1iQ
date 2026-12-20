# F1IQ Architecture

F1IQ follows a medallion architecture.

## Bronze

Bronze is the raw landing zone. Data here should be close to the FastF1 source data and should not be heavily cleaned.

Examples:

- `data/bronze/season=2025/schedule.parquet`
- `data/bronze/season=2025/round=08/race_results.parquet` and `sprint_results.parquet`

## Silver

Silver is cleaned, typed, and standardized data.

For race results, Silver adds:

- `season`
- `race_name`
- `race_slug`
- consistent snake_case column names
- numeric positions, laps, and points
- `round` (calendar order) and `session_type` (race or sprint)
- `result_group` (finished, dnf, dsq, dns) and `dnf_flag`; lapped cars count as finishers

## Gold

Gold is analytics-ready. These tables should be easy to query from SQL, FastAPI, Streamlit, notebooks, or ML training jobs.

Initial Gold tables:

- `dim_events`
- `fact_race_results`
- `fact_sprint_results`
- `dim_drivers`
- `dim_teams`
- `driver_standings`
- `team_standings` (race + sprint points)
- `driver_standings_progression`, `team_standings_progression`

## Why This Shape Matters

Real data teams separate raw data from cleaned data and analytics-ready data. This lets you reprocess safely when business logic changes without having to call the original API again.

