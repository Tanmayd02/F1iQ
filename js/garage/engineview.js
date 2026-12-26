// The power unit as a diagram: pick a part to see what it does, and a moment of the lap to see where the energy goes.
import { RULES } from "../cars/cardata.js";
import { esc, onVoice, voice, voiceToggle } from "./ui.js";

/** Text for each box. n: the season's numbers. */
const BOXES = (r, next) => ({
  fuel: ["Fuel", next ? "sustainable" : "10% ethanol", "Fully sustainable fuel became compulsory in 2026. It is made from things like waste or captured carbon, not fresh oil.", next ? "Energy flow is capped at 3,000 MJ an hour, so the rule limits energy instead of weight of fuel." : "Fuel flow is capped at 100 kg an hour. The petrol holds at least 10% sustainable ethanol."],
  ice: ["V6 engine", "1.6 litres", "Six small explosions in turn push the pistons and spin the rear wheels. It's smaller than many road car engines.", `A 90° V6 of 1,600 cc with an 80 mm bore, four valves per cylinder and direct injection at up to ${next ? 350 : 500} bar. Around ${r.iceKw} kW, as estimated from the rules.`],
  turbo: ["Turbo", `up to ${next ? "150,000" : "125,000"} rpm`, "Hot exhaust gas spins a fan, which spins another fan, which pushes extra air into the engine. More air means more power.", next ? "One turbocharger with no motor on its shaft. Without the MGU-H, drivers and teams have to manage turbo lag again." : "One turbocharger with the MGU-H on its shaft, which kept it spinning and removed turbo lag."],
  mguh: ["MGU-H", "from exhaust heat", "A motor on the turbo that made electricity from hot exhaust gas. It was clever, but expensive and hard to use in road cars.", "Harvested without a set limit and could feed the MGU-K directly. Removed for 2026 to cut cost and attract new makers."],
  mguk: ["MGU-K", `${r.ersKw} kW`, "When the driver brakes, this motor drags on the rear wheels and turns their speed into electricity. Out of the corner it works in reverse and pushes the car.", next ? "350 kW, geared to the crankshaft, spinning at up to 60,000 rpm. It does most of the rear braking, so the brake-by-wire system blends the two." : "120 kW, geared to the crankshaft, spinning at up to 50,000 rpm. The battery could give it 4 MJ a lap."],
  battery: ["Battery", "4 MJ swing", "It fills when the car brakes and empties when it accelerates, several times on every lap.", next ? "Lithium-ion, and teams quote at least 35 kg. The charge may swing by 4 MJ at any time, with 8.5 MJ harvested a lap as the normal limit." : "Lithium-ion, 20 kg minimum. The charge may swing by 4 MJ."],
  control: ["Control electronics", "the brain", "A computer decides, thousands of times a second, when to save energy and when to spend it.", "Inverters turn the battery's direct current into the alternating current that the motor needs. The standard control unit is the same for every team."],
  gearbox: ["Gearbox", "8 gears", "Turns the engine's fast spin into the right speed for the wheels.", "Eight forward gears and reverse, seamless shift. It carries both the engine's and the motor's torque."],
  wheels: ["Rear wheels", "all the drive", "Only the rear wheels are driven, so rear grip decides how early a driver can use the power.", "Drive goes through a limited-slip differential that drivers adjust corner by corner."],
});
const MODES = {
  brake: ["Braking", ["wheels>gearbox", "gearbox>mguk", "mguk>control", "control>battery"], "The car's speed is turned into electricity. The motor drags on the rear wheels, and the battery fills."],
  exit: ["Out of the corner", ["fuel>ice", "ice>gearbox", "gearbox>wheels", "battery>control", "control>mguk", "mguk>gearbox", "ice>turbo"], "Engine and motor push together. This is the most power the car ever has."],
  straight: ["End of the straight", ["fuel>ice", "ice>gearbox", "gearbox>wheels", "ice>turbo"], "The motor fades out to save charge, and the engine carries on alone. In 2026 the moving wings help by cutting drag."],
};

export function mountEngine(box, car) {
  const r = RULES[car.season]; const next = !r.mguh; const info = BOXES(r, next); let picked = "mguk"; let mode = "exit";
  // Phones get two columns, so the labels stay big enough to read.
  const narrow = (box.clientWidth || window.innerWidth) < 560;
  const at = narrow ? { fuel: [2, 2], ice: [2, 96], turbo: [188, 96], gearbox: [2, 190], wheels: [188, 190], mguk: [2, 284], control: [188, 284], battery: [188, 378], ...(next ? {} : { mguh: [188, 2] }) }
    : { fuel: [10, 30], ice: [190, 30], gearbox: [400, 30], wheels: [590, 30], turbo: [190, 165], mguk: [400, 165], control: [400, 300], battery: [190, 300], ...(next ? {} : { mguh: [10, 165] }) };
  const colour = { fuel: "#2fd17a", ice: "#ff6a4d", gearbox: "#94a3b8", wheels: "#e8e8e8", turbo: "#c084fc", mguh: "#f472b6", mguk: "#ffd23f", control: "#7dd3fc", battery: "#19c3b3" };
  const W = narrow ? 154 : 150; const H = 74; const mid = (k) => [at[k][0] + W / 2, at[k][1] + H / 2];
  const links = [["fuel", "ice"], ["ice", "gearbox"], ["gearbox", "wheels"], ["ice", "turbo"], ["gearbox", "mguk"], ["mguk", "control"], ["control", "battery"], ...(next ? [] : [["turbo", "mguh"], ["mguh", "battery"]])];
  const flows = () => { const f = [...MODES[mode][1]]; if (!next && mode !== "brake") f.push("turbo>mguh", "mguh>battery"); return f; };
  const path = (a, b) => { const [x1, y1] = mid(a); const [x2, y2] = mid(b); if (y1 === y2) { const d = Math.sign(x2 - x1); return `M${x1 + d * W / 2} ${y1}H${x2 - d * W / 2}`; } if (x1 === x2 && Math.abs(y2 - y1) > 200) { const x = x1 + W / 2; return `M${x} ${y1}H${x + 14}V${y2}H${x}`; } if (x1 === x2) { const d = Math.sign(y2 - y1); return `M${x1} ${y1 + d * H / 2}V${y2 - d * H / 2}`; } return `M${x1} ${y1 + H / 2}V${y2}H${x2 - W / 2}`; };
  box.innerHTML = `<div class="eng-top">${voiceToggle()}<div class="toggle" role="group" aria-label="Moment of the lap">${Object.entries(MODES).map(([k, [l]]) => `<button data-mode="${k}">${l}</button>`).join("")}</div></div><p class="eng-say" aria-live="polite"></p>
    <div class="eng-grid"><div class="eng-draw"></div><div class="eng-info" aria-live="polite"></div></div>`;
  const draw = () => {
    const live = flows(); const on = (a, b) => (live.includes(`${a}>${b}`) ? 1 : live.includes(`${b}>${a}`) ? -1 : 0);
    box.querySelector(".eng-say").textContent = MODES[mode][2];
    box.querySelectorAll("[data-mode]").forEach((b) => { b.classList.toggle("active", b.dataset.mode === mode); b.setAttribute("aria-pressed", String(b.dataset.mode === mode)); });
    box.querySelector(".eng-draw").innerHTML = `<svg viewBox="${narrow ? (next ? "0 0 344 456" : "0 0 360 456") : "0 0 750 390"}" role="group" aria-label="How the power unit is connected">${links.map(([a, b]) => { const d = on(a, b); return `<path class="wire" d="${path(a, b)}"/>${d ? `<path class="flow${d < 0 ? " back" : ""}" style="stroke:${colour[d > 0 ? a : b]}" d="${path(a, b)}"/>` : ""}`; }).join("")}
      ${Object.entries(at).map(([k, [x, y]]) => `<g class="eng-box${k === picked ? " on" : ""}" data-box="${k}" tabindex="0" role="button" aria-pressed="${k === picked}" aria-label="${esc(info[k][0])}" style="--c:${colour[k]}"><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="12"/><text x="${x + W / 2}" y="${y + 33}">${info[k][0]}</text><text class="s" x="${x + W / 2}" y="${y + 55}">${info[k][1]}</text></g>`).join("")}</svg>`;
    const [name, , fan, engineer] = info[picked];
    box.querySelector(".eng-info").innerHTML = `<h3 style="--c:${colour[picked]}">${name}</h3><p>${esc(voice() === "fan" ? fan : engineer)}</p>`;
  };
  const pick = (e) => { const b = e.target.closest("[data-box]"); if (b) { picked = b.dataset.box; draw(); return true; } return false; };
  box.addEventListener("click", (e) => { const m = e.target.closest("[data-mode]"); if (m) { mode = m.dataset.mode; draw(); } else pick(e); });
  box.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && pick(e)) { e.preventDefault(); box.querySelector(`[data-box="${picked}"]`).focus(); } });
  onVoice(box, draw); draw();
  return () => draw();
}
export const powerSplit = (season) => { const r = RULES[season]; const ice = Math.round((r.iceKw / (r.iceKw + r.ersKw)) * 100); return `<div class="power-bar" role="img" aria-label="About ${ice}% combustion and ${100 - ice}% electric"><span style="width:${ice}%">Fuel ${ice}%</span><span style="width:${100 - ice}%">Electric ${100 - ice}%</span></div>`; };
