// The rules of Formula 1 in plain words, each linked to the official text.
import { esc } from "../data.js";
import { DOCS, FLAGS, NEXT, RACE_POINTS, RULES, SPRINT_POINTS, TOPICS, CHECKED, regSeasons } from "../regs/regdata.js";
import { sectionTabs } from "./blueprint.js";
import { findRules, hasRule, isChanged, ruleIn, sourceOf, racePoints, sprintPoints } from "../regs/rules.js";

const out = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;

// Kept while the site is open, so switching season keeps the search.
let query = "";

export function renderRegs(app, { season, view, topic }) {
  if (view === "changes") return renderChanges(app);
  if (topic && !TOPICS[topic]) throw new Error("404");
  return renderRules(app, regSeasons.includes(season) ? season : regSeasons[0], topic || "");
}

function hero(title, sub, active, topic = "") {
  const tail = topic ? `/${topic}` : "";
  const tabs = [...regSeasons.map((s) => [String(s), `#/rules/${s}${tail}`, String(s)]), ["changes", "#/rules/changes", "What changed"]];
  return `${sectionTabs("rules", active === "2025" ? 2025 : 2026)}<div class="hero" style="--c1:#3d7bff;--c2:#2a1660;--stripe:var(--rainbow)">
      <div class="hero-content hero-row"><div><div class="eyebrow">Formula 1 · regulations</div><h1>${title}</h1>
      <p class="sub" style="margin:0">${sub}</p></div>
      <div class="controls"><div class="toggle">${tabs.map(([key, href, label]) => `<a href="${href}" class="${key === active ? "active" : ""}">${label}</a>`).join("")}</div></div></div>
    </div>`;
}

const officialDocs = () => `<div class="panel" style="margin-top:16px"><h2>Official documents</h2>
    <div class="grid cols-2">${regSeasons.map((s) => `<div><h3>${s}</h3><ul class="reg-docs">${Object.values(DOCS[s]).map(([name, url]) => `<li>${out(url, name)}</li>`).join("")}</ul></div>`).join("")}</div>
    <p class="note">These are summaries in our own words, checked against the FIA documents above on ${CHECKED}. The FIA text is what counts, and it can change during a season.</p></div>`;

// ------------------------------------------------------------------ one season

function ruleCard(rule, season) {
  const { text, points = [], value } = ruleIn(rule, season);
  const source = sourceOf(rule, season);
  return `<article class="reg-card"><h3>${esc(rule.title)}</h3>
      ${value ? `<div class="reg-value">${esc(value)}</div>` : ""}
      <p>${esc(text)}</p>
      ${points.length ? `<ul>${points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
      ${season === 2026 && isChanged(rule) ? `<p class="reg-new"><b>New for 2026.</b> ${esc(rule.change)}</p>` : ""}
      <p class="reg-src">${out(source.url, source.label)}</p></article>`;
}

function pointsPanel() {
  return `<div class="panel" id="reg-points"><h2>Points calculator</h2>
      <div class="controls">
        <label class="cf"><span>Session</span><select data-p="session"><option value="race">Grand Prix</option><option value="sprint">Sprint</option></select></label>
        <label class="cf"><span>How much of the race was run</span><select data-p="column">${RACE_POINTS.map((c, i) => `<option value="${i}" ${i === RACE_POINTS.length - 1 ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></label>
      </div>
      <div class="reg-pts" id="reg-pts"></div><p class="note" id="reg-pts-note"></p></div>`;
}

function wirePoints(box) {
  const get = (key) => box.querySelector(`[data-p=${key}]`);
  const draw = () => {
    const sprint = get("session").value === "sprint"; const column = Number(get("column").value);
    get("column").closest("label").hidden = sprint;
    const places = Array.from({ length: sprint ? SPRINT_POINTS.length : 10 }, (_, i) => [i + 1, sprint ? sprintPoints(i + 1) : racePoints(i + 1, column)]);
    box.querySelector("#reg-pts").innerHTML = places.map(([place, pts]) => `<div class="${pts ? "" : "none"}"><span>P${place}</span><b>${pts}</b></div>`).join("");
    box.querySelector("#reg-pts-note").textContent = sprint
      ? "Sprint points need at least half the sprint distance. The leader must also have done two laps in a row without a Safety Car or Virtual Safety Car."
      : "No points at all unless the leader has done two laps in a row without a Safety Car or Virtual Safety Car.";
  };
  box.addEventListener("change", draw);
  draw();
}

const flagsPanel = () => `<div class="panel"><h2>Flags</h2><div class="reg-flags">${FLAGS.map((f) => `<div><span class="reg-flag ${f.look}" aria-hidden="true"></span><div><b>${esc(f.name)}</b><p>${esc(f.text)}</p></div></div>`).join("")}</div>
    <p class="note">The light panels around the track mean the same as the flags. Source: ${out(DOCS.flags[1], DOCS.flags[0])}</p></div>`;

function renderRules(app, season, topic) {
  const total = RULES.filter((r) => hasRule(r, season)).length;
  const link = (key, label) => `<a href="#/rules/${season}${key ? `/${key}` : ""}" class="${key === topic ? "active" : ""}">${label}</a>`;
  app.innerHTML = `
    ${hero(`${season} rules`, `${total} key rules in plain words, each linked to the official FIA text.`, String(season), topic)}
    <div class="panel reg-search" style="margin-top:16px" role="search">
      <label class="cf cf-search"><span>Search</span><input type="search" class="search" id="reg-q" value="${esc(query)}" placeholder="Safety car, tyres, overtake, penalty" autocomplete="off"></label>
      <span class="muted" id="reg-count" aria-live="polite"></span>
    </div>
    <nav class="tabs" aria-label="Rule topics">${link("", "All")}${Object.entries(TOPICS).map(([key, [label]]) => link(key, label)).join("")}</nav>
    <div id="reg-list"></div>
    ${officialDocs()}`;
  const list = app.querySelector("#reg-list");
  const draw = () => {
    const found = findRules(season, { topic, query });
    const searching = Boolean(query.trim());
    app.querySelector("#reg-count").textContent = searching ? `${found.length} ${found.length === 1 ? "rule" : "rules"} found` : "";
    list.innerHTML = Object.entries(TOPICS).map(([key, [label, about]]) => {
      const rules = found.filter((r) => r.topic === key);
      if (!rules.length) return "";
      return `<section class="reg-topic"><h2>${esc(label)}</h2><p class="muted">${esc(about)}</p>
        <div class="reg-grid">${rules.map((r) => ruleCard(r, season)).join("")}</div>
        ${searching ? "" : { points: pointsPanel(), flags: flagsPanel() }[key] || ""}</section>`;
    }).join("") || `<div class="empty">No ${season} rule matches "${esc(query)}".${topic ? ` <a href="#/rules/${season}">Search every topic</a>` : ""}</div>`;
    const points = list.querySelector("#reg-points");
    if (points) wirePoints(points);
  };
  app.querySelector("#reg-q").addEventListener("input", (e) => { query = e.target.value; draw(); });
  draw();
  // On phones the topics scroll sideways: keep the current one in view.
  const tabs = app.querySelector(".tabs"); const active = tabs.querySelector(".active");
  if (tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = active.offsetLeft - 24;
}

// ------------------------------------------------------------------ 2025 against 2026

function renderChanges(app) {
  const cell = (rule, season) => {
    if (!hasRule(rule, season)) return '<span class="muted">No such rule</span>';
    const source = sourceOf(rule, season); const r = ruleIn(rule, season);
    return `<b>${esc(r.value)}</b><div class="reg-src">${out(source.url, `Article ${r.art}`)}</div>`;
  };
  const rows = Object.entries(TOPICS).map(([key, [label]]) => {
    const changed = RULES.filter((r) => r.topic === key && isChanged(r));
    return changed.length ? `<div class="panel" style="margin-top:16px"><h2>${esc(label)}</h2><div class="table-wrap"><table class="reg-compare">
      <thead><tr><th>Rule</th><th>2025</th><th>2026</th></tr></thead>
      <tbody>${changed.map((r) => `<tr><th scope="row"><a href="#/rules/2026/${r.topic}">${esc(r.title)}</a></th><td data-s="2025">${cell(r, 2025)}</td><td data-s="2026">${cell(r, 2026)}</td></tr>`).join("")}</tbody></table></div></div>` : "";
  }).join("");
  app.innerHTML = `
    ${hero("What changed", "The 2025 and 2026 rules side by side, and what the published 2027 rules change next.", "changes")}
    ${rows}
    <div class="panel" style="margin-top:16px"><h2>Coming in 2027</h2><ul class="facts">${NEXT.rules.map((r) => `<li><b>${esc(r.title)}.</b> ${esc(r.text)} <span class="reg-src">${out(r.url, r.source)}</span></li>`).join("")}</ul>
      <p class="note">${esc(NEXT.note)}</p></div>
    ${officialDocs()}`;
}
