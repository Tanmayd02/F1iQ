// Guess the podium: a random Grand Prix from the history data; pick P1, P2 and P3.
import { load, esc } from "../data.js";
import { submit, shuffle, pick } from "./scores.js";

const ROUNDS = 5;
const ERAS = [
  ["all", "All years", 1950, 2100],
  ["classic", "1950–1979", 1950, 1979],
  ["eighties", "1980–1999", 1980, 1999],
  ["noughties", "2000–2013", 2000, 2013],
  ["hybrid", "2014 onwards", 2014, 2100],
];

export async function renderPodium({ target, isCurrent }) {
  target.innerHTML = '<div class="loading">Loading races…</div>';
  const history = await load("history/index.json");
  if (!isCurrent()) return;
  let era = "all";
  let rounds = [];
  let ri = 0;
  let total = 0;

  const makeRound = async () => {
    const [, , from, to] = ERAS.find((e) => e[0] === era);
    const seasons = history.seasons.filter((s) => s.season >= from && s.season <= to);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const s = pick(seasons);
      const data = await load(`history/${s.season}.json`);
      const race = pick(data.races.filter((r) => r.podium?.length === 3));
      if (!race) continue;
      const podiumIds = race.podium.map((p) => p.id);
      // Decoys: the season's best drivers who were not on this podium.
      const decoys = data.drivers.filter((d) => !podiumIds.includes(d.id)).slice(0, 5);
      return { season: s.season, race, choices: shuffle([...race.podium, ...decoys]) };
    }
    return null;
  };

  const begin = async () => {
    target.innerHTML = '<div class="loading">Picking races…</div>';
    rounds = (await Promise.all(Array.from({ length: ROUNDS }, makeRound))).filter(Boolean);
    if (!isCurrent()) return;
    ri = 0; total = 0;
    show();
  };

  const show = () => {
    const r = rounds[ri];
    let picks = [];
    target.innerHTML = `
      <div class="panel podium-game">
        <div class="toggle" id="era">${ERAS.map(([k, l]) => `<button data-era="${k}" class="${k === era ? "active" : ""}">${l}</button>`).join("")}</div>
        <div class="quiz-top"><span>Race ${ri + 1} of ${rounds.length}</span><span>Score ${total}</span></div>
        <div class="progress"><span style="width:${(ri / rounds.length) * 100}%"></span></div>
        <h2>${r.season} ${esc(r.race.name)}</h2>
        <p class="muted">${esc(r.race.circuit || "")}${r.race.pole ? ` · Pole: ${esc(r.race.pole)}` : ""}</p>
        <div class="podium-slots" id="slots"></div>
        <div class="podium-choices">${r.choices.map((c) => `<button class="quiz-option" data-id="${esc(c.id)}"><b>${esc(c.name)}</b><small>${esc(c.team || "")}</small></button>`).join("")}</div>
        <div class="quiz-detail" id="detail"><button class="btn" id="undo">Undo</button> <button class="btn primary" id="lock" disabled>Lock in</button></div>
      </div>`;
    const slots = target.querySelector("#slots");
    const lock = target.querySelector("#lock");
    const draw = () => {
      slots.innerHTML = [1, 2, 3].map((p, i) => {
        const c = r.choices.find((x) => x.id === picks[i]);
        return `<div class="slot p${p}"><span>P${p}</span><b>${c ? esc(c.name) : "Tap a driver"}</b></div>`;
      }).join("");
      target.querySelectorAll(".podium-choices .quiz-option").forEach((b) => b.classList.toggle("picked", picks.includes(b.dataset.id)));
      lock.disabled = picks.length < 3;
    };
    target.querySelectorAll(".podium-choices .quiz-option").forEach((b) => b.addEventListener("click", () => {
      if (picks.length < 3 && !picks.includes(b.dataset.id)) { picks.push(b.dataset.id); draw(); }
    }));
    target.querySelector("#undo").addEventListener("click", () => { picks.pop(); draw(); });
    target.querySelectorAll("#era button").forEach((b) => b.addEventListener("click", () => { era = b.dataset.era; begin(); }));
    lock.addEventListener("click", () => {
      const truth = r.race.podium.map((p) => p.id);
      let points = 0;
      picks.forEach((id, i) => { if (truth[i] === id) points += 3; else if (truth.includes(id)) points += 1; });
      total += points;
      slots.innerHTML = r.race.podium.map((p, i) => {
        const mine = picks[i] === p.id ? "right" : truth.includes(picks[i]) ? "close" : "wrong";
        const guess = r.choices.find((x) => x.id === picks[i]);
        return `<div class="slot p${i + 1} ${mine}"><span>P${i + 1}</span><b>${esc(p.name)}</b><small>${esc(p.team)}${mine === "right" ? " ✓" : ` · you said ${esc(guess?.name || "")}`}</small></div>`;
      }).join("");
      target.querySelector(".podium-choices").remove();
      target.querySelector("#detail").innerHTML = `<b>+${points} points.</b> 3 for the right spot, 1 for the right driver in the wrong spot. <button class="btn primary" id="next">${ri + 1 < rounds.length ? "Next race" : "See score"}</button>`;
      target.querySelector("#next").addEventListener("click", () => { ri += 1; if (ri < rounds.length) show(); else finish(); });
    });
    draw();
  };

  const finish = () => {
    const max = rounds.length * 9;
    const isBest = submit("podium", total, `${total}/${max}`);
    target.innerHTML = `
      <div class="panel quiz result">
        <div class="big-score">${total}<span>/${max}</span></div>
        <p>${total >= max * 0.7 ? "You know your history." : total >= max * 0.4 ? "Not bad at all." : "Those were tricky ones."}${isBest ? " New best score!" : ""}</p>
        <button class="btn primary" id="again">Play again</button>
      </div>`;
    target.querySelector("#again").addEventListener("click", begin);
  };

  begin();
}
