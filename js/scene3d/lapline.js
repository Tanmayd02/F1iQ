// A driver's qualifying lap painted on the road in the 3D race view, coloured by what the telemetry says there.
import * as THREE from "../../vendor/three.min.js";
import { braking } from "../analysis/lapzones.js";

export const PEDAL = { throttle: "#2fd17a", brake: "#ff3b3b", coast: "#ffc53d" };
// Slow to fast, dark to light, so it also reads without telling the hues apart
const SPEED_STEPS = ["#5b2a9d", "#3f6fd8", "#22b3b8", "#8fe06a", "#fff27a"].map((c) => new THREE.Color(c));

export const speedCss = `linear-gradient(90deg, ${SPEED_STEPS.map((c) => `#${c.getHexString()}`).join(", ")})`;
export function speedColour(kmh, low = 60, high = 340) {
  const f = Math.max(0, Math.min(0.9999, (kmh - low) / (high - low))) * (SPEED_STEPS.length - 1); const i = Math.floor(f);
  return SPEED_STEPS[i].clone().lerp(SPEED_STEPS[i + 1], f - i);
}
export const pedalColour = (throttle, brake) => (braking(brake) ? PEDAL.brake : throttle > 40 ? PEDAL.throttle : PEDAL.coast);

/** The lap as a flat band on the road. heightAt(x, z): the road. colourAt(i): colour of reading i. Breaks where the feed has a hole. */
export function lapBand(lap, heightAt, colourAt, width = 0.9) {
  const n = lap.x.length; const position = []; const colour = []; const index = []; const c = new THREE.Color();
  const at = lap.x.map((x, i) => [x / 10, -lap.y[i] / 10]);
  for (let i = 0; i < n; i += 1) {
    const a = at[Math.max(0, i - 1)]; const b = at[Math.min(n - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l; const nz = (b[0] - a[0]) / l;
    c.set(colourAt(i));
    for (const side of [-0.5, 0.5]) {
      const x = at[i][0] + nx * side * width; const z = at[i][1] + nz * side * width;
      position.push(x, heightAt(x, z) + 0.1, z); colour.push(c.r, c.g, c.b);
    }
    if (i < n - 1 && Math.hypot(at[i + 1][0] - at[i][0], at[i + 1][1] - at[i][1]) < 45) { const j = i * 2; index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3)); g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -9 }));
  mesh.renderOrder = 2;
  return mesh;
}

/** A sign over a braking point: speed going in and slowest speed coming out. */
export function brakeSign({ from, to }) {
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 112;
  const g = canvas.getContext("2d");
  g.fillStyle = "rgba(17,17,16,.88)"; g.fillRect(0, 0, 256, 112); g.fillStyle = PEDAL.brake; g.fillRect(0, 0, 256, 10);
  g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "bold 50px 'Titillium Web', system-ui"; g.fillText(`${from} → ${to}`, 128, 64);
  g.fillStyle = "#b9b9b4"; g.font = "600 24px 'Titillium Web', system-ui"; g.fillText("brakes, km/h", 128, 96);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  sign.scale.set(7.4, 3.2, 1);
  return sign;
}
