// F1iQ Garage: works out which of its pages was asked for.
import { carSeasons, findCar } from "../../cars/cardata.js";
import { renderHome } from "./home.js";
import { renderEncyclopedia, renderCarPage } from "./cars.js";

const gone = () => { throw new Error("404"); };
const page = (file) => import(`./${file}.js`);

/** args: what follows #/garage. index: the site's seasons. */
export async function renderGarage(app, { args, index, isCurrent }) {
  const [section = "", ...rest] = args; const base = { index, isCurrent, calendarOf: (y) => index.seasons.find((s) => s.season === y)?.calendar || [] };
  if (!section) return renderHome(app, base);
  if (section === "cars") return renderEncyclopedia(app, { ...base, season: rest[0] === "all" ? "all" : carSeasons.includes(Number(rest[0])) ? Number(rest[0]) : carSeasons[0] });
  if (section === "car") { const car = findCar(Number(rest[0]), rest[1]) || gone(); return renderCarPage(app, { ...base, car, tab: rest[2] || "overview", extra: decodeURIComponent(rest[3] || "") }); }
  if (section === "liveries") return (await page("liveries")).renderLiveries(app, { ...base, args: rest.map(decodeURIComponent) });
  if (section === "blueprint") return (await page("blueprint")).renderExplorer(app, { ...base, car: rest[0] ? findCar(Number(rest[0]), rest[1]) || gone() : null, part: rest[2] || "" });
  if (section === "evolution") return (await page("evolution")).renderEvolution(app, { ...base, season: carSeasons.includes(Number(rest[0])) ? Number(rest[0]) : carSeasons[0], team: rest[1] || "" });
  if (section === "compare") return (await page("compare")).renderLab(app, { ...base, args: rest.map(decodeURIComponent) });
  if (section === "engines") return (await page("engines")).renderEngines(app, base);
  if (section === "history") return (await page("history")).renderCollection(app, { ...base, decade: rest[0] || "" });
  if (section === "classic") return (await page("history")).renderClassic(app, { ...base, title: decodeURIComponent(rest[0] || "") });
  return gone();
}

/** Where the old addresses of these pages went. */
export function garageRedirect(view, args) {
  if (view === "cars") return args[1] ? `#/garage/car/${args[0]}/${args[1]}` : `#/garage/cars${args[0] ? `/${args[0]}` : ""}`;
  return null;
}
