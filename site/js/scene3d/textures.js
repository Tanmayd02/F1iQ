// Soft shapes, clouds and grass, made in code. Shared by the race game and the 3D race view.
import * as THREE from "../../vendor/three.min.js";
import { canvasTexture } from "./world.js";

// Soft white puffs for smoke, clouds and glare. Built pixel by pixel (white, with
// only the alpha changing): canvas gradients on iPhone come out with coloured
// grain at low alpha, which showed as rainbow speckles.
export function alphaTexture(width, height, alphaAt) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = (y * width + x) * 4;
    data[i] = 255; data[i + 1] = 255; data[i + 2] = 255;
    data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, alphaAt(x, y))));
  }
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function softTexture(strength = 1, size = 64) {
  const h = size / 2;
  return alphaTexture(size, size, (x, y) => {
    const d = Math.hypot(x + 0.5 - h, y + 0.5 - h) / h;
    return strength * (1 - Math.min(1, d)) ** 2;
  });
}

export function cloudTexture() {
  // A cumulus cloud: many soft puffs with a flat, shaded base, lit white on top.
  const W = 512; const H = 256;
  const puffs = Array.from({ length: 46 }, () => {
    const x = 70 + Math.random() * 372;
    const hump = 1 - Math.abs(x - 256) / 210;
    return { x, y: 150 - Math.random() * 70 * hump, r: 26 + Math.random() * 46 * (0.5 + hump) };
  });
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    let a = 0;
    for (const p of puffs) {
      const d = Math.hypot(x - p.x, (y - p.y) * 1.15) / p.r;
      if (d < 1) { const t = 1 - d; a = a + (1 - a) * t * t * (3 - 2 * t) * 0.8; }
    }
    a *= Math.min(1, Math.max(0, (178 - y) / 18)); // flat base
    const shade = Math.min(1, Math.max(0, (y - 70) / 110)); // darker towards the base
    const i = (y * W + x) * 4;
    data[i] = 255 - shade * 62; data[i + 1] = 255 - shade * 52; data[i + 2] = 255 - shade * 36;
    data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = true;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Grass with blades and clumps. Also used as a bump map, so the ground catches the light. */
export function grassTexture(mobile) {
  return canvasTexture(mobile ? 512 : 1024, (ctx, size) => {
    ctx.fillStyle = "#d8d8d8"; ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 260; i += 1) {
      const x = Math.random() * size; const y = Math.random() * size; const r = size * (0.02 + Math.random() * 0.06);
      const v = 170 + Math.random() * 70;
      ctx.fillStyle = `rgba(${v},${v},${v},0.35)`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // Blades in 12 shades, one path per shade: tens of times faster than a stroke per blade
    const blades = mobile ? 26000 : 90000;
    const shades = 12;
    ctx.lineWidth = Math.max(1, size / 700);
    for (let k = 0; k < shades; k += 1) {
      const v = Math.round(120 + ((k + 0.5) / shades) * 135);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      for (let i = 0; i < blades / shades; i += 1) {
        const x = Math.random() * size; const y = Math.random() * size;
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.2; const l = size * (0.004 + Math.random() * 0.01);
        ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      }
      ctx.stroke();
    }
  });
}
