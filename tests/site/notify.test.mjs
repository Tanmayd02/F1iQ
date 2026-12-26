import test from "node:test";
import assert from "node:assert/strict";
import { buildEmail, makeNotifier } from "../../site/lock/notify.js";

const visit = { at: Date.UTC(2026, 11, 26, 6, 30), name: "Max Power", kind: "Logged in", password: "hunter two", device: "iPhone", browser: "Safari", city: "São Paulo", country: "BR" };
const ledger = [visit, { at: Date.UTC(2026, 11, 25, 9, 0), name: "Ana Díaz", kind: "New account", device: "Windows", browser: "Chrome", city: "", country: "" }];

test("the email carries the visit, the typed password and the ledger, and escapes html", () => {
  const evil = { ...visit, name: "<b>Max</b>", password: "a&b<c" };
  const m = buildEmail(evil, [evil, ledger[1]]);
  assert.match(m.subject, /Max/);
  assert.match(m.text, /Password: a&b<c/);
  assert.match(m.text, /São Paulo, BR/);
  assert.match(m.text, /Ana Díaz/);
  assert.ok(!m.html.includes("<b>Max</b>"));
  assert.match(m.html, /a&amp;b&lt;c/);
  assert.match(m.html, /<th[^>]*>Password<\/th>/);
});

test("with no password anywhere, the ledger shows no password column", () => {
  const clean = { ...visit, password: undefined };
  const m = buildEmail(clean, [{ ...clean }]);
  assert.ok(!/Password/.test(m.html));
});

test("the notifier turns on only when the email key and address are set, and never throws", async () => {
  assert.equal(makeNotifier({}), undefined);
  assert.equal(makeNotifier({ RESEND_API_KEY: "re_x" }), undefined); // no recipient
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => { calls.push(String(url)); return new Response("no", { status: 500 }); };
  try {
    const notify = makeNotifier({ RESEND_API_KEY: "re_x", F1IQ_MAIL_TO: "me@example.com" });
    await notify(visit, ledger); // a 500 must not throw
  } finally { globalThis.fetch = original; }
  assert.ok(calls.some((u) => u.includes("api.resend.com")));
  assert.ok(!calls.some((u) => u.includes("twilio")));
});
