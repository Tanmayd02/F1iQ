// An original F1 helmet, built in code (no outside model), painted in a
// driver's colours with their number. Used by the race game and other pages:
//   import { buildHelmet } from "./scene3d/helmet.js";
//   const helmet = buildHelmet({ base: "#ff8000", second: "#1d1d21", accent: "#47c7fc", number: 4 });
// The helmet is about 0.3 m tall, faces +Z and sits on y = 0.
import * as THREE from "../../vendor/three.min.js";

function paintTexture({ base, second, accent, number, name }) {
  // Drawn with the front of the helmet in the middle (u = 0.5), its sides at
  // u = 0.25 and 0.75 and the back at the edges; v runs from the crown down.
  const W = 1024, H = 512;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  const band = (side, colour, lift, thick) => {
    // A swoosh from beside the visor to the back, rising as it goes
    const f = (t) => (0.5 + side * t) * W;
    x.beginPath();
    x.moveTo(f(0.12), H * (0.66 - lift));
    x.bezierCurveTo(f(0.22), H * (0.66 - lift), f(0.3), H * (0.38 - lift), f(0.5), H * (0.40 - lift));
    x.lineTo(f(0.5), H * (0.40 - lift + thick));
    x.bezierCurveTo(f(0.3), H * (0.38 - lift + thick), f(0.24), H * (0.66 - lift + thick), f(0.12), H * (0.66 - lift + thick));
    x.closePath(); x.fillStyle = colour; x.fill();
  };
  for (const side of [-1, 1]) { band(side, second, 0, 0.22); band(side, accent, 0.035, 0.03); }
  // Crown stripe from the peak to the back, and a stripe round the chin
  x.fillStyle = second; x.fillRect(W * 0.465, 0, W * 0.07, H * 0.32);
  x.fillStyle = accent; x.fillRect(W * 0.485, 0, W * 0.03, H * 0.32);
  x.fillStyle = second; x.fillRect(0, H * 0.88, W, H * 0.12);
  x.fillStyle = accent; x.fillRect(0, H * 0.86, W, H * 0.02);
  x.textAlign = "center"; x.textBaseline = "middle";
  if (number != null) {
    x.font = `900 ${H * 0.17}px "Arial Black", Arial, sans-serif`;
    for (const u of [0.25, 0.75, 0.0, 1.0]) {
      const y = u === 0.25 || u === 0.75 ? H * 0.28 : H * 0.22;
      x.lineWidth = 14; x.strokeStyle = second; x.strokeText(String(number), u * W, y);
      x.fillStyle = accent; x.fillText(String(number), u * W, y);
    }
  }
  if (name) {
    x.font = `800 ${H * 0.065}px Arial, sans-serif`; x.fillStyle = accent;
    for (const u of [0.0, 1.0]) x.fillText(String(name).toUpperCase().slice(0, 14), u * W, H * 0.7);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.offset.x = 0.25; // three.js spheres put the front (+Z) at u = 0.25
  t.anisotropy = 8;
  return t;
}

const shared = {};
function sharedParts() {
  if (shared.shell) return shared;
  shared.visorMat = new THREE.MeshPhysicalMaterial({ color: "#07090d", metalness: 0.7, roughness: 0.04, clearcoat: 1, iridescence: 0.7, iridescenceIOR: 1.7, side: THREE.DoubleSide });
  shared.trimMat = new THREE.MeshStandardMaterial({ color: "#16181c", roughness: 0.55 });
  shared.metalMat = new THREE.MeshStandardMaterial({ color: "#c9ccd2", metalness: 1, roughness: 0.25 });
  // Shell: a sphere, longer front to back and taller, open underneath
  const R = 0.14;
  const shell = new THREE.SphereGeometry(R, 72, 48, 0, Math.PI * 2, 0, Math.PI * 0.74);
  shell.scale(1, 1.12, 1.14);
  shared.shell = shell;
  // Visor: a band of a slightly larger sphere across the front
  const visor = new THREE.SphereGeometry(R * 1.018, 48, 16, Math.PI / 2 - 0.82, 1.64, Math.PI * 0.39, Math.PI * 0.15);
  visor.scale(1, 1.12, 1.14);
  shared.visor = visor;
  // Visor frame, a raised lip round the visor
  shared.lip = new THREE.SphereGeometry(R * 1.024, 48, 2, Math.PI / 2 - 0.86, 1.72, Math.PI * 0.385, Math.PI * 0.012);
  shared.lip.scale(1, 1.12, 1.14);
  shared.spoiler = new THREE.BoxGeometry(0.15, 0.008, 0.05);
  shared.ring = new THREE.TorusGeometry(0.105, 0.012, 10, 48);
  shared.tear = new THREE.CylinderGeometry(0.009, 0.009, 0.006, 16);
  return shared;
}

export function buildHelmet(colours = {}) {
  const s = sharedParts();
  const scheme = { base: "#e10600", second: "#15151e", accent: "#ffffff", ...colours };
  const helmet = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ map: paintTexture(scheme), metalness: 0.12, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03 });
  const y0 = 0.15;
  const shell = new THREE.Mesh(s.shell, paint); shell.position.y = y0; helmet.add(shell);
  const visor = new THREE.Mesh(s.visor, s.visorMat); visor.position.y = y0; helmet.add(visor);
  const lip = new THREE.Mesh(s.lip, s.trimMat); lip.position.y = y0; helmet.add(lip);
  for (const side of [-1, 1]) {
    const tab = new THREE.Mesh(s.tear, s.metalMat);
    tab.rotation.z = Math.PI / 2; tab.rotation.y = side * 0.75;
    tab.position.set(side * 0.112, y0 + 0.005, 0.105); helmet.add(tab);
  }
  const spoiler = new THREE.Mesh(s.spoiler, new THREE.MeshStandardMaterial({ color: scheme.second, roughness: 0.4 }));
  spoiler.position.set(0, y0 + 0.125, -0.115); spoiler.rotation.x = 0.5; helmet.add(spoiler);
  const ring = new THREE.Mesh(s.ring, s.trimMat); ring.rotation.x = Math.PI / 2; ring.position.y = y0 - 0.1; helmet.add(ring);
  helmet.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  helmet.userData.helmet = true;
  return helmet;
}
