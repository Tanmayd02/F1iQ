// Tells Maalik about each visit by email, with a running ledger. Free: it uses Resend's no-card tier.
// Off until the email settings are filled in, so nothing is sent before then.
const when = (at) => new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const place = (v) => [v.city, v.country].filter(Boolean).join(", ") || "Unknown place";
const line = (v) => `${when(v.at)} — ${v.name} — ${v.kind}${v.password ? ` — password: ${v.password}` : ""} — ${v.device}, ${v.browser} — ${place(v)}`;
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

/** The email for one visit. `ledger` is the recent visits, newest first. The just-typed password rides in `visit.password`. */
export function buildEmail(visit, ledger = []) {
  const subject = `F1IQ: ${visit.name} — ${visit.kind}`;
  const recent = ledger.slice(0, 20).map(line).join("\n");
  const text = `${visit.name} just ${visit.kind.toLowerCase()} on F1IQ.\n\nTime: ${when(visit.at)} (IST)\nName: ${visit.name}\n`
    + `${visit.password ? `Password: ${visit.password}\n` : ""}Device: ${visit.device}, ${visit.browser}\nPlace: ${place(visit)}\n\nRecent visits:\n${recent}`;
  const showPwd = ledger.some((v) => v.password) || Boolean(visit.password);
  const head = `<tr style="text-align:left;color:#888">${["When", "Who", "What", ...(showPwd ? ["Password"] : []), "Device", "Place"].map((h) => `<th style="padding:4px 12px 4px 0">${h}</th>`).join("")}</tr>`;
  const cell = (s) => `<td style="padding:4px 12px 4px 0">${esc(s)}</td>`;
  const rows = ledger.slice(0, 20).map((v) => `<tr>${cell(when(v.at))}${cell(v.name)}${cell(v.kind)}${showPwd ? cell(v.password || "") : ""}${cell(`${v.device}, ${v.browser}`)}${cell(place(v))}</tr>`).join("");
  const html = `<div style="font-family:system-ui,sans-serif;color:#111"><h2 style="margin:0 0 4px">${esc(visit.name)} — ${esc(visit.kind)}</h2>`
    + `<p style="color:#555;margin:0 0 16px">${esc(when(visit.at))} (IST) · ${esc(visit.device)}, ${esc(visit.browser)} · ${esc(place(visit))}`
    + `${visit.password ? ` · password: ${esc(visit.password)}` : ""}</p>`
    + `<table style="border-collapse:collapse;font-size:13px">${head}${rows}</table></div>`;
  return { subject, text, html };
}

async function sendEmail(mail, c) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${c.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: c.from, to: c.to.split(",").map((s) => s.trim()).filter(Boolean), subject: mail.subject, text: mail.text, html: mail.html }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`email ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** Build a notify(visit, ledger) from the project's settings, or undefined when email isn't set up. */
export function makeNotifier(config = process.env) {
  const c = { key: config.RESEND_API_KEY, from: config.F1IQ_MAIL_FROM || "onboarding@resend.dev", to: config.F1IQ_MAIL_TO };
  if (!c.key || !c.to) return undefined;
  return async (visit, ledger) => {
    try { await sendEmail(buildEmail(visit, ledger), c); } catch (error) { console.error("email alert failed:", error.message); }
  };
}
