// Car garage: engine, special liveries and a blueprint for every car of a season.
import { load, esc, num } from "../data.js";
import { livery } from "../liveries.js";
import { cleanup } from "../lifecycle.js";
import { RULES, SOURCES, carSeasons, carsOf, findCar, carName } from "../cars/cardata.js";
import { STATUS, NO_FILTERS, facts, filterCars, isFiltered, matchingLiveries, missingFacts } from "../cars/catalog.js";
import { photoFor, photoUrl } from "../cars/photos.js";
import { sideView, topView, frontView, sheet } from "../cars/blueprint.js";

const SUSPENSION = { push: "Push-rod", pull: "Pull-rod" };
const suspension = (kind) => SUSPENSION[kind] || "Not confirmed";
const standardScheme = (car) => car.scheme || livery(car.team);
/** The team's paint layout in another livery's colours. */
const schemeFor = (car, special) => (special?.scheme ? { ...standardScheme(car), extra: undefined, rules: livery(car.team).rules, ...special.scheme } : standardScheme(car));
const swatch = (s) => `<span class="cg-swatch" aria-hidden="true"><i style="background:${s.base}"></i><i style="background:${s.second}"></i><i style="background:${s.accent}"></i></span>`;
const photoCreditLine = (p) => `Photo: <a href="${p.page}" target="_blank" rel="noopener">${esc(p.artist)}</a>, ${p.licenseUrl ? `<a href="${p.licenseUrl}" target="_blank" rel="noopener">${esc(p.license)}</a>` : esc(p.license)}, via Wikimedia Commons`;
const photoImg = (p, width, cls) => `<img class="${cls}" src="${photoUrl(p, width)}" alt="${esc(p.caption)}" loading="lazy" style="object-position:${p.focus || "50% 60%"}">`;
/** A photo that won't load (offline, or removed) gives way to the colours behind it. */
const dropBrokenPhotos = (box) => box.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => img.remove()));
const sourceLinks = (ids) => ids.map((id) => `<a href="${SOURCES[id][1]}" target="_blank" rel="noopener">${esc(SOURCES[id][0])}</a>`).join(" · ");
const seasonToggle = (season, id = "", withAll = false) => `<div class="toggle">${[...carSeasons, ...(withAll ? ["all"] : [])].map((s) => `<a href="#/cars/${s}${id && findCar(s, id) ? `/${id}` : ""}" class="${s === season ? "active" : ""}">${s === "all" ? "Both" : s}</a>`).join("")}</div>`;
const tag = (status, label = STATUS[status][0]) => `<span class="fact-tag ${status}" title="${esc(STATUS[status][1])}">${esc(label)}</span>`;
const legend = () => `<ul class="fact-legend">${Object.entries(STATUS).map(([k, [, meaning]]) => `<li>${tag(k)} ${esc(meaning)}</li>`).join("")}</ul>`;

/** Season data (standings and drivers), or null if it can't be loaded. */
const seasonData = (year) => load(`${year}/season.json`).catch(() => null);
const driversIn = (data, car) => Object.values(data?.drivers || {}).filter((d) => d.team === car.team).map((d) => d.name);

export async function renderCars(app, { season, all = false, id, isCurrent }) {
  const years = all ? carSeasons : [carSeasons.includes(season) ? season : carSeasons[0]];
  const car = id ? findCar(years[0], id) : null;
  if (id && (all || !car)) throw new Error("404");
  // The list also loads the other season, so a search can say what it would find there.
  const wanted = car ? years : carSeasons;
  const data = Object.fromEntries(await Promise.all(wanted.map(async (y) => [y, await seasonData(y)])));
  if (!isCurrent()) return;
  if (car) renderCar(app, car, data[car.season], isCurrent); else renderIndex(app, years, data);
}

// ------------------------------------------------------------------ all cars

// Kept while the site is open, so coming back from a car shows the same list.
let filters = { ...NO_FILTERS };

const option = (value, label, chosen) => `<option value="${esc(value)}" ${value === chosen ? "selected" : ""}>${esc(label)}</option>`;
const filterSelect = (key, label, options) => `<label class="cf"><span>${label}</span><select data-f="${key}">${options.map(([v, l]) => option(v, l, filters[key])).join("")}</select></label>`;

function renderIndex(app, years, data) {
  const both = years.length > 1;
  const position = (car) => data[car.season]?.team_standings.find((t) => t.team_name === car.team)?.standing_position || 99;
  const driversOf = (car) => driversIn(data[car.season], car);
  const inOrder = (list) => [...list].sort((a, b) => b.season - a.season || position(a) - position(b));
  const cars = inOrder(years.flatMap(carsOf));
  const others = both ? [] : carSeasons.filter((y) => y !== years[0]).flatMap(carsOf);
  const specials = cars.reduce((n, c) => n + c.specials.length, 0);
  const makers = [...new Set(cars.map((c) => c.engine.maker))].sort();
  // An engine maker from the other season would hide everything with no visible reason.
  if (filters.engine && !makers.includes(filters.engine)) filters.engine = "";
  const now = years.map((y) => RULES[y]); const old = RULES[2025]; const next = RULES[2026];
  const rules = [
    ["Longest wheelbase", (r) => `${r.wheelbase.toLocaleString("en-GB")} mm`], ["Width", (r) => `${r.width.toLocaleString("en-GB")} mm`], ["Minimum weight with driver", (r) => `${r.weight} kg`],
    ["Front tyre width", (r) => `${r.tyreFront[1]} mm`], ["Rear tyre width", (r) => `${r.tyreRear[1]} mm`],
    ["Combustion power, about", (r) => `${r.iceKw} kW`, "estimated"], ["Electric power", (r) => `${r.ersKw} kW`], ["Moving wings", (r) => (r === next ? "Front and rear" : "Rear only (DRS)")],
  ];
  app.innerHTML = `
    <div class="hero" style="--c1:#3d7bff;--c2:#2a1660;--stripe:var(--rainbow)">
      <div class="hero-content hero-row"><div><div class="eyebrow">Formula 1 · cars</div><h1>${both ? "All" : years[0]} cars</h1>
      <p class="sub" style="margin:0">Engines, special liveries and a blueprint for all ${cars.length} cars. ${specials} special editions listed.</p></div>
      <div class="controls">${seasonToggle(both ? "all" : years[0], "", true)}</div></div>
    </div>
    <div class="panel car-filters" id="car-filters" style="margin-top:16px" role="search">
      <label class="cf cf-search"><span>Search</span><input type="search" class="search" data-f="query" value="${esc(filters.query)}" placeholder="Team, driver, car, engine, livery or race" autocomplete="off"></label>
      ${filterSelect("engine", "Engine maker", [["", "Any"], ...makers.map((m) => [m, m])])}
      ${filterSelect("front", "Front suspension", [["", "Any"], ["push", "Push-rod"], ["pull", "Pull-rod"], ["unknown", "Not confirmed"]])}
      ${filterSelect("livery", "Special liveries", [["", "Any"], ["yes", "Has some"], ["no", "Has none"]])}
      ${filterSelect("data", "Key facts", [["", "Any"], ["full", "All published"], ["gaps", "Some missing"]])}
      <div class="cf-foot"><span class="muted" id="car-count" aria-live="polite"></span><button class="btn" id="car-clear" hidden>Clear filters</button></div>
    </div>
    <div class="team-grid" id="car-cards" style="margin-top:16px"></div>
    <div class="panel" id="car-table" style="margin-top:20px"><h2>Compare the cars</h2><div class="table-wrap"><table>
      <thead><tr>${both ? "<th>Season</th>" : ""}<th>Team</th><th>Car</th><th>Engine</th><th>Front suspension</th><th>Rear suspension</th><th class="num">Special liveries</th></tr></thead>
      <tbody></tbody></table></div>
      <p class="note">"Not confirmed" means we found no public source for it.</p></div>
    <div class="panel" style="margin-top:16px"><h2>What changed for 2026</h2><div class="table-wrap"><table>
      <thead><tr><th></th><th class="num">2025</th><th class="num">2026</th></tr></thead><tbody>${rules
        .map(([label, f, status = "published"]) => `<tr><td class="rule-name">${label} ${tag(status)}</td><td class="num">${f(old)}</td><td class="num">${f(next)}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Sources: ${sourceLinks([...new Set([...now, old, next].flatMap((r) => r.sources))])}</p></div>`;

  const $ = (q) => app.querySelector(q);
  const card = (car) => {
    const s = standardScheme(car); const missing = missingFacts(car); const photo = photoFor(car);
    const hits = matchingLiveries(car, filters.query, driversOf(car));
    return `<a class="team-card" href="#/cars/${car.season}/${car.id}" style="--b:${s.base};--s:${s.second};--a:${s.accent}">
        <div class="tc-livery${photo ? " has-photo" : ""}"><span></span><span></span><span></span>${photo ? photoImg(photo, 500, "tc-photo") : ""}</div>
        <div class="tc-body"><div class="pc-pos">${both ? `${car.season} · ` : ""}${esc(carName(car))}</div><div class="pc-name">${esc(car.chassis)}</div>
        <div class="pc-team">${esc(car.engine.name)}</div>
        <div class="pc-stats"><span><b>${car.specials.length}</b> special ${car.specials.length === 1 ? "livery" : "liveries"}</span></div>
        ${hits.length ? `<div class="car-hit">${hits.map((x) => `${esc(x.title)} (${esc(x.gp)})`).join(", ")}</div>` : ""}
        <div class="car-gaps">${missing.length ? `Not confirmed: ${esc(missing.join(", ").toLowerCase())}` : "All key facts published"}</div></div></a>`;
  };
  const row = (car) => `<tr>${both ? `<td>${car.season}</td>` : ""}<td>${esc(carName(car))}</td><td><a href="#/cars/${car.season}/${car.id}"><b>${esc(car.chassis)}</b></a></td><td>${esc(car.engine.name)}${car.works ? "" : ' <span class="muted">customer</span>'}</td>
        <td class="${car.front ? "" : "muted"}">${suspension(car.front)}</td><td class="${car.rear ? "" : "muted"}">${suspension(car.rear)}</td><td class="num">${car.specials.length}</td></tr>`;
  const draw = () => {
    const shown = filterCars(cars, filters, driversOf);
    const elsewhere = isFiltered(filters) ? filterCars(others, filters, driversOf).length : 0;
    const more = elsewhere ? `<a href="#/cars/all">${elsewhere}${shown.length ? " more" : ""} in ${others[0].season}</a>` : "";
    $("#car-count").innerHTML = `${shown.length} of ${cars.length} cars${more ? ` · ${more}` : ""}`;
    $("#car-clear").hidden = !isFiltered(filters);
    $("#car-cards").innerHTML = shown.map(card).join("") || `<div class="empty" style="grid-column:1/-1">No ${both ? "" : `${years[0]} `}cars match.${more ? ` There ${elsewhere === 1 ? "is" : "are"} ${more}.` : ""}</div>`;
    dropBrokenPhotos($("#car-cards"));
    $("#car-table").hidden = !shown.length;
    $("#car-table tbody").innerHTML = shown.map(row).join("");
  };
  const box = $("#car-filters");
  box.addEventListener("input", (e) => { const key = e.target.dataset.f; if (key) { filters[key] = e.target.value; draw(); } });
  $("#car-clear").addEventListener("click", () => {
    filters = { ...NO_FILTERS };
    box.querySelectorAll("[data-f]").forEach((x) => { x.value = ""; });
    draw();
    $("[data-f=query]").focus();
  });
  draw();
}

// ------------------------------------------------------------------ one car

function powerDiagram(rules) {
  const total = rules.iceKw + rules.ersKw; const share = Math.round((rules.iceKw / total) * 100);
  const box = (x, y, w, label, sub, color) => `<rect x="${x}" y="${y}" width="${w}" height="58" rx="10" fill="${color}" fill-opacity=".22" stroke="${color}" stroke-width="2"/><text x="${x + w / 2}" y="${y + 26}" class="pd-l">${label}</text><text x="${x + w / 2}" y="${y + 45}" class="pd-s">${sub}</text>`;
  const link = (d, both = false) => `<path d="${d}" class="pd-a" marker-end="url(#pd-m)" ${both ? 'marker-start="url(#pd-m)"' : ""}/>`;
  return `
    <svg class="power-diagram" viewBox="0 0 560 ${rules.mguh ? 250 : 220}" role="img" aria-label="How power reaches the rear wheels">
      <defs><marker id="pd-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#9aa8cc"/></marker></defs>
      ${box(6, 20, 96, "Fuel", rules.mguh ? "petrol blend" : "sustainable", "#2fa36b")}
      ${box(150, 20, 126, "1.6 V6", `about ${rules.iceKw} kW`, "#ff6a4d")}
      ${box(324, 20, 96, "Gearbox", "8 speeds", "#8fa3cc")}
      ${box(462, 20, 92, "Wheels", "rear only", "#e8e8e8")}
      ${box(150, 140, 126, "Battery", "lithium-ion", "#19c3b3")}
      ${box(324, 140, 96, "MGU-K", `${rules.ersKw} kW`, "#ffd23f")}
      ${box(6, 140, 96, "Turbo", rules.mguh ? "with MGU-H" : "exhaust-driven", "#a07bff")}
      ${link("M102 49H146")}${link("M276 49H320")}${link("M420 49H458")}
      ${link("M280 169H320", true)}${link("M372 136V82", true)}
      ${link("M172 82C164 112 86 106 56 136", true)}
      ${rules.mguh ? `${link("M106 180H146", true)}<text x="126" y="222" class="pd-s">recovers energy from exhaust heat</text>` : ""}
    </svg>
    <div class="power-bar" role="img" aria-label="About ${share}% combustion and ${100 - share}% electric power"><span style="width:${share}%">Combustion ${share}%</span><span style="width:${100 - share}%">${100 - share < 25 ? "" : "Electric "}${100 - share}%</span></div>`;
}

function renderCar(app, car, data, isCurrent) {
  const rules = RULES[car.season];
  const standing = data?.team_standings.find((t) => t.team_name === car.team);
  const drivers = driversIn(data, car);
  const peers = carsOf(car.season); const at = peers.indexOf(car);
  const prev = peers[(at - 1 + peers.length) % peers.length]; const next = peers[(at + 1) % peers.length];
  const s0 = standardScheme(car);
  const others = [...(car.earlier || []), ...car.specials]; // every livery card after the standard one
  const thumb = (x) => { const p = photoFor(car, x); return p ? photoImg(p, 500, "livery-thumb") : '<span class="livery-thumb none">No free photo yet</span>'; };
  const worn = (x) => x.when || (x.round ? `${x.gp} Grand Prix` : x.gp);
  const sameMaker = peers.filter((c) => c !== car && c.engine.maker === car.engine.maker);
  const ruleRows = [
    ["Engine type", `1.6-litre V6 turbo hybrid`], ["Longest wheelbase", `${rules.wheelbase.toLocaleString("en-GB")} mm`], ["Width", `${rules.width.toLocaleString("en-GB")} mm`],
    ["Minimum weight", `${rules.weight} kg with driver, no fuel`], ["Front tyre", `${rules.tyreFront[0]} mm tall, ${rules.tyreFront[1]} mm wide`], ["Rear tyre", `${rules.tyreRear[0]} mm tall, ${rules.tyreRear[1]} mm wide`], ["Moving wings", rules.aero],
  ];
  const table = (rows) => `<div class="table-wrap"><table class="spec">${rows.map(({ label, value, status }) => `<tr><th scope="row">${esc(label)}</th><td>${value ? `${esc(value)} ` : ""}${tag(status)}</td></tr>`).join("")}</table></div>`;
  app.innerHTML = `
    <section class="hero profile-hero" id="hero" style="--c1:${s0.base};--c2:${s0.second};--stripe:linear-gradient(90deg,${s0.base},${s0.second},${s0.accent})">
      <div class="hero-content team-head">
        <div>
          <div class="eyebrow">${car.season} · ${esc(carName(car))}</div>
          <h1>${esc(car.chassis)}</h1>
          <div class="muted">${esc(car.engine.name)}${drivers.length ? ` · ${drivers.map(esc).join(", ")}` : ""}</div>
          <div class="controls" style="margin:14px 0 0">${seasonToggle(car.season, car.id)}<a class="btn" href="#/cars/${car.season}">All ${car.season} cars</a></div>
        </div>
        <div class="car-stage" id="car" title="Drag to spin"></div>
      </div>
    </section>
    <p class="note" id="scheme-note"></p>
    ${standing ? `<div class="grid cols-4 stats-2" style="margin-top:12px">${[["Championship", `P${standing.standing_position}`], ["Points", num(standing.total_points)], ["Wins", standing.wins], ["Podiums", standing.podiums]].map(([l, v]) => `<div class="stat"><div class="label">${l}</div><div class="value">${v}</div></div>`).join("")}</div>` : ""}

    <div class="panel" style="margin-top:16px"><h2>Liveries</h2>
      <p class="muted" style="margin:0 0 12px">Pick one to see the real car and repaint the 3D car and the blueprint.</p>
      <figure class="livery-photo" id="livery-photo"></figure>
      <div class="livery-grid" id="liveries">
        <button class="livery-card active" data-k="-1" aria-pressed="true">${thumb(null)}${swatch(s0)}<b>Standard</b><span class="muted">${esc(car.when || "Most of the season")}</span><span>${esc(car.look)}</span>${tag("estimated", "Colours estimated")}</button>
        ${others.map((x, i) => `<button class="livery-card" data-k="${i}" aria-pressed="false" ${x.scheme || photoFor(car, x) ? "" : "disabled"}>${thumb(x)}${x.scheme ? swatch(schemeFor(car, x)) : '<span class="cg-swatch unknown" aria-hidden="true"></span>'}<b>${esc(x.title)}</b><span class="muted">${esc(worn(x))}</span><span>${esc(x.text)}</span>${x.scheme ? tag("estimated", "Colours estimated") : tag("unknown", "Colours not confirmed")}</button>`).join("")}
      </div>
      <div class="controls" style="margin:12px 0 0" id="livery-link" hidden></div>
      ${car.specials.length ? "" : '<p class="note">We found no special edition for this car.</p>'}
    </div>

    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Engine</h2>${powerDiagram(rules)}
        ${sameMaker.length ? `<p class="note">${esc(car.engine.maker)} also powers: ${sameMaker.map((c) => `<a href="#/cars/${c.season}/${c.id}">${esc(carName(c))}</a>`).join(", ")}</p>` : `<p class="note">No other ${car.season} team uses ${esc(car.engine.maker)} engines.</p>`}
        <ul class="fact-lines"><li>Combustion power and the split ${tag("estimated")}</li><li>Electric power limit ${tag("published")}</li><li>This car's real output ${tag("unknown", "Not public")}</li></ul>
        <p class="note">Power figures are typical for the rules, not measured for this car. Teams don't publish their real output.</p></div>
      <div class="panel"><h2>This car</h2>${table(facts(car))}<ul class="facts" style="margin-top:12px">${car.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>
    </div>

    <div class="panel" style="margin-top:16px"><h2>Blueprint</h2>
      <p class="muted" style="margin:0 0 12px">${tag("estimated", "Illustration")} Not a team drawing.</p>
      <div class="controls">
        <div class="toggle" id="bp-layer"><button data-k="out" class="active">Measurements</button><button data-k="in">Inside</button></div>
        <div class="toggle" id="bp-wing"><button data-k="shut" class="active">${car.season >= 2026 ? "Corner wings" : "DRS closed"}</button><button data-k="open">${car.season >= 2026 ? "Straight wings" : "DRS open"}</button></div>
        <button class="btn" id="bp-save">Download blueprint</button>
      </div>
      <div class="bp-scroll table-wrap"><div class="bp"><div id="bp-side"></div><div class="bp-row"><div id="bp-top"></div><div id="bp-front"></div></div></div></div>
      <p class="note">Measurements are rule limits or published figures. The outline is a generic car inside those limits, because teams keep their real drawings secret. The parts inside are placed roughly. Suspension type is this car's own.</p></div>

    <div class="panel" style="margin-top:16px"><h2>Rules for every ${car.season} car</h2>${table(ruleRows.map(([label, value]) => ({ label, value, status: "published" })))}</div>
    <div class="panel" style="margin-top:16px"><h2>What the labels mean</h2>${legend()}</div>
    <p class="note">Sources: ${sourceLinks([...new Set([...car.sources, ...others.map((x) => x.src), ...rules.sources])])}</p>
    <div class="controls" style="justify-content:space-between;margin-top:16px"><a class="btn" href="#/cars/${prev.season}/${prev.id}">← ${esc(carName(prev))}</a><a class="btn" href="#/cars/${next.season}/${next.id}">${esc(carName(next))} →</a></div>`;

  const $ = (q) => app.querySelector(q);
  let special = null; let inside = false; let open = false; let viewer = null;
  const options = () => ({ scheme: schemeFor(car, special), inside, open });
  const draw = () => {
    $("#bp-side").innerHTML = sideView(car, options());
    $("#bp-top").innerHTML = topView(car, options());
    $("#bp-front").innerHTML = frontView(car, options());
  };
  const paint = () => {
    const s = schemeFor(car, special);
    const hero = $("#hero");
    hero.style.setProperty("--c1", s.base); hero.style.setProperty("--c2", s.second);
    hero.style.setProperty("--stripe", `linear-gradient(90deg,${s.base},${s.second},${s.accent})`);
    $("#scheme-note").textContent = special && !special.scheme
      ? `The 3D car shows the standard colours: our sources don't describe the ${special.title} colours.`
      : `${special ? special.title : "Standard"} colours, simplified. Logos and artwork are left out, so this isn't the official livery.`;
    const photo = photoFor(car, special);
    $("#livery-photo").innerHTML = photo
      ? `<a href="${photo.page}" target="_blank" rel="noopener">${photoImg(photo, 1280, "")}</a><figcaption>${esc(photo.caption)}<span class="credit">${photoCreditLine(photo)}</span></figcaption>`
      : `<figcaption>We found no freely licensed photo of this livery. <a href="${SOURCES[special ? special.src : car.sources[0]][1]}" target="_blank" rel="noopener">See our source →</a></figcaption>`;
    dropBrokenPhotos($("#livery-photo"));
    const link = $("#livery-link");
    link.hidden = !special?.round;
    link.innerHTML = special?.round ? `<a class="btn" href="#/race/${car.season}/${special.round}">See the ${esc(special.gp)} race →</a>` : "";
    viewer?.setScheme(s);
    draw();
  };
  const choose = (box, fn) => box.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    box.querySelectorAll("button").forEach((x) => { x.classList.toggle("active", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    fn(b.dataset.k);
  });
  choose($("#liveries"), (k) => { special = others[Number(k)] || null; paint(); });
  choose($("#bp-layer"), (k) => { inside = k === "in"; draw(); });
  choose($("#bp-wing"), (k) => { open = k === "open"; draw(); });
  $("#bp-save").addEventListener("click", () => {
    const name = `${carName(car)} ${car.chassis}`;
    const url = URL.createObjectURL(new Blob([sheet(car, options(), `${name} · ${car.season}`)], { type: "image/svg+xml" }));
    const a = document.createElement("a"); a.href = url; a.download = `${name.replace(/\s+/g, "-").toLowerCase()}-blueprint.svg`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
  dropBrokenPhotos($("#liveries"));
  paint();
  // The 3D engine is big, so it only loads once this page is already showing.
  import("../carviewer.js").then(({ mountCar }) => {
    if (!isCurrent() || !$("#car")) return;
    viewer = mountCar($("#car"), schemeFor(car, special)) || null;
  }).catch(() => {});
  cleanup.push(() => { viewer = null; });
}
