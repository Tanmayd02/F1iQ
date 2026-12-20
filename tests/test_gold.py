from transformations import build_gold_results as gold


def test_driver_standings_include_sprint_points(silver_tables):
    _, results = silver_tables
    standings = gold.build_driver_standings(results).set_index("driver_id")

    assert standings.loc["aaa", "race_points"] == 43
    assert standings.loc["aaa", "sprint_points"] == 6
    assert standings.loc["aaa", "total_points"] == 49
    assert standings.loc["bbb", "total_points"] == 18 + 25 + 7
    assert standings.loc["ccc", "total_points"] == 8


def test_driver_standings_order_and_counts(silver_tables):
    _, results = silver_tables
    standings = gold.build_driver_standings(results)
    assert standings["driver_id"].tolist() == ["bbb", "aaa", "ccc"]
    assert standings["standing_position"].tolist() == [1, 2, 3]

    row = standings.set_index("driver_id").loc["ccc"]
    # Sprint wins are not Grand Prix wins, and a DSQ is not a DNF.
    assert row["wins"] == 0
    assert row["dnfs"] == 1
    assert row["races_entered"] == 2


def test_team_standings_include_sprint_points(silver_tables):
    _, results = silver_tables
    standings = gold.build_team_standings(results).set_index("team_id")
    assert standings.loc["alpha", "total_points"] == 25 + 18 + 8 + 6
    assert standings.loc["beta", "total_points"] == 18 + 25 + 7


def test_race_facts_are_in_round_order(silver_tables):
    _, results = silver_tables
    races = gold.build_fact_race_results(results)
    assert races["round"].tolist() == [1, 1, 1, 2, 2, 2]
    assert races["race_name"].iloc[0] == "Zandvoort Grand Prix"
    sprints = gold.build_fact_sprint_results(results)
    assert sprints["round"].unique().tolist() == [2]


def test_standings_progression(silver_tables):
    _, results = silver_tables
    progression = gold.build_standings_progression(results, "driver")
    final = progression[progression["round"].eq(2)].set_index("driver_id")
    assert final.loc["bbb", "cumulative_points"] == 50
    assert final.loc["bbb", "position"] == 1
    after_one = progression[progression["round"].eq(1)].set_index("driver_id")
    assert after_one.loc["aaa", "position"] == 1


def test_dim_events_marks_completed_rounds(silver_tables):
    events, results = silver_tables
    dim = gold.build_dim_events(events, results)
    assert dim["has_results"].tolist() == [True, True]
