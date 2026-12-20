from pathlib import Path

import pandas as pd
import streamlit as st

PROJECT_ROOT = Path(__file__).resolve().parent
GOLD_ROOT = PROJECT_ROOT / "data" / "gold"


def available_seasons() -> list[int]:
    seasons = []
    for path in GOLD_ROOT.glob("season=*"):
        if (path / "driver_standings.parquet").exists():
            seasons.append(int(path.name.split("=", 1)[1]))
    return sorted(seasons)


@st.cache_data
def read_gold_table(season: int, table_name: str) -> pd.DataFrame:
    table_path = GOLD_ROOT / f"season={season}" / f"{table_name}.parquet"
    if not table_path.exists():
        st.error(f"Missing {table_path}. Run `python pipeline.py --season {season}` first.")
        st.stop()
    return pd.read_parquet(table_path)


st.set_page_config(page_title="F1IQ", layout="wide")

st.title("F1IQ")
st.caption("Formula 1 analytics from a local medallion data pipeline")

seasons = available_seasons()
if not seasons:
    st.error("No Gold data found. Run `python pipeline.py --season 2025` first.")
    st.stop()
season = st.sidebar.selectbox("Season", seasons[::-1])

driver_standings = read_gold_table(season, "driver_standings")
team_standings = read_gold_table(season, "team_standings")
race_results = read_gold_table(season, "fact_race_results")
events = read_gold_table(season, "dim_events")

top_driver = driver_standings.iloc[0]
top_team = team_standings.iloc[0]

metric_1, metric_2, metric_3 = st.columns(3)
metric_1.metric("Leader", top_driver["full_name"], f"{top_driver['total_points']:.0f} pts")
metric_2.metric("Top Team", top_team["team_name"], f"{top_team['total_points']:.0f} pts")
metric_3.metric("Races Loaded", f"{int(events['has_results'].sum())} / {len(events)}")

tab_drivers, tab_teams, tab_race = st.tabs(["Driver Standings", "Team Standings", "Race Results"])

with tab_drivers:
    st.dataframe(
        driver_standings[
            [
                "standing_position",
                "driver_code",
                "full_name",
                "team_name",
                "total_points",
                "race_points",
                "sprint_points",
                "wins",
                "podiums",
                "dnfs",
                "avg_finish_position",
            ]
        ],
        width="stretch",
        hide_index=True,
    )

with tab_teams:
    st.dataframe(
        team_standings[
            ["standing_position", "team_name", "total_points", "race_points", "sprint_points", "wins", "podiums", "dnfs"]
        ],
        width="stretch",
        hide_index=True,
    )

with tab_race:
    completed = events[events["has_results"]].sort_values("round")
    labels = {f"R{row.round:02d} · {row.race_name}": row.race_slug for row in completed.itertuples()}
    selected_label = st.selectbox("Race", list(labels))
    selected_results = race_results[race_results["race_slug"].eq(labels[selected_label])]
    st.dataframe(
        selected_results.sort_values("finish_position"),
        width="stretch",
        hide_index=True,
    )
    sprint_path = GOLD_ROOT / f"season={season}" / "fact_sprint_results.parquet"
    if sprint_path.exists():
        sprint = read_gold_table(season, "fact_sprint_results")
        sprint = sprint[sprint["race_slug"].eq(labels[selected_label])]
        if not sprint.empty:
            st.subheader("Sprint")
            st.dataframe(sprint.sort_values("finish_position"), width="stretch", hide_index=True)
