// Draws the blueprints of the detailed 2026 cars from their 3D models: line art plus the outline of every part.
//
//   npm i -g playwright && node tools/car_drawings.mjs [sf26 vf26 ...]
//
// Writes site/assets/blueprints/NAME-VIEW.webp (white lines on clear) and NAME.json (outlines in mm, in the frame
// that js/garage/carshape.js uses: x from the front axle towards the back, y down). Run it again after adding a model.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { extname, join, normalize } from "node:path";

const { chromium } = createRequire(`${execSync("npm root -g").toString().trim()}/`)("playwright");
const SITE = new URL("../site/", import.meta.url).pathname; const OUT = join(SITE, "assets/blueprints"); mkdirSync(OUT, { recursive: true });
const TYPES = { ".js": "text/javascript", ".json": "application/json", ".html": "text/html" };
const server = createServer((q, r) => {
  try { const path = join(SITE, normalize(decodeURIComponent(q.url.split("?")[0]))); r.setHeader("content-type", TYPES[extname(path)] || "application/octet-stream"); r.end(readFileSync(path)); } catch { r.statusCode = 404; r.end(); }
}).listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
const page = await browser.newPage(); page.on("pageerror", (e) => console.error(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);

const names = process.argv.slice(2).length ? process.argv.slice(2) : await page.evaluate(async () => Object.keys((await import("./js/garage/realmodel.js")).MODELS));
for (const name of names) {
  const made = await page.evaluate(draw, name);
  for (const [view, url] of Object.entries(made.images)) writeFileSync(join(OUT, `${name}-${view}.webp`), Buffer.from(url.split(",")[1], "base64"));
  writeFileSync(join(OUT, `${name}.json`), `${JSON.stringify(made.outlines)}\n`);
  console.log(name, Object.entries(made.images).map(([v, u]) => `${v} ${Math.round(u.length * 0.75 / 1024)} KB`).join(", "), `outlines ${Math.round(JSON.stringify(made.outlines).length / 1024)} KB`);
}
await browser.close(); server.close();

/** Runs in the page. */
async function draw(name) {
  const THREE = await import("./vendor/three.min.js"); const { loadModel } = await import("./js/garage/realmodel.js"); const { FRAMES } = await import("./js/garage/carshape.js");
  const pieces = await loadModel(name); const ids = Object.keys(pieces); const scene = new THREE.Scene(); const renderer = new THREE.WebGLRenderer(); const meshes = [];
  // One pass for direction, one for part and depth. Both are read back and compared pixel by pixel.
  const vertex = "varying vec3 n; varying float d; void main() { n = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); d = -p.z; gl_Position = projectionMatrix * p; }";
  const facing = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: vertex, fragmentShader: "varying vec3 n; void main() { vec3 m = normalize(n); if (m.z < 0.0) m = -m; gl_FragColor = vec4(m * 0.5 + 0.5, 1.0); }" });
  for (const [i, id] of ids.entries()) for (const p of pieces[id]) {
    if (p.trim) continue; const m = new THREE.Mesh(p.geometry); m.frustumCulled = false; scene.add(m);
    m.userData.part = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: vertex, uniforms: { id: { value: (i + 1) / 255 }, paint: { value: p.paint ? 1 : 0 } }, fragmentShader: "uniform float id; uniform float paint; varying float d; void main() { float k = clamp(d / 12.0, 0.0, 0.9999) * 255.0; gl_FragColor = vec4(id, floor(k) / 255.0, fract(k), paint); }" }); m.userData.part.blending = THREE.NoBlending; meshes.push(m);
  }
  const at = { side: [[6, 0, 0], [0, 1, 0]], top: [[0, 6, 0], [1, 0, 0]], front: [[0, 0, 8], [0, 1, 0]], rear: [[0, 0, -8], [0, 1, 0]] }; const images = {}; const outlines = {};
  for (const [view, [from, up]] of Object.entries(at)) {
    const [fx, fy, fw, fh] = FRAMES[view]; const long = view === "side" || view === "top"; const per = long ? 1 : 2; const w = fw * per; const h = fh * per; // pixels per mm
    const cx = fx + fw / 2; const cy = -(fy + fh / 2); const cam = new THREE.OrthographicCamera(-fw / 2000, fw / 2000, fh / 2000, -fh / 2000, 0.1, 14); cam.up.set(...up);
    const middle = view === "side" ? [0, cy / 1000, 1.78 - cx / 1000] : view === "top" ? [0, 0, 1.78 - cx / 1000] : [0, cy / 1000, 0];
    cam.position.set(...middle.map((v, i) => v + from[i])); cam.lookAt(...middle); cam.updateMatrixWorld();
    const target = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.NoColorSpace }); const shot = () => { renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); const b = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(target, 0, 0, w, h, b); return b; };
    scene.overrideMaterial = facing; const dir = shot(); scene.overrideMaterial = null; for (const m of meshes) m.material = m.userData.part; const part = shot(); target.dispose();
    const depth = (i) => (part[i * 4 + 1] + part[i * 4 + 2] / 255) * (12000 / 255); // mm
    const ink = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x; const id = part[i * 4]; let edge = 0;
      for (const j of [i + 1, i + w]) {
        const other = part[j * 4]; if (!id && !other) continue;
        if (!id || !other) edge = Math.max(edge, 1); else {
          const gap = Math.abs(depth(i) - depth(j)); const steep = Math.min(dir[i * 4 + 2], dir[j * 4 + 2]) / 127.5 - 1; if (gap > 14 / Math.max(0.12, steep)) edge = Math.max(edge, gap > 90 ? 0.9 : 0.62);
          const bend = (dir[i * 4] - dir[j * 4]) ** 2 + (dir[i * 4 + 1] - dir[j * 4 + 1]) ** 2 + (dir[i * 4 + 2] - dir[j * 4 + 2]) ** 2; if (bend > 2600) edge = Math.max(edge, 0.42); else if (bend > 900) edge = Math.max(edge, 0.2);
          if (id !== other) edge = Math.max(edge, 0.4);
        }
      }
      if (edge) for (const [j, k] of [[i, 1], [i + 1, 0.8], [i + w, 0.8], [i - 1, 0.5], [i - w, 0.5]]) ink[j] = Math.max(ink[j], edge * k);
    }
    // Lines plus a little light from above, so the shape reads as solid.
    const full = new OffscreenCanvas(w, h); const g = full.getContext("2d"); const pic = g.createImageData(w, h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = (h - 1 - y) * w + x; const o = (y * w + x) * 4; const light = part[i * 4] ? Math.max(0, (dir[i * 4 + 1] / 127.5 - 1) * 0.5 + (dir[i * 4 + 2] / 127.5 - 1) * 0.14 - 0.05) * 0.5 : 0; pic.data[o] = pic.data[o + 1] = pic.data[o + 2] = 255; pic.data[o + 3] = 255 * Math.min(1, Math.max(ink[i], light)); }
    g.putImageData(pic, 0, 0); const half = document.createElement("canvas"); half.width = w / 2; half.height = h / 2; const s = half.getContext("2d"); s.imageSmoothingQuality = "high"; s.drawImage(full, 0, 0, w / 2, h / 2); images[view] = half.toDataURL("image/webp", 0.82);

    // Outlines: follow the border of each part on a coarser grid, then drop points that add nothing.
    const step = 5 * per; const gw = Math.floor(w / step); const gh = Math.floor(h / step); const shapes = {};
    const trace = (inside) => {
      const next = new Map(); const add = (a, b, c, d) => { const k = `${a},${b}`; if (!next.has(k)) next.set(k, []); next.get(k).push([c, d]); };
      for (let y = 0; y < gh; y += 1) for (let x = 0; x < gw; x += 1) { if (!inside(x, y)) continue; if (!inside(x, y - 1)) add(x, y, x + 1, y); if (!inside(x + 1, y)) add(x + 1, y, x + 1, y + 1); if (!inside(x, y + 1)) add(x + 1, y + 1, x, y + 1); if (!inside(x - 1, y)) add(x, y + 1, x, y); }
      const loops = []; for (const [k, list] of next) while (list.length) { const loop = [k.split(",").map(Number)]; let to = list.pop(); while (to && !(to[0] === loop[0][0] && to[1] === loop[0][1])) { loop.push(to); to = next.get(`${to[0]},${to[1]}`)?.pop(); } loops.push(loop); } return loops;
    };
    const thin = (p, e) => { if (p.length < 3) return p; const [a, b] = [p[0], p.at(-1)]; let far = 0; let k = 0; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let i = 1; i < p.length - 1; i += 1) { const d = a[0] === b[0] && a[1] === b[1] ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / len; if (d > far) { far = d; k = i; } } return far > e ? [...thin(p.slice(0, k + 1), e).slice(0, -1), ...thin(p.slice(k), e)] : [a, b]; };
    const area = (p) => Math.abs(p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return sum + x * v - u * y; }, 0) / 2);
    const cell = (x, y) => (x < 0 || y < 0 || x >= gw || y >= gh ? -1 : (h - 1 - Math.floor((y + 0.5) * step)) * w + Math.floor((x + 0.5) * step));
    const path = (inside, least) => trace(inside).filter((l) => area(l) > least).map((l) => thin([...l, l[0]], 0.9).slice(0, -1)).filter((l) => l.length > 2).map((l) => l.map(([x, y]) => [Math.round(fx + x * 5), Math.round(fy + y * 5)]));
    ids.forEach((id, n) => { const list = path((x, y) => { const i = cell(x, y); return i >= 0 && part[i * 4] === n + 1; }, 14); if (list.length) shapes[id] = list; });
    const paint = {}; ids.forEach((id, n) => { const list = path((x, y) => { const i = cell(x, y); return i >= 0 && part[i * 4] === n + 1 && part[i * 4 + 3] > 127; }, 14); if (list.length) paint[id] = list; });
    outlines[view] = { parts: shapes, paint };
  }
  renderer.dispose(); return { images, outlines };
}
