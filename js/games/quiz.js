// Track and stats quiz: ten multiple-choice questions built from the data.
import { load, esc } from "../data.js";
import { trackSvg } from "../tracks.js";
import { submit, shuffle, pick } from "./scores.js";

const QUESTIONS = 10;

async function trackPool(index) {
  const seasons = await Promise.all(index.seasons.map((s) => load(`${s.season}/season.json`).catch(() => null)));
  const byLocation = new Map();
  for (const season of seasons.filter(Boolean)) {
    for (const race of season.calendar) {
      if (race.track?.x?.length && !byLocation.has(race.location)) byLocation.set(race.location, race);
    }
  }
  return [...byLocation.values()];
}

async function historySeason(seasons) {
  const s = pick(seasons.filter((x) => x.season < new Date().getFullYear() + 1));
  return { meta: s, data: await load(`history/${s.season}.json`) };
}

function options(correct, pool, count = 4) {
  const others = shuffle([...new Set(pool.filter((p) => p && p !== correct))]).slice(0, count - 1);
  return shuffle([correct, ...others]);
}

async function makeQuestion(kind, tracks, seasons) {
  if (kind === "track") {
    const race = pick(tracks);
    return {
      prompt: "Which circuit is this?",
      visual: trackSvg(race.track, { width: 260, height: 170, stroke: "#fff", strokeWidth: 4 }),
      answer: race.location,
      options: options(race.location, tracks.map((t) => t.location)),
      detail: `${race.location}, home of the ${race.name}.`,
    };
  }
  const { meta, data } = await historySeason(seasons);
  const races = data.races.filter((r) => r.podium?.length);
  const allDrivers = data.drivers.map((d) => d.name);
  if (kind === "champion") {
    return {
      prompt: `Who won the ${meta.season} Drivers' Championship?`,
      answer: meta.champion,
      options: options(meta.champion, data.drivers.slice(0, 8).map((d) => d.name)),
      detail: `${meta.champion} won the ${meta.season} title${meta.team_champion ? `; ${meta.team_champion} won the constructors' title` : ""}.`,
    };
  }
  const race = pick(races);
  if (kind === "pole" && race.pole) {
    return {
      prompt: `Who took pole position at the ${meta.season} ${race.name}?`,
      answer: race.pole,
      options: options(race.pole, [...race.podium.map((p) => p.name), ...allDrivers.slice(0, 10)]),
      detail: `${race.pole} started from pole; ${race.podium[0].name} won the race.`,
    };
  }
  const winner = race.podium[0].name;
  return {
    prompt: `Who won the ${meta.season} ${race.name}?`,
    answer: winner,
    options: options(winner, [...race.podium.map((p) => p.name), ...allDrivers.slice(0, 10)]),
    detail: `${winner} won for ${race.podium[0].team}, ahead of ${race.podium.slice(1).map((p) => p.name).join(" and ")}.`,
  };
}

export async function renderQuiz({ target, index, isCurrent }) {
  target.innerHTML = '<div class="loading">Building questions…</div>';
  const [tracks, history] = await Promise.all([trackPool(index), load("history/index.json")]);
  if (!isCurrent()) return;
  const seasons = history.seasons.filter((s) => s.champion);
  const kinds = ["track", "track", "track", "winner", "winner", "pole", "pole", "champion", "winner", "track"];
  let questions = [];
  let qi = 0;
  let score = 0;

  const begin = async () => {
    target.innerHTML = '<div class="loading">Building questions…</div>';
    questions = await Promise.all(shuffle(kinds).slice(0, QUESTIONS).map((k) => makeQuestion(k, tracks, seasons)));
    if (!isCurrent()) return;
    qi = 0; score = 0;
    show();
  };

  const show = () => {
    const q = questions[qi];
    target.innerHTML = `
      <div class="panel quiz">
        <div class="quiz-top"><span>Question ${qi + 1} of ${questions.length}</span><span>Score ${score}</span></div>
        <div class="progress"><span style="width:${(qi / questions.length) * 100}%"></span></div>
        ${q.visual ? `<div class="quiz-visual">${q.visual}</div>` : ""}
        <h2>${esc(q.prompt)}</h2>
        <div class="quiz-options">${q.options.map((o) => `<button class="quiz-option" data-o="${esc(o)}">${esc(o)}</button>`).join("")}</div>
        <div class="quiz-detail" id="detail"></div>
      </div>`;
    target.querySelectorAll(".quiz-option").forEach((b) => b.addEventListener("click", () => {
      if (target.querySelector(".quiz-option.right")) return;
      const right = b.dataset.o === q.answer;
      if (right) score += 1;
      target.querySelectorAll(".quiz-option").forEach((x) => {
        if (x.dataset.o === q.answer) x.classList.add("right");
        else if (x === b) x.classList.add("wrong");
        x.disabled = true;
      });
      const detail = target.querySelector("#detail");
      detail.innerHTML = `<b>${right ? "Correct!" : "Not quite."}</b> ${esc(q.detail)} <button class="btn primary" id="next">${qi + 1 < questions.length ? "Next question" : "See score"}</button>`;
      detail.querySelector("#next").addEventListener("click", () => { qi += 1; if (qi < questions.length) show(); else finish(); });
    }));
  };

  const finish = () => {
    const isBest = submit("quiz", score, `${score}/${questions.length}`);
    const verdict = score >= 9 ? "Race engineer material." : score >= 7 ? "Proper fan." : score >= 4 ? "Solid midfield." : "Back to the simulator!";
    target.innerHTML = `
      <div class="panel quiz result">
        <div class="big-score">${score}<span>/${questions.length}</span></div>
        <p>${verdict}${isBest ? " New best score!" : ""}</p>
        <button class="btn primary" id="again">Play again</button>
      </div>`;
    target.querySelector("#again").addEventListener("click", begin);
  };

  begin();
}
