// Rain in the 3D race view: falling drops, spray behind the cars, a dark shining road with puddles, and on the
// highest level a real mirror of the cars in it. How wet it is comes from analysis/weather.js.
import * as THREE from "../../vendor/three.min.js";

const BOX = 44; // metres of rain around the camera

/** Falling rain, moved entirely by the graphics card: each streak wraps round a box that travels with the camera. */
function buildDrops(count) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new Float32Array(count * 4);
  for (let i = 0; i < place.length; i += 1) place[i] = Math.random();
  g.setAttribute("place", new THREE.InstancedBufferAttribute(place, 4));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, eye: { value: new THREE.Vector3() }, rush: { value: new THREE.Vector3() }, tint: { value: new THREE.Color("#c4d0de") }, strength: { value: 0 } },
    vertexShader: `attribute vec4 place; uniform float time; uniform vec3 eye; uniform vec3 rush; varying float vFade;
      void main() {
        float speed = 9.0 + place.w * 3.0;
        vec3 size = vec3(${BOX}.0, 26.0, ${BOX}.0);
        vec3 p = place.xyz * size - vec3(0.0, speed * time, 0.0);
        p = mod(p - eye, size) - size * 0.5; // around the camera
        vec3 fall = vec3(0.0, -speed, 0.0) - rush; // how it moves as seen from a moving camera
        vec3 along = fall * 0.032;
        float l = length(along); along *= min(1.0, 1.3 / l);
        vec3 side = normalize(cross(along, p)) * (0.0022 + 0.0007 * length(p));
        vec3 w = eye + p + along * position.y + side * position.x;
        vFade = smoothstep(1.2, 4.0, length(p)) * (1.0 - smoothstep(14.0, 22.0, length(p)));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: "uniform vec3 tint; uniform float strength; varying float vFade; void main() { gl_FragColor = vec4(tint, vFade * strength);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6;
  return mesh;
}

const PUFFS = 26; // for each car
/** Clouds of spray that hang where the cars have just been. */
function buildSpray(cars) {
  const count = cars * PUFFS;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const puff = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); // x, y, z, size
  const thick = new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("puff", puff); g.setAttribute("thick", thick); g.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { tint: { value: new THREE.Color("#c9d2db") } },
    vertexShader: `attribute vec4 puff; attribute float thick; varying vec2 vAt; varying float vThick;
      void main() { vAt = position.xy; vec4 c = viewMatrix * vec4(puff.xyz, 1.0); vThick = thick * smoothstep(1.5, 5.0, -c.z);
        c.xy += position.xy * puff.w; gl_Position = projectionMatrix * c; }`,
    fragmentShader: "uniform vec3 tint; varying vec2 vAt; varying float vThick; void main() { float d = 1.0 - min(1.0, length(vAt)); gl_FragColor = vec4(tint, vThick * d * d * (3.0 - 2.0 * d));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
  });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5;
  return { mesh, puff, thick };
}

/** Same answer every time for the same number, so a paused picture holds still. */
const fixed = (n) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };

/**
 * Where a car's puffs are at one moment of the race. at(t) gives [x, z] of the car, so the spray follows its real path.
 * Each entry: [x, z, height, size, thickness 0-1]. Exported for the tests.
 */
export function sprayPuffs(at, t, { kmh, wet, seed = 0 }) {
  const strength = Math.min(1, Math.max(0, (kmh - 70) / 170)) * Math.min(1, Math.max(0, (wet - 0.08) * 2.2));
  if (!strength) return [];
  const life = 1.1; const out = []; const beat = t / life;
  for (let i = 0; i < PUFFS; i += 1) {
    const cycle = beat + i / PUFFS; const age = cycle - Math.floor(cycle); const id = Math.floor(cycle) * PUFFS + i + seed * 977;
    const p = at(t - age * life - 0.03);
    if (!p) continue;
    const spread = (fixed(id) - 0.5) * (1.7 + age * 3.2);
    const [dx, dz] = [fixed(id + 0.31) - 0.5, fixed(id + 0.67) - 0.5];
    out.push([p[0] + spread * (dx > 0 ? 1 : -1) * 0.7 + dx, p[1] + spread * 0.7 + dz, 0.25 + age * (1.6 + fixed(id + 0.5) * 1.6), 0.5 + age * 3.1, strength * 0.6 * Math.min(1, age * 7) * (1 - age) ** 1.3]);
  }
  return out;
}

/** Makes the road and its edges darken, shine and gather puddles. One shared set of numbers drives them all. */
function wetten(trackGroup, shared) {
  const road = trackGroup.children[0].material; // buildTrack adds the asphalt first
  const done = new Set();
  trackGroup.traverse((m) => {
    const mat = m.material;
    if (!m.isMesh || !mat?.isMeshStandardMaterial || !mat.vertexColors || done.has(mat)) return;
    done.add(mat);
    const isRoad = mat === road;
    if (isRoad) mat.defines = { ...mat.defines, WET_ROAD: 1 };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWetAt; varying vec4 vMirrorAt; uniform mat4 mirrorMatrix;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvec4 wetWorld = modelMatrix * vec4(transformed, 1.0); vWetAt = wetWorld.xyz; vMirrorAt = mirrorMatrix * wetWorld;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vWetAt; varying vec4 vMirrorAt; uniform float wet; uniform sampler2D mirror; uniform float mirrorOn; uniform vec4 mirrorPlane;
        float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wNoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }
        float puddle = 0.0;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
        #ifdef WET_ROAD
          puddle = smoothstep(0.62, 0.8, wNoise(vWetAt.xz * 0.11) * 0.65 + wNoise(vWetAt.xz * 0.5) * 0.35 + wet * 0.16) * smoothstep(0.2, 0.7, wet);
        #endif
        diffuseColor.rgb *= mix(1.0, 0.5, min(1.0, wet * 1.6)) * (1.0 - puddle * 0.35);`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        #ifdef WET_ROAD
          roughnessFactor = mix(roughnessFactor, 0.2 + 0.16 * wNoise(vWetAt.xz * 3.0), min(1.0, wet * 1.7)); roughnessFactor = mix(roughnessFactor, 0.05, puddle);
        #else
          roughnessFactor = mix(roughnessFactor, 0.5, min(1.0, wet * 1.5));
        #endif`)
        .replace("#include <opaque_fragment>", `
        #ifdef WET_ROAD
          // Under rain clouds the road mirrors grey, not the blue sky the reflections were made from
          outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.98, 1.0, 1.03), min(0.85, wet * 1.8));
          if (mirrorOn > 0.0 && wet > 0.02) {
            float off = abs(dot(vWetAt, mirrorPlane.xyz) - mirrorPlane.w); // the mirror is flat, the road is not
            float near = (1.0 - smoothstep(0.12, 0.7, off)) * mirrorOn;
            float graze = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
            float shine = min(1.0, wet * 1.7) * mix(0.3, 0.8, puddle) * (0.12 + 0.88 * graze) * near;
            vec2 ripple = (vec2(wNoise(vWetAt.xz * 7.0), wNoise(vWetAt.xz * 7.0 + 31.0)) - 0.5) * 0.02 * (1.0 - puddle);
            vec3 seen = textureLod(mirror, vMirrorAt.xy / vMirrorAt.w + ripple, mix(2.6, 0.4, puddle)).rgb;
            outgoingLight = mix(outgoingLight, seen, shine);
          }
        #endif
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => (isRoad ? "wet-road" : "wet-edge");
    mat.needsUpdate = true;
  });
  return trackGroup.children[0];
}

/** Draws the scene upside down below the road at the followed car, a third as sharp. */
export function createMirror(renderer, scene, camera, shared, road, share = 3) {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  shared.mirror.value = target.texture;
  const eye = new THREE.PerspectiveCamera(); const normal = new THREE.Vector3(); const at = new THREE.Vector3(); const v = new THREE.Vector3(); const look = new THREE.Vector3(); const turn = new THREE.Matrix4();
  const plane = new THREE.Plane(); const clip = new THREE.Vector4(); const q = new THREE.Vector4(); const up = new THREE.Vector3(); const size = new THREE.Vector2();
  return {
    resize() { renderer.getDrawingBufferSize(size); target.setSize(Math.max(4, Math.round(size.x / share)), Math.max(4, Math.round(size.y / share))); },
    draw(point, slope, hide) {
      at.copy(point); normal.copy(slope);
      camera.updateMatrixWorld();
      const above = v.copy(camera.position).sub(at).dot(normal);
      if (above < 0.05) { shared.mirrorOn.value = 0; return; }
      const reflect = (p) => p.addScaledVector(normal, -2 * p.dot(normal));
      eye.position.copy(camera.position).addScaledVector(normal, -2 * above);
      turn.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(turn); reflect(look);
      up.set(0, 1, 0).applyMatrix4(turn); reflect(up);
      eye.up.copy(up); eye.lookAt(look.add(eye.position));
      eye.near = camera.near; eye.far = camera.far; eye.updateMatrixWorld(); eye.projectionMatrix.copy(camera.projectionMatrix);
      shared.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
      shared.mirrorPlane.value.set(normal.x, normal.y, normal.z, at.dot(normal));
      // Cut off everything under the road, by leaning the near edge of the view onto it
      plane.setFromNormalAndCoplanarPoint(normal, at).applyMatrix4(eye.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const m = eye.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1 - 0.003; m[14] = clip.w;
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; // last frame's will do
      const seen = [road, ...hide].filter((o) => o?.visible); seen.forEach((o) => { o.visible = false; });
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(null);
      seen.forEach((o) => { o.visible = true; });
      renderer.shadowMap.autoUpdate = shadows; shared.mirrorOn.value = 1;
    },
    off() { shared.mirrorOn.value = 0; },
    dispose() { target.dispose(); },
  };
}

/** Everything wet. level: from quality.js. dark: a night scene, where drops and spray catch less light. */
export function createRain(renderer, scene, camera, { level, trackGroup, dark }) {
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const shared = { wet: { value: 0 }, mirror: { value: blank }, mirrorOn: { value: 0 }, mirrorMatrix: { value: new THREE.Matrix4() }, mirrorPlane: { value: new THREE.Vector4() } };
  const road = wetten(trackGroup, shared);
  const drops = buildDrops(level.drops);
  const most = level.effects ? 12 : 5; const spray = buildSpray(most);
  scene.add(drops, spray.mesh);
  if (dark) { drops.material.uniforms.tint.value.set("#8b97a8"); spray.mesh.material.uniforms.tint.value.set("#7f8894"); }
  const mirror = level.mirror ? createMirror(renderer, scene, camera, shared, road) : null;
  let mirrored = Boolean(mirror); let drawn = 0;
  const last = new THREE.Vector3(); const moved = new THREE.Vector3(); let seen = false;
  return {
    resize: () => mirror?.resize(),
    /**
     * now: { wet, rain }. t: race time. cars: [{ at, kmh, x, y, z, seed }] that are on track. dt and speed: of the replay.
     * Call before drawing the frame.
     */
    update({ wet, rain }, { t, dt, speed, playing, cars }) {
      shared.wet.value = wet;
      drops.visible = rain > 0.04;
      if (drops.visible) {
        const u = drops.material.uniforms;
        drops.geometry.instanceCount = Math.round(level.drops * Math.min(1, 0.25 + rain * 0.75));
        u.strength.value = (dark ? 0.4 : 0.55) * Math.min(1, 0.45 + rain);
        u.time.value = (u.time.value + dt) % 1000; u.eye.value.copy(camera.position);
        // Streaks lean with the camera's own speed, at the pace the race is really going
        moved.subVectors(camera.position, last).divideScalar(Math.max(dt * (playing ? speed : 1), 1e-3));
        if (!seen || moved.length() > 120) moved.set(0, 0, 0);
        u.rush.value.lerp(moved, 0.25);
      }
      last.copy(camera.position); seen = true;
      spray.mesh.visible = wet > 0.08;
      if (!spray.mesh.visible) return;
      let n = 0;
      const nearest = cars.map((c) => ({ c, d: (c.x - camera.position.x) ** 2 + (c.z - camera.position.z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, most);
      for (const { c } of nearest) for (const [x, z, h, size, thick] of sprayPuffs(c.at, t, { kmh: c.kmh, wet, seed: c.seed })) {
        spray.puff.setXYZW(n, x, c.y + h, z, size); spray.thick.setX(n, thick); n += 1;
      }
      spray.mesh.geometry.instanceCount = n; spray.puff.needsUpdate = true; spray.thick.needsUpdate = true;
    },
    /** point, slope: the road under the followed car. hide: things not worth drawing twice. */
    reflect(point, slope, hide = []) {
      if (!mirror) return;
      drawn += 1; // the first frames have no shadows yet for the mirror to reuse
      if (drawn < 3 || !mirrored || shared.wet.value < 0.05 || !point) { mirror.off(); return; }
      mirror.draw(point, slope, [drops, spray.mesh, ...hide]);
    },
    /** Stops drawing the mirror when frames come slowly. */
    drop() { if (!mirrored) return false; mirrored = false; mirror.off(); return true; },
    dispose() { mirror?.dispose(); blank.dispose(); },
  };
}
