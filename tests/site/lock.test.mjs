import test from "node:test";
import assert from "node:assert/strict";
import { admin, check, cleanPart, describe, enter, newCode, seal, sessionCookie, COOKIE } from "../../site/lock/core.js";

const HOUR = 3600e3;
function setup(extra = {}) {
  const people = new Map(), fails = new Map(), visits = [], messages = [];
  let codes = [{ code: "ABCD2345", note: "", on: true }, { code: "OLDCODE2", note: "", on: false }];
  const store = {
    person: async (id) => people.get(id) || null, savePerson: async (p) => people.set(p.id, p), removePerson: async (id) => people.delete(id),
    addPerson: async (p) => (people.has(p.id) ? false : Boolean(people.set(p.id, p))), people: async () => [...people.values()],
    codes: async () => codes, setCodes: async (c) => { codes = c; }, fails: async (id) => fails.get(id) || { count: 0, at: 0 }, setFails: async (id, f) => fails.set(id, f),
    addVisit: async (v) => visits.unshift(v), visits: async () => visits,
  };
  const env = { store, secret: "s".repeat(40), adminCode: "OWNER-CODE-1234", needCode: true, notify: async (v) => messages.push(v), ...extra };
  return { env, people, visits, messages, codes: () => codes };
}
const post = (body, headers = {}) => new Request("https://f1iq.test/api/enter", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const page = (path, cookie = "") => new Request(`https://f1iq.test${path}`, { headers: { cookie } });
const jar = (response) => response.headers.get("set-cookie").split(";")[0];
const max = { first: "Max", last: "Power", password: "correct horse" };

test("nothing opens without a login, except what the lock screen needs", async () => {
  const { env } = setup();
  for (const path of ["/", "/index.html", "/data/seasons.json", "/js/app.js", "/sw.js", "/icons/../data/x.json", "/icons/..%2fdata%2fx.json", "/lock/core.js", "//data/x", "/ADMIN/x"])
    assert.equal((await check(page(path), env)).pass, false, path);
  for (const path of ["/api/enter", "/admin", "/manifest.webmanifest", "/icons/icon-192.png"]) assert.equal((await check(page(path), env)).pass, true, path);
});

test("signing up needs a full name, a good password and a code that is on", async () => {
  const { env, visits, messages } = setup();
  const answer = async (body) => (await (await enter(post({ action: "signup", ...max, code: "abcd-2345", ...body }), env)).json()).reason;
  assert.equal(await answer({ last: "P" }), "name");
  assert.equal(await answer({ password: "short" }), "password");
  for (const code of ["", "WRONG", "OLDCODE2", null, {}]) assert.equal(await answer({ code }), "code");
  assert.equal(await answer({}), undefined);
  assert.equal(await answer({ first: "MAX" }), "taken");
  assert.equal(visits.length, 1);
  assert.deepEqual([messages[0].name, messages[0].kind], ["Max Power", "New account"]);
  assert.equal(messages[0].password, "correct horse"); // the alert carries it
  assert.ok(!("password" in visits[0])); // the stored ledger never does
});

test("a login opens the site; a wrong password, a changed cookie and a foreign site do not", async () => {
  const { env, people } = setup();
  await enter(post({ action: "signup", ...max, code: "ABCD2345" }), env);
  assert.ok(!JSON.stringify([...people.values()]).includes(max.password));
  assert.equal((await enter(post({ action: "login", ...max, password: "nope nope" }), env)).status, 403);
  assert.equal((await enter(post({ action: "login", ...max }, { origin: "https://evil.test", host: "f1iq.test" }), env)).status, 400);
  const good = await enter(post({ action: "login", ...max, first: "max" }), env);
  assert.equal(good.status, 200);
  const cookie = jar(good);
  assert.equal((await check(page("/data/x.json", cookie), env)).pass, true);
  assert.equal((await check(page("/data/x.json", `${cookie}x`), env)).pass, false);
  assert.equal((await check(page("/", `${COOKIE}=${seal({ kind: "visitor", id: "x", at: Date.now() }, "other secret")}`), env)).pass, false);
  assert.equal((await check(page("/", `${COOKIE}=${seal({ kind: "admin", at: Date.now() }, env.secret)}`), env)).pass, false);
});

test("ten wrong tries pause that name for a while", async () => {
  const { env } = setup();
  await enter(post({ action: "signup", ...max, code: "ABCD2345" }), env);
  for (let i = 0; i < 10; i++) await enter(post({ action: "login", ...max, password: "wrong wrong" }), env);
  assert.equal((await enter(post({ action: "login", ...max }), env)).status, 429);
  assert.equal((await enter(post({ action: "login", ...max }), env, Date.now() + HOUR)).status, 200);
});

test("coming back later is checked again, and a blocked or removed person stays out", async () => {
  const { env, people } = setup();
  await enter(post({ action: "signup", ...max, code: "ABCD2345" }), env);
  const [person] = people.values();
  const cookie = sessionCookie(person, env.secret).split(";")[0];
  const later = Date.now() + 2 * HOUR;
  assert.ok((await check(page("/", cookie), env, later)).cookie);
  assert.equal((await check(page("/js/app.js", cookie), env, later)).pass, true);
  assert.equal((await check(page("/js/app.js", cookie), env, later + 24 * HOUR)).pass, false);
  people.set(person.id, { ...person, on: false });
  assert.equal((await check(page("/", cookie), env, later)).pass, false);
  people.clear();
  assert.equal((await check(page("/", cookie), env, later)).pass, false);
});

test("only the owner's code opens the owner's page, and it never shows passwords", async () => {
  const { env, codes } = setup();
  await enter(post({ action: "signup", ...max, code: "ABCD2345" }), env);
  assert.equal((await admin(post({ action: "list" }), env)).status, 401);
  assert.equal((await admin(post({ action: "login", code: "guess" }), env)).status, 403);
  const cookie = jar(await admin(post({ action: "login", code: "owner code 1234" }), env));
  const list = await (await admin(post({ action: "list" }, { cookie }), env)).json();
  assert.equal(list.people[0].first, "Max");
  assert.ok(!/hash|salt|stamp/.test(JSON.stringify(list)));
  await admin(post({ action: "switch-code", code: "ABCD2345" }, { cookie }), env);
  assert.equal(codes()[0].on, false);
  const after = await (await admin(post({ action: "remove-person", id: list.people[0].id }, { cookie }), env)).json();
  assert.equal(after.people.length, 0);
  assert.equal((await admin(post({ action: "login", code: "" }), { ...env, adminCode: "" })).status, 503);
});

test("a failed message doesn't stop a login, and details read plainly", async () => {
  const { env } = setup({ notify: async () => { throw new Error("down"); } });
  assert.equal((await enter(post({ action: "signup", ...max, code: "ABCD2345" }), env)).status, 200);
  const seen = describe(new Request("https://f1iq.test/", { headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) AppleWebKit Version/19 Safari/604", "x-vercel-ip-city": "S%C3%A3o%20Paulo", "x-vercel-ip-country": "BR" } }));
  assert.deepEqual(seen, { device: "iPhone", browser: "Safari", city: "São Paulo", country: "BR" });
  for (const name of ["", "M", "1234", "=SUM(A1)", "<b>Max</b>", null, {}]) assert.equal(cleanPart(name), "");
  assert.match(newCode(), /^[A-HJKMNP-Z2-9]{8}$/);
});
