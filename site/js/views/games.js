// Games: a hub page and one route per game.
import { esc } from "../data.js";
import { renderReaction } from "../games/reaction.js";
import { renderGhost } from "../games/ghost.js";
import { renderDrive } from "../games/drive.js";
import { renderPitWall } from "../games/pitwall.js";
import { renderPodium } from "../games/podium.js";
import { renderQuiz } from "../games/quiz.js";
import { best } from "../games/scores.js";

const GAMES = [
  {
    key: "drive", title: "Race the field", icon: "🏎️",
    blurb: "Drive any real track yourself and race up to 19 rivals, who drive their real qualifying laps. Start lights, tyre smoke, overtakes, and you can load your own car model.",
    score: () => (best("drive-any") ? `Best finish: ${best("drive-any").label}` : ""),
  },
  {
    key: "ghost", title: "Ghost racer", icon: "🏁",
    blurb: "Drive a real qualifying lap in 3D against the pole sitter's ghost. You work the throttle and brakes; brake too late and you run wide.",
    score: () => (best("ghost-any") ? `Best gap: ${best("ghost-any").label}` : ""),
  },
  {
    key: "pitwall", title: "Pit wall challenge", icon: "🛠️",
    blurb: "Run a real race from the pit wall. Call the stops and pick the tyres lap by lap, then see if you beat the team's real strategy.",
    score: () => (best("pitwall-any") ? `Best: ${best("pitwall-any").label}` : ""),
  },
  {
    key: "reaction", title: "Reaction start", icon: "🚦",
    blurb: "Five red lights, then lights out. Tap as fast as you can and compare yourself with an F1 start.",
    score: () => (best("reaction") ? `Best: ${best("reaction").label}` : ""),
  },
  {
    key: "podium", title: "Guess the podium", icon: "🏆",
    blurb: "A random Grand Prix from 1950 to today. Pick the top three in order. Five races a round.",
    score: () => (best("podium") ? `Best: ${best("podium").label}` : ""),
  },
  {
    key: "quiz", title: "Track and stats quiz", icon: "❓",
    blurb: "Name the track from its outline, the pole sitter, the winner and the champion. Ten questions.",
    score: () => (best("quiz") ? `Best: ${best("quiz").label}` : ""),
  },
];

export async function renderGames(app, { args, index, isCurrent }) {
  const [key, ...rest] = args;
  const game = GAMES.find((g) => g.key === key);
  if (!game) return renderHub(app);
  app.innerHTML = `
    <div class="game-head"><a class="btn" href="#/games">← All games</a><h1>${game.icon} ${esc(game.title)}</h1></div>
    <div id="game"></div>`;
  const target = app.querySelector("#game");
  const ctx = { target, args: rest, index, isCurrent };
  if (key === "reaction") return renderReaction(ctx);
  if (key === "ghost") return renderGhost(ctx);
  if (key === "drive") return renderDrive(ctx);
  if (key === "pitwall") return renderPitWall(ctx);
  if (key === "podium") return renderPodium(ctx);
  if (key === "quiz") return renderQuiz(ctx);
}

function renderHub(app) {
  app.innerHTML = `
    <section class="hero games-hero">
      <div class="hero-text">
        <div class="eyebrow">Play</div>
        <h1>Games</h1>
        <p>Built on the real data: real qualifying laps, real race tyre models and every Grand Prix since 1950. Your best scores are kept on this device.</p>
      </div>
    </section>
    <div class="games-grid">
      ${GAMES.map((g) => `
        <a class="game-card" href="#/games/${g.key}">
          <div class="game-icon">${g.icon}</div>
          <h3>${esc(g.title)}</h3>
          <p>${esc(g.blurb)}</p>
          <div class="game-best">${esc(g.score())}</div>
          <span class="btn primary">Play</span>
        </a>`).join("")}
    </div>`;
}
