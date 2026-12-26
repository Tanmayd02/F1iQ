// Searching and filtering the cars, and saying how sure each fact is.
// No page access here, so it can be tested on its own.
import { carName } from "./cardata.js";

/** How sure we are of a fact. Every fact on a car page gets one of these. */
export const STATUS = {
  published: ["Published", "Stated by a source linked on the page."],
  estimated: ["Estimated", "Typical for the rules, or judged from a description. Not measured."],
  unknown: ["Not confirmed", "We found no public source for it."],
};

const SUSPENSION = { push: "Push-rod", pull: "Pull-rod" };

/** The facts we look for on every car. value is null when no source gives it. */
export function coreFacts(car) {
  const spec = (name) => car.specs?.find(([k]) => k === name)?.[1] || null;
  return [
    { label: "Engine", value: car.engine.name },
    { label: "Built by", value: `${car.engine.maker}${car.works ? "" : " (customer supply)"}` },
    { label: "Front suspension", value: SUSPENSION[car.front] || null },
    { label: "Rear suspension", value: SUSPENSION[car.rear] || null },
    { label: "Gearbox", value: spec("Gearbox") },
    { label: "Brakes", value: spec("Brakes") },
  ].map((f) => ({ ...f, status: f.value ? "published" : "unknown" }));
}

/** Every fact row for a car: the ones we always look for, then the extras we have. */
export function facts(car) {
  const core = coreFacts(car);
  const extra = (car.specs || []).filter(([k]) => !core.some((f) => f.label === k));
  return [...core, ...extra.map(([label, value]) => ({ label, value, status: "published" }))];
}

export const missingFacts = (car) => coreFacts(car).filter((f) => !f.value).map((f) => f.label);

/** Lower case without accents, so "sao paulo" finds São Paulo. */
export const plain = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const words = (query) => plain(query).split(/\s+/).filter(Boolean);
const liveryText = (s) => plain(`${s.title} ${s.gp}`);
const carText = (car, drivers) => plain([car.season, car.team, carName(car), car.chassis, car.engine.name, car.engine.maker, ...drivers].join(" "));

/** The special liveries that a search is about: those holding a word the car itself doesn't have. */
export function matchingLiveries(car, query, drivers = []) {
  const about = carText(car, drivers);
  const rest = words(query).filter((w) => !about.includes(w));
  return rest.length ? car.specials.filter((s) => rest.every((w) => liveryText(s).includes(w))) : [];
}

/** Every word must match the car, or all the leftover words one of its liveries. */
export function matchesSearch(car, query, drivers = []) {
  const about = carText(car, drivers);
  return words(query).every((w) => about.includes(w)) || matchingLiveries(car, query, drivers).length > 0;
}

export const NO_FILTERS = { query: "", engine: "", front: "", livery: "", data: "" };
export const isFiltered = (f) => Object.values(f).some((v) => v.trim());

/** driversOf(car) gives the names of its drivers. */
export function filterCars(cars, f, driversOf = () => []) {
  return cars.filter((car) => matchesSearch(car, f.query, driversOf(car))
    && (!f.engine || car.engine.maker === f.engine)
    && (!f.front || (car.front || "unknown") === f.front)
    && (!f.livery || (f.livery === "yes") === (car.specials.length > 0))
    && (!f.data || (f.data === "full") === (missingFacts(car).length === 0)));
}
