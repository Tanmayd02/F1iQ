// Housekeeping for 3D scenes: fewer draw calls, and nothing left in the graphics memory.
import * as THREE from "../../vendor/three.min.js";
import { mergeByMaterial } from "./realcars.js";

/** Frees everything under root. Shared shapes and pictures are uploaded again if something still uses them. */
export function release(root) {
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    o.geometry?.dispose();
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}

/** Joins the wheels' many small pieces into one per material, so they still turn. */
export function joinWheels(car) {
  (car.userData.wheels || []).forEach((w) => mergeByMaterial(w, { cache: false }));
  return car;
}

/** Joins trackside pieces that share a material: board legs, stand roofs, posts. */
export function joinScenery(group) {
  return mergeByMaterial(group, { cache: false, colors: true });
}

/**
 * Splits woods in two. Trees near a spot are drawn in full and cast shadows; the rest use a lighter shape and none.
 * Every tree used to be drawn again for the shadows, though they only cover the ground around the followed car.
 * Returns update(x, z), cheap to call every frame.
 */
export function splitTrees(group, { near = 140, simple = true } = {}) {
  const kinds = group.children.filter((m) => m.isInstancedMesh && m.count).map((far) => {
    const n = far.count; const all = far.instanceMatrix.array.slice(0, n * 16);
    const tint = far.instanceColor?.array.slice(0, n * 3);
    const close = new THREE.InstancedMesh(far.geometry, far.material, n);
    if (tint) close.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    close.castShadow = far.castShadow; close.receiveShadow = far.receiveShadow; close.count = 0;
    far.castShadow = false;
    if (simple && far.geometry.userData.simple) far.geometry = far.geometry.userData.simple;
    return { far, close, all, tint, n };
  });
  kinds.forEach((k) => group.add(k.close));
  let lastX = Infinity; let lastZ = Infinity;
  return (x, z) => {
    if (Math.hypot(x - lastX, z - lastZ) < 20) return;
    lastX = x; lastZ = z;
    for (const { far, close, all, tint, n } of kinds) {
      let a = 0; let b = 0;
      for (let i = 0; i < n; i += 1) {
        const o = i * 16; const here = Math.hypot(all[o + 12] - x, all[o + 14] - z) < near;
        const mesh = here ? close : far; const at = here ? a++ : b++;
        for (let c = 0; c < 16; c += 1) mesh.instanceMatrix.array[at * 16 + c] = all[o + c];
        if (tint) for (let c = 0; c < 3; c += 1) mesh.instanceColor.array[at * 3 + c] = tint[i * 3 + c];
      }
      close.count = a; far.count = b; close.visible = a > 0; far.visible = b > 0;
      for (const m of [close, far]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      close.boundingSphere = null; // worked out again for the new spot
    }
  };
}
