// Public facts about each season's cars. Every car lists where its facts come from.
// Anything no public source confirms is left out, and the page says so.
// Special liveries only get a colour scheme when a source describes the colours.
// A car that changed its everyday look mid-season has `scheme` and `when` for the current
// one, and lists the older ones in `earlier`. Those don't count as special editions.

export const SOURCES = {
  fia26: ["FIA 2026 technical regulations, issue 16", "https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_16_-_2026-02-27.pdf"],
  fiaNews: ["FIA: 2026 regulations overview", "https://api.fia.com/news/new-era-competition-fia-showcases-future-focused-formula-1-regulations-2026-and-beyond"],
  racetech: ["Race Tech: 2026 tech spec round-up", "https://www.racetechmag.com/2026/02/f1s-2026-liveries-and-tech-spec-round-up/"],
  autosport: ["Autosport: 2026 car designs", "https://www.autosport.com/f1/news/how-the-f1-2026-cars-produced-some-nice-surprises-amid-the-noise/10802142/"],
  wiki26: ["Wikipedia: 2026 season entries", "https://en.wikipedia.org/wiki/2026_Formula_One_World_Championship"],
  f1liv: ["Formula1.com: special liveries of 2026", "https://www.formula1.com/en/latest/article/from-a-michael-schumacher-special-to-a-godzilla-takeover-the-best-special-liveries-of-the-2026-f1-season.oYPKeDlmd3VRDbW0s0uUk"],
  pit: ["Pit Debrief: special liveries of 2026", "https://www.pitdebrief.com/post/all-the-special-liveries-for-the-2026-f1-season/"],
  crash: ["Crash.net: 2026 cars and liveries", "https://www.crash.net/f1/news/1088479/1/f1-2026-every-teams-car-and-livery-revealed-so-far"],
  silverstone: ["Silverstone: 2026 livery reveals", "https://www.silverstone.co.uk/news/f1-car-launches-2026-every-teams-livery-reveal"],
  pushpull: ["Happy Hour Racing: push-rod and pull-rod in 2026", "https://happyhourracing.com/blogs/news/f1-suspension-explained-pushrod-vs-pullrod-in-2026"],
  chronicle: ["F1 Chronicle: 2026 engine specs", "https://f1chronicle.substack.com/p/exploring-the-power-dynamics-of-f1"],
  rtr: ["RTR Sports: 2025 and 2026 engine specs", "https://rtrsports.com/en/blog/2025-formula-1-engine-specs/"],
  dream: ["Formula Dream: the power unit explained", "https://www.formuladream.app/blog/f1-power-unit-explained"],
  tyres: ["Mercedes F1: 2026 tyre sizes", "https://www.mercedesamgf1.com/news/what-are-the-tyre-options-for-the-2026-qatar-gp"],
  tyres25: ["SportsFlux: 2025 and 2026 tyre sizes", "https://sportsflux.org/f1-tyres-explained/"],
  w17: ["Wikipedia: Mercedes W17", "https://en.wikipedia.org/wiki/Mercedes_W17"],
  mac26: ["Wikipedia: Cadillac MAC-26", "https://en.wikipedia.org/wiki/Cadillac_MAC-26"],
  mac26b: ["RacingNews365: why Cadillac changed its livery", "https://racingnews365.com/why-cadillac-has-changed-its-f1-livery-from-striking-debut-look"],
  rb22: ["PlanetF1: RB22 first look", "https://www.planetf1.com/features/red-bull-rb22-first-look-conventional-layout-with-subtle-aero-innovations"],
  fw48: ["Wikipedia: Williams FW48", "https://en.wikipedia.org/wiki/Williams_FW48"],
  a526: ["Wikipedia: Alpine A526", "https://en.wikipedia.org/wiki/Alpine_A526"],
  r26: ["Wikipedia: Audi R26", "https://en.wikipedia.org/wiki/Audi_R26"],
  ferPu: ["Wikipedia: Ferrari V6 hybrid power unit", "https://en.wikipedia.org/wiki/Ferrari_V6_hybrid_Formula_One_power_unit"],
  rbPu: ["Wikipedia: Red Bull Ford power unit", "https://en.wikipedia.org/wiki/Red_Bull_Ford_V6_hybrid_Formula_One_power_unit"],
  mcl39: ["Wikipedia: McLaren MCL39", "https://en.wikipedia.org/wiki/McLaren_MCL39"],
  mcl39b: ["F1-Fansite: McLaren MCL39", "https://www.f1-fansite.com/f1-cars/mclaren-mcl39-specs-info/"],
  sf25: ["Ferrari: SF-25", "https://www.ferrari.com/en-EN/formula1/sf-25"],
  sf25b: ["F1-Fansite: Ferrari SF-25", "https://www.f1-fansite.com/f1-cars/ferrari-sf-25-specs-info/"],
  w16: ["Mercedes F1: W16 specifications", "https://www.mercedesamgf1.com/f1-w16-2025-technical-specifications"],
  fw47: ["Wikipedia: Williams FW47", "https://en.wikipedia.org/wiki/Williams_FW47"],
  amr25: ["Wikipedia: Aston Martin AMR25", "https://en.wikipedia.org/wiki/Aston_Martin_AMR25"],
  vcarb02: ["Wikipedia: Racing Bulls VCARB 02", "https://en.wikipedia.org/wiki/Racing_Bulls_VCARB_02"],
  vcarb02b: ["PlanetF1: VCARB 02 uncovered", "https://www.planetf1.com/features/racing-bulls-vcarb-02-uncovered-more-than-meets-the-eye-for-red-bull-sister-team"],
  autosport25: ["Autosport: 2025 technical trends", "https://www.autosport.com/f1/news/the-prevailing-technical-trends-emerging-from-2025s-f1-launch-season/10697378/"],
  planet26: ["PlanetF1: 2026 suspension choices", "https://www.planetf1.com/f1-tech/push-rod-vs-pull-rod-how-f1-teams-are-shaping-2026-suspension-strategies"],
  rb21: ["The Race: Gary Anderson on the RB21", "https://www.the-race.com/formula-1/red-bull-secretive-rb21-reveal-gary-anderson-technical-analysis.md"],
  rb21b: ["auto motor und sport: Red Bull RB21", "https://www.auto-motor-und-sport.de/formel-1/red-bull-rb21-f1-2025-technik-infos-bilder/"],
  haas200: ["Formula1.com: Haas' 200th Grand Prix livery", "https://www.formula1.com/en/latest/article/gallery-check-out-haas-special-livery-for-their-200th-grand-prix-in-canada.4Q38Lnr7Gnkyr4tbW3qUVK"],
  haas25: ["The Race: Haas and Ferrari's 2025 suspension", "https://www.the-race.com/formula-1/ferrari-making-major-2025-f1-design-shift-haas-wont-follow/"],
  gallery25: ["Motorsport.com: all 2025 liveries", "https://au.motorsport.com/f1/news/gallery-all-10-formula-1-liveries-for-2025-season/10696885/"],
  race25: ["The Race: every 2025 car and livery", "https://www.the-race.com/formula-1/every-2025-f1-car-livery/"],
  vegas25: ["The Race: 2025 Las Vegas liveries", "https://www.the-race.com/formula-1/every-special-f1-livery-2025-vegas-grand-prix/"],
  vegas25b: ["autoevolution: 2025 Las Vegas liveries", "https://www.autoevolution.com/news/f1-all-the-special-liveries-for-the-2025-las-vegas-grand-prix-261243.html"],
  suzuka25: ["autoevolution: 2025 Suzuka liveries", "https://www.autoevolution.com/news/formula-1-all-the-special-liveries-at-the-2025-japanese-gp-249342.html"],
  half25: ["autoevolution: special liveries, first half of 2025", "https://www.autoevolution.com/news/f1-top-three-special-liveries-from-the-first-half-of-the-2025-formula-1-season-255630.html"],
  hebdo25: ["AutoHebdo: special liveries of 2025", "https://www.autohebdof1.com/news/f1/in-pictures-all-the-special-liveries-for-the-2025-season.html"],
  sponsor: ["Wikipedia: Formula One sponsorship liveries", "https://en.wikipedia.org/wiki/Formula_One_sponsorship_liveries"],
  cota25: ["Speedcafe: 2025 Austin liveries", "https://speedcafe.com/f1-news-2025-united-states-grand-prix-cota-liveries-photos-mclaren-racing-bulls-aston-martin-williams-haas/"],
  silver25: ["The Race: 2025 British Grand Prix liveries", "https://www.the-race.com/formula-1/all-the-special-liveries-2025-f1-british-grand-prix/"],
  velo25: ["Motorsport Week: McLaren's fan-designed livery", "https://www.motorsportweek.com/2025/12/03/mclaren-to-race-in-fan-inspired-livery-for-f1-title-showdown/"],
  lauda25: ["Ferrari: a livery for Niki Lauda", "https://www.ferrari.com/en-BE/formula1/articles/scuderia-ferrari-hp-celebrates-50th-anniversary-of-niki-lauda-first-world-title-at-monza"],
  willAll: ["Williams: every special livery", "https://www.williamsf1.com/articles/8750bed4-7fb1-415e-8b9d-bb8baa32b14c/every-special-atlassian-williams-f1-team-livery-ever"],
  flow26: ["PlanetF1: Williams' fan-voted testing livery", "https://www.planetf1.com/news/williams-reveals-first-f1-2026-testing-livery"],
  vcarbFc: ["Racing Bulls: the Barcelona livery", "https://www.visacashapprb.com/int-en/2026-barcelona-gp-livery-and-kit-reveal"],
  riviera25: ["Formula1.com: McLaren's Riviera livery", "https://www.formula1.com/en/latest/article/mclaren-reveal-tweaked-riviera-inspired-livery-for-monaco-and-spanish-grands.697HMvtQmLBNNiZilwTTUH"],
  c45: ["Sauber: C45", "https://www.sauber-group.com/en-kick/racing/car?slug=car"],
  slime25: ["Everything Motorsport: 2025 special liveries", "https://www.everythingmotorsport.com/best-and-worst-special-liveries-of-f1-so-far/"],
};

// What the rules fix for every car in a season.
export const RULES = {
  2026: {
    wheelbase: 3400, width: 1900, weight: 768, tyreFront: [705, 280], tyreRear: [710, 375],
    aero: "Active front and rear wings", iceKw: 400, ersKw: 350, mguh: false, floorHalf: 725,
    sources: ["fia26", "fiaNews", "tyres", "chronicle", "dream"],
  },
  2025: {
    wheelbase: 3600, width: 2000, weight: 800, tyreFront: [720, 305], tyreRear: [720, 405],
    aero: "Fixed front wing, DRS on the rear", iceKw: 550, ersKw: 120, mguh: true, floorHalf: 800,
    sources: ["fiaNews", "tyres25", "dream", "rtr"],
  },
};

const M17 = { name: "Mercedes-AMG F1 M17", maker: "Mercedes" };
const F0676 = { name: "Ferrari 067/6", maker: "Ferrari" };
const DM01 = { name: "Red Bull Ford DM01", maker: "Red Bull Ford Powertrains" };
const M16 = { name: "Mercedes-AMG F1 M16", maker: "Mercedes" };
const RBPT = { name: "Honda RBPTH003", maker: "Honda RBPT" };

/** One special edition. scheme is only given when the colours are documented. */
const sp = (gp, round, title, text, src, scheme = null) => ({ gp, round, title, text, src, scheme });

export const CARS = [
  // ------------------------------------------------------------------ 2026
  {
    season: 2026, id: "mercedes", team: "Mercedes", chassis: "W17", engine: M17, works: true, front: "push", rear: "push",
    look: "Silver at the back, black towards the nose, with teal-green accents.",
    notes: ["Won the 2026 constructors' title, and Mercedes engines also power McLaren, Williams and Alpine.", "Mercedes publishes a 3,400 mm wheelbase, the longest the rules allow."],
    specials: [
      sp("Japanese", 3, "Unleashing the beast", "Black and silver with green accents, and a grey wolf on the front wing.", "pit", { base: "#a9afb6", second: "#0b0b0d", accent: "#00d7b6" }),
      sp("Bahrain (Sepang)", 16, "Petronas green", "Much more green next to the black, for the team's Malaysian partner on F1's return to Sepang.", "f1liv", { base: "#00a19b", second: "#0b0b0d", accent: "#c4c9cf" }),
      sp("United States", 18, "MANUFAKTUR blue", "Silver swapped for blue, to show off Mercedes' road car customisation programme. The drivers' suits matched.", "f1liv", { base: "#4f7ea8", second: "#0e0e10", accent: "#c4c9cf" }),
    ],
    sources: ["wiki26", "w17", "racetech", "f1liv", "pit"],
  },
  {
    season: 2026, id: "ferrari", team: "Ferrari", chassis: "SF-26", engine: F0676, works: true, front: "push", rear: "push",
    look: "Red with a white engine cover section and black lower edges.",
    specs: [["Layout", "90° V6, 4 valves per cylinder"], ["Bore × stroke", "80 × 53 mm"], ["Fuel injection", "Direct, up to 350 bar"], ["Turbo speed", "Up to 150,000 rpm"], ["Fuel energy flow", "Up to 3,000 MJ/h"], ["Electric motor speed", "Up to 60,000 rpm"], ["Battery pack", "At least 35 kg, up to 1,000 V"], ["Gearbox", "8 forward gears plus reverse, longitudinal"], ["Brakes", "Brembo ventilated carbon discs"], ["Weight quoted", "770 kg with coolant, oil and driver"]],
    notes: ["Ferrari publishes more engine detail than the other teams in our sources.", "An upgraded version, the 067/7, arrived during the season.", "The same engine family powers Haas and Cadillac."],
    specials: [
      sp("Italian", 13, "Schumacher tribute", "Marks 30 years since Michael Schumacher joined. Classic red without the white engine cover, retro numbers, gold on the wheels and seven stars on the nose.", "pit", { base: "#c4000d", second: "#141414", accent: "#c9a227", parts: { rim: "accent", frontFlap: "base", fin: "base" }, rules: [{ part: "body", y: [0, 0.26], c: "second" }, { part: "pod", y: [0, 0.26], c: "second" }] }),
      sp("United States", 18, "Blueprint", "Technical drawings and sketch lines across the engine cover, made with HP.", "f1liv", { base: "#e1000f", second: "#141414", accent: "#f4f4f4", rules: [{ part: "body", y: [0, 0.26], c: "second" }, { part: "pod", y: [0, 0.26], c: "second" }, { part: "body", z: [-3, 0.1], y: [0.5, 1.1], pattern: { type: "grid", size: 0.16, fill: 0.14 }, c: "accent" }] }),
    ],
    sources: ["wiki26", "racetech", "ferPu", "f1liv", "pit"],
  },
  {
    season: 2026, id: "red-bull", team: "Red Bull", chassis: "RB22", engine: DM01, works: true, front: "push", rear: "push",
    look: "Glossy blue again after a decade of matt paint, with red, yellow and a subtle woven pattern.",
    specs: [["Gearbox", "8-speed, designed and built by Red Bull Technology"], ["Brakes", "Carbon discs with Brembo calipers"], ["Wheels", "OZ, 18-inch"], ["Fuel and oil", "Esso Synergy, Mobil 1"]],
    notes: ["Red Bull's first season with its own engine, developed with Ford.", "Formula1.com lists no true one-off for Red Bull in 2026, only the new glossy look launched in Detroit.", "Sources disagree on the front suspension: PlanetF1 and Happy Hour Racing say push-rod, Wikipedia says pull-rod. We show push-rod."],
    specials: [],
    sources: ["wiki26", "racetech", "rbPu", "pushpull", "rb22", "planet26", "f1liv"],
  },
  {
    season: 2026, id: "mclaren", team: "McLaren", chassis: "MCL40", engine: M17, front: "push", rear: "push",
    look: "Papaya orange with black.",
    notes: ["Switched from pull-rod to push-rod front suspension for 2026.", "Uses customer Mercedes engines."],
    specials: [
      sp("Barcelona shakedown", null, "Stealth", "A one-off dark look for the first runs, before the real livery was shown.", "crash", { base: "#1b1c20", second: "#101114", accent: "#3a3c42" }),
      sp("Monaco", 6, "1000th Grand Prix", "Metallic papaya and dark grey with a large 1000 on the sidepods. Used again in Barcelona.", "pit", { base: "#e8701a", second: "#34373d", accent: "#c9ccd2" }),
      sp("British", 9, "White and green", "Orange swapped for white and green, inspired by McLaren's 1966 M2B, with Google Gemini.", "f1liv", { base: "#f4f5f2", second: "#0e6b3f", accent: "#0e6b3f", parts: { rearWing: "#0d1512", rearFlap: "#0d1512", endplates: "#0d1512", frontWing: "second", frontTop: "base", helmet: "second" }, rules: [{ part: "body", z: [1.7, 3], c: "second" }, { part: "body", y: [0, 0.3], c: "second" }, { part: "pod", y: [0, 0.27], c: "#0d1512" }] }),
      sp("Italian", 13, "OKX takeover", "A sponsor design on both cars, used again in Madrid. Our sources don't describe the colours.", "pit"),
      sp("Mexico City", 19, "Velo takeover", "A sponsor design. Our sources don't describe the colours.", "f1liv"),
    ],
    sources: ["wiki26", "racetech", "mcl39", "crash", "f1liv", "pit"],
  },
  {
    season: 2026, id: "racing-bulls", team: "RB F1 Team", name: "Racing Bulls", chassis: "VCARB 03", engine: DM01, front: "push", rear: "push",
    look: "White with blue and splashes of colour.",
    notes: ["Shares the Red Bull Ford engine with its sister team."],
    specials: [
      sp("Japanese", 3, "Cherry Edition", "White, red and silver brush strokes by calligrapher Bisen Aoyagi.", "pit", { base: "#f6f6f6", second: "#c8102e", accent: "#b9bcc2", rules: [{ part: "body", z: [2.4, 3], c: "second" }, { pattern: { type: "blobs", size: 0.9, fill: 0.36 }, slant: 1, c: "second" }, { pattern: { type: "stripes", size: 0.7, fill: 0.14 }, c: "accent" }] }),
      sp("Miami", 4, "Summer Edition", "Bright yellow and black, for a lime-flavoured Red Bull.", "pit", { base: "#f7e017", second: "#111111", accent: "#a4c639" }),
      sp("Barcelona", 7, "Football", "VCARB FC: sharp, angular shapes from football shirts, as the World Cup began. The crest joins a chequered flag with three stars, for the three host nations and the team's third year. Our sources don't describe the colours.", "vcarbFc"),
    ],
    sources: ["wiki26", "rbPu", "pushpull", "f1liv", "pit"],
  },
  {
    season: 2026, id: "alpine", team: "Alpine F1 Team", name: "Alpine", chassis: "A526", engine: M17, front: "pull", rear: "push",
    look: "Blue with BWT pink.",
    notes: ["The team's first season with Mercedes engines, after Renault stopped building its own.", "One of three teams with pull-rod front suspension."],
    specials: [
      sp("Miami", 4, "Mercado Libre yellow", "Bright yellow, for the return of the sponsor's handshake logo.", "f1liv", { base: "#ffe600", second: "#0b3b8f", accent: "#0b3b8f" }),
    ],
    sources: ["wiki26", "a526", "autosport", "f1liv"],
  },
  {
    season: 2026, id: "haas", team: "Haas F1 Team", name: "Haas", chassis: "VF-26", engine: F0676, front: "push", rear: "push",
    look: "White, black and red.",
    specs: [["Gearbox", "8 forward gears plus reverse"], ["Brakes", "Brembo carbon discs, brake-by-wire"], ["Weight quoted", "770 kg minimum with driver, without fuel"]],
    notes: ["Has a large central engine cover fin.", "Works with Toyota Gazoo Racing."],
    specials: [
      sp("Japanese", 3, "Godzilla", "Godzilla on the engine cover in the usual red, black and white.", "f1liv", { base: "#f4f4f4", second: "#0f0f0f", accent: "#e6002b" }),
      sp("United States", 18, "Godzilla Minus Zero", "Icy blue on white, for the new film.", "f1liv", { base: "#f2f7fb", second: "#1a1a1a", accent: "#4cc3ff", rules: [{ part: "body", y: [0, 0.3], c: "second" }, { part: "pod", y: [0, 0.3], c: "second" }, { part: "body", z: [-3, 0.3], pattern: { type: "blobs", size: 0.7, fill: 0.55 }, c: "accent" }, { part: "pod", z: [-3, 0.2], pattern: { type: "blobs", size: 0.7, fill: 0.5 }, c: "accent" }] }),
    ],
    sources: ["wiki26", "racetech", "f1liv", "pit"],
  },
  {
    season: 2026, id: "audi", team: "Audi", chassis: "R26", engine: { name: "Audi AFR 26 Hybrid", maker: "Audi" }, works: true, front: "push", rear: "push",
    length: 5440, height: 980,
    look: "Titanium silver at the front, black and red at the back.",
    notes: ["Audi's first Formula 1 car, built at the former Sauber factory.", "Published as 5,440 mm long and 980 mm tall. The blueprint outline for every car is based on those figures."],
    specials: [
      sp("Monaco", 6, "Tazio Nuvolari", "Red details turned yellow for the driver who raced in a yellow sweater.", "f1liv", { base: "#b9bcc2", second: "#121212", accent: "#ffd400" }),
      sp("Singapore", 17, "Peranakan", "Light blue and purple Peranakan patterns over silver, for Audi's first night race.", "f1liv", { base: "#aeb4c0", second: "#4b3f8f", accent: "#6cb8e6", rules: [{ part: "body", z: [-3, 0.2], pattern: { type: "dots", size: 0.16, fill: 0.62 }, c: "accent" }, { part: "pod", pattern: { type: "dots", size: 0.16, fill: 0.62 }, c: "accent" }, { part: "body", z: [-3, -0.4], c: "second" }, { part: "pod", z: [-3, 0], c: "second" }, { y: [0, 0.22], c: "#17181c" }] }),
      sp("São Paulo", 20, "Piso Paulista", "Dark with green and gold, using São Paulo's pavement pattern, for Gabriel Bortoleto's home race.", "f1liv", { base: "#15181a", second: "#0c6b3c", accent: "#e0b63a", rules: [{ part: "body", z: [-3, 0.2], pattern: { type: "stripes", size: 0.36, fill: 0.5 }, c: "second" }, { part: "pod", pattern: { type: "stripes", size: 0.36, fill: 0.5 }, c: "second" }, { part: "body", z: [0.2, 0.34], c: "accent" }, { part: "body", z: [2.4, 3], c: "accent" }] }),
    ],
    sources: ["wiki26", "r26", "racetech", "f1liv", "pit"],
  },
  {
    season: 2026, id: "williams", team: "Williams", chassis: "FW48", engine: M17, front: "pull", rear: "push",
    look: "Dark blue, lighter blue and white.",
    specs: [["Rear suspension detail", "Multi-link, push-rod"], ["Battery", "Lithium-ion"]],
    notes: ["One of three teams with pull-rod front suspension."],
    specials: [
      sp("Pre-season testing", null, "Flow State", "Swirling white accents on Williams blue. Fans in 162 countries picked it from six designs.", "willAll", { base: "#1247b8", second: "#0a1e5c", accent: "#ffffff", rules: [{ part: "body", y: [0, 0.28], c: "second" }, { pattern: { type: "blobs", size: 0.8, fill: 0.36 }, c: "accent" }] }),
      sp("British", 9, "Union Jack", "Red, white and blue on the nose and sides for the home race.", "pit", { base: "#0a1e5c", second: "#c8102e", accent: "#ffffff", rules: [{ part: "body", z: [1.2, 3], x: [0, 0.035], c: "second" }, { part: "body", z: [1.2, 3], x: [0.035, 0.07], c: "accent" }, { part: "pod", slant: 1.6, z: [-0.12, 0.12], c: "second" }, { part: "pod", slant: 1.6, z: [-0.24, 0.24], c: "accent" }, { part: "pod", y: [0.33, 0.39], c: "second" }, { part: "pod", y: [0.29, 0.43], c: "accent" }] }),
      sp("Spanish", 14, "FW07C", "White, green and navy, like the 1981 car.", "pit", { base: "#f4f6f5", second: "#0b6b3a", accent: "#0a1e5c" }),
      sp("Las Vegas", 21, "Blue chrome", "A reflective blue chrome finish with rainbow accents.", "f1liv", { base: "#2f6fe0", second: "#0a1e5c", accent: "#bfe0ff" }),
    ],
    sources: ["wiki26", "fw48", "autosport", "f1liv", "pit", "silverstone"],
  },
  {
    season: 2026, id: "aston-martin", team: "Aston Martin", chassis: "AMR26", engine: { name: "Honda RA626H", maker: "Honda" }, works: true, front: "push", rear: "push",
    look: "Aston Martin Racing Green with lime accents.",
    specs: [["Gearbox", "8-speed semi-automatic, built by the team"]],
    notes: ["The only team with Honda engines in 2026."],
    specials: [
      sp("Monaco", 6, "From Rock to Racetrack", "Colour-shifting copper and gold with hexagons, for mining partner Maaden.", "f1liv", { base: "#b0623a", second: "#4a2f25", accent: "#d9a441", rules: [{ y: [0, 0.24], c: "second" }, { pattern: { type: "dots", size: 0.14, fill: 0.6 }, z: [-3, 0.6], c: "accent" }] }),
      sp("United States", 18, "Five years with Cognizant", "Shades of blue next to the green.", "f1liv", { base: "#00665e", second: "#1f4fb0", accent: "#6fc3ff" }),
      sp("Las Vegas", 21, "CoreWeave", "Black and white sweeps alongside the green.", "f1liv", { base: "#00665e", second: "#0c0c0c", accent: "#f4f4f4", rules: [{ slant: 1.4, z: [-0.9, -0.5], c: "accent" }, { slant: 1.4, z: [-3, -0.5], c: "second" }, { y: [0, 0.24], c: "second" }] }),
    ],
    sources: ["wiki26", "racetech", "autosport", "chronicle", "f1liv", "pit"],
  },
  {
    season: 2026, id: "cadillac", team: "Cadillac F1 Team", name: "Cadillac", chassis: "MAC-26", engine: F0676, front: "pull", rear: "push",
    look: "Mostly white with black, the same on both sides. Close to the Miami special, which fans liked.",
    when: "From the Austrian Grand Prix",
    scheme: { base: "#f2f2f2", second: "#101010", accent: "#c9a227" },
    earlier: [
      { title: "Launch look", when: "Australia to Barcelona", text: "White on one side and black on the other, fading on the nose. Our 3D car can't split colours left and right, so it shows both on each side.", src: "mac26", scheme: { base: "#101010", second: "#f2f2f2", accent: "#c9a227", rules: [{ part: "pod", y: [0.38, 1], c: "second" }, { part: "body", z: [-3, -0.4], y: [0.45, 1], c: "second" }, { part: "pod", y: [0.34, 0.38], c: "accent" }] } },
    ],
    specs: [["Gearbox", "Own casing with Ferrari internals"], ["Front suspension detail", "Pull-rod with strong anti-dive"]],
    notes: ["The team's first Formula 1 car.", "One of three teams with pull-rod front suspension."],
    specials: [
      sp("Miami", 4, "First home race", "Black and white with 50 stars on the front wing and USA on the rear wing.", "pit", { base: "#101010", second: "#f2f2f2", accent: "#c8102e" }),
      sp("British", 9, "4th of July", "Red, white and blue for 250 years of American independence.", "f1liv", { base: "#f2f2f2", second: "#12306b", accent: "#c8102e", rules: [{ part: "body", z: [1.3, 3], c: "second" }, { part: "body", z: [-3, 0], pattern: { type: "stripes", size: 0.24, fill: 0.5 }, c: "accent" }, { part: "pod", z: [-3, 0], pattern: { type: "stripes", size: 0.24, fill: 0.5 }, c: "accent" }, { part: "pod", y: [0, 0.26], c: "second" }] }),
      sp("United States", 18, "The West", "White embroidery-style lines on black.", "f1liv", { base: "#0d0d0d", second: "#0d0d0d", accent: "#f2f2f2", rules: [{ pattern: { type: "blobs", size: 0.5, fill: 0.2 }, z: [-3, 0.4], c: "accent" }, { part: "body", z: [2.5, 3], c: "accent" }] }),
      sp("Las Vegas", 21, "See-through", "A translucent, colour-shifting finish that shows the car beneath, with rainbow lines like a circuit board. Made for the staff behind the scenes. It has no single colour for our 3D car to copy.", "pit"),
    ],
    sources: ["wiki26", "mac26", "mac26b", "racetech", "autosport", "f1liv", "pit"],
  },

  // ------------------------------------------------------------------ 2025
  {
    season: 2025, id: "mclaren", team: "McLaren", chassis: "MCL39", engine: M16, front: "pull", rear: "push",
    look: "Papaya orange with black.",
    notes: ["Won both 2025 titles, with 14 race wins."],
    specials: [
      sp("Shakedown", null, "Camouflage", "Papaya and black camouflage for the first runs.", "race25", { base: "#ff8000", second: "#15151a", accent: "#15151a", rules: [{ pattern: { type: "blobs", size: 0.8, fill: 0.5 }, c: "second" }] }),
      sp("Monaco", 8, "Riviera", "Nods to the M7A, which gave McLaren its first win in 1968. Used again in Spain and made with OKX. Our sources don't describe the colours.", "riviera25"),
      sp("British", 12, "Chrome", "Bright papaya and chrome, made with Google Chrome.", "half25", { base: "#c9ced6", second: "#ff8000", accent: "#ff8000" }),
      sp("United States", 19, "Gemini", "Papaya with a colour-shifting engine cover between white and chrome, for Google's AI. Used again in Mexico City.", "cota25", { base: "#ff8000", second: "#15151a", accent: "#dfe3ee", rules: [{ part: "body", z: [-3, 0.1], c: "accent" }, { part: "body", y: [0, 0.28], c: "second" }, { part: "pod", y: [0, 0.25], c: "second" }] }),
      sp("Abu Dhabi", 24, "Fan artwork", "Artwork by fans in the team's usual colours, made with Velo. Our sources don't describe the exact design.", "velo25"),
    ],
    sources: ["mcl39", "mcl39b", "race25", "half25"],
  },
  {
    season: 2025, id: "mercedes", team: "Mercedes", chassis: "W16", engine: M16, works: true, front: "push", rear: "push",
    look: "Silver and black with teal-green accents.",
    specs: [["Gearbox", "8 forward gears plus reverse, carbon-fibre case"], ["Brakes", "Carbone Industrie carbon discs, rear brake-by-wire"], ["Calipers", "Brembo, machined from solid aluminium"], ["Steering", "Power-assisted rack and pinion"]],
    notes: ["Mercedes published a full specification sheet for this car."],
    specials: [
      sp("British", 12, "Orange stars", "Orange stars among the silver and black, promoting the CONCEPT AMG GT XX road car.", "silver25", { base: "#b9bec5", second: "#0b0b0d", accent: "#ff6a13", rules: [{ part: "body", z: [-3, 0.2], pattern: { type: "dots", size: 0.22, fill: 0.5 }, c: "accent" }, { part: "body", y: [0, 0.4], c: "second" }, { part: "pod", y: [0, 0.4], c: "second" }] }),
    ],
    sources: ["w16", "gallery25", "silver25"],
  },
  {
    season: 2025, id: "red-bull", team: "Red Bull", chassis: "RB21", engine: RBPT, works: true, front: "pull", rear: "push",
    look: "Matt navy with red and yellow.",
    notes: ["The last Red Bull with Honda engines."],
    specials: [
      sp("Japanese", 3, "White Bull", "White with glossy dark red, saying goodbye to Honda at its home race.", "suzuka25", { base: "#f5f5f3", second: "#b3122a", accent: "#b3122a" }),
    ],
    sources: ["gallery25", "rb21", "rb21b", "suzuka25"],
  },
  {
    season: 2025, id: "ferrari", team: "Ferrari", chassis: "SF-25", engine: { name: "Ferrari 066/15", maker: "Ferrari" }, works: true, front: "pull", rear: "pull",
    look: "Red with a white band on the engine cover.",
    specs: [["Capacity", "1,600 cc"], ["Bore × stroke", "80 × 53 mm"], ["Maximum revs", "15,000 rpm"], ["Fuel injection", "Direct, up to 500 bar"], ["Gearbox", "8 forward gears plus reverse, longitudinal"], ["Brakes", "Brembo ventilated carbon discs"]],
    notes: ["Moved to pull-rod front suspension for 2025, then back to push-rod in 2026."],
    specials: [
      sp("Miami", 6, "HP blue", "Red with blue accents.", "hebdo25", { base: "#e1000f", second: "#1f6fd6", accent: "#ffffff" }),
      sp("Italian", 16, "Niki Lauda", "Matches Lauda's title-winning car of 1975: its red, a white engine cover with stripes, a silver rear wing, retro wheels and black numbers on white.", "lauda25", { base: "#c8102e", second: "#c8102e", accent: "#f4f4f2", parts: { rearWing: "#b9bdc4", rearFlap: "#b9bdc4", endplates: "#b9bdc4", fin: "accent", frontWing: "base", frontFlap: "base" }, rules: [{ part: "body", z: [-1.5, 0.05], y: [0.55, 1.2], c: "accent" }] }),
    ],
    sources: ["sf25", "sf25b", "hebdo25", "sponsor"],
  },
  {
    season: 2025, id: "williams", team: "Williams", chassis: "FW47", engine: M16, front: "push", rear: "push",
    look: "Dark blue.",
    notes: ["The team's most successful car in over a decade."],
    specials: [
      sp("Shakedown", null, "Launch one-off", "A camouflage design worn once at Silverstone, before the real livery. Our sources don't describe the colours.", "willAll"),
      sp("British", 12, "Union Jack nose", "The usual blue car with a Union Jack on its nose for the home race.", "silver25", { base: "#0a2a8c", second: "#071a52", accent: "#ffffff", rules: [{ part: "body", z: [1.3, 3], x: [0, 0.035], c: "#c8102e" }, { part: "body", z: [1.3, 3], x: [0.035, 0.07], c: "accent" }, { part: "body", y: [0, 0.28], c: "second" }] }),
      sp("United States", 19, "2002 remake", "Blue and white, like the FW24 that Juan Pablo Montoya and Ralf Schumacher raced in 2002, the year Atlassian was founded.", "willAll", { base: "#f4f6fa", second: "#0a2a7a", accent: "#0a2a7a", rules: [{ part: "body", z: [-3, 0.1], c: "second" }, { part: "body", y: [0, 0.3], c: "second" }, { part: "pod", y: [0, 0.3], c: "second" }] }),
      sp("São Paulo", 21, "Gulf", "Driven by Words: a modern take on Gulf's racing colours, woven with words that fans sent in and voted for.", "willAll", { base: "#8fc6e8", second: "#0a1e5c", accent: "#f26a21" }),
      sp("Las Vegas", 22, "Rovo black", "Black with rainbow accents, for Atlassian's AI product.", "vegas25", { base: "#0c0c0f", second: "#0c0c0f", accent: "#8b5cf6", rules: ["#e5484d", "#f5a524", "#f7e017", "#30a46c", "#3b82f6", "#8b5cf6"].map((c, i) => ({ slant: 1.2, z: [-0.95 + i * 0.09, -0.86 + i * 0.09], c })) }),
    ],
    sources: ["fw47", "race25", "vegas25", "vegas25b"],
  },
  {
    season: 2025, id: "racing-bulls", team: "RB F1 Team", name: "Racing Bulls", chassis: "VCARB 02", engine: RBPT, front: "pull", rear: "push",
    look: "Mostly white with yellow, red and blue.",
    specs: [["Gearbox", "8 forward gears plus reverse, Red Bull Technology"], ["Battery", "Honda lithium-ion"]],
    notes: ["Went from dark blue to white for 2025."],
    specials: [
      sp("Miami", 6, "Summer Edition", "Pink, inspired by a white peach Red Bull, with wheel covers like the top of the can.", "vcarb02", { base: "#ff5fa8", second: "#f7f2f4", accent: "#e30613" }),
      sp("British", 12, "HUGO × Slawn", "White, covered in cartoon faces by the street artist Slawn.", "silver25", { base: "#f6f6f4", second: "#f6f6f4", accent: "#111111", rules: [{ pattern: { type: "blobs", size: 0.45, fill: 0.26 }, z: [-3, 1.4], c: "accent" }] }),
      sp("United States", 19, "Tortoise", "Pearly black and amber tortoiseshell, like a Cash App card. The suits and garage matched.", "cota25", { base: "#17120e", second: "#17120e", accent: "#c9761b", rules: [{ pattern: { type: "blobs", size: 0.5, fill: 0.42 }, c: "accent" }] }),
      sp("Las Vegas", 22, "Holo card", "A holographic finish made with the title sponsor.", "vegas25", { base: "#cfd3ea", second: "#8b7fd6", accent: "#7fe0d8", rules: [{ y: [0, 0.22], c: "#2a2d45" }, { pattern: { type: "stripes", size: 0.8, fill: 0.25 }, c: "#f3b6e4" }, { pattern: { type: "stripes", size: 0.8, fill: 0.5 }, c: "accent" }, { pattern: { type: "stripes", size: 0.8, fill: 0.75 }, c: "second" }] }),
    ],
    sources: ["vcarb02", "vcarb02b", "autosport25", "vegas25", "hebdo25"],
  },
  {
    season: 2025, id: "aston-martin", team: "Aston Martin", chassis: "AMR25", engine: M16, front: "push", rear: "push",
    look: "Racing green with more black than before.",
    notes: ["The last Aston Martin with Mercedes engines, before Honda."],
    specials: [
      sp("Chinese", 2, "Eddie Jordan", "Carried a dedication to Eddie Jordan, who founded the team's ancestor.", "sponsor"),
      sp("United States", 19, "Aramco formulas", "Covered in science and racing formulas, made with Aramco. The team called it its first one-off livery. Our sources don't describe the colours.", "cota25"),
    ],
    sources: ["amr25", "mcl39b", "race25", "sponsor", "hebdo25"],
  },
  {
    season: 2025, id: "haas", team: "Haas F1 Team", name: "Haas", chassis: "VF-25", engine: { name: "Ferrari 066/15", maker: "Ferrari" }, front: "push", rear: null,
    look: "Mostly white, with black and red.",
    specs: [["Gearbox", "Supplied by Ferrari"], ["Rear suspension detail", "Supplied by Ferrari"]],
    notes: ["Kept Ferrari's older push-rod front suspension when Ferrari itself changed."],
    specials: [
      sp("Japanese", 3, "Sakura", "Cherry blossom across the usual livery.", "suzuka25", { base: "#f7f1f3", second: "#1a1a1a", accent: "#f49ac1", rules: [{ y: [0, 0.3], c: "second" }, { pattern: { type: "dots", size: 0.2, fill: 0.6 }, z: [-3, 0.7], c: "accent" }] }),
      sp("Canadian", 10, "200th Grand Prix", "Grey, black and red, like the team's first car in 2016.", "haas200", { base: "#a3a7ad", second: "#161616", accent: "#e6002b" }),
      sp("United States", 19, "Stars", "Black with bold red stars for the home race, the team's third special of the year.", "cota25", { base: "#101012", second: "#101012", accent: "#e6002b", rules: [{ part: "body", pattern: { type: "dots", size: 0.34, fill: 0.5 }, c: "accent" }, { part: "pod", pattern: { type: "dots", size: 0.34, fill: 0.5 }, c: "accent" }] }),
    ],
    sources: ["haas25", "gallery25", "suzuka25", "hebdo25"],
  },
  {
    season: 2025, id: "sauber", team: "Sauber", chassis: "C45", engine: { name: "Ferrari 066/15", maker: "Ferrari" }, front: "pull", rear: "push",
    look: "Bright green and black.",
    notes: ["The last Sauber before the team became Audi."],
    specials: [
      sp("Miami", 6, "Slime and paint", "The usual green and black with dripping paint patterns.", "slime25", { base: "#52e252", second: "#141414", accent: "#c8ff4a", rules: [{ part: "body", y: [0, 0.34], c: "second" }, { pattern: { type: "blobs", size: 0.7, fill: 0.42 }, c: "second" }] }),
      sp("Spanish", 9, "Pixel", "Green and black pixels tumbling along the car.", "hebdo25", { base: "#52e252", second: "#141414", accent: "#141414", rules: [{ part: "body", y: [0, 0.34], c: "second" }, { z: [-3, 0.6], pattern: { type: "grid", size: 0.24, fill: 0.3 }, c: "second" }] }),
      sp("Las Vegas", 22, "Las Vegas special", "Chequered patterns on the last Stake livery. Our sources don't describe the colours in detail.", "vegas25"),
    ],
    specs: [["Gearbox", "Carbon case with Ferrari internals"], ["Brakes", "Brembo carbon discs, brake-by-wire"]],
    sources: ["c45", "r26", "hebdo25", "slime25"],
  },
  {
    season: 2025, id: "alpine", team: "Alpine F1 Team", name: "Alpine", chassis: "A525", engine: { name: "Renault E-Tech RE25", maker: "Renault" }, works: true, front: null, rear: null,
    look: "Blue with BWT pink.",
    notes: ["The last car with a Renault-built Formula 1 engine."],
    specials: [
      sp("United States", 19, "Mercado Libre", "Blue with yellow accents for the shopping site's home region. Worn in Austin, Mexico City and São Paulo.", "vegas25", { base: "#0b3b8f", second: "#071e4a", accent: "#ffe600", rules: [{ part: "pod", z: [-3, 0.1], c: "accent" }, { part: "body", y: [0, 0.26], c: "second" }] }),
      sp("Las Vegas", 22, "More pink", "The Americas livery with extra pink on the sidepods.", "vegas25", { base: "#0b3b8f", second: "#071e4a", accent: "#ff7ad9", rules: [{ part: "pod", c: "accent" }, { part: "body", z: [-3, -0.4], c: "accent" }, { part: "body", y: [0, 0.26], c: "second" }] }),
      sp("Abu Dhabi", 24, "Merci Viry", "A thank-you message to Renault's engine factory.", "sponsor"),
    ],
    sources: ["gallery25", "vegas25", "sponsor"],
  },
];

export const carSeasons = [...new Set(CARS.map((c) => c.season))].sort((a, b) => b - a);
export const carsOf = (season) => CARS.filter((c) => c.season === season);
export const findCar = (season, id) => CARS.find((c) => c.season === season && c.id === id) || null;
export const carName = (car) => car.name || car.team;
/** Cars of a team by the name used in the results data, newest first. */
export const carsOfTeam = (teamName) => CARS.filter((c) => c.team === teamName || c.name === teamName).sort((a, b) => b.season - a.season);
