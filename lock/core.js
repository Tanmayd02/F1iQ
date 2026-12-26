// The login's rules: names, passwords, sessions. No Vercel packages here, so the tests can run without them.
import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const HOUR = 3600 * 1000;
export const COOKIE = "f1iq_session";
export const ADMIN_COOKIE = "f1iq_admin";
export const RECHECK_AFTER = HOUR; // opening the site after this checks the account again and counts as a visit
export const SESSION_LIFE = 60 * 24 * HOUR;
export const FILES_LIFE = 24 * HOUR; // files other than pages stop loading this long after the last check
export const ADMIN_LIFE = 30 * 24 * HOUR;
const MAX_FAILS = 10;
const FAIL_PAUSE = 15 * 60 * 1000;

/** One part of a name: letters from any alphabet, spaces, dots, hyphens and apostrophes. "" when it is not one. */
export function cleanPart(value) {
  if (typeof value !== "string") return "";
  const text = value.normalize("NFC").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
  if (text.length > 40 || !/^\p{L}[\p{L}\p{M} .'-]*$/u.test(text)) return "";
  return (text.match(/\p{L}/gu) || []).length >= 2 ? text : "";
}

/** Codes ignore case, spaces and dashes, so they survive being typed from a message. */
export const cleanCode = (value) => (typeof value === "string" ? value.toUpperCase().replace(/[\s-]/g, "").slice(0, 40) : "");
export const newCode = () => Array.from({ length: 8 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[randomInt(31)]).join("");
/** The same person whatever capitals they type. */
export const personId = (first, last) => createHash("sha256").update(`${first} ${last}`.toLocaleLowerCase("en")).digest("hex").slice(0, 32);

export async function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: (await derive(password.normalize("NFC"), salt, 32)).toString("hex") };
}
export function same(a, b) {
  const x = createHash("sha256").update(String(a)).digest();
  const y = createHash("sha256").update(String(b)).digest();
  return timingSafeEqual(x, y);
}

const sign = (text, secret) => createHmac("sha256", secret).update(text).digest("base64url");
export function seal(data, secret) {
  const text = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${text}.${sign(text, secret)}`;
}
export function unseal(token, secret) {
  const [text, mark, extra] = String(token || "").split(".");
  if (!text || !mark || extra !== undefined || !same(mark, sign(text, secret))) return null;
  try { return JSON.parse(Buffer.from(text, "base64url").toString()); } catch { return null; }
}
export function readCookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const at = part.indexOf("=");
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return "";
}
const cookie = (name, value, life) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.floor(life / 1000)}`;
export const sessionCookie = (person, secret, now = Date.now()) =>
  cookie(COOKIE, seal({ kind: "visitor", id: person.id, stamp: person.stamp, at: now }, secret), SESSION_LIFE);
export const clearCookie = (name) => cookie(name, "", 0);

export function readSession(request, secret, now = Date.now()) {
  const session = unseal(readCookie(request, COOKIE), secret);
  return session?.kind === "visitor" && now - session.at < SESSION_LIFE ? session : null;
}
export function isAdmin(request, secret, now = Date.now()) {
  const session = unseal(readCookie(request, ADMIN_COOKIE), secret);
  return session?.kind === "admin" && now - session.at < ADMIN_LIFE;
}
export const adminCookie = (secret, now = Date.now()) => cookie(ADMIN_COOKIE, seal({ kind: "admin", at: now }, secret), ADMIN_LIFE);

/** Device, browser and rough place, from what the browser and Vercel send with every request. */
export function describe(request) {
  const h = (name) => request.headers.get(name) || "";
  const ua = h("user-agent");
  const device = /iPhone|iPod/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows"
    : /Macintosh/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux" : "Unknown device";
  const browser = /Edg|EdgiOS/.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox"
    : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Unknown browser";
  let city = h("x-vercel-ip-city");
  try { city = decodeURIComponent(city); } catch { /* keep as sent */ }
  return { device, browser, city: city.slice(0, 60), country: h("x-vercel-ip-country").slice(0, 2) };
}

const json = (data, status = 200, cookies = []) => {
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  cookies.forEach((c) => headers.append("Set-Cookie", c));
  return new Response(JSON.stringify(data), { status, headers });
};
/** The body of a request sent by our own pages; null for anything else. */
async function body(request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== (request.headers.get("host") || new URL(request.url).host)) return null;
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return null;
  const text = await request.text();
  if (text.length > 4000) return null;
  try { const data = JSON.parse(text); return data && typeof data === "object" ? data : null; } catch { return null; }
}

/** Write a visit down, then tell the owner with the running ledger. A failed message never stops anyone getting in.
 * The typed password rides along in the live alert only; it is never written to the stored visit. */
export async function recordVisit(env, person, kind, request, now = Date.now(), password = "") {
  const visit = { at: now, name: `${person.first} ${person.last}`, kind, ...describe(request) };
  await env.store.addVisit(visit);
  try {
    const ledger = await env.store.visits(20);
    await env.notify?.(password ? { ...visit, password } : visit, ledger);
  } catch (error) { console.error("login message failed:", error.message); }
}

/** POST /api/enter: { action: "signup" | "login" | "logout", first, last, password, code } */
export async function enter(request, env, now = Date.now()) {
  if (!env.secret) return json({ ok: false, reason: "setup" }, 503);
  const asked = await body(request);
  if (!asked) return json({ ok: false, reason: "bad" }, 400);
  if (asked.action === "logout") return json({ ok: true }, 200, [clearCookie(COOKIE)]);
  const first = cleanPart(asked.first), last = cleanPart(asked.last);
  if (!first || !last) return json({ ok: false, reason: "name" }, 400);
  const password = typeof asked.password === "string" ? asked.password : "";
  const id = personId(first, last);

  if (asked.action === "signup") {
    if (env.needCode) {
      const code = cleanCode(asked.code);
      const codes = await env.store.codes();
      if (!code || !codes.some((c) => c.on && same(c.code, code))) return json({ ok: false, reason: "code" }, 403);
    }
    if (password.length < 8 || password.length > 200) return json({ ok: false, reason: "password" }, 400);
    const person = { id, first, last, ...(await hashPassword(password)), stamp: randomBytes(9).toString("base64url"), on: true, created: now, code: env.needCode ? cleanCode(asked.code) : "" };
    if (!(await env.store.addPerson(person))) return json({ ok: false, reason: "taken" }, 409);
    await recordVisit(env, person, "New account", request, now, password);
    return json({ ok: true }, 200, [sessionCookie(person, env.secret, now)]);
  }
  if (asked.action !== "login") return json({ ok: false, reason: "bad" }, 400);

  const fails = await env.store.fails(id);
  if (fails.count >= MAX_FAILS && now - fails.at < FAIL_PAUSE) return json({ ok: false, reason: "wait" }, 429);
  const person = await env.store.person(id);
  // Hash even when nobody has this name, so the answer takes as long either way.
  const { hash } = await hashPassword(password.slice(0, 200), person?.salt || "00000000000000000000000000000000");
  if (!person || !person.on || !same(hash, person.hash)) {
    await env.store.setFails(id, { count: (now - fails.at < FAIL_PAUSE ? fails.count : 0) + 1, at: now });
    return json({ ok: false, reason: "wrong" }, 403);
  }
  if (fails.count) await env.store.setFails(id, { count: 0, at: 0 });
  await recordVisit(env, person, "Logged in", request, now, password);
  return json({ ok: true }, 200, [sessionCookie(person, env.secret, now)]);
}

/** POST /api/admin: the owner's page. Everything but "login" needs the owner's cookie. */
export async function admin(request, env, now = Date.now()) {
  if (!env.secret || !env.adminCode) return json({ ok: false, reason: "setup" }, 503);
  const asked = await body(request);
  if (!asked) return json({ ok: false, reason: "bad" }, 400);
  if (asked.action === "login") {
    if (!same(cleanCode(asked.code), cleanCode(env.adminCode))) return json({ ok: false, reason: "code" }, 403);
    return json({ ok: true }, 200, [adminCookie(env.secret, now)]);
  }
  if (!isAdmin(request, env.secret, now)) return json({ ok: false, reason: "admin" }, 401);
  const { store } = env;
  if (asked.action === "logout") return json({ ok: true }, 200, [clearCookie(ADMIN_COOKIE)]);
  if (asked.action === "new-code") {
    await store.setCodes([...(await store.codes()), { code: newCode(), note: String(asked.note || "").slice(0, 60), on: true }]);
  } else if (asked.action === "switch-code") {
    await store.setCodes((await store.codes()).map((c) => (c.code === asked.code ? { ...c, on: !c.on } : c)));
  } else if (asked.action === "switch-person" || asked.action === "remove-person") {
    const person = await store.person(String(asked.id));
    if (!person) return json({ ok: false, reason: "gone" }, 404);
    if (asked.action === "remove-person") await store.removePerson(person.id);
    // A new stamp ends the sessions they have open.
    else await store.savePerson({ ...person, on: !person.on, stamp: randomBytes(9).toString("base64url") });
  } else if (asked.action !== "list") return json({ ok: false, reason: "bad" }, 400);
  const [people, codes, visits] = await Promise.all([store.people(), store.codes(), store.visits(300)]);
  return json({ ok: true, needCode: env.needCode, codes, visits, people: people.map(({ id, first, last, on, created }) => ({ id, first, last, on, created })) });
}

// What the lock screen itself needs. Everything else waits for a login.
const OPEN = new Set(["/api/enter", "/api/admin", "/admin", "/admin.html", "/manifest.webmanifest", "/favicon.ico"]);
const ICON = /^\/icons\/[\w-]+\.png$/;

/** Decide about one request: { pass, cookie? } or { pass: false }. */
export async function check(request, env, now = Date.now()) {
  const { pathname } = new URL(request.url);
  if (OPEN.has(pathname) || ICON.test(pathname)) return { pass: true };
  if (!env.secret) return { pass: false };
  const session = readSession(request, env.secret, now);
  if (!session) return { pass: false };
  const age = now - session.at;
  if (age < RECHECK_AFTER) return { pass: true };
  const isPage = pathname === "/" || pathname === "/index.html";
  if (!isPage) return { pass: age < FILES_LIFE };
  const person = await env.store.person(session.id);
  if (!person || !person.on || person.stamp !== session.stamp) return { pass: false };
  return { pass: true, cookie: sessionCookie(person, env.secret, now), person };
}
