// What kind of livery each one is, which races it ran at, and why it was made.
// The colours, story and source stay in cardata.js; this adds what the Livery Archive filters and compares.
// Anything our sources don't mention is left out, and the page says so.
import { CARS } from "./cardata.js";

export const TYPES = {
  standard: ["Season livery", "The everyday look."],
  launch: ["Launch and testing", "Shown at the reveal or worn before the first race."],
  special: ["Grand Prix special", "Made for one race weekend."],
  heritage: ["Heritage", "Inspired by a historic car."],
  anniversary: ["Anniversary", "Marks a milestone."],
  sponsor: ["Partner design", "Made with, or for, a sponsor."],
  tribute: ["Tribute", "Honours a person."],
};

/** why: the reason for the redesign. ref: the car or person it looks back to. marks: special insignia. rounds: every race it ran at. */
const META = {
  "2026/mercedes": {
    "Unleashing the beast": { type: "special", why: "A one-off for the Japanese Grand Prix.", marks: "Grey wolf on the front wing" },
    "Petronas green": { type: "sponsor", partner: "Petronas", why: "Formula 1 came back to Sepang, home of the team's Malaysian partner." },
    "MANUFAKTUR blue": { type: "sponsor", partner: "Mercedes-Benz MANUFAKTUR", why: "Shows off Mercedes' road car customisation programme." },
  },
  "2026/ferrari": {
    "Schumacher tribute": { type: "tribute", why: "30 years since Michael Schumacher joined Ferrari.", ref: "Michael Schumacher's Ferrari F310 of 1996", marks: "Seven stars on the nose, gold wheels, retro numbers" },
    Blueprint: { type: "sponsor", partner: "HP", why: "Celebrates the people who design and build the car.", marks: "Technical drawings and sketch lines on the engine cover" },
  },
  "2026/mclaren": {
    Stealth: { type: "launch", why: "Kept the real livery secret during the first runs." },
    "1000th Grand Prix": { type: "anniversary", rounds: [6, 7], why: "McLaren's 1,000th Grand Prix.", marks: "Large 1000 on the sidepods" },
    "White and green": { type: "heritage", partner: "Google Gemini", why: "Looks back to McLaren's first season.", ref: "McLaren M2B, 1966" },
    "OKX takeover": { type: "sponsor", partner: "OKX", rounds: [13, 14], why: "A partner takeover for two races." },
    "Velo takeover": { type: "sponsor", partner: "Velo", why: "Part of Velo's Live Your Fandom campaign." },
  },
  "2026/racing-bulls": {
    "Cherry Edition": { type: "sponsor", partner: "Red Bull", why: "Launched with a Red Bull flavour, for the Japanese Grand Prix.", marks: "Brush strokes by calligrapher Bisen Aoyagi" },
    "Summer Edition": { type: "sponsor", partner: "Red Bull", why: "Launched with a lime-flavoured Red Bull." },
    Football: { type: "special", why: "The football World Cup was beginning.", marks: "VCARB FC crest with a chequered flag and three stars" },
  },
  "2026/alpine": { "Mercado Libre yellow": { type: "sponsor", partner: "Mercado Libre", why: "The sponsor's handshake logo came back.", marks: "Mercado Libre handshake" } },
  "2026/haas": {
    Godzilla: { type: "sponsor", partner: "Godzilla", why: "A film crossover for the Japanese Grand Prix.", marks: "Godzilla on the engine cover" },
    "Godzilla Minus Zero": { type: "sponsor", partner: "Godzilla Minus Zero", why: "Promotes the new film at the team's home race." },
  },
  "2026/audi": {
    "Tazio Nuvolari": { type: "tribute", why: "Honours a driver who raced for Auto Union, Audi's ancestor.", ref: "Tazio Nuvolari and his yellow sweater" },
    Peranakan: { type: "special", why: "Audi's first night race, in Singapore's own patterns.", marks: "Peranakan tile patterns" },
    "Piso Paulista": { type: "special", why: "Gabriel Bortoleto's home race.", marks: "São Paulo's pavement pattern" },
  },
  "2026/williams": {
    "Flow State": { type: "launch", why: "Fans voted for the testing livery." },
    "Union Jack": { type: "special", why: "The team's home race.", marks: "Union Jack across the nose and sides" },
    FW07C: { type: "heritage", why: "Looks back to a title-winning car.", ref: "Williams FW07C, 1981" },
    "Blue chrome": { type: "special", why: "A one-off for the Las Vegas night race." },
  },
  "2026/aston-martin": {
    "From Rock to Racetrack": { type: "sponsor", partner: "Maaden", why: "Shows metal's journey from a mine to the car.", marks: "Hexagons over colour-shifting copper" },
    "Five years with Cognizant": { type: "anniversary", partner: "Cognizant", why: "Five years with the partner." },
    CoreWeave: { type: "sponsor", partner: "CoreWeave", why: "Made with the partner for Las Vegas." },
  },
  "2026/cadillac": {
    "Launch look": { type: "launch", rounds: [1, 2, 3, 5, 6, 7], why: "The team's first livery, with a different colour on each side." },
    "First home race": { type: "special", why: "The team's first home race.", marks: "50 stars on the front wing, USA on the rear wing" },
    "4th of July": { type: "anniversary", why: "250 years of American independence." },
    "The West": { type: "special", why: "The Texas race, in the style of western embroidery." },
    "See-through": { type: "special", why: "Thanks the staff behind the scenes.", marks: "Rainbow lines like a circuit board" },
  },
  "2025/mclaren": {
    Camouflage: { type: "launch", why: "Hid the car's shape during the first runs." },
    Riviera: { type: "heritage", partner: "OKX", rounds: [8, 9], why: "Looks back to McLaren's first win.", ref: "McLaren M7A, 1968" },
    Chrome: { type: "sponsor", partner: "Google Chrome", why: "Made with the partner for the team's home race." },
    Gemini: { type: "sponsor", partner: "Google Gemini", rounds: [19, 20], why: "Promotes Google's AI at two races." },
    "Fan artwork": { type: "sponsor", partner: "Velo", why: "Fans' own artwork for the title decider." },
  },
  "2025/mercedes": { "Orange stars": { type: "sponsor", partner: "Mercedes-AMG", why: "Promotes the CONCEPT AMG GT XX road car.", marks: "Orange stars" } },
  "2025/red-bull": { "White Bull": { type: "heritage", partner: "Honda", why: "Said goodbye to Honda at its home race.", ref: "Honda RA272, 1965" } },
  "2025/ferrari": {
    "HP blue": { type: "sponsor", partner: "HP", why: "Brings in the title sponsor's blue." },
    "Niki Lauda": { type: "tribute", why: "50 years since Niki Lauda's first title.", ref: "Ferrari 312 T, 1975", marks: "Black numbers on white blocks, retro wheels" },
  },
  "2025/williams": {
    "Launch one-off": { type: "launch", why: "Worn before the real livery was shown in London." },
    "Union Jack nose": { type: "special", why: "The team's home race.", marks: "Union Jack on the nose" },
    "2002 remake": { type: "heritage", partner: "Atlassian", why: "2002 is the year Atlassian was founded.", ref: "Williams FW24, 2002" },
    Gulf: { type: "sponsor", partner: "Gulf", why: "Fans chose the words written on the car.", marks: "Words voted for by fans" },
    "Rovo black": { type: "sponsor", partner: "Atlassian", why: "Promotes Atlassian's AI product. The team's first all-black livery." },
  },
  "2025/racing-bulls": {
    "Summer Edition": { type: "sponsor", partner: "Red Bull", why: "Launched with a white peach Red Bull.", marks: "Wheel covers like the top of a can" },
    "HUGO × Slawn": { type: "sponsor", partner: "HUGO", why: "An art project for the British Grand Prix.", marks: "Cartoon faces by Slawn" },
    Tortoise: { type: "sponsor", partner: "Cash App", why: "Copies the look of a Cash App card." },
    "Holo card": { type: "sponsor", partner: "Visa Cash App", why: "Made with the title sponsor for Las Vegas." },
  },
  "2025/aston-martin": {
    "Eddie Jordan": { type: "tribute", why: "Remembers Eddie Jordan, who founded the team's ancestor.", ref: "Eddie Jordan and Jordan Grand Prix" },
    "Aramco formulas": { type: "sponsor", partner: "Aramco", why: "Celebrates the engineers and the partner's science challenge.", marks: "Science and racing formulas" },
  },
  "2025/haas": {
    Sakura: { type: "special", why: "Cherry blossom season in Japan.", marks: "Cherry blossom" },
    "200th Grand Prix": { type: "anniversary", why: "The team's 200th Grand Prix.", ref: "Haas VF-16, 2016" },
    Stars: { type: "special", why: "The team's home race.", marks: "Bold red stars" },
  },
  "2025/sauber": {
    "Slime and paint": { type: "special", why: "A one-off for Miami.", marks: "Dripping paint" },
    Pixel: { type: "special", why: "A one-off for the Spanish Grand Prix.", marks: "Falling pixels" },
    "Las Vegas special": { type: "sponsor", partner: "Stake", why: "The last race weekend special with Stake.", marks: "Chequered pattern" },
  },
  "2025/alpine": {
    "Mercado Libre": { type: "sponsor", partner: "Mercado Libre", rounds: [19, 20, 21], why: "Races in the Americas, where the sponsor does business." },
    "More pink": { type: "sponsor", partner: "BWT", why: "Extra pink for the Las Vegas night race." },
    "Merci Viry": { type: "tribute", why: "Renault's last race as an engine maker.", marks: "A thank-you to the engine factory at Viry" },
  },
};

const key = (car) => `${car.season}/${car.id}`;

/** Every livery of a car, the current everyday one first: { car, key, title, type, rounds, special, ... }. special is null for the everyday look. */
export function liveriesOf(car) {
  const more = META[key(car)] || {};
  const extra = [...(car.earlier || []), ...car.specials].map((s) => {
    const m = more[s.title] || { type: "special" };
    return { car, id: `${key(car)}/${s.title}`, title: s.title, text: s.text, src: s.src, gp: s.gp || "", special: s, when: s.when || "", ...m, rounds: m.rounds || (s.round ? [s.round] : []) };
  });
  return [{ car, id: `${key(car)}/`, title: "Season livery", text: car.look, src: car.sources[0], gp: "", special: null, type: "standard", when: car.when || "", rounds: [] }, ...extra];
}
export const allLiveries = () => CARS.flatMap(liveriesOf);
export const findLivery = (id) => allLiveries().find((l) => l.id === id) || null;

/** What a car wore at a race: a special if one ran there, else its everyday look at that time. */
export function liveryAt(car, round) {
  const all = liveriesOf(car);
  return all.find((l) => l.rounds.includes(round)) || all[0];
}

/** Races an everyday livery ran at: all of those with nothing else on. */
export function roundsWorn(entry, lastRound) {
  if (entry.type !== "standard") return entry.rounds;
  return Array.from({ length: lastRound }, (_, i) => i + 1).filter((r) => liveryAt(entry.car, r).id === entry.id);
}
