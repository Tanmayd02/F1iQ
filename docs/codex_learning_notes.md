# F1IQ Learning Notes: Codex Changes Explained

This file explains the changes Codex made to the F1IQ project and the data engineering ideas behind each one.

## 1. What F1IQ Is Now

F1IQ is now structured like a small modern data platform.

The project flow is:

```text
FastF1 API
  -> Bronze data
  -> Silver data
  -> Gold data
  -> FastAPI backend
  -> Streamlit dashboard
```

This is the same basic shape used in many real data teams. The Formula 1 data is the learning dataset, but the architecture can later be reused for finance, retail, IoT, healthcare, or any other domain.

## 2. Files Codex Added Or Updated

Codex added or updated these main files:

```text
.gitignore
README.md
requirements.txt
docs/architecture.md
docs/codex_learning_notes.md
ingestion/ingest_season.py
transformations/build_silver_results.py
transformations/build_gold_results.py
backend/main.py
streamlit_app.py
```

Codex also generated new local data outputs under:

```text
data/silver/
data/gold/
```

These generated folders contain processed parquet files created from the existing Bronze data.

## 3. README.md

The README is the main instruction file for the project.

It explains:

- what F1IQ is
- how the architecture works
- how the project folders are organized
- how to install packages
- how to run the ingestion script
- how to build Silver and Gold tables
- how to start the API
- how to start the Streamlit app

### Topic: Why A README Matters

A README is the entry point for a project. When someone opens your repository, they should quickly understand what the project does and how to run it.

For a portfolio project, the README is especially important because recruiters or engineers may look at it before reading your code.

A good README answers:

- What does this project do?
- Why does it exist?
- What technologies does it use?
- How do I run it?
- What should I look at first?

## 4. .gitignore

Codex added a `.gitignore` file.

It ignores files and folders such as:

```text
__pycache__/
*.py[cod]
*.log
.venv/
cache/
data/bronze/
data/silver/
data/gold/
```

### Topic: Why .gitignore Matters

Git should track source code, docs, and configuration. It usually should not track generated data, cache files, local environments, or logs.

In this project, FastF1 cache files and parquet data can become large. Keeping them out of Git prevents the repository from becoming heavy and messy.

### Topic: Source Files vs Generated Files

Source files are files you write and maintain, such as Python scripts.

Generated files are created by running scripts, such as parquet outputs.

In a data project, this distinction is very important:

```text
Code = tracked in Git
Data outputs = usually ignored or stored elsewhere
```

## 5. requirements.txt

Codex added a `requirements.txt` file.

It lists the Python packages used or planned in the project:

```text
fastf1
pandas
pyarrow
fastapi
uvicorn
streamlit
scikit-learn
xgboost
chromadb
```

### Topic: Python Dependencies

A dependency is a package your project needs in order to run.

Instead of telling someone to manually install packages one by one, you list them in `requirements.txt`.

Then they can run:

```powershell
pip install -r requirements.txt
```

### Topic: Virtual Environments

A virtual environment keeps project dependencies separate from your global Python installation.

Recommended setup:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

This avoids conflicts between different projects.

## 6. docs/architecture.md

Codex added an architecture document explaining the medallion architecture.

It explains:

```text
Bronze = raw data
Silver = cleaned data
Gold = analytics-ready data
```

### Topic: Medallion Architecture

Medallion architecture is a common data engineering pattern.

It separates data into layers:

```text
Bronze -> Silver -> Gold
```

Each layer has a different purpose.

### Topic: Bronze Layer

Bronze is the raw landing zone.

In F1IQ, Bronze contains FastF1 race result parquet files.

Example:

```text
data/bronze/season=2025/Monaco_Grand_Prix_results.parquet
```

Bronze data should be close to the source data. You do not heavily clean it here.

Purpose:

- preserve raw source data
- allow reprocessing later
- avoid repeatedly calling the API

### Topic: Silver Layer

Silver is the cleaned and standardized layer.

In F1IQ, Silver is created by:

```powershell
python transformations/build_silver_results.py --season 2025
```

Output:

```text
data/silver/season=2025/race_results.parquet
```

Silver data has:

- cleaner column names
- consistent data types
- season and race metadata
- filtered non-race events
- a DNF flag

Purpose:

- make raw data easier to use
- fix common quality issues
- prepare for analytics modeling

### Topic: Gold Layer

Gold is the analytics-ready layer.

In F1IQ, Gold is created by:

```powershell
python transformations/build_gold_results.py --season 2025
```

Outputs include:

```text
data/gold/season=2025/fact_race_results.parquet
data/gold/season=2025/dim_drivers.parquet
data/gold/season=2025/dim_teams.parquet
data/gold/season=2025/driver_standings.parquet
data/gold/season=2025/team_standings.parquet
```

Purpose:

- make tables easy to query
- serve dashboards and APIs
- prepare data for ML and GenAI

## 7. ingestion/ingest_season.py

Codex updated the ingestion script.

Before, the season was hard-coded in the file.

Now you can pass the season from the command line:

```powershell
python ingestion/ingest_season.py --season 2025
```

Codex also added logic to skip non-race events like pre-season testing.

### Topic: Ingestion

Ingestion means collecting data from a source and storing it in your system.

In this project:

```text
Source = FastF1 API
Destination = data/bronze/
```

The ingestion script is responsible for pulling race data and writing parquet files.

### Topic: API

An API is a way for software systems to communicate.

FastF1 gives Python access to Formula 1 timing and race data.

Your ingestion code asks FastF1 for race sessions, loads the data, and stores results locally.

### Topic: Command-Line Arguments

Command-line arguments let you reuse a script without editing the code every time.

Instead of changing this inside the file:

```python
SEASON = 2025
```

You run:

```powershell
python ingestion/ingest_season.py --season 2025
```

This is cleaner and closer to real production scripting.

## 8. transformations/build_silver_results.py

Codex added this file to create the Silver layer.

It reads Bronze parquet files, cleans them, and writes one clean Silver parquet file.

Main jobs:

- read every race result file for a season
- rename FastF1 columns to snake_case
- add `season`
- add `race_name`
- add `race_slug`
- convert numeric fields
- clean text fields
- create `dnf_flag`
- remove testing events

### Topic: Transformation

Transformation means changing raw data into a more useful form.

Examples:

- renaming columns
- changing data types
- filtering bad rows
- joining datasets
- calculating new columns

In data engineering, ingestion gets the data, and transformation makes it useful.

### Topic: Pandas

Pandas is a Python library for working with tabular data.

A Pandas DataFrame is like a table with rows and columns.

In this project, Pandas is used to:

- read parquet files
- clean columns
- combine race data
- group and aggregate standings
- write parquet files

### Topic: Column Naming

FastF1 columns use names like:

```text
DriverNumber
TeamName
GridPosition
```

Silver converts them to names like:

```text
driver_number
team_name
grid_position
```

This style is called snake_case and is common in Python and SQL projects.

### Topic: Data Types

Data type means what kind of value a column contains.

Examples:

```text
points = number
race_name = text
dnf_flag = true/false
```

Cleaning data types matters because analytics can break if numbers are stored as text.

### Topic: DNF Flag

DNF means Did Not Finish.

The Silver script creates:

```text
dnf_flag
```

This helps answer questions like:

- Which driver had the most DNFs?
- Which team was least reliable?
- Did DNFs affect championship position?

## 9. transformations/build_gold_results.py

Codex added this file to create Gold analytics tables.

It reads:

```text
data/silver/season=2025/race_results.parquet
```

Then writes:

```text
fact_race_results.parquet
dim_drivers.parquet
dim_teams.parquet
driver_standings.parquet
team_standings.parquet
```

### Topic: Fact Tables

A fact table stores measurable events.

In F1IQ:

```text
fact_race_results
```

Each row represents a driver's result in a race.

Example columns:

```text
season
race_name
driver_id
team_id
grid_position
finish_position
points
laps
dnf_flag
```

Fact tables answer questions like:

- Who finished where?
- How many points did a driver score?
- How many laps did a driver complete?

### Topic: Dimension Tables

A dimension table stores descriptive information.

In F1IQ:

```text
dim_drivers
dim_teams
```

Driver dimension example:

```text
driver_id
driver_number
driver_code
full_name
country_code
```

Team dimension example:

```text
team_id
team_name
team_color
```

Dimension tables help make facts easier to understand.

### Topic: Star Schema

A star schema is a data warehouse design pattern.

It usually has:

```text
Fact table in the center
Dimension tables around it
```

For F1IQ:

```text
              dim_drivers
                   |
dim_teams -- fact_race_results -- race data
```

This design makes analytics queries easier.

### Topic: Aggregation

Aggregation means summarizing many rows into fewer rows.

Example:

From race result rows:

```text
Norris, Bahrain, 18 points
Norris, Monaco, 25 points
Norris, Silverstone, 15 points
```

To standings:

```text
Norris, total points = 58
```

Gold uses aggregation to create driver and team standings.

## 10. backend/main.py

Codex added a FastAPI backend.

It exposes the Gold tables through HTTP endpoints.

Example endpoints:

```text
http://127.0.0.1:8000/
http://127.0.0.1:8000/seasons/2025/driver-standings
http://127.0.0.1:8000/seasons/2025/team-standings
http://127.0.0.1:8000/seasons/2025/races/monaco_grand_prix/results
```

### Topic: Backend

A backend is the server-side part of an application.

It usually handles:

- reading data
- business logic
- authentication
- APIs
- communication with databases

In F1IQ, the backend reads Gold parquet files and returns JSON data.

### Topic: FastAPI

FastAPI is a Python framework for building APIs.

It lets you write endpoints like:

```python
@app.get("/seasons/{season}/driver-standings")
def driver_standings(season: int):
    ...
```

The browser or frontend can then call that endpoint.

### Topic: JSON

JSON is a common format for sending data between backend and frontend.

Example:

```json
{
  "driver_code": "NOR",
  "full_name": "Lando Norris",
  "total_points": 394
}
```

FastAPI converts Python dictionaries and lists into JSON responses.

## 11. streamlit_app.py

Codex added a Streamlit dashboard.

It reads Gold parquet files and displays:

- top driver
- top team
- races loaded
- driver standings table
- team standings table
- race result table

Run it with:

```powershell
streamlit run streamlit_app.py
```

Or, if Streamlit is not on PATH:

```powershell
python -m streamlit run streamlit_app.py
```

### Topic: Frontend

The frontend is what the user sees and interacts with.

In this project, Streamlit is the first frontend.

Later, this could become:

- React web app
- mobile app
- dashboard product
- chatbot interface

### Topic: Streamlit

Streamlit is a Python tool for quickly building data apps.

It is useful for learning because you can build a working dashboard without writing HTML, CSS, or JavaScript.

### Topic: Metrics

The dashboard shows metrics like:

```text
Leader
Top Team
Races Loaded
```

Metrics are quick summary numbers that help users understand the state of the data.

## 12. Generated Silver And Gold Data

Codex ran the pipeline and generated processed data.

Silver output:

```text
data/silver/season=2025/race_results.parquet
```

Gold outputs:

```text
data/gold/season=2025/fact_race_results.parquet
data/gold/season=2025/dim_drivers.parquet
data/gold/season=2025/dim_teams.parquet
data/gold/season=2025/driver_standings.parquet
data/gold/season=2025/team_standings.parquet
```

### Topic: Parquet

Parquet is a file format commonly used in data engineering.

It is popular because:

- it stores columnar data efficiently
- it works well with Pandas, Spark, and DuckDB
- it is smaller and faster than CSV for analytics
- it preserves schema better than plain text files

### Topic: Why Not CSV?

CSV is easy to read, but it has problems:

- no strong data types
- larger file sizes
- slower reads for big data
- messy handling of dates and missing values

Parquet is better for analytical pipelines.

## 13. Local Servers Codex Started

Codex started local development servers.

API:

```text
http://127.0.0.1:8000/
```

Streamlit:

```text
http://127.0.0.1:8501
```

### Topic: Localhost

`127.0.0.1` means your own computer.

When you visit:

```text
http://127.0.0.1:8501
```

you are opening a server running locally on your machine.

### Topic: Port Numbers

A port is like a door into a running server.

Common examples in this project:

```text
8000 = FastAPI
8501 = Streamlit
```

## 14. Data Quality Fixes Codex Made

Codex fixed two early data-quality issues.

### Pre-Season Testing

FastF1 includes pre-season testing in the event schedule.

That is not a race, so it should not affect race standings.

Codex added filtering so testing events are skipped or removed.

### Driver Name Variation

One driver appeared with slightly different display names.

The standings logic now groups drivers by stable IDs instead of only display names.

### Topic: Data Quality

Data quality means checking whether your data is correct, consistent, and useful.

Common issues:

- duplicate rows
- missing values
- inconsistent names
- wrong data types
- non-business events included by mistake

Real data engineering is often more about data quality than writing fancy code.

## 15. What GenAI Will Add Next

GenAI has not been fully added yet. The planned next layer is a local RAG assistant.

The flow will be:

```text
Gold tables
  -> text facts
  -> searchable knowledge base
  -> assistant answer
  -> API / Streamlit question box
```

### Topic: GenAI

GenAI means generative AI: AI that can produce text, images, code, or other content.

In F1IQ, GenAI will be used to answer natural language questions about the racing data.

Example questions:

```text
Why did Norris lead the standings?
Compare Ferrari and McLaren.
Who had the most podiums?
Which driver had the most DNFs?
```

### Topic: RAG

RAG means Retrieval-Augmented Generation.

It is a pattern where the system:

1. retrieves relevant facts
2. gives those facts to an LLM
3. asks the LLM to answer using only those facts

This helps reduce hallucination.

### Topic: Vector Database

A vector database stores embeddings.

Embeddings are numeric representations of text.

They help the system find similar documents even when the wording is different.

Example:

```text
Question: Who dominated 2025?
Relevant facts: driver standings, wins, podiums, points
```

### Topic: Ollama

Ollama lets you run local language models on your machine.

Possible models:

```text
llama3.1
mistral
qwen2.5
```

Using Ollama means the project can have a local AI assistant without needing a paid cloud API at first.

## 16. Suggested Learning Order

A good learning order for this project is:

1. Understand the folder structure.
2. Run the Bronze ingestion script.
3. Open one Bronze parquet file.
4. Run the Silver transformation.
5. Compare Bronze vs Silver.
6. Run the Gold transformation.
7. Inspect driver standings.
8. Start the FastAPI backend.
9. Start the Streamlit dashboard.
10. Add GenAI documents.
11. Add a local RAG assistant.
12. Add ML predictions.
13. Move the pipeline to Spark or Databricks.

## 17. Most Important Concepts To Remember

The most important lesson is the separation of responsibilities.

```text
Ingestion collects data.
Bronze stores raw data.
Silver cleans data.
Gold models data for analytics.
FastAPI serves data.
Streamlit displays data.
GenAI explains data.
ML predicts future outcomes.
```

This separation is what makes the project feel like a real data platform instead of a pile of scripts.

## 18. Current Project Status

Completed so far:

- FastF1 race ingestion script
- Bronze/Silver/Gold structure
- Silver race results transformation
- Gold fact and dimension tables
- Driver standings
- Team standings
- FastAPI backend
- Streamlit dashboard
- Beginner documentation

Planned next:

- GenAI document generation
- local RAG assistant
- `/ask` API endpoint
- Streamlit question box
- basic ML prediction pipeline
- Spark or Databricks version of transformations
