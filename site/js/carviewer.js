// A rotating 3D car in a team's colours (drag to spin it).
import * as THREE from "../vendor/three.min.js";
import { buildCar, disposeCar } from "./scene3d/car.js";
import { cleanup } from "./lifecycle.js";

export function mountCar(container, scheme) {
  const canvas = document.createElement("canvas");
  container.appendChild(canvas);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    container.innerHTML = "";
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(6.3, 2.9, 6.3);
  camera.lookAt(0, 0.35, 0);
  scene.add(new THREE.HemisphereLight("#ffffff", "#444455", 1.6));
  const key = new THREE.DirectionalLight("#ffffff", 2.4);
  key.position.set(5, 8, 4);
  scene.add(key);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3.5, 48), new THREE.MeshStandardMaterial({ color: "#1b2a55", roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  let car = buildCar(scheme, "#ff3b3b", { lod: "show" });
  scene.add(car);
  /** Repaint the car: swap in one with the new colours, keeping its angle. */
  const setScheme = (next) => {
    const old = car;
    car = buildCar(next, "#ff3b3b", { lod: "show" });
    scene.add(car);
    scene.remove(old);
    disposeCar(old);
  };

  let angle = 0.6; let dragging = false; let lastX = 0; let velocity = 0.25;
  canvas.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; angle += dx * 0.01; velocity = dx * 0.6; });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  canvas.style.touchAction = "pan-y";

  const resize = () => {
    const w = container.clientWidth; const h = container.clientHeight || 260;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  resize();
  let frame; let prev = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
    if (!dragging) { velocity += (0.25 - velocity) * dt * 1.5; angle += velocity * dt; }
    car.rotation.y = angle;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  cleanup.push(() => { cancelAnimationFrame(frame); observer.disconnect(); disposeCar(car); renderer.dispose(); });
  return { setScheme };
}
