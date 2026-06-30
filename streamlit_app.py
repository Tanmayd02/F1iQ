from pathlib import Path

import pandas as pd
import streamlit as st


PROJECT_ROOT = Path(__file__).resolve().parent
GOLD_ROOT = PROJECT_ROOT / "data" / "gold"


@st.cache_data
def read_gold_table(season: int, table_name: str) -> pd.DataFrame:
    table_path = GOLD_ROOT / f"season={season}" / f"{table_name}.parquet"
    if not table_path.exists():
        st.error(f"Missing {table_path}. Build Silver and Gold first.")
        st.stop()
    return pd.read_parquet(table_path)


st.set_page_config(page_title="F1IQ", layout="wide")

st.title("F1IQ")
st.caption("Formula 1 analytics from a local medallion data pipeline")

season = st.sidebar.number_input("Season", min_value=2018, max_value=2030, value=2025)

driver_standings = read_gold_table(season, "driver_standings")
team_standings = read_gold_table(season, "team_standings")
race_results = read_gold_table(season, "fact_race_results")

top_driver = driver_standings.iloc[0]
top_team = team_standings.iloc[0]

metric_1, metric_2, metric_3 = st.columns(3)
metric_1.metric("Leader", top_driver["full_name"], f"{top_driver['total_points']:.0f} pts")
metric_2.metric("Top Team", top_team["team_name"], f"{top_team['total_points']:.0f} pts")
metric_3.metric("Races Loaded", race_results["race_slug"].nunique())

tab_drivers, tab_teams, tab_race = st.tabs(
    ["Driver Standings", "Team Standings", "Race Results"]
)

with tab_drivers:
    st.dataframe(
        driver_standings[
            [
                "standing_position",
                "driver_code",
                "full_name",
                "total_points",
                "wins",
                "podiums",
                "dnfs",
                "avg_finish_position",
            ]
        ],
        use_container_width=True,
        hide_index=True,
    )

with tab_teams:
    st.dataframe(
        team_standings[
            [
                "standing_position",
                "team_name",
                "total_points",
                "wins",
                "podiums",
                "dnfs",
            ]
        ],
        use_container_width=True,
        hide_index=True,
    )

with tab_race:
    race_names = sorted(race_results["race_name"].unique())
    selected_race = st.selectbox("Race", race_names)
    selected_results = race_results[race_results["race_name"].eq(selected_race)]
    st.dataframe(
        selected_results.sort_values("finish_position"),
        use_container_width=True,
        hide_index=True,
    )
