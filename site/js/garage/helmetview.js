// A driver's helmet in 3D. The shape and the design are F1iQ's own, in the team's colours, not the driver's real artwork.
import { studio, whenNear } from "./studio.js";
import { buildHelmet } from "../scene3d/helmet.js";
import { cleanup } from "../lifecycle.js";

export { whenNear };

/** Shows it in a box on the page. Returns null without WebGL. */
export function mountHelmet(box, { scheme, number = null, name = "" }) {
  const view = studio(box, { label: `3D helmet for ${name}. Drag to turn it.`, yaw: 0.6, pitch: 0.12, dist: 4.1, height: 0.95, floor: false }); if (!view) return null;
  view.shade.visible = false;
  whenNear(box, () => {
    if (view.gone()) return;
    const helmet = buildHelmet({ base: scheme.base, second: scheme.second, accent: scheme.accent, number, name: name.split(" ").pop() });
    helmet.scale.setScalar(6); view.car.add(helmet); view.wake(true);
    cleanup.push(() => helmet.traverse((o) => { if (o.material?.map) { o.material.map.dispose(); o.material.dispose(); } }));
  });
  return view;
}
