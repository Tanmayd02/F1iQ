// Offline support for the installed app.
// The page, its code, styles and data: the newest version when online, from the cache when offline.
// Big files that rarely change (the 3D library, 3D cars, blueprints, icons, fonts): from the cache at once, refreshed in the background.
const CACHE = "f1iq-v8";
const SHELL = ["./", "index.html", "css/style.css", "css/garage.css", "css/analytics.css", "css/home.css", "js/app.js", "vendor/three.min.js", "manifest.webmanifest", "icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// GitHub Pages lets browsers reuse a file for 10 minutes without asking, even after a refresh.
const alwaysCheck = (response) => {
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-cache");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};

const networkFirst = async (request) => {
  const cache = await caches.open(CACHE);
  try {
    // no-cache asks the server whether the file changed, so an update shows on the next visit.
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok) cache.put(request, response.clone());
    return alwaysCheck(response);
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
};

const staleWhileRevalidate = async (request, event) => {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const refresh = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => cached);
  if (cached) { event.waitUntil(refresh); return cached; }
  return refresh;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Only this site's own files (and Google Fonts); Wikipedia photos stay online-only.
  const sameOrigin = url.origin === self.location.origin;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !fonts) return;
  const rarelyChanges = !sameOrigin || /\/(vendor|icons|assets)\//.test(url.pathname);
  event.respondWith(rarelyChanges ? staleWhileRevalidate(request, event) : networkFirst(request));
});
