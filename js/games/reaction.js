// Reaction start: five red lights come on one per second, then go out after a
// random hold. Tap (or press Space) as soon as they go out.
import { cleanup } from "../lifecycle.js";
import { best, submit } from "./scores.js";

const TYPICAL = 0.2; // seconds: a typical F1 start reaction

export function renderReaction({ target }) {
  target.innerHTML = `
    <div class="panel reaction">
      <div class="gantry" id="gantry">
        ${Array.from({ length: 5 }, () => '<div class="light-col"><span></span><span></span></div>').join("")}
      </div>
      <div class="reaction-msg" id="msg">Tap here or press Space to start</div>
      <div class="reaction-stats" id="stats"></div>
      <p class="note">An F1 start reaction is usually about 0.2 seconds; anything under 0.1 s counts as a jump start, because nobody reacts that fast. Your best time is kept on this device.</p>
    </div>`;
  const panel = target.querySelector(".reaction");
  const gantry = target.querySelector("#gantry");
  const msg = target.querySelector("#msg");
  const stats = target.querySelector("#stats");
  const cols = [...gantry.querySelectorAll(".light-col")];
  let state = "idle";
  let timers = [];
  let outAt = 0;
  const tries = [];

  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const setLights = (count) => cols.forEach((c, i) => c.classList.toggle("on", i < count));
  const showStats = () => {
    const b = best("reaction");
    const valid = tries.filter((x) => x != null);
    const avg = valid.length ? valid.reduce((a, x) => a + x, 0) / valid.length : null;
    stats.innerHTML = `
      <div><b>${b ? b.label : "–"}</b><span>Your best</span></div>
      <div><b>${avg != null ? `${avg.toFixed(3)} s` : "–"}</b><span>Average this session</span></div>
      <div><b>${TYPICAL.toFixed(3)} s</b><span>Typical F1 driver</span></div>`;
  };

  const start = () => {
    clear();
    state = "lights";
    setLights(0);
    panel.classList.remove("go", "jump");
    msg.textContent = "Wait for lights out…";
    for (let i = 1; i <= 5; i += 1) timers.push(setTimeout(() => setLights(i), i * 1000));
    const hold = 5000 + 200 + Math.random() * 2800;
    timers.push(setTimeout(() => {
      setLights(0);
      state = "out";
      outAt = performance.now();
      panel.classList.add("go");
    }, hold));
  };

  const react = () => {
    if (state === "idle" || state === "done") { start(); return; }
    const now = performance.now();
    if (state === "lights" || (state === "out" && now - outAt < 100)) {
      clear();
      state = "done";
      setLights(0);
      panel.classList.add("jump");
      msg.innerHTML = "<b>Jump start!</b> That's a penalty. Tap to try again.";
      tries.push(null);
      showStats();
      return;
    }
    if (state === "out") {
      const seconds = (now - outAt) / 1000;
      state = "done";
      tries.push(seconds);
      const isBest = submit("reaction", seconds, `${seconds.toFixed(3)} s`, true);
      const verdict = seconds < 0.18 ? "Faster than a typical F1 start!" : seconds < 0.25 ? "Right on F1 pace." : seconds < 0.35 ? "Good, but the field would have got away." : "You'd be swamped into Turn 1.";
      msg.innerHTML = `<b>${seconds.toFixed(3)} s</b> ${verdict}${isBest ? " New best!" : ""} Tap to go again.`;
      showStats();
    }
  };

  panel.addEventListener("pointerdown", (e) => { if (!e.target.closest("a, button")) react(); });
  const onKey = (e) => { if (e.code === "Space") { e.preventDefault(); react(); } };
  window.addEventListener("keydown", onKey);
  cleanup.push(() => { clear(); window.removeEventListener("keydown", onKey); });
  showStats();
}
