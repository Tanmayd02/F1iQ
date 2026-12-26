// The pit lane as a strip of tarmac with white edges, so cars in the pits aren't parked on grass.
import * as THREE from "../../vendor/three.min.js";
import { asphaltTexture } from "./world.js";

const HALF = 6;

/** lane: [[x, z], ...] along its middle. heightAt(x, z): height of the track beside it. */
export function buildPitLane(lane, heightAt) {
  const group = new THREE.Group();
  const n = lane.length;
  const side = lane.map((_, i) => {
    const a = lane[Math.max(0, i - 1)]; const b = lane[Math.min(n - 1, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  });
  const heights = lane.map(([x, z]) => heightAt(x, z));
  /** A strip between two offsets from the middle, each with its own height above the lane. */
  const strip = (from, to, liftFrom, liftTo) => {
    const positions = []; const uvs = []; const index = [];
    let along = 0;
    lane.forEach(([x, z], i) => {
      if (i) along += Math.hypot(x - lane[i - 1][0], z - lane[i - 1][1]);
      const [sx, sz] = side[i];
      positions.push(x + sx * from, heights[i] + liftFrom, z + sz * from, x + sx * to, heights[i] + liftTo, z + sz * to);
      uvs.push(0, along / 13, 1, along / 13);
      if (i < n - 1) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  const add = (geometry, options) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, ...options }));
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(strip(-HALF, HALF, 0.07, 0.07), { map: asphaltTexture(true), color: "#c9ccd2" });
  // The grass lies lower than the tarmac, so the edges slope down to meet it.
  const slope = { color: "#5a5d63" };
  add(strip(-HALF, -HALF - 2.5, 0.07, -2.2), slope);
  add(strip(HALF, HALF + 2.5, 0.07, -2.2), slope);
  return group;
}
