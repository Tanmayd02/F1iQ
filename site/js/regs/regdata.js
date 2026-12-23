// The Formula 1 rules in our own words. Every rule names the FIA article it comes from,
// and was checked against that article. `page` is the page of the PDF it is on.
//
// A rule has `both` when it reads the same in 2025 and 2026, and `2025` / `2026` for what differs.
// `change` says what is different in 2026. A rule with no text for a season didn't exist then.

export const CHECKED = "23 December 2026";
export const regSeasons = [2026, 2025];

const DOC = "https://www.fia.com/system/files/documents";
export const DOCS = {
  2026: {
    general: ["2026 General Provisions, issue 3", `${DOC}/fia_2026_f1_regulations_-_section_a_general_provisions_-_iss_03_-_2026-06-25.pdf`],
    sporting: ["2026 Sporting Regulations, issue 9", `${DOC}/fia_2026_f1_regulations_-_section_b_sporting_-_iss_09_-_2026-10-01.pdf`],
    technical: ["2026 Technical Regulations, issue 21", `${DOC}/fia_2026_f1_regulations_-_section_c_technical_-_iss_21_-_2026-10-19.pdf`],
    financial: ["2026 Financial Regulations (teams), issue 8", `${DOC}/fia_2026_f1_regulations_-_section_d_financial_-_f1_teams_-_iss_08_-_2026-10-01.pdf`],
    operational: ["2026 Operational Regulations, issue 11", `${DOC}/fia_2026_f1_regulations_-_section_f_operational_-_iss_11_-_2026-10-01.pdf`],
  },
  2025: {
    sporting: ["2025 Sporting Regulations, issue 5", `${DOC}/fia_2025_formula_1_sporting_regulations_-_issue_5_-_2025-04-30.pdf`],
    technical: ["2025 Technical Regulations, issue 3", "https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf"],
    financial: ["2025 Financial Regulations, issue 25", `${DOC}/2025_fia_formula_1_financial_regulations_-_issue_25_-_2025-07-31.pdf`],
  },
  flags: ["FIA International Sporting Code, Appendix H", `${DOC}/appendix_h_2026_published_19102026.pdf`],
};

export const TOPICS = {
  weekend: ["Race weekend", "How the three days fit together."],
  points: ["Points", "What each finishing place is worth."],
  tyres: ["Tyres", "How many sets a driver gets, and which they must use."],
  flags: ["Flags and safety car", "What happens when something goes wrong on track."],
  penalties: ["Penalties", "What drivers are punished for, and how."],
  overtaking: ["Overtaking", "The moving wings and the extra power for the car behind."],
  car: ["The car", "Size, weight and safety."],
  engine: ["Engine", "What powers the car, and how many parts a driver may use."],
  teams: ["Teams and drivers", "Money, people and time off."],
};

/** How much of the race the leader completed, and the points for 1st, 2nd and so on. */
export const RACE_POINTS = [
  { label: "Two laps, but under 25%", points: [6, 4, 3, 2, 1] },
  { label: "25% to under 50%", points: [13, 10, 8, 6, 5, 4, 3, 2, 1] },
  { label: "50% to under 75%", points: [19, 14, 12, 10, 8, 6, 4, 3, 2, 1] },
  { label: "75% or more (full points)", points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] },
];
export const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];

const sporting = (art, page, more = {}) => ({ doc: "sporting", art, page, ...more });
const technical = (art, page, more = {}) => ({ doc: "technical", art, page, ...more });

export const RULES = [
  // ---------------------------------------------------------------- race weekend
  {
    id: "practice", topic: "weekend", title: "Practice", words: "free practice FP1 FP2 FP3",
    both: { value: "3 sessions, or 1 at a sprint", text: "A normal weekend has three one-hour practice sessions: two on the first day and one on the second. A sprint weekend has only one." },
    2025: sporting("38", 45), 2026: sporting("B2.1", 18),
  },
  {
    id: "qualifying", topic: "weekend", title: "Qualifying", words: "Q1 Q2 Q3 knockout grid",
    both: { text: "Qualifying has three parts. The slowest cars drop out after the first two, and the last ten fight for pole position. Lap times are wiped before each new part." },
    2025: sporting("39.2", 47, { value: "18, 15 and 12 minutes", points: ["Q1: 18 minutes, slowest five out", "Q2: 15 minutes, slowest five out", "Q3: 12 minutes, top ten"] }),
    2026: sporting("B2.4.2", 22, { value: "18, 15 and 13 minutes", points: ["Q1: 18 minutes, slowest six out", "Q2: 15 minutes, slowest six out", "Q3: 13 minutes, top ten"] }),
    change: "With 22 cars instead of 20, six go out each time instead of five. Q3 is a minute longer.",
  },
  {
    id: "sprint-qualifying", topic: "weekend", title: "Sprint qualifying", words: "SQ1 SQ2 SQ3 shootout",
    both: { text: "This shorter version of qualifying sets the grid for the sprint. Drivers must use medium tyres in the first two parts and softs in the last, unless it is wet." },
    2025: sporting("39.3", 47, { value: "12, 10 and 8 minutes, five out", points: ["SQ1: 12 minutes, slowest five out", "SQ2: 10 minutes, slowest five out", "SQ3: 8 minutes, top ten"] }),
    2026: sporting("B2.2.2", 19, { value: "12, 10 and 8 minutes, six out", points: ["SQ1: 12 minutes, slowest six out", "SQ2: 10 minutes, slowest six out", "SQ3: 8 minutes, top ten"] }),
    change: "Six cars go out after each of the first two parts, instead of five.",
  },
  {
    id: "sprint", topic: "weekend", title: "Sprint", words: "short race saturday",
    both: { value: "100 km", text: "A short race on the second day of a sprint weekend. It runs for the fewest laps that pass 100 km, and for no more than an hour, or an hour and a half with stoppages." },
    2025: sporting("5.3", 3), 2026: sporting("B2.3", 20),
  },
  {
    id: "race-distance", topic: "weekend", title: "Race distance", words: "laps length time limit monaco two hours",
    both: { value: "305 km", text: "A Grand Prix runs for the fewest laps that pass 305 km. Monaco is the exception, at 260 km. If two hours pass first, the race ends early. Red flag stoppages can stretch that to three hours in total." },
    2025: sporting("5.4", 4), 2026: sporting("B2.5", 24),
  },
  {
    id: "start", topic: "weekend", title: "Race start", words: "lights formation lap grid",
    both: { text: "Cars do a formation lap, then stop in their grid boxes. Five red lights come on one after another. When they all go out, the race starts. The wait is up to the starter, so nobody can time it." },
    2025: sporting("44.10", 58, { value: "Five red lights" }),
    2026: sporting("B5.7.2", 39, { value: "Blue lights, then five reds" }),
    change: "Blue lights flash on the grid for five seconds before the first red light comes on.",
  },
  {
    id: "parc-ferme", topic: "weekend", title: "Parc fermé", words: "setup locked changes",
    both: { value: "Set-up locked from qualifying", text: "Once a car leaves the pits for qualifying, the team can no longer change its set-up until the race starts. Only listed work, such as adjusting the front wing, is allowed. A sprint has its own locked period, from sprint qualifying to the start." },
    2025: sporting("40.2", 48), 2026: sporting("B3.5", 31),
  },
  {
    id: "heat", topic: "weekend", title: "Hot races", words: "heat hazard cooling vest temperature",
    both: { value: "Above 31 °C heat index", text: "If the heat index, which mixes temperature and humidity, is forecast above 31 °C, officials can declare a heat hazard. Every car must then carry a driver cooling system. Drivers can choose not to wear the cooling clothing, but the car then carries extra weight instead." },
    2025: sporting("26.19", 30), 2026: sporting("B1.5.10", 7),
  },
  {
    id: "rain-hazard", topic: "weekend", title: "Rain warnings", words: "wet weather hazard forecast",
    2026: sporting("B1.5.11", 8, { value: "Above 40% chance of rain", text: "If the chance of rain is forecast above 40%, the Race Director can declare a rain hazard. Teams may then do some extra listed work on a car that would otherwise be locked." }),
    change: "This is a new rule.",
  },
  // ---------------------------------------------------------------- points
  {
    id: "race-points", topic: "points", title: "Grand Prix points", words: "win fastest lap",
    both: { value: "25 for a win", text: "The top ten score: 25, 18, 15, 12, 10, 8, 6, 4, 2 and 1. If the race is stopped before 75% of its distance, fewer points are given. There is no bonus point for the fastest lap." },
    2025: sporting("6.4", 5), 2026: { doc: "general", art: "A2.2.1", page: 9 },
  },
  {
    id: "sprint-points", topic: "points", title: "Sprint points",
    both: { value: "8 for a win", text: "The top eight score: 8, 7, 6, 5, 4, 3, 2 and 1. If the leader covers less than half the sprint, nobody scores." },
    2025: sporting("6.4", 5), 2026: { doc: "general", art: "A2.2.2", page: 10 },
  },
  {
    id: "ties", topic: "points", title: "Level on points", words: "tie championship title countback",
    both: { value: "Most wins decides", text: "If two drivers or teams finish the season level, the one with more wins is ahead. If they are still level, second places count, then thirds, and so on." },
    2025: sporting("7.2", 6), 2026: { doc: "general", art: "A2.1.4", page: 9 },
  },
  // ---------------------------------------------------------------- tyres
  {
    id: "tyre-sets", topic: "tyres", title: "Dry tyres per weekend", words: "sets soft medium hard slicks",
    both: { value: "13 sets, or 12 at a sprint", text: "Each driver gets a fixed number of dry sets for the weekend and hands some back after each practice session.", points: ["Normal weekend: 2 hard, 3 medium, 8 soft", "Sprint weekend: 2 hard, 4 medium, 6 soft"] },
    2025: sporting("30.2", 33), 2026: sporting("B6.2.4", 57),
  },
  {
    id: "wet-tyres", topic: "tyres", title: "Rain tyres", words: "intermediate inters wets green blue",
    both: { text: "Intermediates are for a damp track and full wets are for heavy rain. If a race starts behind the Safety Car because of rain and officials call for full wets, everyone must use them until the Safety Car pulls in." },
    2025: sporting("30.2", 32, { value: "5 intermediate, 2 wet", points: ["Monaco: 3 sets of full wets"] }),
    2026: sporting("B6.3", 58, { value: "5 intermediate, 2 wet, everywhere" }),
    change: "Monaco no longer gets a third set of full wets.",
  },
  {
    id: "two-compounds", topic: "tyres", title: "Two types of dry tyre", words: "compounds pit stop mandatory monaco",
    both: { text: "In a dry race every driver must use at least two different types of dry tyre, which means at least one pit stop. Breaking this rule means disqualification. It doesn't apply once a driver has used rain tyres." },
    2025: sporting("30.5m", 37, { value: "2 types, and 3 sets in Monaco", points: ["Monaco only: at least three sets of tyres, wet or dry"] }),
    2026: sporting("B6.3.6", 59, { value: "2 types, at every race" }),
    change: "Monaco's special rule, which forced everyone to use three sets, is gone.",
  },
  // ---------------------------------------------------------------- flags and safety car
  {
    id: "yellow", topic: "flags", title: "Yellow flags", words: "danger slow lap deleted",
    both: { value: "Slow down, no overtaking", text: "One waved yellow means slow down and be ready to change direction. Two mean slow down a lot and be ready to stop. In qualifying, a lap set through double yellows is deleted." },
    2025: sporting("26.1", 28), 2026: sporting("B1.8.4", 13),
  },
  {
    id: "vsc", topic: "flags", title: "Virtual Safety Car", words: "VSC minimum time delta",
    both: { value: "Everyone slows, gaps stay", text: "Used when there is danger but no need for the real Safety Car. Every driver must keep to a set slow pace, and nobody may overtake. Teams can still pit, but only to change tyres. Racing restarts 10 to 15 seconds after the ending message." },
    2025: sporting("56", 67), 2026: sporting("B5.12", 44),
  },
  {
    id: "safety-car", topic: "flags", title: "Safety Car", words: "SC lapped cars restart bunch",
    both: { text: "The Safety Car leads the field slowly while the track is cleared. Overtaking is banned until each car crosses the line after the Safety Car goes in. Lapped cars may be told to pass and rejoin at the back. Laps behind the Safety Car count." },
    2025: sporting("55", 64, { value: "Queue within 10 car lengths" }),
    2026: sporting("B5.13", 45, { value: "Queue within 10 car lengths, 20 in poor visibility" }),
    change: "The Race Director can double the gap to 20 car lengths when it's hard to see.",
  },
  {
    id: "red-flag", topic: "flags", title: "Red flag", words: "suspended stopped restart",
    both: { value: "Session stopped", text: "Used when it's too dangerous even behind the Safety Car. Everyone drives slowly to the pit lane and lines up there. Overtaking is banned. The race then restarts either from a standing start on the grid or from a rolling start." },
    2025: sporting("57", 68), 2026: sporting("B5.14", 48),
  },
  // ---------------------------------------------------------------- penalties
  {
    id: "time-penalties", topic: "penalties", title: "Penalties during a race", words: "stewards five ten seconds drive-through stop-and-go",
    both: { value: "5 s, 10 s, drive-through, stop-and-go", text: "The stewards choose the penalty. From lightest to heaviest:", points: ["5 or 10 seconds: wait at the next pit stop before the team touches the car, or have the time added at the end", "Drive-through: drive through the pit lane without stopping", "Stop-and-go: stop in the pits for 10 seconds with no work on the car", "They can also give a grid drop, disqualify a driver or ban them from the next race"] },
    2025: sporting("54.3", 63), 2026: sporting("B1.9.5", 14),
  },
  {
    id: "false-start", topic: "penalties", title: "Jump start", words: "false start moved early lights",
    both: { text: "A driver who moves too early, or stops with a front tyre outside the grid box, gets a penalty." },
    2025: sporting("48.1", 60, { value: "Still from the 2nd red light" }),
    2026: sporting("B5.11.1", 43, { value: "Still from the 3rd red light" }),
    change: "Cars must be still from the third red light, not the second. The stewards can also now give a stop-and-go.",
  },
  {
    id: "track-limits", topic: "penalties", title: "Track limits", words: "white line kerb corner cutting advantage",
    both: { value: "Stay inside the white lines", text: "A car is off the track when no part of it touches the track. The white lines count as track, but the kerbs don't. A driver who goes off must rejoin safely and can't keep any lasting advantage." },
    2025: sporting("33.3", 41), 2026: sporting("B1.8.6", 13),
  },
  {
    id: "pit-speed", topic: "penalties", title: "Pit lane speeding", words: "limit fine euro",
    both: { value: "80 km/h limit", text: "Speeding in practice or qualifying costs the team €100 for each km/h over, up to €1,000. In a race, the driver gets a penalty. Some tracks have a lower limit." },
    2025: sporting("34.7", 41), 2026: sporting("B1.6.3", 10),
  },
  {
    id: "reprimands", topic: "penalties", title: "Reprimands", words: "warning five grid drop",
    both: { value: "5 in a season: 10 grid places", text: "A reprimand is an official warning. A driver's fifth in one season brings a 10-place grid drop, as long as at least four were for driving." },
    2025: sporting("18.2", 19), 2026: sporting("B1.9.5f", 15),
  },
  {
    id: "penalty-points", topic: "penalties", title: "Penalty points", words: "super licence ban race twelve 12",
    both: { value: "12 points: one-race ban", text: "The stewards can also put penalty points on a driver's licence. Each point lasts 12 months. A driver who reaches 12 misses the next race weekend." },
    2025: sporting("4.2", 3), 2026: { doc: "general", art: "A3.3.1b", page: 14 },
  },
  // ---------------------------------------------------------------- overtaking
  {
    id: "moving-wings", topic: "overtaking", title: "Moving wings", words: "active aero DRS straight mode corner mode flap",
    2025: sporting("22.1", 23, { value: "DRS: rear wing only", text: "A flap in the rear wing opens on marked straights to cut drag. In a race, a driver may only use it when less than one second behind another car, and not until one lap after the start or a Safety Car restart." }),
    2026: sporting("B7.1", 63, { value: "Front and rear wings, for everyone", text: "On marked straights every driver can flatten both wings to cut drag (Straight Mode). They go back for the corners (Corner Mode). It doesn't matter how close another car is. When grip is low, only the front wing may move." }),
    change: "DRS is gone. Both wings move now, and every driver can use them on every lap.",
  },
  {
    id: "overtake-mode", topic: "overtaking", title: "Overtake", words: "override mode boost electric power detection",
    2026: sporting("B7.2", 65, { value: "Extra electric power when close", text: "A driver who is close enough to the car ahead at a detection line gets more electric power at high speed, and may recover up to 0.5 MJ more energy that lap. The FIA sets the gap and the lines for each track. It's switched off at the start, behind the Safety Car and when grip is low." }),
    change: "This replaces DRS as the help for the car behind.",
  },
  // ---------------------------------------------------------------- the car
  {
    id: "size", topic: "car", title: "Size", words: "wheelbase width length dimensions",
    both: { text: "The wheelbase is the distance between the front and rear wheels. Both numbers are the most the rules allow." },
    2025: technical("3.4", 15, { value: "3,600 mm wheelbase, 2,000 mm wide" }),
    2026: technical("C2.3", 10, { value: "3,400 mm wheelbase, 1,900 mm wide" }),
    change: "Cars are 200 mm shorter between the wheels and 100 mm narrower.",
  },
  {
    id: "weight", topic: "car", title: "Minimum weight", words: "mass kg disqualified",
    2025: technical("4.1", 47, { value: "800 kg", text: "This includes the driver and the tyres, but not fuel. A car found underweight can be disqualified." }),
    2026: technical("C4.1", 59, { value: "724 kg plus tyres", text: "This includes the driver, but not fuel. The weight of a set of tyres is added on top, and qualifying adds 2 kg more. The FIA gave 768 kg in total when it announced these rules. A car found underweight can be disqualified." }),
    change: "Cars are roughly 30 kg lighter. The tyres are now counted separately.",
  },
  {
    id: "driver-weight", topic: "car", title: "Driver weight", words: "ballast mass",
    both: { value: "At least 82 kg", text: "A light driver carries extra weight in the cockpit to reach the minimum, so being light is no advantage." },
    2025: technical("4.6.2", 48), 2026: technical("C4.5.2", 60),
  },
  {
    id: "halo", topic: "car", title: "Halo", words: "safety roll structure head protection",
    both: { value: "Required on every car", text: "The halo is the bar around the driver's head. It must meet an FIA standard and come from a supplier the FIA has approved, so teams can't make their own." },
    2025: technical("12.4.2", 103), 2026: technical("C12.4.2", 123),
  },
  // ---------------------------------------------------------------- engine
  {
    id: "engine-type", topic: "engine", title: "Engine type", words: "power unit V6 turbo hybrid MGU-H MGU-K",
    both: { text: "Every car has a 1.6-litre V6 with a turbo, and an electric motor (the MGU-K) that drives the rear wheels and recovers energy under braking." },
    2025: technical("5.2", 52, { value: "1.6 V6 turbo hybrid, with MGU-H", points: ["A second motor, the MGU-H, recovers energy from the turbo"] }),
    2026: technical("C5.1", 61, { value: "1.6 V6 turbo hybrid, no MGU-H" }),
    change: "The MGU-H, which recovered energy from the turbo, is gone.",
  },
  {
    id: "electric-power", topic: "engine", title: "Electric power", words: "battery ERS MGU-K kW energy recharge harvest",
    both: { text: "The rules limit how strong the electric motor can be and how much energy it can recover each lap. The battery can swing by no more than 4 MJ." },
    2025: technical("5.3.2", 53, { value: "Up to 120 kW", points: ["The MGU-K can put up to 2 MJ a lap into the battery"] }),
    2026: technical("C5.2", 64, { value: "Up to 350 kW", points: ["Up to 8.5 MJ recovered a lap, less at some tracks", "Power fades at high speed: from 290 km/h, or from about 337 km/h with Overtake"] }),
    change: "The electric motor is almost three times as strong, and can recover about four times as much energy.",
  },
  {
    id: "fuel", topic: "engine", title: "Fuel", words: "petrol sustainable ethanol E10 flow refuelling",
    2025: technical("16.4.4", 132, { value: "At least 10% sustainable", text: "Petrol with at least 10% sustainable ethanol. The engine can burn up to 100 kg an hour. Refuelling is only allowed in the garage, never during a race." }),
    2026: technical("C16.1.2", 164, { value: "Fully sustainable", text: "The fuel must be made from sustainable sources, such as waste or plants that aren't food. A small amount of additives is excepted. The limit is now on energy: 3,000 MJ an hour. Refuelling is only allowed in the garage, never during a race." }),
    change: "All of the fuel must be sustainable, up from a tenth. Fuel flow is limited by energy, not weight.",
  },
  {
    id: "compression", topic: "engine", title: "Compression ratio", words: "16 18 hot cold cylinder",
    both: { text: "This is how tightly the engine squeezes fuel and air before burning it. A higher ratio gives more power, so the rules cap it." },
    2025: technical("5.4.6", 56, { value: "18 to 1" }),
    2026: technical("C5.4.3", 68, { value: "16 to 1", points: ["Since 1 June 2026 it's checked with the engine hot (130 °C) as well as cold"] }),
    change: "The cap dropped from 18 to 16, and a hot check was added during the season.",
  },
  {
    id: "engine-limit", topic: "engine", title: "Engine parts per season", words: "allowance grid penalty new engine turbo",
    both: { text: "Each driver has a limit for the season. Using one more of any part costs 10 grid places the first time, and 5 each time after that." },
    2025: sporting("28.2", 31, { value: "4 engines", points: ["4 each: engine, turbo, MGU-H, MGU-K", "2 each: battery, control electronics", "8 exhaust sets"] }),
    2026: sporting("B8.2", 67, { value: "3 engines, plus 1 extra this year", points: ["3 each: engine, turbo, exhaust set", "2 each: battery, control electronics, MGU-K", "For 2026 only, one extra of each is allowed"] }),
    change: "The limits are lower, but every driver gets one extra of each part in the first year.",
  },
  // ---------------------------------------------------------------- teams and drivers
  {
    id: "cost-cap", topic: "teams", title: "Cost cap", words: "budget money spending dollars",
    both: { text: "This is the most a team may spend on performance in a year. Some costs are left out, and the figure is adjusted for inflation." },
    2025: { doc: "financial", art: "2.3", page: 3, value: "$135 million", points: ["For 21 races, plus $1.8 million for each extra race"] },
    2026: { doc: "financial", art: "D4.1.2", page: 8, value: "$215 million", points: ["For up to 24 races, plus $1.8 million for each extra race"] },
    change: "The headline figure is higher. More costs may count towards it, so the two aren't directly comparable.",
  },
  {
    id: "drivers", topic: "teams", title: "Drivers per team", words: "reserve replacement substitute",
    both: { value: "Up to 4 a season", text: "A team may race up to four different drivers in a season. Any of them can score points." },
    2025: sporting("32.1", 40), 2026: sporting("B1.7.1", 11),
  },
  {
    id: "rookies", topic: "teams", title: "Rookie practice", words: "young driver FP1 test",
    both: { value: "Twice per car", text: "Twice a season, each car must be driven in first or second practice by someone who has started no more than two Grands Prix. That makes four rookie sessions for each team." },
    2025: sporting("32.4", 40), 2026: sporting("B1.7.3", 11),
  },
  {
    id: "curfew", topic: "teams", title: "Curfew", words: "overnight staff restricted period",
    both: { text: "Team staff who work on the cars must stay away from the track for set hours before the sessions. Each team gets a few exceptions a season." },
    2025: sporting("23", 24, { value: "58 staff per team" }),
    2026: sporting("B9", 70, { value: "60 staff per team" }),
    change: "Teams may bring 60 staff to work on the cars, up from 58.",
  },
  {
    id: "shutdown", topic: "teams", title: "Factory shutdown", words: "summer break winter christmas holiday",
    both: { value: "14 days in summer, 9 in winter", text: "Each team must close its factory for 14 days in July or August, and for nine days from 24 December. No design work, wind tunnel or car building is allowed." },
    2025: sporting("24.1", 25), 2026: { doc: "operational", art: "F3.1.1", page: 5 },
  },
];

export const FLAGS = [
  { name: "Yellow", look: "yellow", text: "Danger ahead. Slow down and don't overtake." },
  { name: "Double yellow", look: "double", text: "Serious danger. Slow down a lot and be ready to stop." },
  { name: "Green", look: "green", text: "The track is clear again." },
  { name: "Red", look: "red", text: "The session is stopped. Go slowly to the pits." },
  { name: "Blue", look: "blue", text: "A faster car is about to pass. In a race, a driver being lapped must let it by." },
  { name: "White", look: "white", text: "There is a much slower vehicle ahead." },
  { name: "Yellow and red stripes", look: "slippery", text: "The track ahead is slippery." },
  { name: "Black and white", look: "warning", text: "A warning for unsporting driving. The next time may bring a penalty." },
  { name: "Black with orange disc", look: "damage", text: "The car has a dangerous fault. Pit on the next lap." },
  { name: "Black", look: "black", text: "The driver must return to the pits." },
  { name: "Chequered", look: "chequered", text: "The session is over." },
];

const S27 = `${DOC}/fia_2027_f1_regulations_-_section_b_sporting_-_iss_02_-_2026-12-10.pdf`;
const T27 = `${DOC}/fia_2027_f1_regulations_-_section_c_technical_-_iss_05_-_2026-12-10.pdf`;
/** What the published 2027 rules already say. */
export const NEXT = {
  rules: [
    { title: "Shorter races", text: "Races drop from 305 km to 290 km. Monaco stays at 260 km.", source: "2027 Sporting Regulations, article B2.5.2", url: `${S27}#page=23` },
    { title: "Less electric power", text: "In races the electric motor is held to 300 kW, or 350 kW with Overtake.", source: "2027 Technical Regulations, article C5.2.8", url: `${T27}#page=72` },
    { title: "More from the engine", text: "The fuel limit rises 5%, from 3,000 to 3,150 MJ an hour.", source: "2027 Technical Regulations, article C5.2.3", url: `${T27}#page=72` },
    { title: "Bigger battery swing", text: "The battery can swing by 4.5 MJ, up from 4 MJ.", source: "2027 Technical Regulations, article C5.2.9", url: `${T27}#page=73` },
    { title: "Engines checked hot", text: "The compression ratio is measured only with the engine at 130 °C.", source: "2027 Technical Regulations, article C5.4.3", url: `${T27}#page=77` },
  ],
  note: "From the 2027 rules published on 10 December 2026. They can still change before the season starts.",
};
