// Tells Maalik about each visit, by email (Resend) and text message (Twilio), with a running ledger.
// Both are optional: whichever has its settings filled in is used; the rest is skipped.
const when = (at) => new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const place = (v) => [v.city, v.country].filter(Boolean).join(", ") || "Unknown place";
const line = (v) => `${when(v.at)} — ${v.name} — ${v.kind}${v.password ? ` — password: ${v.password}` : ""} — ${v.device}, ${v.browser} — ${place(v)}`;

/** The email and text for one visit. `ledger` is the recent visits, newest first. */
export function buildMessages(visit, ledger = []) {
  const title = `F1IQ: ${visit.name} — ${visit.kind}`;
  const sms = `${title}\n${when(visit.at)}${visit.password ? `\nPassword: ${visit.password}` : ""}\n${visit.device}, ${visit.browser}\n${place(visit)}`;
  const recent = ledger.slice(0, 20).map(line).join("\n");
  const text = `${visit.name} just ${visit.kind.toLowerCase()} on F1IQ.\n\nTime: ${when(visit.at)} (IST)\nName: ${visit.name}\n${visit.password ? `Password: ${visit.password}\n` : ""}Device: ${visit.device}, ${visit.browser}\nPlace: ${place(visit)}\n\nRecent visits:\n${recent}`;
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const html = `<div style="font-family:system-ui,sans-serif"><h2 style="margin:0 0 4px">${esc(visit.name)} — ${esc(visit.kind)}</h2>`
    + `<p style="color:#555;margin:0 0 16px">${esc(when(visit.at))} (IST) · ${esc(visit.device)}, ${esc(visit.browser)} · ${esc(place(visit))}`
    + `${visit.password ? ` · password: ${esc(visit.password)}` : ""}</p>`
    + `<table style="border-collapse:collapse;font-size:13px"><tr style="text-align:left;color:#888"><th style="padding:4px 10px 4px 0">When</th><th style="padding:4px 10px 4px 0">Who</th><th style="padding:4px 10px 4px 0">What</th>${ledger.some((v) => v.password) ? '<th style="padding:4px 10px 4px 0">Password</th>' : ""}<th style="padding:4px 10px 4px 0">Device</th><th style="padding:4px 10px 4px 0">Place</th></tr>`
    + ledger.slice(0, 20).map((v) => `<tr><td style="padding:4px 10px 4px 0">${esc(when(v.at))}</td><td style="padding:4px 10px 4px 0">${esc(v.name)}</td><td style="padding:4px 10px 4px 0">${esc(v.kind)}</td>${ledger.some((x) => x.password) ? `<td style="padding:4px 10px 4px 0">${esc(v.password || "")}</td>` : ""}<td style="padding:4px 10px 4px 0">${esc(v.device)}, ${esc(v.browser)}</td><td style="padding:4px 10px 4px 0">${esc(place(v))}</td></tr>`).join("")
    + `</table></div>`;
  return { title, sms, text, html };
}

async function sendEmail(msg, c) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${c.resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: c.mailFrom, to: c.mailTo.split(",").map((s) => s.trim()).filter(Boolean), subject: msg.title, text: msg.text, html: msg.html }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`email ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

async function sendSms(msg, c) {
  const body = new URLSearchParams({ From: c.smsFrom, To: c.smsTo, Body: msg.sms.slice(0, 1500) });
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${c.twilioSid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${c.twilioSid}:${c.twilioToken}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`sms ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** Build a notify(visit, ledger) from the project's settings. Runs email and text side by side; one failing never blocks the other. */
export function makeNotifier(config = process.env) {
  const c = {
    resendKey: config.RESEND_API_KEY, mailFrom: config.F1IQ_MAIL_FROM, mailTo: config.F1IQ_MAIL_TO,
    twilioSid: config.TWILIO_ACCOUNT_SID, twilioToken: config.TWILIO_AUTH_TOKEN, smsFrom: config.TWILIO_FROM, smsTo: config.F1IQ_SMS_TO,
  };
  const email = Boolean(c.resendKey && c.mailFrom && c.mailTo);
  const sms = Boolean(c.twilioSid && c.twilioToken && c.smsFrom && c.smsTo);
  if (!email && !sms) return undefined;
  return async (visit, ledger) => {
    const msg = buildMessages(visit, ledger);
    const jobs = [];
    if (email) jobs.push(sendEmail(msg, c).catch((e) => console.error("email alert failed:", e.message)));
    if (sms) jobs.push(sendSms(msg, c).catch((e) => console.error("sms alert failed:", e.message)));
    await Promise.all(jobs);
  };
}
