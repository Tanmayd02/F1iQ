// Full-screen mode for the 3D stages. Uses the browser's full-screen API where it
// exists for elements, and otherwise (iPhone Safari) stretches the stage over the page.
import { cleanup } from "./lifecycle.js";

export function isFullscreen(stage) {
  return document.fullscreenElement === stage || stage.classList.contains("immersive");
}

export function addFullscreen(stage, button, onChange) {
  const label = () => {
    const on = isFullscreen(stage);
    button.textContent = on ? "✕" : "⛶";
    button.title = on ? "Exit full screen" : "Full screen";
    document.body.classList.toggle("no-scroll", stage.classList.contains("immersive"));
    return on;
  };
  const update = () => onChange(label());
  const toggle = async () => {
    if (isFullscreen(stage)) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      stage.classList.remove("immersive");
    } else if (stage.requestFullscreen && document.fullscreenEnabled) {
      try {
        await stage.requestFullscreen({ navigationUI: "hide" });
        screen.orientation?.lock?.("landscape").catch(() => {});
      } catch {
        stage.classList.add("immersive");
      }
    } else {
      stage.classList.add("immersive");
    }
    update();
  };
  button.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
  document.addEventListener("fullscreenchange", update);
  window.addEventListener("orientationchange", () => setTimeout(update, 300));
  cleanup.push(() => {
    document.removeEventListener("fullscreenchange", update);
    document.body.classList.remove("no-scroll");
  });
  label();
}
