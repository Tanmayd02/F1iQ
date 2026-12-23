from site_builder.car_list import clean, count, engine_name, info_box, rows, wheelbase, years


def test_reads_a_car_page():
    text = """{{Racing car |
| name = Lotus 72
| constructor = [[Team Lotus]]
| designer = [[Colin Chapman]] <br> [[Maurice Philippe]]
| engine_name = [[Ford Motor Company|Ford]] [[Cosworth DFV]],
| wheelbase = {{convert|2540|mm}}
| wins = 20
| poles = 17
}}
[[Category:1970 Formula One season cars]]{{F1 cars 1971}}"""
    assert rows({"Lotus 72": text}) == [{
        "title": "Lotus 72", "years": [1970, 1971], "team": "Team Lotus", "engine": "Ford Cosworth DFV",
        "designer": "Colin Chapman", "wins": 20, "poles": 17, "wheelbase": 2540,
    }]


def test_leaves_out_what_it_cannot_read():
    assert info_box("no box here") == {}
    assert rows({"A team": "[[Category:1952 Formula One season cars]]"}) == [{"title": "A team", "years": [1952]}]
    assert rows({"Not a car": "text"}) == []
    assert count("Not applicable") is None
    assert wheelbase("{{convert|9|m}}") is None


def test_counts_formula_one_wins_when_a_car_raced_elsewhere():
    assert count("37 <small>(GP)</small><br>10 <small>(F1)</small>") == 10
    assert count("0") == 0


def test_tidies_text():
    assert clean("{{nowrap|[[Honda]] RA168E}}<ref>x</ref>") == "Honda RA168E"
    assert engine_name("Judd CV, 76° V8, NA, mid-engine, longitudinally mounted.") == "Judd CV, 76° V8"
    assert engine_name("3.3") == ""
    assert years("{{F1 cars 1949}}") == []
