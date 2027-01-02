// Car models you load yourself (.glb files). They are kept in this browser's
// storage (IndexedDB) on your own device and are never uploaded anywhere.
import * as THREE from "../vendor/three.min.js";
import { buildCar } from "./scene3d/car.js";

const DB = "f1iq-garage";
const STORE = "models";
const CAR_LENGTH = 5.6; // metres, a modern F1 car

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out); // nothing saved gives undefined
    t.onerror = () => reject(t.error);
  });
}

/** Saved settings: { name, size, rotate (quarter turns), useFor: "player" | "all" } or null. */
export async function garageInfo() {
  try { return await tx("readonly", (s) => s.get("info")); } catch { return null; }
}
export async function saveModel(file, settings = {}) {
  const buffer = await file.arrayBuffer();
  await parse(buffer); // throws if the file can't be read
  const info = { name: file.name, size: buffer.byteLength, rotate: 0, useFor: "player", ...settings };
  await tx("readwrite", (s) => { s.put(buffer, "file"); s.put(info, "info"); });
  cached = null;
  return info;
}
export async function updateInfo(patch) {
  const info = { ...(await garageInfo()), ...patch };
  await tx("readwrite", (s) => s.put(info, "info"));
  cached = null;
  return info;
}
export async function removeModel() {
  await tx("readwrite", (s) => { s.delete("file"); s.delete("info"); });
  cached = null;
}

function parse(buffer) {
  return new Promise((resolve, reject) => {
    const fail = (err) => {
      const text = String(err?.message || err);
      reject(new Error(/draco|meshopt|KHR_/i.test(text)
        ? "This file uses compression this site can't read. Export it again as a plain .glb without Draco compression."
        : "This file isn't a .glb car model this site can read. Try a different download in .glb format."));
    };
    try {
      new THREE.GLTFLoader().parse(buffer, "", (gltf) => resolve(gltf.scene), fail);
    } catch (err) { fail(err); }
  });
}

/** Scale the model to F1 size, sit it on the ground, nose pointing +Z. */
function normalise(root, quarterTurns) {
  const holder = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(root);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  root.position.sub(centre);
  // The longest flat side is the car's length; turn it to point along Z.
  if (size.x > size.z) inner.rotation.y = Math.PI / 2;
  inner.rotation.y += (quarterTurns || 0) * Math.PI / 2;
  const scale = CAR_LENGTH / Math.max(size.x, size.z, 0.001);
  inner.scale.setScalar(scale);
  inner.position.y = (size.y / 2) * scale;
  holder.add(inner);
  root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  holder.userData.custom = true;
  return holder;
}

let cached = null; // { info, template }
/** Loads the saved model once. Returns { info, template } or null. */
export async function loadGarage() {
  if (cached) return cached;
  const info = await garageInfo();
  if (!info) return null;
  try {
    const buffer = await tx("readonly", (s) => s.get("file"));
    if (!buffer) return null;
    const scene = await parse(buffer);
    cached = { info, template: normalise(scene, info.rotate) };
    return cached;
  } catch (e) {
    console.warn(e);
    return null;
  }
}

/**
 * Returns a car builder. With a saved model it gives copies of that model,
 * for the player only or for every car as you chose; otherwise the built-in car.
 */
export async function carFactory() {
  const garage = await loadGarage();
  return (scheme, compoundColor, options = {}, isPlayer = false) => {
    if (garage && (garage.info.useFor === "all" || isPlayer)) return garage.template.clone(true);
    return buildCar(scheme, compoundColor, options);
  };
}

/** The Garage panel: pick, turn, choose where to use, or remove your model. */
export function garagePanel(el, onChange) {
  const draw = async () => {
    const info = await garageInfo();
    el.innerHTML = `
      <div class="garage">
        <div class="garage-head"><b>🏎 Your own car model</b>
          <span class="muted small">Load a .glb file you downloaded. It stays on this device only and is never uploaded.</span></div>
        ${info ? `
          <div class="garage-row">
            <span class="chip">${escapeHtml(info.name)} · ${(info.size / 1048576).toFixed(1)} MB</span>
            <button class="btn" data-a="rotate" title="If the car faces sideways or backwards">↻ Turn 90°</button>
            <div class="toggle"><button data-a="player" class="${info.useFor !== "all" ? "active" : ""}">My car only</button><button data-a="all" class="${info.useFor === "all" ? "active" : ""}">Every car</button></div>
            <button class="btn" data-a="remove">Remove</button>
          </div>` : ""}
        <label class="btn primary file-btn">${info ? "Load a different model" : "Load a .glb model"}<input type="file" accept=".glb,model/gltf-binary" hidden></label>
        <span class="garage-msg small" id="garage-msg"></span>
      </div>`;
    const msg = el.querySelector("#garage-msg");
    el.querySelector("input[type=file]").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      msg.textContent = "Reading the model…";
      try {
        await saveModel(file, { useFor: info?.useFor || "player" });
        await draw(); onChange?.();
      } catch (err) { msg.textContent = err.message; msg.classList.add("bad"); }
    });
    el.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", async () => {
      const a = b.dataset.a;
      if (a === "remove") await removeModel();
      else if (a === "rotate") await updateInfo({ rotate: ((info.rotate || 0) + 1) % 4 });
      else await updateInfo({ useFor: a });
      await draw(); onChange?.();
    }));
  };
  draw();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
