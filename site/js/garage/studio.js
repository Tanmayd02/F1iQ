// The studio every 3D car stands in: soft light, a real shadow, and controls to turn and zoom.
// It draws only when something changed and only while it is on screen, so several can share a page.
import * as THREE from "../../vendor/three.min.js";
import { cleanup } from "../lifecycle.js";
import { createMirror } from "../scene3d/wetroad.js";

const PHONE = matchMedia("(pointer: coarse)").matches;
const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Soft boxes around a dark room. Their reflections are what make paint look like paint, so they are long, to draw the
 * car's lines, and fade at the edges, as a real soft box does.
 */
function lightRoom(renderer) {
  const room = new THREE.Scene(); room.background = new THREE.Color(0.1, 0.112, 0.14);
  const face = new THREE.PlaneGeometry(1, 1); const made = [face];
  const lamp = (at, w, h, power, tint, soft = 0.3) => {
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { glow: { value: new THREE.Color(...tint).multiplyScalar(power) }, soft: { value: soft } },
      vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 at; uniform vec3 glow; uniform float soft; void main() { vec2 e = smoothstep(vec2(0.0), vec2(soft), min(at, 1.0 - at)); gl_FragColor = vec4(glow * (0.06 + 0.94 * e.x * e.y), 1.0); }" });
    const box = new THREE.Mesh(face, m); box.position.set(...at); box.scale.set(w, h, 1); box.lookAt(0, 0.4, at[2] * 0.6); made.push(m); room.add(box);
  };
  const white = [1, 1, 1.02]; const cool = [0.86, 0.94, 1.1]; const warm = [1.1, 0.98, 0.86];
  lamp([0, 6, 0], 2.2, 10, 11, white); // the big one overhead
  for (const k of [-1, 1]) { lamp([k * 4.4, 4.6, 0], 0.9, 10, 9, white, 0.4); lamp([k * 8, 1.9, k], 9, 2.4, 2.6, k > 0 ? warm : cool); } // strips along the shoulders, then a fill for each flank
  lamp([0, 2.6, 9], 7, 2, 2.6, white); lamp([0, 3, -9], 7, 1.6, 3.4, cool);
  const floor = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.045, 0.05, 0.06) })); floor.position.y = -1; floor.rotation.x = -Math.PI / 2; floor.scale.set(24, 24, 1); made.push(floor.material); room.add(floor);
  const maker = new THREE.PMREMGenerator(renderer); const env = maker.fromScene(room, 0.02); maker.dispose(); made.forEach((o) => o.dispose()); return env;
}

/** The studio floor: dark and polished, melting into the page at its edge. shared: what createMirror fills in. */
function polishedFloor(shared) {
  const m = new THREE.MeshStandardMaterial({ color: "#26262a", roughness: 0.4, metalness: 0.2, transparent: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { mirror: shared.mirror, mirrorOn: shared.mirrorOn, mirrorMatrix: shared.mirrorMatrix });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 onFloor;").replace("#include <begin_vertex>", "#include <begin_vertex>\nonFloor = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 onFloor; uniform sampler2D mirror; uniform float mirrorOn; uniform mat4 mirrorMatrix;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat out_ = length(onFloor.xz); diffuseColor.a *= 1.0 - smoothstep(2.7, 5.2, out_);")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        if (mirrorOn > 0.5) {
          vec4 seen = mirrorMatrix * vec4(onFloor, 1.0); vec2 at = seen.xy / seen.w; vec3 sum = vec3(0.0);
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sum += textureLod(mirror, at + vec2(float(i), float(j)) * 0.0022, 1.0).rgb;
          float graze = pow(1.0 - clamp(normalize(vViewPosition).y * viewMatrix[1][1] + normalize(vViewPosition).z * viewMatrix[1][2], 0.0, 1.0), 2.0);
          totalEmissiveRadiance += min(sum / 9.0, vec3(4.0)) * mix(0.1, 0.42, graze);
        }`);
  };
  return m;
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
export function studio(box, { label = "3D car", yaw = 0.75, pitch = 0.24, dist = 8.4, height = 0.42, floor = true, mirror = floor && !PHONE, spin = !STILL, frame = () => false, onTap = null } = {}) {
  const canvas = document.createElement("canvas"); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); } catch { return null; }
  box.prepend(canvas); canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", label); canvas.tabIndex = 0; canvas.style.touchAction = "pan-y";
  let ratio = Math.min(window.devicePixelRatio || 1, PHONE ? 2 : 2.5); renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(); const env = lightRoom(renderer); scene.environment = env.texture; scene.environmentIntensity = 1.12; const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  const sun = new THREE.DirectionalLight("#ffffff", 1.7); sun.position.set(3, 7, 2.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(PHONE ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 16 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 5; scene.add(sun);
  const lamp = floor ? null : new THREE.DirectionalLight("#dfe8ff", 1.1); if (lamp) scene.add(lamp); // beside the camera, so a single part is never seen from its dark side
  const own = [];
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const shared = { mirror: { value: blank }, mirrorOn: { value: 0 }, mirrorMatrix: { value: new THREE.Matrix4() }, mirrorPlane: { value: new THREE.Vector4() } }; let glass = null;
  if (floor) {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(5.2, 72).rotateX(-Math.PI / 2), polishedFloor(shared)); ground.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.04, 3.06, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#8c8f98", transparent: true, opacity: 0.35 })); ring.position.y = 0.003; own.push(ground, ring);
    if (mirror) glass = createMirror(renderer, scene, camera, shared, ground, 2);
  }
  const shade = contactShadow(); own.push(shade); scene.add(...own);
  const car = new THREE.Group(); scene.add(car);

  const view = { yaw, pitch, dist, spin, target: new THREE.Vector3(0, height, 0), goal: null }; const start = { yaw, pitch, dist, at: [0, height, 0] };
  const smooth = (k) => k * k * k * (k * (k * 6 - 15) + 10); const mix = (a, b, k) => a + (b - a) * k; const zero = new THREE.Vector3(); const upward = new THREE.Vector3(0, 1, 0);
  let reel = null; let level = 1; let wanted = 1; let lamps = () => {}; let drawn = 0;
  const light = () => { scene.environmentIntensity = mix(0.2, 1.12, level); sun.intensity = mix(0.12, 1.8, level); if (floor) own[1].material.opacity = mix(0.06, 0.35, level); lamps(mix(2.4, 0.8, level)); };
  const endReel = () => { if (!reel) return; const { done } = reel; reel = null; canvas.style.opacity = ""; done(); };
  let dirty = true; let relight = true; let shown = true; let slow = 0; let request = 0; let prev = 0;
  const wake = (light = false) => { dirty = true; relight ||= light; if (!request && shown) { prev = 0; request = requestAnimationFrame(tick); } };
  function tick(now) {
    request = 0; const dt = prev ? Math.min(0.1, (now - prev) / 1000) : 0.016;
    // A device that can't keep up gets fewer pixels, not a stutter.
    if (prev && now - prev > 34) { slow += 1; if (slow > 24 && (ratio > 1 || glass)) { if (ratio > 1) { ratio = Math.max(1, ratio * 0.75); renderer.setPixelRatio(ratio); size(); } else { glass.dispose(); glass = null; shared.mirrorOn.value = 0; shared.mirror.value = blank; } slow = 0; } } else slow = Math.max(0, slow - 0.5);
    prev = now; let moving = frame(dt, view);
    if (moving) relight = true;
    if (view.goal) { // one smooth move that starts and ends gently
      const g = view.goal; g.t = STILL ? 1 : Math.min(1, g.t + dt / g.secs); const k = smooth(g.t); for (const [key, [from, to]] of Object.entries(g.turn)) view[key] = mix(from, to, k);
      if (g.at) view.target.lerpVectors(g.at[0], g.at[1], k); if (g.t >= 1) view.goal = null; moving = true;
    }
    if (reel) {
      reel.t += dt; const shot = reel.shots[reel.i]; const k = Math.min(1, reel.t / shot.secs); for (const key of ["yaw", "pitch", "dist"]) view[key] = mix(shot.from[key], shot.to[key], k);
      view.target.fromArray(shot.from.at).lerp(zero.fromArray(shot.to.at), k); canvas.style.opacity = Math.min(1, reel.t / 0.35, Math.max(0, shot.secs - reel.t) / 0.35).toFixed(2);
      if (k >= 1) { reel.t = 0; reel.i = (reel.i + 1) % reel.shots.length; } moving = true;
    }
    if (level !== wanted) { level = Math.abs(wanted - level) < 0.01 || STILL ? wanted : level + (wanted - level) * Math.min(1, dt * 4); light(); moving = true; }
    if (view.spin) { view.yaw += dt * 0.22; moving = true; }
    if ((dirty || moving) && canvas.width) {
      const d = view.dist * Math.max(1, 1.55 / camera.aspect) ; const t = view.target;
      camera.position.set(t.x + Math.sin(view.yaw) * Math.cos(view.pitch) * d, Math.max(floor ? 0.12 : -9, t.y + Math.sin(view.pitch) * d), t.z + Math.cos(view.yaw) * Math.cos(view.pitch) * d); camera.lookAt(t);
      if (lamp) { lamp.position.copy(camera.position); lamp.position.y += d * 0.5; lamp.target.position.copy(t); lamp.target.updateMatrixWorld(); }
      if (relight) { renderer.shadowMap.needsUpdate = true; relight = false; }
      // The mirror waits for the first picture, which is when the shadow it needs exists.
      if (glass && car.children.length) { if (drawn > 1) glass.draw(zero.set(0, 0, 0), upward, own); else moving = true; drawn += 1; }
      renderer.render(scene, camera); dirty = false;
    }
    if (moving && shown) request = requestAnimationFrame(tick);
  }

  const fingers = new Map(); let moved = 0; let gap = 0; const zoom = (by) => { view.dist = Math.max(1.3, Math.min(15, view.dist * by)); view.goal = null; wake(); };
  canvas.addEventListener("pointerdown", (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0; view.spin = false; view.goal = null; endReel(); canvas.setPointerCapture(e.pointerId); });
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
  canvas.addEventListener("keydown", (e) => { const by = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (by) { e.preventDefault(); endReel(); view.goal = null; view.spin = false; view.yaw += by[0]; view.pitch = Math.max(0.02, Math.min(1.5, view.pitch + by[1])); wake(); } else if (e.key === "+" || e.key === "-") zoom(e.key === "+" ? 0.9 : 1.1); });

  const size = () => { const w = box.clientWidth; const h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); glass?.resize(); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; wake(); };
  const sized = new ResizeObserver(size); sized.observe(box); size();
  const near = new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) wake(); }, { rootMargin: "120px" }); near.observe(box);
  let gone = false; const stop = () => { if (gone) return; gone = true; shown = false; cancelAnimationFrame(request); sized.disconnect(); near.disconnect(); own.forEach((m) => { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }); glass?.dispose(); blank.dispose(); sun.dispose(); env.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); };
  cleanup.push(stop); wake(true);
  /** Gets the shaders ready in the background where the browser can, so the first picture doesn't freeze the page. */
  const prepare = async (groups) => { if (!renderer.extensions.has("KHR_parallel_shader_compile")) return undefined; const g = new THREE.Group(); const back = groups.map((o) => [o, o.parent]); g.add(...groups); const done = renderer.compileAsync(g, camera, scene).catch(() => {}); return Promise.race([done, new Promise((r) => { setTimeout(r, 4000); })]).then(() => { for (const [o, p] of back) { o.removeFromParent(); p?.add(o); } }); };
  /** Moves the camera smoothly. to: any of yaw, pitch, dist and at (the point it looks at, in metres). */
  const glide = ({ at = null, ...to }, secs = 1.1) => {
    endReel(); view.spin = false; const round = Math.PI * 2; const turn = Object.fromEntries(Object.entries(to).map(([k, v]) => [k, [view[k], k === "yaw" ? v + Math.round((view.yaw - v) / round) * round : v]]));
    view.goal = { t: 0, secs, turn, at: at && [view.target.clone(), new THREE.Vector3(...at)] }; wake();
  };
  /** Plays a loop of slow shots until someone touches the car. shots: [{ secs, from, to }]. Null stops it. done: called when it ends. */
  const film = (shots, done = () => {}) => { endReel(); if (!shots) { wake(); return; } view.goal = null; view.spin = false; const whole = (p) => ({ ...start, ...p }); reel = { shots: shots.map((s) => ({ secs: s.secs, from: whole(s.from), to: whole({ ...s.from, ...s.to }) })), i: 0, t: 0, done }; wake(); };
  return {
    THREE, car, scene, view, prepare, canvas, shade, wake, stop, zoom, glide, film, gone: () => gone, look: (to) => glide({ ...start, ...to }),
    /** Turns the studio lights down, so the car's own lights show. */
    dim: (on) => { wanted = on ? 0 : 1; box.classList.toggle("is-dim", on); wake(); },
    /** The car's own lights: a function that sets how bright they are. */
    lamps: (set) => { lamps = set || (() => {}); light(); },
  };
}
