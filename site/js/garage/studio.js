// The studio every 3D car stands in: soft light, a real shadow, and controls to turn and zoom.
// It draws only when something changed and only while it is on screen, so several can share a page.
import * as THREE from "../../vendor/three.min.js";
import { cleanup } from "../lifecycle.js";

const PHONE = matchMedia("(pointer: coarse)").matches;
const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Light boxes around a dark room. Their reflections are what make paint look like paint. */
function lightRoom(renderer) {
  const room = new THREE.Scene(); room.background = new THREE.Color(0.16, 0.18, 0.24); const box = new THREE.BoxGeometry(1, 1, 1);
  for (const [x, y, z, w, h, d, power] of [[0, 6, 0, 1.4, 0.1, 9, 11], [-3.4, 5.6, 0, 0.5, 0.1, 9, 7], [3.4, 5.6, 0, 0.5, 0.1, 9, 7], [-8, 2.5, 1, 0.1, 2.2, 8, 3.2], [8, 2.5, -1, 0.1, 2.2, 8, 3.2], [0, 2.5, 9, 6, 2, 0.1, 2.6], [0, 2.5, -9, 6, 2, 0.1, 2.2]]) {
    const lamp = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power * 1.03) })); lamp.position.set(x, y, z); lamp.scale.set(w, h, d); room.add(lamp);
  }
  const floor = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.07, 0.13) })); floor.position.y = -1; floor.scale.set(20, 0.1, 20); room.add(floor);
  const maker = new THREE.PMREMGenerator(renderer); const env = maker.fromScene(room, 0.03); maker.dispose(); room.traverse((o) => { if (o.isMesh) o.material.dispose(); }); box.dispose(); return env;
}

/** Runs a job once the box is close to the screen, so a page doesn't download cars nobody scrolls to. */
export function whenNear(box, job) {
  const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { watch.disconnect(); job(); } }, { rootMargin: "300px" }); watch.observe(box); cleanup.push(() => watch.disconnect());
}

/** A soft dark patch under the car. A data texture, because faint canvas gradients turn blotchy on iPhones. */
function contactShadow() {
  const [w, h] = [64, 128]; const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) { const dx = Math.max(0, Math.abs((i + 0.5) / w - 0.5) - 0.2) / 0.3; const dy = Math.max(0, Math.abs((j + 0.5) / h - 0.5) - 0.32) / 0.18; const f = Math.max(0, 1 - Math.hypot(dx, dy)); data[(j * w + i) * 4 + 3] = 205 * f * f * (3 - 2 * f); }
  const map = new THREE.DataTexture(data, w, h); map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 6.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: "#02060f" })); m.position.y = 0.004; return m;
}

/**
 * Sets up a studio in a box on the page. Returns null without WebGL.
 * frame(state): called before each drawing, returns true while something is still moving.
 * onTap(ray): a tap that wasn't a drag.
 */
export function studio(box, { label = "3D car", yaw = 0.75, pitch = 0.24, dist = 8.4, height = 0.42, floor = true, spin = !STILL, frame = () => false, onTap = null } = {}) {
  const canvas = document.createElement("canvas"); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); } catch { return null; }
  box.prepend(canvas); canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", label); canvas.tabIndex = 0; canvas.style.touchAction = "pan-y";
  let ratio = Math.min(window.devicePixelRatio || 1, PHONE ? 2 : 2.5); renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(); const env = lightRoom(renderer); scene.environment = env.texture; const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  const sun = new THREE.DirectionalLight("#ffffff", 1.7); sun.position.set(3, 7, 2.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(PHONE ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 16 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 5; scene.add(sun);
  const own = [];
  if (floor) {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(3.06, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#16234a", roughness: 0.42, metalness: 0.25 })); ground.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.03, 3.06, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#3d7bff" })); ring.position.y = 0.003; own.push(ground, ring);
  }
  const shade = contactShadow(); own.push(shade); scene.add(...own);
  const car = new THREE.Group(); scene.add(car);

  const view = { yaw, pitch, dist, spin, target: new THREE.Vector3(0, height, 0), goal: null }; const start = { yaw, pitch, dist };
  let dirty = true; let relight = true; let shown = true; let slow = 0; let request = 0; let prev = 0;
  const wake = (light = false) => { dirty = true; relight ||= light; if (!request && shown) { prev = 0; request = requestAnimationFrame(tick); } };
  function tick(now) {
    request = 0; const dt = prev ? Math.min(0.1, (now - prev) / 1000) : 0.016;
    // A device that can't keep up gets fewer pixels, not a stutter.
    if (prev && now - prev > 34) { slow += 1; if (slow > 24 && ratio > 1) { ratio = Math.max(1, ratio * 0.75); renderer.setPixelRatio(ratio); size(); slow = 0; } } else slow = Math.max(0, slow - 0.5);
    prev = now; let moving = frame(dt, view);
    if (moving) relight = true;
    if (view.goal) { let left = 0; for (const k of ["yaw", "pitch", "dist"]) { const d = view.goal[k] - view[k]; view[k] += d * Math.min(1, dt * 6); left += Math.abs(d); } if (left < 0.004) view.goal = null; moving = true; }
    if (view.spin) { view.yaw += dt * 0.22; moving = true; }
    if ((dirty || moving) && canvas.width) {
      const d = view.dist * Math.max(1, 1.55 / camera.aspect) ; const t = view.target;
      camera.position.set(t.x + Math.sin(view.yaw) * Math.cos(view.pitch) * d, Math.max(floor ? 0.12 : -9, t.y + Math.sin(view.pitch) * d), t.z + Math.cos(view.yaw) * Math.cos(view.pitch) * d); camera.lookAt(t);
      if (relight) { renderer.shadowMap.needsUpdate = true; relight = false; }
      renderer.render(scene, camera); dirty = false;
    }
    if (moving && shown) request = requestAnimationFrame(tick);
  }

  const fingers = new Map(); let moved = 0; let gap = 0; const zoom = (by) => { view.dist = Math.max(2.2, Math.min(15, view.dist * by)); view.goal = null; wake(); };
  canvas.addEventListener("pointerdown", (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0; view.spin = false; view.goal = null; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId); if (!was) return; fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / d); gap = d; moved = 99; return; }
    const dx = e.clientX - was[0]; const dy = e.clientY - was[1]; moved += Math.abs(dx) + Math.abs(dy); view.yaw -= dx * 0.008; view.pitch = Math.max(floor ? 0.02 : -0.6, Math.min(1.5, view.pitch + dy * 0.006)); wake();
  });
  const ray = new THREE.Raycaster();
  const lift = (e) => {
    const tap = e.type === "pointerup" && fingers.size === 1 && moved < 7; fingers.delete(e.pointerId); gap = 0; if (!tap || !onTap) return;
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera); onTap(ray);
  };
  canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey && !document.fullscreenElement) return; e.preventDefault(); zoom(1 + e.deltaY * 0.002); }, { passive: false });
  canvas.addEventListener("keydown", (e) => { const by = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (by) { e.preventDefault(); view.spin = false; view.yaw += by[0]; view.pitch = Math.max(0.02, Math.min(1.5, view.pitch + by[1])); wake(); } else if (e.key === "+" || e.key === "-") zoom(e.key === "+" ? 0.9 : 1.1); });

  const size = () => { const w = box.clientWidth; const h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; wake(); };
  const sized = new ResizeObserver(size); sized.observe(box); size();
  const near = new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) wake(); }, { rootMargin: "120px" }); near.observe(box);
  let gone = false; const stop = () => { if (gone) return; gone = true; shown = false; cancelAnimationFrame(request); sized.disconnect(); near.disconnect(); own.forEach((m) => { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }); sun.dispose(); env.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); };
  cleanup.push(stop); wake(true);
  /** Gets the shaders ready in the background where the browser can, so the first picture doesn't freeze the page. */
  const prepare = async (groups) => { if (!renderer.extensions.has("KHR_parallel_shader_compile")) return undefined; const g = new THREE.Group(); const back = groups.map((o) => [o, o.parent]); g.add(...groups); const done = renderer.compileAsync(g, camera, scene).catch(() => {}); return Promise.race([done, new Promise((r) => { setTimeout(r, 4000); })]).then(() => { for (const [o, p] of back) { o.removeFromParent(); p?.add(o); } }); };
  return { THREE, car, scene, view, prepare, canvas, shade, wake, stop, zoom, gone: () => gone, look: (to) => { view.spin = false; view.goal = { ...start, ...to }; const turn = Math.PI * 2; view.goal.yaw += Math.round((view.yaw - view.goal.yaw) / turn) * turn; wake(); } };
}
