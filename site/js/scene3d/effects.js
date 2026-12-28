// The camera's finishing touches in the 3D race view, for computers: glow, motion blur, contact shadows and colour grading.
// The scene is drawn once into a picture with more range than a screen has, then one pass does the rest, so the cost
// depends on the size of the picture and not on how much is in it. Each part can be switched off while running.
import * as THREE from "../../vendor/three.min.js";

// shadows, highlights: tints. contrast, colour: 1 leaves them alone. glow: strength, and how bright a spot must be.
const NEUTRAL = { shadows: [1, 1, 1], highlights: [1, 1, 1], contrast: 1.02, colour: 1.06, glow: [0.07, 6] };
const GRADES = {
  clear: { ...NEUTRAL, highlights: [1.015, 1.0, 0.985] },
  tropical: { ...NEUTRAL, colour: 1.1 },
  hazy: { ...NEUTRAL, contrast: 1.08, colour: 1.02 },
  desertDay: { ...NEUTRAL, highlights: [1.02, 1.0, 0.97] },
  golden: { ...NEUTRAL, shadows: [0.95, 0.98, 1.08], highlights: [1.04, 1.0, 0.94], colour: 1.1, glow: [0.14, 4] },
  overcast: { ...NEUTRAL, shadows: [0.97, 1.0, 1.04], contrast: 1.07, colour: 0.94, glow: [0.05, 6] },
  night: { ...NEUTRAL, shadows: [0.94, 0.98, 1.1], highlights: [1.02, 1.0, 0.98], contrast: 1.08, colour: 1.1, glow: [0.42, 1.35] },
};
export const gradeFor = (sky) => GRADES[sky] || NEUTRAL;

/**
 * How much of the last frame's movement becomes blur. A real camera's shutter is open for the same short time however
 * fast frames come or the replay plays, so the streaks are as long as at normal speed. None when paused or after a jump.
 */
export function shutter({ dt, speed, moved, on }) {
  if (!on || !(dt > 0) || !(speed > 0)) return 0;
  if (moved > 160 * dt * speed + 1) return 0; // faster than any car: the camera cut to somewhere else
  return Math.min(1, 0.011 / (dt * speed));
}

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const FRAGMENT = `
#include <common>
#include <tonemapping_pars_fragment>
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDepth; uniform sampler2D tShade;
uniform mat4 toWorld; uniform mat4 before; uniform vec3 car;
uniform float blur; uniform float shade; uniform float seed;
uniform vec3 shadowsTint; uniform vec3 highlightsTint; uniform float contrast; uniform float colour;
vec3 worldAt(vec2 uv) { vec4 p = toWorld * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
// 1 on the followed car, which stays sharp because the camera moves with it
float onCar(vec3 p) { vec3 d = p - car; return step(0.06, d.y) * step(d.y, 1.6) * step(dot(d.xz, d.xz), 10.5); }
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)) + seed)); }
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  float g = grain(gl_FragCoord.xy);
  if (blur > 0.0) {
    vec3 p = worldAt(vUv);
    if (onCar(p) < 0.5) {
      vec4 q = before * vec4(p, 1.0);
      vec2 v = (vUv - (q.xy / q.w * 0.5 + 0.5)) * blur * step(0.0, q.w);
      v *= min(1.0, 0.035 / max(length(v), 1e-5));
      if (dot(v, v) > 1e-7) {
        float n = 1.0;
        for (int i = 0; i < SAMPLES; i++) {
          vec2 uv = vUv + v * ((float(i) + g) / float(SAMPLES) - 0.5);
          float w = (1.0 - onCar(worldAt(uv))) * step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
          c += min(texture2D(tColor, uv).rgb, vec3(12.0)) * w; n += w;
        }
        c /= n;
      }
    }
  }
  if (shade > 0.0) c *= mix(1.0, texture2D(tShade, vUv).r, shade);
  c = ACESFilmicToneMapping(c);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(shadowsTint, highlightsTint, smoothstep(0.15, 0.75, light));
  c = mix(vec3(light), c, colour);
  c = (c - 0.45) * contrast + 0.45;
  vec2 r = vUv - 0.5; c *= 1.0 - 0.32 * smoothstep(0.12, 0.6, dot(r, r));
  c += (g - 0.5) / 255.0; // breaks up bands in the sky
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/** level: from quality.js. Returns null where the graphics card can't draw to a high-range picture. */
export function createEffects(renderer, scene, camera, { sky, level }) {
  const gl = renderer.extensions;
  if (!gl.has("EXT_color_buffer_float") && !gl.has("EXT_color_buffer_half_float")) return null;
  const grade = gradeFor(sky);
  const picture = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: level.occlusion ? 4 : 2, depthTexture: new THREE.DepthTexture(4, 4) });
  const glow = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), grade.glow[0], 0.45, grade.glow[1]);
  glow.renderToScreen = false;
  let ao = null;
  if (level.occlusion) {
    ao = new THREE.GTAOPass(scene, camera, 4, 4);
    ao.output = THREE.GTAOPass.OUTPUT.Off; // its result is read below instead of being copied
    ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 2, scale: 1, samples: 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  }
  const uniforms = {
    tColor: { value: picture.texture }, tDepth: { value: picture.depthTexture }, tShade: { value: ao?.pdRenderTarget.texture || null },
    toWorld: { value: new THREE.Matrix4() }, before: { value: new THREE.Matrix4() }, car: { value: new THREE.Vector3(0, -1e6, 0) },
    blur: { value: 0 }, shade: { value: ao ? 0.85 : 0 }, seed: { value: 0 }, toneMappingExposure: { value: 1 },
    shadowsTint: { value: new THREE.Vector3(...grade.shadows) }, highlightsTint: { value: new THREE.Vector3(...grade.highlights) },
    contrast: { value: grade.contrast }, colour: { value: grade.colour },
  };
  const finish = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, defines: { SAMPLES: level.occlusion ? 12 : 8 }, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), finish); quad.frustumCulled = false;
  const flat = new THREE.Scene(); flat.add(quad); const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const here = new THREE.Matrix4(); const last = new THREE.Matrix4(); const lastPlace = new THREE.Vector3(); let started = false;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let blurOn = !calm; let glowOn = true;
  const resize = () => {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    picture.setSize(s.x, s.y);
    glow.setSize(Math.round(s.x / 2), Math.round(s.y / 2)); // it is soft anyway
    ao?.setSize(Math.round(s.x / 2), Math.round(s.y / 2));
  };
  resize();
  return {
    resize,
    /** car: the followed car's position, or null. moving: false in the free camera and while paused. */
    render({ dt, speed, moving, car }) {
      camera.updateMatrixWorld();
      here.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uniforms.blur.value = started ? shutter({ dt, speed, moved: camera.position.distanceTo(lastPlace), on: moving && blurOn }) : 0;
      uniforms.before.value.copy(last); uniforms.toWorld.value.copy(here).invert();
      if (car) uniforms.car.value.copy(car); else uniforms.car.value.set(0, -1e6, 0);
      uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
      uniforms.seed.value = (uniforms.seed.value + 0.618) % 1;
      last.copy(here); lastPlace.copy(camera.position); started = true;
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      if (ao && uniforms.shade.value) {
        // Clouds, stars and other flat pictures would turn into solid blocks here
        const hidden = [];
        scene.traverse((o) => { if (o.visible && (o.isSprite || o.isPoints || o.material?.transparent)) { o.visible = false; hidden.push(o); } });
        const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
        ao.render(renderer, null, picture);
        renderer.shadowMap.autoUpdate = shadows;
        hidden.forEach((o) => { o.visible = true; });
      }
      if (glowOn) glow.render(renderer, null, picture, dt, false);
      renderer.setRenderTarget(null);
      renderer.render(flat, lens);
    },
    /** Switches off the most expensive part still running. False when only the colours are left. */
    drop() {
      if (uniforms.shade.value) { uniforms.shade.value = 0; return true; }
      if (blurOn) { blurOn = false; return true; }
      if (glowOn) { glowOn = false; return true; }
      return false;
    },
    dispose() { picture.depthTexture.dispose(); picture.dispose(); glow.dispose(); ao?.dispose(); finish.dispose(); quad.geometry.dispose(); },
  };
}
