// Bios and freely licensed photos from Wikipedia, loaded in the browser.
// Only images Wikipedia marks as free are used, and each keeps its credit.

const API = "https://en.wikipedia.org/w/api.php";
const TTL = 7 * 24 * 3600 * 1000;

function cacheGet(key) {
  try {
    const item = JSON.parse(localStorage.getItem(`wiki:${key}`) || "null");
    return item && Date.now() - item.at < TTL ? item.value : undefined;
  } catch { return undefined; }
}
function cacheSet(key, value) {
  try { localStorage.setItem(`wiki:${key}`, JSON.stringify({ at: Date.now(), value })); } catch { /* storage full */ }
}

async function query(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", redirects: "1", ...params })}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Wikipedia ${response.status}`);
  return response.json();
}

function resolve(data, titles) {
  const map = Object.fromEntries(titles.map((t) => [t, t]));
  for (const step of [...(data.query?.normalized || []), ...(data.query?.redirects || [])]) {
    for (const key of Object.keys(map)) if (map[key] === step.from) map[key] = step.to;
  }
  const pages = Object.fromEntries((data.query?.pages || []).map((p) => [p.title, p]));
  return Object.fromEntries(titles.map((t) => [t, pages[map[t]] || pages[map[t].replace(/_/g, " ")] || null]));
}

/** Free thumbnails for many pages at once: { title: url | null }. */
export async function wikiThumbs(titles, size = 240) {
  const out = {};
  const missing = [];
  for (const t of titles) {
    const hit = cacheGet(`thumb${size}:${t}`);
    if (hit !== undefined) out[t] = hit; else missing.push(t);
  }
  for (let i = 0; i < missing.length; i += 50) {
    const batch = missing.slice(i, i + 50);
    try {
      const data = await query({ action: "query", titles: batch.join("|"), prop: "pageimages", piprop: "thumbnail|name", pithumbsize: String(size), pilicense: "free", pilimit: "50" });
      const pages = resolve(data, batch);
      for (const t of batch) {
        out[t] = pages[t]?.thumbnail?.source || null;
        cacheSet(`thumb${size}:${t}`, out[t]);
      }
    } catch { batch.forEach((t) => { out[t] = null; }); }
  }
  return out;
}

/** Free photos with their credits for many pages at once: { title: photo | null }. */
export async function wikiPhotos(titles, size = 500) {
  const out = {}; const missing = [];
  for (const t of titles) {
    const hit = cacheGet(`photo${size}:${t}`);
    if (hit !== undefined) out[t] = hit; else missing.push(t);
  }
  for (let i = 0; i < missing.length; i += 50) {
    const batch = missing.slice(i, i + 50);
    try {
      const pages = resolve(await query({ action: "query", titles: batch.join("|"), prop: "pageimages", piprop: "thumbnail|name", pithumbsize: String(size), pilicense: "free", pilimit: "50" }), batch);
      const files = [...new Set(batch.map((t) => pages[t]?.pageimage).filter(Boolean))].map((f) => `File:${f}`);
      const info = files.length ? resolve(await query({ action: "query", titles: files.join("|"), prop: "imageinfo", iiprop: "extmetadata|url" }), files) : {};
      for (const t of batch) {
        const page = pages[t]; const ii = page?.pageimage && info[`File:${page.pageimage}`]?.imageinfo?.[0];
        out[t] = page?.thumbnail && ii ? { url: page.thumbnail.source, ...creditOf(ii) } : null;
        cacheSet(`photo${size}:${t}`, out[t]);
      }
    } catch { batch.forEach((t) => { out[t] = null; }); }
  }
  return out;
}

function creditOf(ii) {
  const meta = ii?.extmetadata || {};
  return {
    artist: strip(meta.Artist?.value) || "Unknown author",
    license: strip(meta.LicenseShortName?.value) || "Free licence",
    license_url: meta.LicenseUrl?.value || null,
    source: ii?.descriptionurl || null,
  };
}

function strip(html) {
  const div = document.createElement("div");
  div.innerHTML = html || "";
  return div.textContent.trim();
}

/** Intro text, a free photo and its credit for one page. */
export async function wikiProfile(title) {
  if (!title) return null;
  const cached = cacheGet(`profile:${title}`);
  if (cached !== undefined) return cached;
  try {
    const data = await query({ action: "query", titles: title, prop: "extracts|pageimages|info", exintro: "1", explaintext: "1", piprop: "thumbnail|name", pithumbsize: "640", pilicense: "free", inprop: "url" });
    const page = resolve(data, [title])[title];
    if (!page) return null;
    let photo = null;
    if (page.thumbnail && page.pageimage) {
      const info = await query({ action: "query", titles: `File:${page.pageimage}`, prop: "imageinfo", iiprop: "extmetadata|url" });
      const ii = info.query?.pages?.[0]?.imageinfo?.[0];
      photo = { url: page.thumbnail.source, ...creditOf(ii) };
    }
    const extract = (page.extract || "").split("\n").filter(Boolean).slice(0, 3).join("\n\n")
      .replace(/\s*\(\s*;?\s*\)/g, "").replace(/\(\s*;\s*/g, "(");
    const value = { extract, photo, url: page.fullurl };
    cacheSet(`profile:${title}`, value);
    return value;
  } catch {
    return null;
  }
}

export function photoCredit(photo) {
  if (!photo) return "";
  const license = photo.license_url ? `<a href="${photo.license_url}" target="_blank" rel="noopener">${photo.license}</a>` : photo.license;
  return `Photo: ${photo.source ? `<a href="${photo.source}" target="_blank" rel="noopener">${escapeText(photo.artist)}</a>` : escapeText(photo.artist)}, ${license}, via Wikimedia Commons`;
}

function escapeText(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
