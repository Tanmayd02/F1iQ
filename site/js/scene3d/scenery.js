// Sky, sunlight and trackside details for the 3D view: grid slots, start line,
// tyre walls, billboards and grandstands at the big corners.
// Billboards carry generic text only, no real sponsors.
import * as THREE from "../../vendor/three.min.js";

const TRACK_WIDTH = 13;
const HALF = TRACK_WIDTH / 2;

function canvasTex(w, h, paint, repeat = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

/** Physical sky, sunlight with shadows and an environment map made from the sky. */
export function skyAndLight(scene, renderer, { mobile }) {
  const sky = new THREE.Sky();
  sky.scale.setScalar(10000);
  const u = sky.material.uniforms;
  u.turbidity.value = 2.5;
  u.rayleigh.value = 2.2;
  u.mieCoefficient.value = 0.0025;
  u.mieDirectionalG.value = 0.82;
  const elevation = THREE.MathUtils.degToRad(36);
  const azimuth = THREE.MathUtils.degToRad(145);
  const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - elevation, azimuth);
  u.sunPosition.value.copy(sunDirection);
  scene.add(sky);
  scene.userData.sky = sky;

  // Image based lighting from the same sky, so paint and glass pick up its colours.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Sky();
  envSky.scale.setScalar(1000);
  Object.entries(u).forEach(([k, v]) => { envSky.material.uniforms[k].value = v.value?.clone ? v.value.clone() : v.value; });
  envScene.add(envSky);
  // A green ground half so reflections below the horizon are grass, not sky.
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#3e5d30" }));
  ground.position.y = -2;
  envScene.add(ground);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.15;
  pmrem.dispose();

  scene.fog = new THREE.Fog("#aac6e2", 600, 4200);
  scene.add(new THREE.HemisphereLight("#cfe4ff", "#4a6a35", 0.14));
  const sun = new THREE.DirectionalLight("#fff1d8", 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.03;
  const size = 70;
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 800 });
  scene.add(sun);
  scene.add(sun.target);
  return { sun, sunDirection, sky };
}

function frames(points) {
  const n = points.length;
  return points.map((p, i) => {
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    const tangent = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    return { p, tangent, normal: new THREE.Vector3(-tangent.z, 0, tangent.x) };
  });
}

/** Signed turn at each point: positive turns towards +normal. */
function curvature(f, i, span = 3) {
  const n = f.length;
  const a = f[(i - span + n) % n].tangent;
  const b = f[(i + span) % n].tangent;
  return a.x * b.z - a.z * b.x;
}

const BOARD_TEXT = [
  ["F1IQ", "#e10600", "#ffffff"], ["RACE DATA", "#15151e", "#ffffff"], ["LAP TIMES", "#ffffff", "#15151e"],
  ["PIT WALL", "#1e5bc6", "#ffffff"], ["SECTOR 1", "#ffd23f", "#15151e"], ["TYRES", "#00a19c", "#ffffff"],
  ["FULL THROTTLE", "#15151e", "#ffd23f"], ["F1IQ", "#ffffff", "#e10600"],
];

function boardAtlas() {
  return canvasTex(512, 64 * BOARD_TEXT.length, (ctx, w) => {
    BOARD_TEXT.forEach(([text, bg, fg], i) => {
      ctx.fillStyle = bg; ctx.fillRect(0, i * 64, w, 64);
      ctx.fillStyle = fg; ctx.font = "bold 44px 'Titillium Web', system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2, i * 64 + 34);
    });
  }, false);
}

function crowdTexture() {
  // Rows of seated fans, drawn small and varied: heads with hair or caps, shoulders and
  // shirts in team and summer colours, some arms up, a few empty seats and the odd flag.
  return canvasTex(1024, 1024, (ctx, size) => {
    const R = Math.random;
    const pick = (a) => a[Math.floor(R() * a.length)];
    ctx.fillStyle = "#3b4253"; ctx.fillRect(0, 0, size, size);
    const shirts = ["#d23b30", "#ff8a1e", "#f2f2f2", "#2f5fbf", "#f2c63c", "#1e9c8f", "#16181c", "#7a1f2b", "#3fa0e0", "#e85aa0", "#2d7a3a", "#9aa0aa", "#c9b79a", "#5a3d8a"];
    const skin = ["#f1c9a5", "#e0ac83", "#c68a5e", "#8d5a3b", "#5c3a24"];
    const hair = ["#1b1410", "#3a2a1c", "#6b4a2a", "#b08a4a", "#222", "#8a8a8a"];
    const row = 22;
    for (let y = 0; y < size; y += row) {
      ctx.fillStyle = "#2c3240"; ctx.fillRect(0, y + row - 4, size, 4); // seat backs
      ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fillRect(0, y + row - 4, size, 1);
      let block = pick(shirts); let left = 0;
      for (let x = 3 + (y / row % 2) * 5; x < size; x += 10 + R() * 1.5) {
        if (left <= 0) { block = pick(shirts); left = 2 + R() * 6; }
        left -= 1;
        if (R() < 0.08) continue; // empty seat
        const shirt = R() < 0.4 ? block : pick(shirts);
        const lean = (R() - 0.5) * 2; const up = R() * 2.5;
        const cx = x + lean; const top = y + 3 - up;
        // body, slightly darker at the bottom
        ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect(cx - 4, top + 8, 8, 10, [3, 3, 1, 1]); ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(cx - 4, top + 14, 8, 4);
        if (R() < 0.12) { // arms up, cheering
          ctx.strokeStyle = shirt; ctx.lineWidth = 2; ctx.beginPath();
          ctx.moveTo(cx - 3.5, top + 10); ctx.lineTo(cx - 6, top + 1); ctx.moveTo(cx + 3.5, top + 10); ctx.lineTo(cx + 6, top + 1); ctx.stroke();
        }
        // head with hair, a cap or a hat
        ctx.fillStyle = pick(skin); ctx.beginPath(); ctx.ellipse(cx, top + 5, 3, 3.4, 0, 0, Math.PI * 2); ctx.fill();
        const h = R();
        if (h < 0.22) { ctx.fillStyle = R() < 0.5 ? block : "#1d1f24"; ctx.fillRect(cx - 3.4, top + 1.2, 6.8, 2.2); ctx.fillRect(cx - 1, top + 2.6, 5.5, 1.1); }
        else if (h < 0.85) { ctx.fillStyle = pick(hair); ctx.beginPath(); ctx.ellipse(cx, top + 3, 3.2, 2, 0, Math.PI, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(cx + 1.4, top + 3, 1.6, 4.5); // shade on the head
        if (R() < 0.012) { ctx.fillStyle = block; ctx.fillRect(cx + 4, top - 9, 13, 8); ctx.fillStyle = "#ddd"; ctx.fillRect(cx + 4, top - 9, 1, 18); }
      }
    }
  });
}

/** A stepped grandstand with seats, a roof on posts and a back wall, facing the track. */
function grandstand(length, rows, crowd, mats) {
  const g = new THREE.Group();
  const depth = rows * 1.6;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let r = 0; r < rows; r += 1) { shape.lineTo(r * 1.6, 1 + r * 0.9); shape.lineTo((r + 1) * 1.6, 1 + r * 0.9); }
  shape.lineTo(depth, 0);
  const body = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  body.translate(0, 0, -length / 2);
  // Seats texture on the stepped top, plain concrete elsewhere
  const uv = body.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, body.attributes.position.getZ(i) / 38, (body.attributes.position.getX(i) + body.attributes.position.getY(i)) / 80);
  const stand = new THREE.Mesh(body, [mats.concrete, crowd]);
  stand.castShadow = true; stand.receiveShadow = true;
  g.add(stand);
  const top = 1 + rows * 0.9 + 4;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(depth + 3, 0.35, length + 2), mats.roof);
  roof.position.set(depth / 2 + 0.5, top, 0);
  roof.rotation.z = -0.06;
  roof.castShadow = true;
  g.add(roof);
  for (let z = -length / 2; z <= length / 2; z += 12) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, top, 0.35), mats.steel);
    post.position.set(depth, top / 2, z);
    g.add(post);
  }
  const backGeom = new THREE.BoxGeometry(0.3, top, length);
  const buv = backGeom.attributes.uv;
  for (let i = 0; i < buv.count; i += 1) buv.setX(i, buv.getX(i) * (length / 24));
  const back = new THREE.Mesh(backGeom, mats.back);
  back.position.set(depth + 0.15, top / 2, 0);
  g.add(back);
  return g;
}

/** Adds trackside details to the track group. */
export function decorate(group, points, corners, { mobile, lean = false }) {
  const f = frames(points);
  const n = f.length;
  const cumulative = [0];
  for (let i = 1; i < n; i += 1) cumulative.push(cumulative[i - 1] + points[i].distanceTo(points[i - 1]));
  const pointAt = (distanceBack) => {
    // Position and frame a given distance behind the start line.
    const total = cumulative[n - 1] + points[0].distanceTo(points[n - 1]);
    const d = ((total - distanceBack) % total + total) % total;
    let i = 0;
    while (i < n - 1 && cumulative[i + 1] < d) i += 1;
    const j = (i + 1) % n;
    const seg = (j === 0 ? total : cumulative[j]) - cumulative[i];
    const t = seg ? (d - cumulative[i]) / seg : 0;
    return { p: points[i].clone().lerp(points[j], t), tangent: f[i].tangent.clone().lerp(f[j].tangent, t).normalize(), normal: f[i].normal.clone().lerp(f[j].normal, t).normalize() };
  };
  const place = (mesh, at, side = 0, lift = 0) => {
    mesh.position.copy(at.p).addScaledVector(at.normal, side);
    mesh.position.y += lift;
    mesh.rotation.y = Math.atan2(at.tangent.x, at.tangent.z);
    return mesh;
  };

  // Chequered start line and the starting grid
  const chequer = canvasTex(128, 16, (ctx) => {
    for (let x = 0; x < 128; x += 8) for (let y = 0; y < 16; y += 8) { ctx.fillStyle = (x + y) % 16 ? "#111" : "#f2f2f2"; ctx.fillRect(x, y, 8, 8); }
  }, false);
  const paint = (w, l, map) => new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#ffffff", map, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
  const startLine = paint(TRACK_WIDTH, 1.2, chequer);
  startLine.userData.gridPaint = true;
  group.add(place(startLine, pointAt(0), 0, 0.075));
  const slotGeom = new THREE.BufferGeometry();
  const slotParts = [];
  for (let slot = 0; slot < 20; slot += 1) {
    const at = pointAt(8 + slot * 8);
    const side = slot % 2 ? 2.8 : -2.8;
    // A "U" shaped grid box: front bar and two short sides
    for (const [w, l, dx, dz] of [[3, 0.25, 0, 0], [0.2, 1.6, -1.4, -0.8], [0.2, 1.6, 1.4, -0.8]]) {
      const g = new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(dx, 0, dz);
      g.rotateY(Math.atan2(at.tangent.x, at.tangent.z));
      const pos = at.p.clone().addScaledVector(at.normal, side);
      g.translate(pos.x, pos.y + 0.075, pos.z);
      slotParts.push(g);
    }
  }
  if (slotParts.length) {
    const merged = THREE.mergeGeometries(slotParts);
    slotGeom.copy(merged);
    const slots = new THREE.Mesh(slotGeom, new THREE.MeshStandardMaterial({ color: "#f0f0f0", roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
    slots.userData.gridPaint = true;
    group.add(slots);
  }

  // Corners: find the point nearest each corner marker and which side is the outside.
  const cornerIdx = corners.map((corner) => {
    let best = 0; let bestD = Infinity;
    points.forEach((p, i) => { const d = (p.x - corner.x) ** 2 + (p.z + corner.y) ** 2; if (d < bestD) { bestD = d; best = i; } });
    return best;
  });

  // Tyre walls in front of the barrier on the outside of every corner
  const tyreSpacing = 0.75;
  const tyreSlots = [];
  for (const ci of cornerIdx) {
    const turn = curvature(f, ci);
    const outside = turn > 0 ? -1 : 1;
    for (let o = -5; o <= 5; o += 1) {
      const k = (ci + o + n) % n;
      const k2 = (k + 1) % n;
      const a = points[k]; const b = points[k2];
      const len = a.distanceTo(b);
      for (let s = 0; s < len; s += tyreSpacing) {
        const t = s / len;
        const p = a.clone().lerp(b, t);
        const nn = f[k].normal.clone().lerp(f[k2].normal, t).normalize();
        tyreSlots.push(p.addScaledVector(nn, outside * (HALF + 13.4)));
      }
    }
  }
  const stack = mobile ? 2 : 3;
  const tyres = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.33, 0.33, 0.26, lean ? 8 : 10), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }), tyreSlots.length * stack);
  const m = new THREE.Matrix4(); const color = new THREE.Color();
  const belts = ["#e10600", "#f4f4f4", "#1e5bc6", "#f4f4f4"];
  let ti = 0;
  tyreSlots.forEach((p, i) => {
    for (let h = 0; h < stack; h += 1) {
      m.makeTranslation(p.x, p.y + 0.13 + h * 0.27, p.z);
      tyres.setMatrixAt(ti, m);
      // Rows of black tyres with a coloured belt on top
      tyres.setColorAt(ti, color.set(h === stack - 1 ? belts[Math.floor(i / 4) % belts.length] : "#1a1a1c"));
      ti += 1;
    }
  });
  // Thousands of tyres: drawing them into the shadow map cost more than the cars, so they only receive shadows
  tyres.castShadow = !lean;
  tyres.receiveShadow = true;
  group.add(tyres);

  // Billboards on the straights, facing the track
  const atlas = boardAtlas();
  const boardGeom = (row) => {
    const g = new THREE.PlaneGeometry(9, 1.6);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / BOARD_TEXT.length);
    return g;
  };
  const boardMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.5, side: THREE.DoubleSide });
  const legMat = new THREE.MeshStandardMaterial({ color: "#2a2c30", roughness: 0.6 });
  const step = mobile ? 6 : 3;
  let row = 0;
  for (let i = 0; i < n; i += step) {
    if (Math.abs(curvature(f, i, 4)) > 0.05) continue;
    for (const side of [-1, 1]) {
      if ((i / step + (side > 0 ? 1 : 0)) % 2) continue;
      const at = f[i];
      const board = new THREE.Mesh(boardGeom(row % BOARD_TEXT.length), boardMat);
      row += 1;
      board.position.copy(at.p).addScaledVector(at.normal, side * (HALF + 15.2));
      board.position.y += 3.1;
      board.rotation.y = Math.atan2(at.tangent.x, at.tangent.z) + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      board.castShadow = true;
      group.add(board);
      for (const dx of [-3.6, 3.6]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.3, 0.15), legMat);
        leg.position.copy(board.position).addScaledVector(at.tangent, dx);
        leg.position.y -= 1.9;
        group.add(leg);
      }
    }
  }

  // Grandstands on the outside of the biggest corners
  const crowd = crowdTexture();
  const mats = {
    concrete: new THREE.MeshStandardMaterial({ color: "#9aa3b5", roughness: 0.9 }),
    // Back of the stands: steel cladding panels with a coloured band and generic branding
    back: new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.3, map: canvasTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = "#4a5468"; ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) { ctx.fillStyle = x % 32 ? "#525d73" : "#444e61"; ctx.fillRect(x, 0, 14, h); }
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, "#3d7bff"); g.addColorStop(0.5, "#8b5cf6"); g.addColorStop(1, "#19c3b3");
      ctx.fillStyle = g; ctx.fillRect(0, h * 0.18, w, h * 0.22);
      ctx.fillStyle = "#ffffff"; ctx.font = "bold 22px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("F1IQ", w * 0.25, h * 0.29); ctx.fillText("F1IQ", w * 0.75, h * 0.29);
    }) }),
    roof: new THREE.MeshStandardMaterial({ color: "#eef0f3", roughness: 0.5, metalness: 0.3 }),
    steel: new THREE.MeshStandardMaterial({ color: "#5d6068", roughness: 0.5, metalness: 0.6 }),
  };
  const crowdMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.95 });
  // Main grandstand opposite the pits, along the start straight
  for (let j = -26; j <= 4; j += 2) {
    const a = f[(j + n) % n]; const b = f[(j + 2 + n) % n];
    const stand = grandstand(a.p.distanceTo(b.p) + 0.4, 12, crowdMat, mats);
    const mid = a.p.clone().lerp(b.p, 0.5);
    stand.position.copy(mid).addScaledVector(a.normal, HALF + 19);
    stand.rotation.y = Math.atan2(-a.normal.z, a.normal.x);
    group.add(stand);
  }
  const ranked = cornerIdx.map((ci) => ({ ci, turn: Math.abs(curvature(f, ci, 4)) })).sort((a, b) => b.turn - a.turn).slice(0, mobile ? 3 : 6);
  for (const { ci } of ranked) {
    const at = f[ci];
    const outside = curvature(f, ci) > 0 ? -1 : 1;
    const stand = grandstand(60, 10, crowdMat, mats);
    stand.position.copy(at.p).addScaledVector(at.normal, outside * (HALF + 20));
    // Face the track: local +X points away from it.
    const away = at.normal.clone().multiplyScalar(outside);
    stand.rotation.y = Math.atan2(-away.z, away.x);
    group.add(stand);
  }
  group.userData.standMats = mats; // so a circuit's theme can restyle the stands
}
