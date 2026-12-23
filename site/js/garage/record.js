// One documented upgrade, written the same way everywhere it appears.
import { component, REASONS } from "./components.js";
import { before } from "./store.js";
import { esc, out, shortGp } from "./ui.js";

/** list: every upgrade of the season, to find what this one replaced. names: round to race name. */
export function record(u, { list, names, team = "" }) {
  const old = before(list, u); const part = component(u.part);
  return `<li class="up" style="--c:${part?.colour || "#94a3b8"}">
    <div class="up-top"><b>${esc(u.component)}</b>${u.reasons.map((r) => `<span class="why ${r}" title="${esc(REASONS[r][1])}">${REASONS[r][0]}</span>`).join("")}${u.circuit ? '<span class="why circuit" title="Made for this kind of track, not a lasting change.">This track</span>' : ""}</div>
    <div class="up-gp">${team ? `${esc(team)} · ` : ""}<a href="#/race/${u.season}/${u.round}">${esc(names[u.round] || `Round ${u.round}`)}</a></div>
    <p>${esc(u.change)}</p>
    ${u.why ? `<blockquote>“${esc(u.why.replace(/[“”"]/g, ""))}”</blockquote>` : ""}
    <div class="up-foot"><span>${old ? `Before: ${esc(old.change.length > 90 ? `${old.change.slice(0, 88).trimEnd()}…` : old.change)} (${esc(shortGp(names[old.round]))})` : u.round === 1 ? "New for this season's car" : "Before: the version from the start of the season"}</span>${out(u.url, "FIA document")}</div></li>`;
}
export const namesOf = (calendar) => Object.fromEntries(calendar.map((r) => [r.round, r.name]));
