import { load, esc } from "./data.js";
import { hideTooltip } from "./charts.js";
import { renderSeason } from "./views/season.js";
import { renderRace } from "./views/race.js";
import { renderDrivers } from "./views/drivers.js";
import { renderCompare } from "./views/compare.js";
import { runCleanup } from "./lifecycle.js";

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
    ["season", `#/season/${season}`, "Season"],
    ["drivers", `#/drivers/${season}`, "Drivers"],
    ["race", `#/race/${season}/${latestRound(season)}`, "Races"],
    ["compare", `#/compare/${season}/${latestRound(season)}`, "Compare drivers"],
  ].map(([key, href, label]) => `<a href="${href}" class="${key === view ? "active" : ""}">${label}</a>`).join("");
}

function latestRound(season) {
  const calendar = index.seasons.find((s) => s.season === season)?.calendar || [];
  const done = calendar.filter((r) => r.has_results);
  return (done[done.length - 1] || calendar[0] || { round: 1 }).round;
}

async function route() {
  const token = ++renderToken;
  runCleanup();
  hideTooltip();
  const { view, args } = parseRoute();
  const season = Number(args[0]) || latestSeason();
  seasonSelect.value = String(season);
  renderNav(season, view);
  app.innerHTML = '<div class="loading">Loading…</div>';
  try {
    const isCurrent = () => token === renderToken;
    if (view === "race") {
      await renderRace(app, { season, round: Number(args[1]) || latestRound(season), tab: args[2] || "results", index, isCurrent });
    } else if (view === "compare") {
      await renderCompare(app, { season, round: Number(args[1]) || latestRound(season), drivers: args[2] ? args[2].split(",") : [], index, isCurrent });
    } else if (view === "drivers") {
      await renderDrivers(app, { season, driver: args[1], isCurrent });
    } else {
      await renderSeason(app, { season, isCurrent });
    }
    window.scrollTo({ top: 0 });
  } catch (error) {
    console.error(error);
    if (token === renderToken) {
      app.innerHTML = `<div class="empty">Could not load this page: ${esc(error.message)}</div>`;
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
    location.hash = view === "drivers" ? `#/drivers/${season}` : view === "compare" ? `#/compare/${season}` : `#/season/${season}`;
  });
  document.getElementById("generated").textContent = `Updated ${new Date(index.generated_at).toLocaleString()}`;
  window.addEventListener("hashchange", route);
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => window.dispatchEvent(new Event("f1iq:resize")), 200);
  });
  route();
}

start();
