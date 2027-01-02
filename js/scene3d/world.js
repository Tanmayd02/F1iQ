// Shared builders for 3D track scenes: track surface, barriers, terrain, trees,
// labels and helpers to find the nearest point on the track.
import * as THREE from "../../vendor/three.min.js";

export const TRACK_WIDTH = 13;

// ------------------------------------------------------------------ geometry helpers

export function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...options });
}

export function box(w, h, l, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

export function canvasTexture(size, paint, repeat = true) {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  paint(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping; }
  texture.anisotropy = 4;
  return texture;
}

export const noise = (ctx, size, base, spread, count) => {
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i += 1) {
    const v = Math.floor((Math.random() - 0.5) * spread);
    ctx.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
};

export function asphaltTexture(plain = false) {
  // 1024 px square: about 8 cm per pixel across the track, with fine aggregate
  // grain, larger patches, a rubbered racing line and crisp painted edge lines.
  const W = 1024; const H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  // Low-frequency patches: a small random canvas scaled up smoothly
  const patch = document.createElement("canvas"); patch.width = 16; patch.height = 16;
  const pc = patch.getContext("2d");
  for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) { const v = 78 + Math.random() * 22; pc.fillStyle = `rgb(${v},${v},${v + 4})`; pc.fillRect(x, y, 1, 1); }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(patch, 0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H); const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = Math.random();
    // Aggregate: mostly fine grain, with the odd light stone and dark pit
    const grain = (r - 0.5) * 34 + (r > 0.985 ? 38 : 0) - (r < 0.02 ? 30 : 0);
    d[i] = Math.max(0, Math.min(255, d[i] + grain));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + grain));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + grain + 2));
  }
  ctx.putImageData(img, 0, 0);
  if (!plain) {
    // Rubbered-in racing line, darker in the middle of the track
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0.1, "rgba(12,12,15,0)"); g.addColorStop(0.35, "rgba(12,12,15,.32)");
    g.addColorStop(0.65, "rgba(12,12,15,.32)"); g.addColorStop(0.9, "rgba(12,12,15,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Tyre streaks along the track
    for (let i = 0; i < 70; i += 1) {
      ctx.fillStyle = `rgba(8,8,10,${0.05 + Math.random() * 0.08})`;
      ctx.fillRect(220 + Math.random() * 580, Math.random() * H, 4 + Math.random() * 14, 80 + Math.random() * 420);
    }
    // A few repair seams across the track
    for (let i = 0; i < 3; i += 1) { ctx.fillStyle = "rgba(20,20,24,.35)"; ctx.fillRect(0, Math.random() * H, W, 3); }
    // White edge lines
    ctx.fillStyle = "#f2f2f2";
    ctx.fillRect(10, 0, 24, H); ctx.fillRect(W - 34, 0, 24, H);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 16;
  texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

export function armcoTexture() {
  return canvasTexture(128, (ctx, size) => {
    ctx.fillStyle = "#6f8a5a"; ctx.fillRect(0, 0, size, size);
    // Two steel rails with a post every 4 m (one texture repeat)
    for (const y of [size * 0.22, size * 0.5]) {
      const g = ctx.createLinearGradient(0, y, 0, y + size * 0.2);
      g.addColorStop(0, "#f2f3f5"); g.addColorStop(0.5, "#a9adb3"); g.addColorStop(1, "#dfe2e6");
      ctx.fillStyle = g; ctx.fillRect(0, y, size, size * 0.2);
    }
    ctx.fillStyle = "#3a3d42"; ctx.fillRect(0, size * 0.2, 6, size * 0.8);
  });
}

export function fenceTexture() {
  const texture = canvasTexture(64, (ctx, size) => {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(120,125,132,1)"; ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + size, 0); ctx.lineTo(i, size); ctx.stroke();
    }
    ctx.fillStyle = "#4a4d52"; ctx.fillRect(0, 0, 4, size); ctx.fillRect(0, 0, size, 3);
  });
  return texture;
}

export function labelSprite(text, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 128; canvas.height = 48;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(10,10,16,.85)";
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 10, 48);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 30px 'Titillium Web', system-ui";
  ctx.fillText(text, 20, 35);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Constant size on screen, so every car can be found from any distance.
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, sizeAttenuation: false }));
  sprite.scale.set(0.075, 0.028, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** Track centre line in scene coordinates: X east, Y up, Z south. */
export function trackPoints(track, exaggerate) {
  return track.x.map((x, i) => new THREE.Vector3(x, track.z[i] * exaggerate, -track.y[i]));
}

export function buildTrack(points, corners) {
  const group = new THREE.Group();
  const n = points.length;
  const left = [];
  const normals = [];
  for (let i = 0; i < n; i += 1) {
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    const tangent = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
    normals.push(normal);
    left.push(normal);
  }
  let along = 0;
  const vs = points.map((p, i) => { if (i) along += p.distanceTo(points[i - 1]); return along; });
  // uSpan: map the texture once across the ribbon and every uSpan metres along it.
  // include: which segments to draw (all by default).
  const ribbon = (inner, outer, lift, colorFn, uSpan = 0, include = null) => {
    const positions = [];
    const uvs = [];
    const colors = [];
    const index = [];
    for (let i = 0; i <= n; i += 1) {
      const k = i % n;
      const p = points[k];
      const nn = normals[k];
      positions.push(p.x + nn.x * inner, p.y + lift, p.z + nn.z * inner, p.x + nn.x * outer, p.y + lift, p.z + nn.z * outer);
      const c = new THREE.Color(colorFn(k));
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
      const v = (i === n ? along + points[0].distanceTo(points[n - 1]) : vs[k]) / (uSpan || 8);
      if (uSpan) uvs.push(0, v, 1, v); else uvs.push(inner / 8, v, outer / 8, v);
      if (i < n && (!include || include(k))) {
        const j = i * 2;
        index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  const half = TRACK_WIDTH / 2;
  // Polygon offset keeps the track drawn on top of the terrain where the two nearly touch.
  const mat = (opts = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...opts });

  // Asphalt with a rubbered racing line and white edge lines painted in the texture
  const asphalt = new THREE.Mesh(ribbon(-half, half, 0.06, () => "#ffffff", 13), mat({ map: asphaltTexture(), roughness: 0.82 }));
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // Kerbs near corners, white lines elsewhere
  const nearCorner = new Array(n).fill(false);
  for (const corner of corners) {
    let best = 0; let bestD = Infinity;
    points.forEach((p, i) => { const d = (p.x - corner.x) ** 2 + (p.z + corner.y) ** 2; if (d < bestD) { bestD = d; best = i; } });
    for (let o = -6; o <= 6; o += 1) nearCorner[(best + o + n) % n] = true;
  }
  const kerbAt = (k) => nearCorner[k] && nearCorner[(k + 1) % n];
  const kerbMap = canvasTexture(128, (ctx, size) => {
    ctx.fillStyle = "#d80a05"; ctx.fillRect(0, 0, size, size / 2);
    ctx.fillStyle = "#f4f4f4"; ctx.fillRect(0, size / 2, size, size / 2);
    // Grit, wear and rubber marks so they don't look like flat plastic
    for (let i = 0; i < 900; i += 1) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * 0.12})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    // Rubber laid down on the inner edge (solid steps: soft gradients band on iPhones)
    for (let k = 0; k < 5; k += 1) { ctx.fillStyle = `rgba(20,20,20,${0.3 - k * 0.06})`; ctx.fillRect(k * 8, 0, 8, size); }
    // Ridges across each stripe
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    for (let y = 0; y < size; y += 16) ctx.fillRect(0, y + 13, size, 3);
  });
  const kerbMat = mat({ map: kerbMap, roughness: 0.6, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  // Raised kerbs: a cross-section that rises from the track edge, with ridged stripes
  // and a sloped outer face, so they catch the light and cast a little shadow.
  const kerbProfile = (side) => {
    const prof = [[-0.3, 0.07], [0.15, 0.1], [0.5, 0.16], [1.1, 0.18], [1.4, 0.06]];
    const positions = []; const uvs = []; const colors = []; const index = [];
    const m = prof.length;
    for (let i = 0; i <= n; i += 1) {
      const k = i % n; const p = points[k]; const nn = normals[k];
      const v = (i === n ? along + points[0].distanceTo(points[n - 1]) : vs[k]) / 3;
      prof.forEach(([o, h], j) => {
        const off = side * (half + o);
        positions.push(p.x + nn.x * off, p.y + h, p.z + nn.z * off);
        uvs.push(j / (m - 1), v); colors.push(1, 1, 1);
      });
      if (i < n && kerbAt(k)) {
        for (let j = 0; j < m - 1; j += 1) {
          const a = i * m + j; const b = a + 1; const c = a + m; const d = c + 1;
          if (side > 0) index.push(a, b, c, b, d, c); else index.push(a, c, b, b, c, d);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(index); g.computeVertexNormals();
    return g;
  };
  for (const side of [1, -1]) {
    const kerb = new THREE.Mesh(kerbProfile(side), kerbMat);
    kerb.receiveShadow = true; kerb.castShadow = false;
    group.add(kerb);
  }
  // Gravel traps at corners, grass verges on the straights, with a tarmac strip by the track
  const runoff = (k) => (nearCorner[k] ? "#c9b48a" : "#5f8f48");
  const gravelMap = canvasTexture(128, (ctx, size) => noise(ctx, size, "#ffffff", 160, 3000));
  group.add(new THREE.Mesh(ribbon(half + 2, half + 14, 0.04, runoff), mat({ map: gravelMap })));
  group.add(new THREE.Mesh(ribbon(-half - 14, -half - 2, 0.04, runoff), mat({ map: gravelMap })));
  const verge = asphaltTexture(true);
  group.add(new THREE.Mesh(ribbon(half - 0.1, half + 2, 0.05, () => "#9a9aa2", 24), mat({ map: verge })));
  group.add(new THREE.Mesh(ribbon(-half - 2, -half + 0.1, 0.05, () => "#9a9aa2", 24), mat({ map: verge })));
  // Barriers
  const wallGeometry = (offset, bottom, top) => {
    const positions = [];
    const uvs = [];
    const index = [];
    for (let i = 0; i <= n; i += 1) {
      const k = i % n;
      const p = points[k];
      const nn = normals[k];
      positions.push(p.x + nn.x * offset, p.y + bottom, p.z + nn.z * offset, p.x + nn.x * offset, p.y + top, p.z + nn.z * offset);
      const v = (i === n ? along + points[0].distanceTo(points[n - 1]) : vs[k]) / 4;
      uvs.push(v, 0, v, (top - bottom) / 4);
      if (i < n) { const j = i * 2; index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  const armco = new THREE.MeshStandardMaterial({ map: armcoTexture(), roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide });
  const fence = new THREE.MeshStandardMaterial({ map: fenceTexture(), alphaTest: 0.4, alphaToCoverage: true, transparent: false, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 });
  // Tyre walls in front of the barriers at the corners: stacks of tyres with red and white belts
  const tyreTex = canvasTexture(128, (ctx, size) => {
    ctx.fillStyle = "#0c0c0e"; ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const cx = col * 32 + 16 + (row % 2) * 0; const cy = row * 32 + 16;
        const g = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, 15);
        g.addColorStop(0, "#3a3a3e"); g.addColorStop(1, "#151517");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#050506"; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = "#d81e1e"; ctx.fillRect(0, 40, size, 14);
    ctx.fillStyle = "#f2f2f2"; ctx.fillRect(0, 104, size, 10);
  });
  tyreTex.wrapS = THREE.RepeatWrapping; tyreTex.wrapT = THREE.ClampToEdgeWrapping;
  const tyreMat = new THREE.MeshStandardMaterial({ map: tyreTex, roughness: 0.9, side: THREE.DoubleSide });
  const tyreWall = (offset) => {
    const positions = []; const uvs = []; const index = [];
    const prof = [[0, -0.2], [0, 1.0], [0.8, 1.0], [0.8, -0.2]];
    const sgn = Math.sign(offset);
    for (let i = 0; i <= n; i += 1) {
      const k = i % n; const p = points[k]; const nn = normals[k];
      const v = (i === n ? along + points[0].distanceTo(points[n - 1]) : vs[k]) / 3.2;
      prof.forEach(([o, h], j) => {
        const off = offset - sgn * 0.85 + sgn * o;
        positions.push(p.x + nn.x * off, p.y + h, p.z + nn.z * off);
        uvs.push(v, j === 1 || j === 2 ? 1 : 0);
      });
      if (i < n && nearCorner[k] && nearCorner[(k + 1) % n]) {
        for (let j = 0; j < 3; j += 1) { const a = i * 4 + j; const b = a + 1; const c = a + 4; const d = c + 1; index.push(a, c, b, b, c, d); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index); g.computeVertexNormals();
    const m = new THREE.Mesh(g, tyreMat); m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  for (const offset of [half + 14, -half - 14]) {
    group.add(tyreWall(offset));
    const w = new THREE.Mesh(wallGeometry(offset, -0.5, 1.1), armco);
    w.receiveShadow = true;
    group.add(w);
    group.add(new THREE.Mesh(wallGeometry(offset, 1.1, 4.6), fence));
  }

  // Pit building on one side of the main straight, grandstands on the other
  const straight = [];
  for (let i = -28; i <= 6; i += 1) straight.push((i + n) % n);
  const pitMat = material("#e9e9ee", { metalness: 0.1, roughness: 0.7 });
  const glass = material("#2b3d55", { metalness: 0.6, roughness: 0.2 });
  for (let j = 0; j < straight.length - 1; j += 2) {
    const k = straight[j];
    const p = points[k];
    const q = points[straight[j + 1]];
    const nn = normals[k];
    const yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const len = p.distanceTo(q) * 2 + 0.5;
    const pit = box(16, 9, len, pitMat);
    pit.position.set(p.x - nn.x * (half + 26), p.y + 4.5, p.z - nn.z * (half + 26));
    pit.rotation.y = yaw;
    pit.userData.pitBuilding = true;
    group.add(pit);
    const win = box(16.2, 2, len, glass);
    win.position.set(pit.position.x, p.y + 6.5, pit.position.z);
    win.rotation.y = yaw;
    win.userData.pitBuilding = true;
    group.add(win);
  }

  // Gantry over the start line
  const p0 = points[0];
  const n0 = normals[0];
  // Slim gantry over the start line with a light panel
  const steel = material("#9aa3b2", { metalness: 0.7, roughness: 0.35 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7, 10), steel);
    post.position.set(p0.x + n0.x * side * (half + 3), p0.y + 3.5, p0.z + n0.z * side * (half + 3));
    group.add(post);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, TRACK_WIDTH + 6, 10).rotateZ(Math.PI / 2), steel);
  beam.position.set(p0.x, p0.y + 6.8, p0.z);
  beam.rotation.y = Math.atan2(n0.x, n0.z) - Math.PI / 2;
  group.add(beam);
  const panel = box(4, 0.7, 0.25, material("#14161c", { roughness: 0.4 }));
  panel.position.set(p0.x, p0.y + 6.3, p0.z);
  panel.rotation.y = Math.atan2(n0.x, n0.z) + Math.PI / 2;
  group.add(panel);
  group.userData.gantry = [...group.children.slice(-4)];
  return group;
}

/** Rolling grass terrain that follows the track's hills and sits just under it. */
export function buildTerrain(points, grassMap) {
  const sample = points.filter((_, i) => i % 4 === 0);
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const p of points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const margin = Math.max(maxX - minX, maxZ - minZ) * 0.6 + 400;
  minX -= margin; maxX += margin; minZ -= margin; maxZ += margin;
  const minY = Math.min(...points.map((p) => p.y));
  // Grid of every track point, to find the track near any spot precisely.
  const cell = 40; const grid = new Map();
  points.forEach((p) => { const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); });
  const heightAt = (x, z) => {
    let wsum = 0; let hsum = 0;
    for (const p of sample) {
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2 + 1;
      const w = 1 / (d2 * d2);
      wsum += w; hsum += w * p.y;
    }
    // Nearest track point, and the lowest track within 70 m: the grass must stay
    // under the tarmac everywhere, or it shows through the track.
    let nearest = Infinity; let nearestY = 0; let lowNear = Infinity;
    const cx = Math.floor(x / cell); const cz = Math.floor(z / cell);
    for (let dx = -2; dx <= 2; dx += 1) for (let dz = -2; dz <= 2; dz += 1) {
      for (const p of grid.get(`${cx + dx},${cz + dz}`) || []) {
        const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d2 < nearest) { nearest = d2; nearestY = p.y; }
        if (d2 < 70 * 70) lowNear = Math.min(lowNear, p.y);
      }
    }
    if (nearest === Infinity) for (const p of sample) { const d2 = (p.x - x) ** 2 + (p.z - z) ** 2; if (d2 < nearest) { nearest = d2; nearestY = p.y; } }
    if (lowNear < Infinity) nearestY = Math.min(nearestY, lowNear + 0.4);
    const d = Math.sqrt(nearest);
    const far = hsum / wsum;
    // Hug the track closely, then flatten out away from it.
    const t = Math.min(1, Math.max(0, (d - 25) / 160));
    const h = nearestY * (1 - t) + far * t;
    const edge = Math.min(1, Math.max(0, (d - 400) / 1200));
    // Rolling countryside that grows away from the track
    const swell = Math.min(1, Math.max(0, (d - 90) / 600));
    const hills = (Math.sin(x / 170) * Math.cos(z / 210) * 0.6 + Math.sin(x / 61 + z / 83) * 0.25 + Math.cos(z / 47 - x / 120) * 0.15) * 38 * swell;
    return h * (1 - edge) + minY * edge + Math.max(-6, hills) - (d < 70 ? 1.6 : 0.6);
  };
  const segments = 200;
  const geometry = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  geometry.computeVertexNormals();
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, pos.getX(i) / 30, pos.getZ(i) / 30);
  // Patchy grass: several greens and a few dry patches so the ground has texture from far away
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(); const lush = new THREE.Color("#3b7330"); const light = new THREE.Color("#5b8f3f"); const dry = new THREE.Color("#8c9a52");
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i); const z = pos.getZ(i);
    const n1 = Math.sin(x / 37 + Math.cos(z / 53)) * 0.5 + 0.5;
    const n2 = Math.sin(z / 29 - x / 71) * 0.5 + 0.5;
    c.copy(lush).lerp(light, n1 * 0.8);
    if (n2 > 0.86) c.lerp(dry, (n2 - 0.86) * 4);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  // Drawn a little behind everything else, so the tarmac always wins where they meet.
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, map: grassMap, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }));
  mesh.receiveShadow = true;
  return { mesh, heightAt };
}

// Tree shapes: layered, slightly irregular crowns, darker underneath and inside
function shadeCrown(geo, seed, smooth = false) {
  const p = geo.attributes.position; const n = p.count;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  const colors = new Float32Array(n * 3);
  let r = seed;
  const rand = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < n; i += 1) {
    const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i);
    // Corners in the same place move together, so a smooth crown has no cracks
    if (smooth) r = 1 + Math.abs(Math.round(x * 50) * 73856093 ^ Math.round(y * 50) * 19349663 ^ Math.round(z * 50) * 83492791) % 2147483645;
    const j = 1 + (rand() - 0.5) * 0.16;
    p.setXYZ(i, x * j, y + (rand() - 0.5) * 0.25, z * j);
    const h = (y - min.y) / Math.max(0.001, max.y - min.y);
    const k = 0.55 + 0.45 * h; // darker at the bottom, like self-shadowing
    colors[i * 3] = k; colors[i * 3 + 1] = k; colors[i * 3 + 2] = k;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (!smooth) geo.computeVertexNormals(); // the round shapes come with smooth ones
  return geo;
}
function pineShape() {
  const layers = [];
  for (let k = 0; k < 5; k += 1) {
    const r = 3.4 - k * 0.62; const h = 4.2 - k * 0.35;
    layers.push(new THREE.ConeGeometry(r, h, 11, 1, true).translate(0, -4.5 + k * 2.3, 0));
  }
  return shadeCrown(THREE.mergeGeometries(layers.map((g) => g.toNonIndexed ? g : g)), 7);
}
function broadShape(smooth) {
  const blobs = [[0, 0.6, 0, 3.4], [2.2, -0.2, 0.6, 2.6], [-2.0, 0, -0.8, 2.7], [0.4, -0.4, 2.1, 2.5], [-0.6, -0.1, -2.2, 2.4], [0.3, 2.3, -0.2, 2.3]];
  const at = (detail) => shadeCrown(THREE.mergeGeometries(blobs.map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, detail).translate(x, y, z))), 11, smooth);
  const full = at(2);
  full.userData.simple = at(1); // a quarter of the triangles, for trees far away (see tidy.js)
  return full;
}

export function buildTrees(points, heightAt, count, { classic = false, smooth = false, light = false } = {}) {
  const group = new THREE.Group();
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const p of points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const pad = 320;
  // classic: the original simple trees (kept for Monaco, which stays as it was)
  const leaf = classic
    ? new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, flatShading: true })
    : new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.92, vertexColors: true });
  const crowns = classic ? [
    new THREE.InstancedMesh(THREE.mergeGeometries([new THREE.ConeGeometry(3.2, 12, 8), new THREE.ConeGeometry(2.4, 7, 8).translate(0, 4.5, 0)]), leaf, count),
    new THREE.InstancedMesh(new THREE.IcosahedronGeometry(4.2, 1), leaf, count),
  ] : [
    new THREE.InstancedMesh(pineShape(), leaf, count),
    new THREE.InstancedMesh(light ? broadShape(smooth).userData.simple : broadShape(smooth), leaf, count),
  ];
  const bark = new THREE.MeshStandardMaterial({ color: "#4d3520", roughness: 1 });
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.55, 4, 7);
  // One trunk set per kind, so thinning one kind of tree never leaves bare trunks
  const trunks = [new THREE.InstancedMesh(trunkGeo, bark, count), new THREE.InstancedMesh(trunkGeo, bark, count)];
  const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const scale = new THREE.Vector3(); const at = new THREE.Vector3();
  const color = new THREE.Color();
  const placedOf = [0, 0];
  let placed = 0; let tries = 0;
  const up = new THREE.Vector3(0, 1, 0);
  // Trees grow in clumps away from the track.
  const clumps = Array.from({ length: 40 }, () => [minX - pad + Math.random() * (maxX - minX + 2 * pad), minZ - pad + Math.random() * (maxZ - minZ + 2 * pad)]);
  while (placed < count && tries < count * 30) {
    tries += 1;
    let x; let z;
    if (Math.random() < 0.7) {
      const c = clumps[Math.floor(Math.random() * clumps.length)];
      x = c[0] + (Math.random() - 0.5) * 220; z = c[1] + (Math.random() - 0.5) * 220;
    } else {
      x = minX - pad + Math.random() * (maxX - minX + 2 * pad);
      z = minZ - pad + Math.random() * (maxZ - minZ + 2 * pad);
    }
    let near = Infinity;
    for (let i = 0; i < points.length; i += 3) near = Math.min(near, (points[i].x - x) ** 2 + (points[i].z - z) ** 2);
    if (near < 48 * 48) continue;
    const kind = Math.random() < 0.55 ? 0 : 1;
    const s = 0.75 + Math.random() * 0.7;
    const y = heightAt(x, z);
    q.setFromAxisAngle(up, Math.random() * Math.PI * 2);
    scale.set(s, s * (kind ? 0.8 + Math.random() * 0.4 : classic ? 1 : 0.9 + Math.random() * 0.35), s);
    m.compose(at.set(x, y + 2 * s, z), q, scale); trunks[kind].setMatrixAt(placedOf[kind], m);
    m.compose(at.set(x, y + (kind ? 7 : 9) * s, z), q, scale);
    crowns[kind].setMatrixAt(placedOf[kind], m);
    const lift = classic ? 0 : 0.03;
    color.setHSL(kind ? 0.22 + Math.random() * 0.08 : 0.3 + Math.random() * 0.04, 0.45 + Math.random() * 0.2, kind ? 0.2 + lift + Math.random() * 0.12 : 0.14 + lift + Math.random() * 0.06);
    crowns[kind].setColorAt(placedOf[kind], color);
    placedOf[kind] += 1;
    placed += 1;
  }
  crowns.forEach((c, i) => { c.count = placedOf[i]; c.castShadow = !light; c.receiveShadow = !classic; if (c.instanceColor) c.instanceColor.needsUpdate = true; });
  trunks.forEach((t, i) => { t.count = placedOf[i]; });
  // Children: [pine crowns, broadleaf crowns, pine trunks, broadleaf trunks]
  group.add(...crowns, ...trunks);
  group.userData.syncTrunks = () => { trunks[0].count = crowns[0].count; trunks[1].count = crowns[1].count; };
  return group;
}

/** Fast nearest-track-point lookup on a 25 m grid. */
export function makeLocator(points) {
  const cell = 25;
  const grid = new Map();
  points.forEach((p, i) => {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  });
  return (x, z) => {
    const cx = Math.floor(x / cell);
    const cz = Math.floor(z / cell);
    let best = -1; let bestD = Infinity;
    for (let r = 1; r <= 4 && best < 0; r += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dz = -r; dz <= r; dz += 1) {
          for (const i of grid.get(`${cx + dx},${cz + dz}`) || []) {
            const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2;
            if (d < bestD) { bestD = d; best = i; }
          }
        }
      }
    }
    if (best < 0) {
      points.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bestD) { bestD = d; best = i; } });
    }
    return best;
  };
}

export function interp(xs, ys, x) {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0; let hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  const f = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + (ys[hi] - ys[lo]) * f;
}


/** WebGL renderer with the same look on phones and computers. */
export function createRenderer(canvas, mobile) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  // Phones start at 2x (sharp on a 3x screen, far lighter than 3x); the race game lowers it further if frames drop.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.72;
  return renderer;
}

let blobTexture = null;
/** A soft dark patch under a car, so it sits on the track even far from the sun's shadow. */
export function contactShadow() {
  if (!blobTexture) {
    // Built pixel by pixel: canvas gradients give coloured grain on iPhone.
    const size = 128; const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
      const d = Math.min(1, Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2));
      const a = d < 0.5 ? 0.92 - (0.25 * d) / 0.5 : 0.67 * (1 - (d - 0.5) / 0.5) ** 1.5;
      data[(y * size + x) * 4 + 3] = Math.round(255 * a);
    }
    blobTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    blobTexture.magFilter = THREE.LinearFilter; blobTexture.minFilter = THREE.LinearMipmapLinearFilter; blobTexture.generateMipmaps = true;
    blobTexture.needsUpdate = true;
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.3, 7.0).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blobTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10 }),
  );
  mesh.position.y = 0.03;
  mesh.renderOrder = 1;
  return mesh;
}

/** A ring of distant hills and mountains around the circuit, fading into the haze. */
export function buildHorizon(center, radius, baseY) {
  const group = new THREE.Group();
  const layers = [
    { r: radius + 1400, h: 160, color: "#4f6e4a", seed: 1 },
    { r: radius + 2600, h: 420, color: "#6d8196", seed: 2 },
  ];
  for (const layer of layers) {
    const segments = 160;
    const positions = [];
    const index = [];
    for (let i = 0; i <= segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      const n = Math.sin(a * 3 + layer.seed) * 0.35 + Math.sin(a * 7 + layer.seed * 2) * 0.25 + Math.sin(a * 17 + layer.seed * 5) * 0.12 + 0.55;
      const h = layer.h * Math.max(0.15, n);
      const x = center.x + Math.cos(a) * layer.r;
      const z = center.z + Math.sin(a) * layer.r;
      positions.push(x, baseY - 40, z, x, baseY + h, z);
      if (i < segments) { const j = i * 2; index.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: layer.color, side: THREE.DoubleSide, flatShading: true }));
    group.add(mesh);
  }
  return group;
}
