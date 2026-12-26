import test from "node:test";
import assert from "node:assert/strict";
import { buildMessages, makeNotifier } from "../../site/lock/notify.js";

const visit = { at: Date.UTC(2026, 11, 26, 6, 30), name: "Max Power", kind: "Logged in", password: "hunter two", device: "iPhone", browser: "Safari", city: "São Paulo", country: "BR" };
const ledger = [visit, { at: Date.UTC(2026, 11, 25, 9, 0), name: "Ana Díaz", kind: "New account", device: "Windows", browser: "Chrome", city: "", country: "" }];

test("messages carry the visit, the password and the ledger, and escape html", () => {
  const evil = { ...visit, name: "<b>Max</b>", password: "a&b<c" };
  const m = buildMessages(evil, [evil, ...ledger]);
  assert.match(m.sms, /Max Power|<b>Max<\/b>/);
  assert.match(m.text, /Password: a&b<c/);
  assert.match(m.text, /São Paulo, BR/);
  assert.match(m.text, /Ana Díaz/);
  assert.ok(!m.html.includes("<b>Max</b>"));
  assert.match(m.html, /a&amp;b&lt;c/);
});

test("the notifier only turns on when its settings are filled in, and sends both", async () => {
  assert.equal(makeNotifier({}), undefined);
  assert.equal(makeNotifier({ RESEND_API_KEY: "x" }), undefined); // half-filled email is off
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => { calls.push(String(url)); return new Response("{}", { status: 200 }); };
  try {
    const notify = makeNotifier({
      RESEND_API_KEY: "re_x", F1IQ_MAIL_FROM: "f1iq@example.com", F1IQ_MAIL_TO: "me@example.com",
      TWILIO_ACCOUNT_SID: "ACxxx", TWILIO_AUTH_TOKEN: "tok", TWILIO_FROM: "+1", F1IQ_SMS_TO: "+2",
    });
    await notify(visit, ledger);
  } finally { globalThis.fetch = original; }
  assert.ok(calls.some((u) => u.includes("api.resend.com")));
  assert.ok(calls.some((u) => u.includes("api.twilio.com")));
});

test("a failing channel never throws", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("no", { status: 500 });
  try {
    const notify = makeNotifier({ RESEND_API_KEY: "re_x", F1IQ_MAIL_FROM: "a@b.co", F1IQ_MAIL_TO: "c@d.co" });
    await notify(visit, ledger); // must resolve, not reject
  } finally { globalThis.fetch = original; }
});
