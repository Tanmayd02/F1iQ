import { load, esc } from "./data.js";
import { hideTooltip } from "./charts.js";
import { renderAnalysis } from "./views/analysis.js";
import { renderSeason } from "./views/season.js";
import { renderRace } from "./views/race.js";
import { renderDrivers } from "./views/drivers.js";
import { renderCompare } from "./views/compare.js";
import { renderDriversIndex, renderDriver, renderTeamsIndex, renderTeam } from "./views/people.js";
import { renderHistory } from "./views/history.js";
import { renderH2H } from "./views/h2h.js";
import { renderWhatIf } from "./views/whatif.js";
import { renderGames } from "./views/games.js";
import { renderGarage, garageRedirect } from "./views/garage/index.js";
import { renderRegs } from "./views/regs.js";
import { renderBlueprint } from "./views/blueprint.js";
import { eraOf, findEra } from "./blueprint/eras.js";
import { findCar } from "./cars/cardata.js";
import { runCleanup } from "./lifecycle.js";
import { setupSearch } from "./search.js";

const app = document.getElementById("app");
const seasonSelect = document.getElementById("season-select");
const nav = document.getElementById("topnav");
let index = null;
let renderToken = 0;

function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  return { view: parts[0] || "season", args: parts.slice(1) };
}

function latestSeason() {
  return index.seasons[0]?.season;
}

function renderNav(season, view) {
  nav.innerHTML = [
    ["season", `#/season/${season}`, "Home"],
    ["analysis", `#/analysis/${season}`, "Analysis"],
    ["race", `#/race/${season}/${latestRound(season)}`, "Races"],
    ["drivers", `#/drivers/${season}`, "Drivers"],
    ["teams", `#/teams/${season}`, "Teams"],
    ["garage", "#/garage", "Garage"],
    ["compare", `#/compare/${season}/${latestRound(season)}`, "Compare"],
    ["history", "#/history", "History"],
    ["games", "#/games", "Games"],
  ].map(([key, href, label]) => `<a href="${href}" class="${key === view ? "active" : ""}">${label}</a>`).join("");
  // On phones the menu scrolls sideways: keep the current page in view.
  const active = nav.querySelector(".active");
  if (active && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = active.offsetLeft - 24;
}

function latestRound(season) {
  const calendar = index.seasons.find((s) => s.season === season)?.calendar || [];
  const done = calendar.filter((r) => r.has_results);
  return (done[done.length - 1] || calendar[0] || { round: 1 }).round;
}

/** Wide tables on phones: fade the right edge while there are more columns to swipe to. */
function markScrollables() {
  for (const el of app.querySelectorAll(".table-wrap")) {
    el.classList.toggle("more", el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
  }
}
document.addEventListener("scroll", (e) => {
  const el = e.target;
  if (el?.classList?.contains("table-wrap")) el.classList.toggle("more", el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
}, true);
window.addEventListener("resize", () => markScrollables());

async function route() {
  const token = ++renderToken;
  runCleanup();
  hideTooltip();
  const { view, args } = parseRoute();
  const moved = garageRedirect(view, args);
  if (moved) { location.replace(moved); return; }
  // Garage addresses name the season after the section: #/garage/car/2026/ferrari
  const asked = view === "garage" ? Number(args.find((a) => /^20\d\d$/.test(a))) : view === "blueprint" && findEra(args[0])?.to || Number(args[0]);
  const season = index.seasons.some((s) => s.season === asked) ? asked : latestSeason();
  seasonSelect.value = String(season);
  const navView = { driver: "drivers", team: "teams", h2h: "compare", whatif: "season", blueprint: "garage", rules: "garage" }[view] || view;
  renderNav(season, navView);
  app.innerHTML = '<div class="loading">Loading…</div>';
  try {
    const isCurrent = () => token === renderToken;
    if (view === "race") {
      await renderRace(app, { season, round: Number(args[1]) || latestRound(season), tab: args[2] || "results", lap: Number(args[3]) || null, index, isCurrent });
    } else if (view === "compare") {
      await renderCompare(app, { season, round: Number(args[1]) || latestRound(season), drivers: args[2] ? args[2].split(",") : [], index, isCurrent });
    } else if (view === "drivers" && args[1]) {
      await renderDrivers(app, { season, driver: args[1], isCurrent });
    } else if (view === "drivers") {
      await renderDriversIndex(app, { season, isCurrent });
    } else if (view === "driver") {
      await renderDriver(app, { id: args[0], index, isCurrent });
    } else if (view === "teams") {
      await renderTeamsIndex(app, { season, isCurrent });
    } else if (view === "team") {
      await renderTeam(app, { id: args[0], isCurrent });
    } else if (view === "garage") {
      await renderGarage(app, { args, index, isCurrent });
    } else if (view === "blueprint") {
      await renderBlueprint(app, { id: args[0], latest: latestSeason(), isCurrent });
    } else if (view === "rules") {
      renderRegs(app, { season, view: args[0], topic: args[1] });
    } else if (view === "analysis") {
      await renderAnalysis(app, { season, isCurrent });
    } else if (view === "whatif") {
      await renderWhatIf(app, { season, isCurrent });
    } else if (view === "h2h") {
      await renderH2H(app, { season, pair: args[1] ? args[1].split(",") : [], isCurrent });
    } else if (view === "games") {
      await renderGames(app, { args, index, isCurrent });
    } else if (view === "history") {
      await renderHistory(app, { season: asked || null, index, isCurrent });
    } else {
      await renderSeason(app, { season, isCurrent });
    }
    window.scrollTo({ top: 0 });
    markScrollables();
    setTimeout(markScrollables, 1500);
  } catch (error) {
    console.error(error);
    if (token === renderToken) {
      app.innerHTML = /404/.test(error.message)
        ? `<div class="empty"><b>We couldn't find that page.</b><br>It may be a driver, team or race we have no data for.<br><br><a href="#/season/${season}">Season</a> · <a href="#/drivers/${season}">Drivers</a> · <a href="#/teams/${season}">Teams</a> · <a href="#/history">History</a></div>`
        : `<div class="empty">Could not load this page: ${esc(error.message)}<br><br><a href="#/season/${season}">Back to the season</a></div>`;
    }
  }
}

async function start() {
  try {
    index = await load("index.json");
  } catch (error) {
    app.innerHTML = '<div class="empty">No data has been published yet. Run the pipeline and site export first.</div>';
    return;
  }
  seasonSelect.innerHTML = index.seasons.map((s) => `<option value="${s.season}">${s.season}</option>`).join("");
  seasonSelect.addEventListener("change", () => {
    const { view } = parseRoute();
    const season = seasonSelect.value;
    if (view === "garage") {
      const { args } = parseRoute(); const at = args.findIndex((a) => /^20\d\d$/.test(a));
      const same = args[0] === "car" && !findCar(Number(season), args[2]);
      location.hash = `#/garage/${same || at < 0 ? `cars/${season}` : args.map((a, i) => (i === at ? season : a)).join("/")}`;
      return;
    }
    location.hash = view === "blueprint" ? `#/blueprint/${eraOf(Number(season)).id}` : ["drivers", "teams", "rules", "compare", "analysis"].includes(view) ? `#/${view}/${season}` : `#/season/${season}`;
  });
  document.getElementById("generated").textContent = `Updated ${new Date(index.generated_at).toLocaleString()}`;
  setupSearch(document.getElementById("search"), { index, season: () => Number(seasonSelect.value) });
  window.addEventListener("hashchange", route);
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => window.dispatchEvent(new Event("f1iq:resize")), 200);
  });
  route();
}

start();

// Installable app: offline support through a service worker
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
