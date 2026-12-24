// The Garage's front page: what is in it, and the way to each part.
import { load } from "../../data.js";
import { CARS, carSeasons, carsOf, findCar } from "../../cars/cardata.js";
import { allLiveries, TYPES } from "../../cars/liverymeta.js";
import { CHAMPION_CARS } from "../../blueprint/champions.js";
import { COMPONENTS, component } from "../../garage/components.js";
import { loadPhotos, loadUpdates } from "../../garage/store.js";
import { modelCredit, modelFor } from "../../garage/models.js";
import { namesOf } from "../../garage/record.js";
import { carCard, carHref, carName, dropBrokenPhotos, esc, fullName, garageNav, liveryPhoto, photoImg, shortGp, standardScheme } from "../../garage/ui.js";

const count = (n, l) => `<div><b>${n.toLocaleString("en-GB")}</b><span>${l}</span></div>`;

export async function renderHome(app, { calendarOf, isCurrent }) {
  const now = carSeasons[0]; const names = namesOf(calendarOf(now));
  const [season, gallery, ...lists] = await Promise.all([load(`${now}/season.json`).catch(() => null), loadPhotos(), ...carSeasons.map((y) => loadUpdates(y).catch(() => []))]);
  if (!isCurrent()) return;
  const updates = lists[0]; const total = lists.reduce((n, l) => n + l.length, 0); const specials = allLiveries().filter((l) => l.type !== "standard");
  const place = (c) => season?.team_standings.find((t) => t.team_name === c.team)?.standing_position || 99;
  const cars = [...carsOf(now)].sort((a, b) => place(a) - place(b)); const star = cars[0];
  const latest = [...updates].sort((a, b) => b.round - a.round).slice(0, 5);
  const shown = specials.filter((l) => l.car.season === now && liveryPhoto(l, gallery, names)).slice(-6).reverse();
  const door = (href, title, text, art, colour) => `<a class="g-door" href="${href}" style="--c:${colour}"><span class="g-door-art" aria-hidden="true">${art}</span><b>${title}</b><span>${text}</span></a>`;
  const icon = {
    cars: '<svg viewBox="0 0 120 60"><path d="M4 44l20-9 22-4 10-12h16l8 10 30 6 6 9"/><circle cx="26" cy="46" r="9"/><circle cx="94" cy="46" r="9"/><path d="M104 32h12v-12"/></svg>',
    liveries: '<svg viewBox="0 0 120 60"><rect x="8" y="10" width="30" height="42" rx="4"/><rect x="46" y="10" width="30" height="42" rx="4"/><rect x="84" y="10" width="28" height="42" rx="4"/><path d="M8 38l30-16M46 24h30M46 36h30M84 52l28-42"/></svg>',
    blueprint: '<svg viewBox="0 0 120 60"><path d="M6 30h108M60 4v52" stroke-dasharray="4 4"/><rect x="16" y="6" width="16" height="10" rx="3"/><rect x="16" y="44" width="16" height="10" rx="3"/><rect x="84" y="4" width="18" height="12" rx="3"/><rect x="84" y="44" width="18" height="12" rx="3"/><path d="M4 22v16l14-4 40 8 24-6V24l-24-6-40 8z"/></svg>',
    evolution: '<svg viewBox="0 0 120 60"><path d="M6 50h108M12 50V38h14v12M36 50V30h14v20M60 50V22h14v28M84 50V10h14v40"/><path d="M16 26l28-10 24-6 24-8"/></svg>',
  };
  app.innerHTML = `${garageNav("home")}
    <section class="hero g-hero" id="g-hero" style="--c1:#12307a;--c2:#3a1a78;--stripe:var(--rainbow)"><div class="hero-content g-hero-in">
      <div><div class="eyebrow">F1iQ Garage</div><h1>Every car has a story. Every part has a purpose.</h1>
        <p>Look inside the ${now} and ${carSeasons[1]} cars: their engines, their liveries, and every upgrade their teams declared.</p>
        <div class="controls"><a class="btn primary" href="#/garage/cars">See the cars</a><a class="btn" href="${carHref(star, "blueprint")}">Take one apart</a></div></div>
      <div class="g-hero-car"><div class="car-stage" id="car" title="Drag to spin"></div><div class="g-pick" role="group" aria-label="Show another car">${cars.map((c, i) => { const s = standardScheme(c); return `<button data-hero="${i}" aria-label="${esc(fullName(c))}" title="${esc(fullName(c))}" aria-pressed="${!i}" style="background:linear-gradient(120deg,${s.base} 55%,${s.second} 55%)"></button>`; }).join("")}</div><div id="hero-text"></div></div></div></section>
    <div class="g-counts">${count(CARS.length, "cars in full detail")}${count(specials.length, "special and test liveries")}${count(total, "documented upgrades")}${count(COMPONENTS.length, "parts explained")}</div>
    <div class="g-doors">
      ${door("#/garage/cars", "Car Encyclopedia", "Technical sheets where every number says who published it.", icon.cars, "#3d7bff")}
      ${door("#/garage/liveries", "Livery Archive", "Every paint job we could find, why it was made, and which race it ran at.", icon.liveries, "#f472b6")}
      ${door("#/garage/blueprint", "Blueprint Explorer", "Tap any part to learn what it does, or pull the whole car apart in 3D.", icon.blueprint, "#19c3b3")}
      ${door("#/garage/evolution", "Engineering Evolution", "What each team changed at each race, in its own words.", icon.evolution, "#ff8a3d")}</div>
    <div class="g-more"><a href="#/garage/compare"><b>Comparison Lab</b><span>Put any two cars side by side</span></a><a href="#/garage/engines"><b>Power units</b><span>Who builds them and who runs them</span></a><a href="#/garage/history"><b>Cars since 1950</b><span>About 750 cars and every champion</span></a></div>
    <h2 class="g-h">The ${now} grid</h2><div class="g-rail">${cars.map((c) => carCard(c)).join("")}</div>
    ${shown.length ? `<h2 class="g-h">Recent special liveries</h2><div class="g-rail">${shown.map((l) => `<a class="g-shot" href="${carHref(l.car, "liveries")}/${encodeURIComponent(l.title)}">${photoImg(liveryPhoto(l, gallery, names), 500)}<b>${esc(l.title)}</b><span>${esc(carName(l.car))} · ${TYPES[l.type][0]}</span></a>`).join("")}</div>` : ""}
    <div class="grid cols-2" style="margin-top:24px"><div class="panel"><h2>Last upgrades of ${now}</h2><ul class="g-latest">${latest.map((u) => { const c = findCar(now, u.team); return `<li style="--c:${component(u.part)?.colour}"><a href="${carHref(c, "evolution")}"><b>${esc(carName(c))}: ${esc(u.component.toLowerCase())}</b></a><span>${esc(u.change)}</span><small>${esc(shortGp(names[u.round]))}</small></li>`; }).join("")}</ul><a class="btn" href="#/garage/evolution">All ${now} upgrades</a></div>
      <div class="panel"><h2>Champions to look up</h2><div class="g-champs">${[2025, 2023, 2020, 2013, 2004, 1998, 1992, 1988, 1978, 1965].filter((y) => CHAMPION_CARS[y]).map((y) => `<a href="${y === 2025 ? carHref(findCar(2025, "mclaren")) : `#/garage/classic/${encodeURIComponent(CHAMPION_CARS[y])}`}"><b>${y}</b> ${esc(CHAMPION_CARS[y].replace(/ \(.*\)$/, ""))}</a>`).join("")}</div><a class="btn" href="#/garage/history">Every champion</a></div></div>
    <p class="note">Unofficial fan project, not affiliated with Formula 1 or any team. Drawings and 3D cars are illustrations by F1iQ. Photos are credited to their photographers.</p>`;
  dropBrokenPhotos(app);
  const about = (c) => { app.querySelector("#hero-text").innerHTML = `<p><a href="${carHref(c)}">${esc(fullName(c))}</a>, ${place(c) === 99 ? now : `P${place(c)} in the ${now} championship`}</p><p class="credit">${modelCredit(modelFor(c))}</p>`; };
  about(star); let viewer = null;
  app.querySelector(".g-pick").addEventListener("click", (e) => { const b = e.target.closest("[data-hero]"); if (!b) return; const c = cars[Number(b.dataset.hero)]; app.querySelectorAll("[data-hero]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); about(c); viewer?.setCar(c, standardScheme(c)); });
  import("../../carviewer.js").then(({ mountCar }) => { const box = app.querySelector("#car"); if (isCurrent() && box) viewer = mountCar(box, standardScheme(star), { car: star }); }).catch(() => {});
}
