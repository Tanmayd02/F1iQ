// Car garage: engine, special liveries and a blueprint for every car of a season.
import { load, esc, num } from "../data.js";
import { livery } from "../liveries.js";
import { cleanup } from "../lifecycle.js";
import { RULES, SOURCES, carSeasons, carsOf, findCar, carName } from "../cars/cardata.js";
import { sideView, topView, frontView, sheet } from "../cars/blueprint.js";

const SUSPENSION = { push: "Push-rod", pull: "Pull-rod" };
const suspension = (kind) => SUSPENSION[kind] || "Not confirmed";
const standardScheme = (car) => car.scheme || livery(car.team);
/** The team's paint layout in another livery's colours. */
const schemeFor = (car, special) => (special?.scheme ? { ...standardScheme(car), extra: undefined, rules: livery(car.team).rules, ...special.scheme } : standardScheme(car));
const swatch = (s) => `<span class="cg-swatch" aria-hidden="true"><i style="background:${s.base}"></i><i style="background:${s.second}"></i><i style="background:${s.accent}"></i></span>`;
const sourceLinks = (ids) => ids.map((id) => `<a href="${SOURCES[id][1]}" target="_blank" rel="noopener">${esc(SOURCES[id][0])}</a>`).join(" · ");
const seasonToggle = (season, id = "") => `<div class="toggle">${carSeasons.map((s) => `<a href="#/cars/${s}${id && findCar(s, id) ? `/${id}` : ""}" class="${s === season ? "active" : ""}">${s}</a>`).join("")}</div>`;

export async function renderCars(app, { season, id, isCurrent }) {
  const year = carSeasons.includes(season) ? season : carSeasons[0];
  const data = await load(`${year}/season.json`).catch(() => null);
  if (!isCurrent()) return;
  const car = id ? findCar(year, id) : null;
  if (id && !car) throw new Error("404");
  if (car) renderCar(app, car, data, isCurrent); else renderIndex(app, year, data);
}

// ------------------------------------------------------------------ all cars

function renderIndex(app, season, data) {
  const position = (car) => data?.team_standings.find((t) => t.team_name === car.team)?.standing_position || 99;
  const cars = [...carsOf(season)].sort((a, b) => position(a) - position(b));
  const specials = cars.reduce((n, c) => n + c.specials.length, 0);
  const now = RULES[season]; const old = RULES[2025]; const next = RULES[2026];
  app.innerHTML = `
    <div class="hero" style="--c1:#3d7bff;--c2:#2a1660;--stripe:var(--rainbow)">
      <div class="hero-content hero-row"><div><div class="eyebrow">Formula 1 · cars</div><h1>${season} cars</h1>
      <p class="sub" style="margin:0">Engines, special liveries and a blueprint for all ${cars.length} cars. ${specials} special editions listed.</p></div>
      <div class="controls">${seasonToggle(season)}</div></div>
    </div>
    <div class="team-grid" style="margin-top:16px">${cars.map((car) => {
      const s = standardScheme(car);
      return `<a class="team-card" href="#/cars/${season}/${car.id}" style="--b:${s.base};--s:${s.second};--a:${s.accent}">
        <div class="tc-livery"><span></span><span></span><span></span></div>
        <div class="tc-body"><div class="pc-pos">${esc(carName(car))}</div><div class="pc-name">${esc(car.chassis)}</div>
        <div class="pc-team">${esc(car.engine.name)}</div>
        <div class="pc-stats"><span><b>${car.specials.length}</b> special ${car.specials.length === 1 ? "livery" : "liveries"}</span></div></div></a>`;
    }).join("")}</div>
    <div class="panel" style="margin-top:20px"><h2>Compare the cars</h2><div class="table-wrap"><table>
      <thead><tr><th>Team</th><th>Car</th><th>Engine</th><th>Front suspension</th><th>Rear suspension</th><th class="num">Special liveries</th></tr></thead>
      <tbody>${cars.map((car) => `<tr><td>${esc(carName(car))}</td><td><a href="#/cars/${season}/${car.id}"><b>${esc(car.chassis)}</b></a></td><td>${esc(car.engine.name)}${car.works ? "" : ' <span class="muted">customer</span>'}</td>
        <td class="${car.front ? "" : "muted"}">${suspension(car.front)}</td><td class="${car.rear ? "" : "muted"}">${suspension(car.rear)}</td><td class="num">${car.specials.length}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">"Not confirmed" means we found no public source for it.</p></div>
    <div class="panel" style="margin-top:16px"><h2>What changed for 2026</h2><div class="table-wrap"><table>
      <thead><tr><th></th><th class="num">2025</th><th class="num">2026</th></tr></thead><tbody>${[
        ["Longest wheelbase", (r) => `${r.wheelbase.toLocaleString("en-GB")} mm`], ["Width", (r) => `${r.width.toLocaleString("en-GB")} mm`], ["Minimum weight with driver", (r) => `${r.weight} kg`],
        ["Front tyre width", (r) => `${r.tyreFront[1]} mm`], ["Rear tyre width", (r) => `${r.tyreRear[1]} mm`],
        ["Combustion power, about", (r) => `${r.iceKw} kW`], ["Electric power", (r) => `${r.ersKw} kW`], ["Moving wings", (r) => (r === next ? "Front and rear" : "Rear only (DRS)")],
      ].map(([label, f]) => `<tr><td>${label}</td><td class="num">${f(old)}</td><td class="num">${f(next)}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Sources: ${sourceLinks([...new Set([...now.sources, ...old.sources, ...next.sources])])}</p></div>`;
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
  const drivers = Object.values(data?.drivers || {}).filter((d) => d.team === car.team).map((d) => d.name);
  const peers = carsOf(car.season); const at = peers.indexOf(car);
  const prev = peers[(at - 1 + peers.length) % peers.length]; const next = peers[(at + 1) % peers.length];
  const s0 = standardScheme(car);
  const others = [...(car.earlier || []), ...car.specials]; // every livery card after the standard one
  const worn = (x) => x.when || (x.round ? `${x.gp} Grand Prix` : x.gp);
  const sameMaker = peers.filter((c) => c !== car && c.engine.maker === car.engine.maker);
  const specs = [
    ["Engine", car.engine.name], ["Built by", `${car.engine.maker}${car.works ? "" : " (customer supply)"}`],
    ["Front suspension", suspension(car.front)], ["Rear suspension", suspension(car.rear)], ...(car.specs || []),
  ];
  const ruleRows = [
    ["Engine type", `1.6-litre V6 turbo hybrid`], ["Longest wheelbase", `${rules.wheelbase.toLocaleString("en-GB")} mm`], ["Width", `${rules.width.toLocaleString("en-GB")} mm`],
    ["Minimum weight", `${rules.weight} kg with driver, no fuel`], ["Front tyre", `${rules.tyreFront[0]} mm tall, ${rules.tyreFront[1]} mm wide`], ["Rear tyre", `${rules.tyreRear[0]} mm tall, ${rules.tyreRear[1]} mm wide`], ["Moving wings", rules.aero],
  ];
  const table = (rows) => `<div class="table-wrap"><table class="spec">${rows.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td class="${v === "Not confirmed" ? "muted" : ""}">${esc(v)}</td></tr>`).join("")}</table></div>`;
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
      <p class="muted" style="margin:0 0 12px">Pick one to repaint the 3D car and the blueprint.</p>
      <div class="livery-grid" id="liveries">
        <button class="livery-card active" data-k="-1" aria-pressed="true">${swatch(s0)}<b>Standard</b><span class="muted">${esc(car.when || "Most of the season")}</span><span>${esc(car.look)}</span></button>
        ${others.map((x, i) => `<button class="livery-card" data-k="${i}" aria-pressed="false" ${x.scheme ? "" : "disabled"}>${x.scheme ? swatch(schemeFor(car, x)) : '<span class="cg-swatch unknown" aria-hidden="true"></span>'}<b>${esc(x.title)}</b><span class="muted">${esc(worn(x))}</span><span>${esc(x.text)}</span></button>`).join("")}
      </div>
      <div class="controls" style="margin:12px 0 0" id="livery-link" hidden></div>
      ${car.specials.length ? "" : '<p class="note">We found no special edition for this car.</p>'}
    </div>

    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Engine</h2>${powerDiagram(rules)}
        ${sameMaker.length ? `<p class="note">${esc(car.engine.maker)} also powers: ${sameMaker.map((c) => `<a href="#/cars/${c.season}/${c.id}">${esc(carName(c))}</a>`).join(", ")}</p>` : `<p class="note">No other ${car.season} team uses ${esc(car.engine.maker)} engines.</p>`}
        <p class="note">Power figures are typical for the rules, not measured for this car. Teams don't publish their real output.</p></div>
      <div class="panel"><h2>This car</h2>${table(specs)}<ul class="facts" style="margin-top:12px">${car.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>
    </div>

    <div class="panel" style="margin-top:16px"><h2>Blueprint</h2>
      <div class="controls">
        <div class="toggle" id="bp-layer"><button data-k="out" class="active">Measurements</button><button data-k="in">Inside</button></div>
        <div class="toggle" id="bp-wing"><button data-k="shut" class="active">${car.season >= 2026 ? "Corner wings" : "DRS closed"}</button><button data-k="open">${car.season >= 2026 ? "Straight wings" : "DRS open"}</button></div>
        <button class="btn" id="bp-save">Download blueprint</button>
      </div>
      <div class="bp-scroll table-wrap"><div class="bp"><div id="bp-side"></div><div class="bp-row"><div id="bp-top"></div><div id="bp-front"></div></div></div></div>
      <p class="note">Measurements are rule limits or published figures. The outline is a generic car inside those limits, because teams keep their real drawings secret. The parts inside are placed roughly. Suspension type is this car's own.</p></div>

    <div class="panel" style="margin-top:16px"><h2>Rules for every ${car.season} car</h2>${table(ruleRows)}</div>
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
    $("#scheme-note").textContent = `${special ? special.title : "Standard"} colours, simplified. Logos and artwork are left out, so this isn't the official livery.`;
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
  paint();
  // The 3D engine is big, so it only loads once this page is already showing.
  import("../carviewer.js").then(({ mountCar }) => {
    if (!isCurrent() || !$("#car")) return;
    viewer = mountCar($("#car"), schemeFor(car, special)) || null;
  }).catch(() => {});
  cleanup.push(() => { viewer = null; });
}
