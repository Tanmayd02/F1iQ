// The full technical sheet of each car. Every value names where it was published.
// Three kinds of value: stated by the team or its engine maker (official), reported elsewhere (reported),
// or fixed by the FIA for every car (rules). A row nobody has published stays empty and says so.
import { RULES, SOURCES } from "../cars/cardata.js";
import { DOCS } from "../regs/regdata.js";

/** id: [label, url, official?, date published] */
export const SPEC_SOURCES = {
  entries2026: ["Wikipedia: 2026 season entries", "https://en.wikipedia.org/wiki/2026_Formula_One_World_Championship"],
  entries2025: ["Wikipedia: 2025 season entries", "https://en.wikipedia.org/wiki/2025_Formula_One_World_Championship"],
  mcl40: ["McLaren: MCL40 technical specification", "https://www.mclaren.com/racing/formula-1/2026/what-is-the-technical-specification-of-our-2026-formula-1/", true, "11 February 2026"],
  mcl39t: ["McLaren: MCL39 technical specification", "https://www.mclaren.com/racing/formula-1/2025/mcl39-technical-specification/", true, "17 February 2025"],
  w17t: ["Mercedes: W17 technical specifications", "https://www.mercedesamgf1.com/f1-w17-2026-technical-specifications", true],
  w16t: ["Mercedes: W16 technical specifications", "https://www.mercedesamgf1.com/f1-w16-2025-technical-specifications", true],
  sf26t: ["Ferrari: the SF-26 unveiled", "https://www.ferrari.com/en-EN/formula1/articles/ferrari-unveils-the-sf-26", true, "23 January 2026"],
  sf25t: ["Ferrari: SF-25", "https://www.ferrari.com/en-EN/formula1/sf-25", true],
  rb22t: ["Red Bull: RB22", "https://www.redbullracing.com/int-en/cars/rb22", true],
  rb22w: ["Wikipedia: Red Bull RB22", "https://en.wikipedia.org/wiki/Red_Bull_Racing_RB22", false],
  rb21t: ["Honda: Red Bull RB21", "https://global.honda/en/F1/machine/2025_RedBullRB21/", true],
  rbpt: ["Honda: RBPTH003 power unit", "https://global.honda/en/POWEREDbyHONDA/2025_Honda_rbpth003/", true],
  vc03w: ["Wikipedia: Racing Bulls VCARB 03", "https://en.wikipedia.org/wiki/Racing_Bulls_VCARB_03", false],
  vc02t: ["Honda: VCARB 02", "https://global.honda/en/F1/machine/2025_VCARB02/", true],
  a526w: ["Wikipedia: Alpine A526", "https://en.wikipedia.org/wiki/Alpine_A526", false],
  a525t: ["Alpine: A525", "https://www.alpinef1.com/cars/a525", true],
  vf26t: ["Haas: VF-26", "https://www.haasf1team.com/season/machine/vf-26", true],
  vf25w: ["Wikipedia: Haas VF-25", "https://en.wikipedia.org/wiki/Haas_VF-25", false],
  r26t: ["Audi: R26 technical specifications", "https://contenthub.audif1.com/en/audi-r26-technical-specifications-88", true],
  c45t: ["Sauber: C45", "https://www.sauber-group.com/en-kick/racing/car?slug=car", true],
  c45w: ["Wikipedia: Kick Sauber C45", "https://en.wikipedia.org/wiki/Kick_Sauber_C45", false],
  fw48w: ["Wikipedia: Williams FW48", "https://en.wikipedia.org/wiki/Williams_FW48", false],
  fw48p: ["PlanetF1: what the FW48 weighs", "https://www.planetf1.com/news/williams-fw48-f1-2026-car-weight", false],
  fw47w: ["Wikipedia: Williams FW47", "https://en.wikipedia.org/wiki/Williams_FW47", false],
  amr26t: ["Honda: Aston Martin AMR26", "https://global.honda/en/F1/machine/2026_AMR26/", true],
  amr25t: ["Aston Martin: AMR25", "https://www.astonmartin.com/en/models/amr25", true],
  mac26w: ["Wikipedia: Cadillac MAC-26", "https://en.wikipedia.org/wiki/Cadillac_MAC-26", false],
  fia2026: [DOCS[2026].technical[0], DOCS[2026].technical[1], true],
  fia2025: [DOCS[2025].technical[0], DOCS[2025].technical[1], true],
  tyres: ["Mercedes: 2026 tyre sizes", "https://www.mercedesamgf1.com/news/what-are-the-tyre-options-for-the-2026-qatar-gp", true],
  tyres25: ["SportsFlux: 2025 and 2026 tyre sizes", "https://sportsflux.org/f1-tyres-explained/", false],
};

/** Rows of the sheet, in order. The third item says it plainly for the Fan view. */
export const SHEET = [
  { id: "unit", name: "Power unit", part: "power-unit", rows: [
    ["model", "Model", "The name of the whole hybrid system, not only the engine."],
    ["maker", "Built by", "Many teams buy theirs from another team or a car maker."],
    ["layout", "Architecture", "Six cylinders in a V shape, with one turbo and electric help."],
    ["unitWeight", "Weight", "Heavier means harder to stop and turn."],
    ["power", "Peak power", "Teams keep the real number secret, so be careful with any you read."],
  ] },
  { id: "ice", name: "Combustion engine", part: "power-unit", rows: [
    ["capacity", "Capacity", "About the size of a small family car's engine."],
    ["valves", "Valves", "They let air in and exhaust gas out."],
    ["bore", "Bore × stroke", "How wide each cylinder is, and how far its piston travels."],
    ["revs", "Rev limit", "How fast the engine may spin. A road car stops near 6,500."],
    ["injection", "Injection pressure", "How hard fuel is squeezed into the cylinder."],
    ["turbo", "Turbo speed", "Exhaust gas spins the turbo, which pushes more air into the engine."],
    ["fuelFlow", "Fuel limit", "Power can only come from using each drop better."],
  ] },
  { id: "hybrid", name: "Hybrid system", part: "energy-store", rows: [
    ["mguk", "MGU-K power", "Turns braking into electricity, then uses it to push the car."],
    ["mgukRevs", "MGU-K speed", "It spins several times faster than the engine."],
    ["mguh", "MGU-H", "Collected energy from exhaust heat. Dropped for 2026."],
    ["battery", "Battery", "Holds the energy saved under braking."],
    ["store", "Usable charge", "The gap allowed between the battery's fullest and emptiest."],
    ["harvest", "Energy per lap", "How much electricity can be collected in one lap."],
  ] },
  { id: "transmission", name: "Transmission", part: "gearbox", rows: [
    ["gearbox", "Gearbox", "Gear changes take thousandths of a second."],
    ["gearCase", "Casing", "The rear suspension bolts to it, so it has to be stiff."],
    ["diff", "Differential", "Lets the rear wheels turn at different speeds in a corner."],
    ["clutch", "Clutch", "Mostly used for the race start and pit stops."],
  ] },
  { id: "chassis", name: "Chassis", part: "cockpit", rows: [
    ["tub", "Monocoque", "The shell around the driver. Everything else bolts to it."],
    ["fuelCell", "Fuel tank", "A tough rubber bag behind the driver that won't split in a crash."],
    ["steering", "Steering", "Power-assisted, as in a road car."],
    ["electronics", "Electronics", "Every team uses the same control unit."],
  ] },
  { id: "suspension", name: "Suspension", part: "front-suspension", rows: [
    ["front", "Front", "Push-rod or pull-rod: which way the diagonal bar runs. It changes the air as much as the ride."],
    ["rear", "Rear", "Its layout decides how much room the diffuser gets."],
    ["springs", "Springs and dampers", "Hidden inside the car, to keep them out of the air."],
  ] },
  { id: "aero", name: "Aerodynamics", part: "front-wing", rows: [
    ["wings", "Moving wings", "They flatten on the straights for speed and close for the corners."],
    ["floorRule", "Floor", "Air rushing under the car sucks it to the road."],
  ] },
  { id: "brakes", name: "Brakes", part: "brake-ducts", rows: [
    ["calipers", "Calipers", "The clamps that squeeze the disc."],
    ["discs", "Discs", "Carbon discs glow at around 1,000 °C and need heat to work."],
    ["bbw", "Rear brakes", "A computer blends the brakes with the energy the motor collects."],
  ] },
  { id: "wheels", name: "Wheels and tyres", part: "tyres", rows: [
    ["wheels", "Wheels", "Every car has used 18-inch wheels since 2022."],
    ["tyreF", "Front tyre", "Pirelli supplies every team."],
    ["tyreR", "Rear tyre", "Wider than the front, because it carries the power."],
  ] },
  { id: "size", name: "Size and weight", part: "cockpit", rows: [
    ["wheelbase", "Wheelbase", "The distance between the front and rear wheels."],
    ["length", "Length", "Longer than most vans."],
    ["width", "Width", "Narrower cars find it easier to pass."],
    ["height", "Height", "About as high as a kitchen worktop."],
    ["weight", "Weight", "Teams fight for every gram, because 10 kg costs around 0.3 seconds a lap."],
    ["balance", "Weight on the front", "Teams move ballast to stay inside a small window."],
  ] },
  { id: "fuel", name: "Fuel and oil", part: "power-unit", rows: [
    ["fuel", "Fuel", "From 2026 it must be fully sustainable."],
    ["oil", "Oil and fluids", "They cool the engine as well as protecting it."],
  ] },
];

const mm = (n) => `${n.toLocaleString("en-GB")} mm`;
/** What the rules fix for everyone, so a car without its own published number still has a true one. */
const rules = (season) => {
  const r = RULES[season]; const next = season === 2026;
  return {
    layout: "90° V6, single turbo, hybrid", capacity: "1,600 cc", valves: "4 per cylinder, 24 in total", bore: "80 mm bore",
    injection: next ? "350 bar maximum" : "500 bar maximum", turbo: next ? "150,000 rpm maximum" : "125,000 rpm maximum", fuelFlow: next ? "3,000 MJ of fuel energy per hour" : "100 kg of fuel per hour",
    mguk: `${r.ersKw} kW maximum`, mgukRevs: next ? "60,000 rpm maximum" : "50,000 rpm maximum", mguh: next ? "Removed from the rules" : "Allowed, up to 125,000 rpm",
    battery: next ? null : "20 kg minimum", store: "4 MJ maximum", unitWeight: next ? "185 kg minimum" : "151 kg minimum",
    harvest: next ? "8.5 MJ, plus 0.5 MJ in some cases" : null,
    gearbox: "8 forward gears and reverse", wings: next ? "Front and rear, on the straights" : "Rear only (DRS)", floorRule: next ? "Mostly flat, with a larger diffuser" : "Two shaped tunnels",
    electronics: "One control unit, the same for every team", tyreF: `${r.tyreFront[0]} mm tall, ${r.tyreFront[1]} mm wide`, tyreR: `${r.tyreRear[0]} mm tall, ${r.tyreRear[1]} mm wide`,
    wheelbase: `${mm(r.wheelbase)} maximum`, width: `${mm(r.width)} maximum`, weight: next ? "724 kg plus tyres, minimum, with driver" : "800 kg minimum with driver",
    fuel: next ? "Fully sustainable" : "10% ethanol blend (E10)",
  };
};

const from = (src, values) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, [v, src]]));
const m17 = { unitWeight: "185 kg minimum", mguk: "350 kW", mgukRevs: "60,000 rpm", store: "4 MJ" };

const CAR = {
  "2026/mclaren": from("mcl40", { ...m17, valves: "24", fuelFlow: "3,000 MJ per hour above 10,500 rpm", injection: "350 bar", turbo: "Up to 150,000 rpm", battery: "Lithium-ion, at least 35 kg", harvest: "Up to 9 MJ", gearbox: "8 forward gears and reverse, seamless shift", gearCase: "Carbon fibre, mounted lengthways", diff: "Epicyclic, limited slip", clutch: "Carbon, multi-plate", tub: "Carbon-fibre composite", electronics: "Motion Applied", springs: "Torsion bars and dampers inside the car", calipers: "AP Racing", discs: "Ventilated carbon", bbw: "Brake-by-wire", wheels: "Enkei, 18-inch magnesium", weight: "772 kg with driver, without fuel", balance: "44% to 46%" }),
  "2026/mercedes": from("w17t", { ...m17, revs: "15,000 rpm", harvest: "Up to 9 MJ", gearbox: "8 forward gears and reverse, semi-automatic", tub: "Moulded carbon fibre and honeycomb", wheels: "Forged magnesium", calipers: "Brembo", discs: "Carbon", length: "Under 5,505 mm", width: "1,900 mm", height: "970 mm", weight: "772 kg" }),
  "2026/ferrari": from("sf26t", { capacity: "1,600 cc", bore: "80 × 53 mm", injection: "Up to 350 bar", turbo: "Up to 150,000 rpm", fuelFlow: "3,000 MJ per hour", mguk: "350 kW", mgukRevs: "Up to 60,000 rpm", battery: "Lithium-ion, at least 35 kg, up to 1,000 V", store: "4 MJ", harvest: "Up to 9 MJ", gearbox: "8 forward gears and reverse, mounted lengthways", diff: "Hydraulically controlled", tub: "Carbon fibre and honeycomb", calipers: "Brembo", discs: "Ventilated carbon", bbw: "Electronically controlled", wheels: "18-inch", weight: "770 kg with coolant, oil and driver" }),
  "2026/red-bull": { ...from("rb22w", { fuel: "Esso and Mobil Synergy", weight: "770 kg", calipers: "Brembo", discs: "Carbon", wheels: "OZ, 18-inch" }), ...from("rb22t", { valves: "24", revs: "15,000 rpm", unitWeight: "185 kg minimum", power: "Over 1,000 bhp, as Red Bull puts it", oil: "Mobil 1" }) },
  "2026/williams": { ...from("fw48w", { tub: "Carbon epoxy and honeycomb", gearbox: "Mercedes-AMG, 8 gears and reverse, seamless shift", battery: "Lithium-ion", fuel: "Gulf", oil: "Gulf" }), ...from("fw48p", { weight: "772.4 kg" }) },
  "2026/alpine": from("a526w", { gearbox: "8 forward gears and reverse", weight: "770 kg with driver, coolant and oil", fuel: "Petronas", oil: "Petronas" }),
  "2026/audi": from("r26t", { bore: "80 × 53 mm", injection: "350 bar", fuelFlow: "3,000 MJ per hour", mguk: "350 kW", mgukRevs: "60,000 rpm", battery: "Lithium-ion, at least 35 kg", store: "4 MJ", tub: "Moulded carbon fibre", fuelCell: "ATL", steering: "Power-assisted rack and pinion", springs: "Öhlins dampers", gearbox: "8 forward gears and reverse, semi-automatic", gearCase: "Carbon fibre", clutch: "Carbon", calipers: "Brembo, one-piece", discs: "Brembo carbon", bbw: "Brake-by-wire", wheels: "APP Tech, 18-inch magnesium", length: "5,440 mm", width: "1,900 mm", height: "980 mm", wheelbase: "Up to 3,400 mm", weight: "770 kg" }),
  "2026/haas": from("vf26t", { tub: "Carbon fibre and honeycomb", springs: "ZF Sachs and Öhlins dampers", steering: "Ferrari", gearbox: "Ferrari, 8 forward gears and reverse", diff: "Hydraulic, limited slip", clutch: "AP Racing", calipers: "Brembo, one-piece", discs: "Brembo carbon", bbw: "Brake-by-wire", wheels: "BBS", fuelCell: "ATL", fuel: "Shell", width: "1,900 mm", weight: "770 kg with driver" }),
  "2026/aston-martin": from("amr26t", { tub: "Carbon fibre with Zylon side panels", springs: "Torsion springs inside the car, aluminium uprights", wheels: "BBS", clutch: "AP Racing", calipers: "Brembo", discs: "Carbone Industrie, with matching pads", bbw: "Brake-by-wire, made by the team", wheelbase: "Up to 3,400 mm", width: "1,900 mm", weight: "768 kg minimum", balance: "44.5% to 46%", capacity: "1.6 litres", mguk: "350 kW", harvest: "Up to 8.5 MJ", fuel: "Aramco ProForce+, 100% sustainable", gearbox: "8-speed, made by the team" }),
  "2026/cadillac": from("mac26w", { gearbox: "Own casing with Ferrari internals, 8 gears and reverse" }),
  "2026/racing-bulls": from("vc03w", { tub: "Carbon fibre", width: "1,900 mm", wheelbase: "3,400 mm", gearbox: "Red Bull Technology, 8 gears and reverse", battery: "Lithium-ion, by Ford", weight: "770 kg", fuel: "Esso and Mobil Synergy", oil: "Mobil 1", calipers: "Brembo, six pistons", clutch: "Carbon, multi-plate, hydraulic" }),

  "2025/mclaren": from("mcl39t", { unitWeight: "151 kg minimum", revs: "15,000 rpm", mguk: "120 kW", battery: "Lithium-ion, at least 20 kg", store: "4 MJ", gearbox: "8 forward gears and reverse", gearCase: "Carbon fibre", diff: "Epicyclic, limited slip", calipers: "Six pistons", bbw: "Brake-by-wire", wheels: "BBS, 18-inch magnesium", weight: "800 kg", balance: "44.6% to 46.1%" }),
  "2025/mercedes": from("w16t", { unitWeight: "150 kg minimum", injection: "500 bar", turbo: "125,000 rpm", fuelFlow: "100 kg per hour", mgukRevs: "50,000 rpm", store: "4 MJ", harvest: "Up to 2 MJ recovered by the MGU-K", gearbox: "8 forward gears and reverse", gearCase: "Carbon fibre", wheels: "BBS forged magnesium", discs: "Carbone Industrie carbon", calipers: "Brembo, one-piece", bbw: "Brake-by-wire", fuelCell: "ATL", steering: "Power-assisted rack and pinion", fuel: "Petronas Primax", oil: "Petronas Syntium and Tutela" }),
  "2025/ferrari": from("sf25t", { capacity: "1,600 cc", bore: "80 × 53 mm", revs: "15,000 rpm", injection: "Up to 500 bar", gearbox: "8 forward gears and reverse, mounted lengthways", calipers: "Brembo", discs: "Ventilated carbon" }),
  "2025/red-bull": { ...from("rb21t", { gearbox: "8-speed, mounted lengthways", fuel: "Esso Synergy", oil: "Mobil 1", discs: "Carbon", calipers: "Brembo", wheels: "BBS, 18-inch" }), ...from("rbpt", { valves: "4 per cylinder", capacity: "1,600 cc", power: "900 bhp, as Honda puts it", revs: "15,000 rpm", mguh: "125,000 rpm", mguk: "160 bhp", mgukRevs: "50,000 rpm" }) },
  "2025/racing-bulls": { ...from("rbpt", { valves: "4 per cylinder", capacity: "1,600 cc", power: "900 bhp, as Honda puts it", revs: "15,000 rpm", mguh: "125,000 rpm", mguk: "160 bhp", mgukRevs: "50,000 rpm" }), ...from("vc02t", { tub: "Carbon fibre", steering: "Red Bull Technologies", gearbox: "Red Bull Technologies, 8-speed, hydraulic", gearCase: "Carbon fibre", diff: "Multi-plate, hydraulic", clutch: "Carbon, multi-plate", weight: "798 kg" }) },
  "2025/aston-martin": from("amr25t", { springs: "Aluminium uprights, carbon wishbones", calipers: "Brembo", discs: "Carbone Industrie carbon" }),
  "2025/haas": from("vf25w", { gearbox: "Ferrari, 8 gears and reverse", calipers: "Six pistons", discs: "Carbon", width: "2,000 mm", weight: "800 kg" }),
  "2025/williams": from("fw47w", { gearbox: "Mercedes-AMG, 8 gears and reverse, seamless shift", battery: "Lithium-ion", weight: "800 kg", fuel: "Gulf", oil: "Gulf" }),
  "2025/sauber": { ...from("c45w", { fuel: "Shell V-Power", oil: "Shell Helix", weight: "800 kg" }), ...from("c45t", { springs: "Öhlins dampers", calipers: "Brembo, one-piece", discs: "Brembo carbon", bbw: "Brake-by-wire", gearbox: "Ferrari internals, 8 gears and reverse", gearCase: "Carbon fibre", wheels: "BBS, 18-inch magnesium", fuelCell: "ATL" }) },
  "2025/alpine": from("a525t", { power: "Over 950 hp, as Alpine puts it", revs: "15,000 rpm", fuelFlow: "100 kg per hour", length: "5,620 mm", bore: "80 × 53 mm", turbo: "Single turbo, about 5 bar", weight: "800 kg" }),
};

const ROD = { push: "Push-rod", pull: "Pull-rod" };
/** Which published page gives each car's suspension. The rest come from the round-ups listed on the car. */
const RODS = { "2026/mclaren": "mcl40", "2026/mercedes": "w17t", "2026/ferrari": "sf26t", "2026/audi": "r26t", "2026/aston-martin": "amr26t", "2026/williams": "fw48w", "2026/alpine": "a526w", "2025/mclaren": "mcl39t", "2025/mercedes": "w16t", "2025/red-bull": "rb21t", "2025/aston-martin": "amr25t", "2025/williams": "fw47w", "2025/sauber": "c45t",
  "2026/red-bull": "planet26", "2026/racing-bulls": "planet26", "2026/haas": "racetech", "2026/cadillac": "racetech", "2025/ferrari": "autosport25", "2025/racing-bulls": "autosport25", "2025/haas": "haas25" };
/** Specification sources first, then the ones the car pages already use. */
const sourceOf = (id) => SPEC_SOURCES[id] || SOURCES[id];

/** How much a value can be trusted, and what that means. */
export const TRUST = {
  official: ["Official", "Stated by the team or its engine maker."],
  reported: ["Reported", "Stated by Wikipedia or the press, not by the team."],
  rules: ["Regulation", "Fixed by the FIA for every car that season."],
  drawn: ["Illustrative", "Drawn by F1iQ to explain the part. Not a team drawing."],
  unknown: ["Not publicly disclosed", "We found no public source for it, so we don't guess."],
};

/** The whole sheet: groups of rows with { key, label, fan, value, status, source, url, date }. */
export function specSheet(car) {
  const id = `${car.season}/${car.id}`; const own = CAR[id] || {}; const fixed = rules(car.season);
  const extra = {
    model: { value: car.engine.name, src: `entries${car.season}` }, maker: { value: `${car.engine.maker}${car.works ? "" : " (bought in)"}`, src: `entries${car.season}` },
    front: { value: ROD[car.front], src: RODS[id] }, rear: { value: ROD[car.rear], src: RODS[id] },
  };
  return SHEET.map((g) => ({ ...g, rows: g.rows.filter(([key]) => !(key === "mguh" && car.season < 2014)).map(([key, label, fan]) => {
    let value; let src; let status;
    if (own[key]?.[0]) { [value, src] = own[key]; status = SPEC_SOURCES[src][2] ? "official" : "reported"; }
    else if (extra[key]?.value) { ({ value, src } = extra[key]); status = sourceOf(src)[2] ? "official" : "reported"; }
    else if (!(key in extra) && fixed[key]) { value = fixed[key]; status = "rules"; src = key === "tyreF" || key === "tyreR" ? (car.season === 2026 ? "tyres" : "tyres25") : `fia${car.season}`; }
    else return { key, label, fan, value: null, status: "unknown" };
    const [source, url, , date] = sourceOf(src);
    return { key, label, fan, value, status, source, url, date };
  }) }));
}

/** How many rows of the sheet are filled, for the completeness bar. */
export function completeness(car) {
  const rows = specSheet(car).flatMap((g) => g.rows); const count = (s) => rows.filter((r) => r.status === s).length;
  return { total: rows.length, known: rows.length - count("unknown"), own: count("official") + count("reported") };
}
