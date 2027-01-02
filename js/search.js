// Find anything: every driver and team since 1950, every race we track, past seasons and the site's own pages.
import { load, esc, niceDate } from "./data.js";

/** "Pérez" and "perez" match. */
export const plain = (text) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/gi, "o").toLowerCase();

/** Best matches first. Every word typed must start a word of the entry. entries: [{ title, words, weight }] */
export function find(entries, query, most = 9) {
  const asked = plain(query).split(/\s+/).filter(Boolean);
  if (!asked.length) return [];
  const scored = [];
  for (const entry of entries) {
    entry.parts ||= plain(`${entry.title} ${entry.words || ""}`).split(/[^a-z0-9]+/).filter(Boolean);
    if (!asked.every((word) => entry.parts.some((part) => part.startsWith(word)))) continue;
    const exact = asked.filter((word) => entry.parts.includes(word)).length;
    scored.push({ entry, score: exact * 40 + (plain(entry.title).startsWith(asked.join(" ")) ? 25 : 0) + (entry.weight || 0) });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, most).map((s) => s.entry);
}

function pages(season) {
  return [
    ["Season analysis", `#/analysis/${season}`, "pace fastest car pit stops improved results"],
    ["Championship standings", `#/season/${season}`, "home points table calendar"],
    ["Compare qualifying laps", `#/compare/${season}`, "telemetry speed throttle brake drivers"],
    ["Head-to-head", `#/h2h/${season}`, "teammates versus drivers compare"],
    ["What if?", `#/whatif/${season}`, "championship points change result"],
    ["Garage", "#/garage", "cars livery blueprint engine"],
    ["Rules", "#/rules", "regulations flags penalties"],
    ["History", "#/history", "champions seasons decades"],
    ["Games", "#/games", "race drive ghost reaction quiz pit wall"],
  ].map(([title, href, words]) => ({ kind: "Page", title, href, words, weight: 60, detail: "" }));
}

async function buildEntries(index, season) {
  const [drivers, teams, past] = await Promise.all(["people/drivers.json", "people/teams.json", "history/index.json"].map((f) => load(f).catch(() => ({}))));
  const latest = index.seasons[0]?.season;
  const races = index.seasons.flatMap((s) => s.calendar.filter((r) => r.has_results).map((r) => ({
    kind: "Race", title: `${r.name} ${s.season}`, words: `${r.country} ${r.location} gp`, href: `#/race/${s.season}/${r.round}`,
    detail: r.date ? niceDate(r.date) : "", weight: s.season === latest ? 30 : 15,
  })));
  const years = (y) => (y.first_season === y.last_season ? `${y.first_season}` : `${y.first_season}–${y.last_season}`);
  const wins = (n) => `${n} win${n === 1 ? "" : "s"}`;
  return [
    ...pages(season), ...races,
    ...(drivers.drivers || []).map((d) => ({ kind: "Driver", title: d.name, words: `${d.code || ""} ${d.nationality || ""}`, href: `#/driver/${d.id}`, detail: `${years(d)} · ${wins(d.wins)}`, weight: Math.min(20, Math.sqrt(d.wins) * 2) + (d.last_season === latest ? 35 : 0) })),
    ...(teams.teams || []).map((t) => ({ kind: "Team", title: t.name, words: `${t.nationality || ""}`, href: `#/team/${t.id}`, detail: `${years(t)} · ${wins(t.wins)}`, weight: Math.min(20, Math.sqrt(t.wins)) + (t.last_season === latest ? 38 : 0) })),
    ...(past.seasons || []).map((s) => ({ kind: "Season", title: `${s.season} season`, words: s.champion || "", href: s.season >= 2025 ? `#/season/${s.season}` : `#/history/${s.season}`, detail: s.champion ? `Champion: ${s.champion}` : "", weight: 10 })),
  ];
}

/** Wire the search button, "/" and Ctrl+K (Cmd+K on a Mac). */
export function setupSearch(button, { index, season }) {
  let dialog; let entries = null; let shown = []; let at = 0;

  const draw = () => {
    const query = dialog.querySelector("input").value;
    const list = dialog.querySelector("ul");
    if (!entries) { list.innerHTML = '<li class="quiet">Loading…</li>'; return; }
    shown = query.trim() ? find(entries, query) : entries.slice(0, 6);
    at = 0;
    list.innerHTML = shown.length ? shown.map((e, i) => `
      <li><a href="${esc(e.href)}" id="found-${i}" role="option" aria-selected="${i === 0}"><span class="kind">${e.kind}</span><b>${esc(e.title)}</b><span class="detail">${esc(e.detail || "")}</span></a></li>`).join("")
      : `<li class="quiet">Nothing found for “${esc(query)}”.</li>`;
    mark();
  };
  const mark = () => {
    dialog.querySelectorAll("a").forEach((a, i) => { a.setAttribute("aria-selected", String(i === at)); if (i === at) a.scrollIntoView({ block: "nearest" }); });
    dialog.querySelector("input").setAttribute("aria-activedescendant", shown.length ? `found-${at}` : "");
  };

  const build = () => {
    dialog = document.createElement("dialog");
    dialog.className = "search";
    dialog.setAttribute("aria-label", "Search");
    dialog.innerHTML = `<input type="text" enterkeyhint="go" role="combobox" aria-expanded="true" aria-controls="found" placeholder="Search drivers, teams, races, seasons" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search"><ul id="found" role="listbox"></ul>`;
    document.body.appendChild(dialog);
    dialog.querySelector("input").addEventListener("input", draw);
    dialog.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (shown.length) at = (at + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length;
        mark();
      } else if (e.key === "Enter" && shown[at]) { e.preventDefault(); dialog.close(); location.hash = shown[at].href; }
    });
    dialog.addEventListener("click", (e) => { if (e.target === dialog || e.target.closest("a")) dialog.close(); });
  };

  const open = () => {
    if (dialog?.open) return;
    if (!dialog) build();
    dialog.querySelector("input").value = "";
    dialog.showModal();
    draw();
    if (!entries) buildEntries(index, season()).then((list) => { entries = list; if (dialog.open) draw(); });
  };
  button.addEventListener("click", open);
  window.addEventListener("hashchange", () => { if (dialog?.open) dialog.close(); });
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable;
    // The race game and full-screen views use the keyboard themselves.
    if (document.fullscreenElement || document.querySelector(".immersive")) return;
    if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) { e.preventDefault(); open(); }
  });
}
