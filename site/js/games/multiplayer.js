// Online races with friends, straight from browser to browser (WebRTC). The site has
// no server of its own: PeerJS's free public service only introduces the devices to
// each other by race code, and the race itself then runs directly between them.
//
// One player hosts. The others connect to the host, who passes everyone's cars on.
// There is one session at a time, and it outlives the page: changing circuit in the
// lobby loads a new page while the players stay connected.

import { MAX_PLAYERS, cleanCode, cleanName, cleanRules, createClock, makeCode } from "./netplay.js";

const PREFIX = "f1iq-race-";
const VERSION = 2; // raise when messages or handling change, so old and new pages don't mix
const LOST_IN_RACE = 8000; const LOST_IN_LOBBY = 90000; // ms without a word
const FIND_FOR = 60000; // how long a guest keeps looking for the host

let session = null;
export const currentSession = () => session;

let library = null;
function loadPeerJs() {
  library ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = new URL("../../vendor/peerjs.min.js", import.meta.url).href;
    s.onload = () => resolve(window.Peer);
    s.onerror = () => { library = null; reject(new Error("Couldn't load online play. Check your connection.")); };
    document.head.append(s);
  });
  return library;
}

const teamCode = (v) => (typeof v === "string" && /^[A-Z0-9]{2,4}$/.test(v) ? v : "");
const trackKey = (v) => (typeof v === "string" && /^\d{4}\/\d{1,2}$/.test(v) ? v : "");
const newId = () => Math.random().toString(36).slice(2, 10);

/**
 * Start a session. Host: { host: true, name, team, rules, track }. Guest: { code, name, team }.
 * Set session.onMessage(message, playerId) and session.onChange() to follow it.
 */
export function openSession(options) {
  session?.close();
  const isHost = !!options.host;
  const self = { id: isHost ? "host" : newId(), name: cleanName(options.name), team: teamCode(options.team), at: "", ready: false };
  const clock = createClock();
  const links = new Map(); // host: player id -> { conn, heard }; guest: "host" -> the same
  let peer = null; let closed = false; let racing = false; let findUntil = 0; let findTimer = null; let attempt = 0;

  const s = session = {
    isHost, id: self.id, code: isHost ? makeCode() : cleanCode(options.code),
    status: "connecting", // connecting, open, closed
    error: "", players: [self], rules: cleanRules(options.rules), track: trackKey(options.track),
    onMessage: null, onChange: null,
    /** Now on the host's clock, in ms. */
    now: () => performance.now() + (isHost ? 0 : clock.offset()),
    get ping() { return clock.ping; },
    get clockReady() { return isHost || clock.ready; },
    me: () => s.players.find((p) => p.id === self.id) || self,
    get racing() { return racing; },
    set racing(v) { racing = v; for (const l of links.values()) l.heard = performance.now(); },
    /** Guest: to the host. Host: to every player, except one if given. */
    send(message, except) {
      for (const [id, link] of links) if (id !== except && link.conn.open) { try { link.conn.send(message); } catch { /* closing */ } }
    },
    /** Change your own name, team or the circuit you have loaded. */
    update(patch) {
      Object.assign(self, patch);
      if (isHost) { settle(); share(); } else {
        Object.assign(s.me(), patch); // show it at once; the host's next message settles it
        s.send({ t: "me", name: self.name, team: self.team, at: self.at }); changed();
      }
    },
    /** Host: change the race settings or circuit. */
    setRace({ rules, track }) {
      if (rules) s.rules = cleanRules(rules);
      if (track) s.track = trackKey(track);
      share();
    },
    close(error = "") {
      if (closed) return;
      s.send({ t: "bye" });
      closed = true; s.status = "closed"; s.error = error;
      clearInterval(beat); clearTimeout(findTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", onHide);
      if (session === s) session = null;
      const old = peer; setTimeout(() => old?.destroy(), 200); // let the goodbye out first
      changed();
    },
  };
  const changed = () => s.onChange?.();
  const lobby = () => ({ t: "lobby", v: VERSION, players: s.players.map(({ id, name, team, at }) => ({ id, name, team, at })), rules: s.rules, track: s.track });
  const share = () => { s.send(lobby()); changed(); };
  /** Two players can't drive the same car: whoever was there first keeps it. */
  const settle = () => { const seen = new Set(); for (const p of s.players) { if (seen.has(p.team)) p.team = ""; if (p.team) seen.add(p.team); } };

  // ---------------------------------------------------------------- host
  const dropPlayer = (id) => {
    const link = links.get(id); if (!link) return;
    links.delete(id); link.conn.close();
    const player = s.players.find((p) => p.id === id);
    s.players = s.players.filter((p) => p.id !== id);
    s.send({ t: "left", id });
    s.onMessage?.({ t: "left", id, name: player?.name }, id);
    share();
  };
  const onGuest = (conn) => {
    let id = null;
    conn.on("data", (m) => {
      if (!m || typeof m !== "object" || closed) return;
      if (m.t === "hello" && !id) {
        const wanted = typeof m.id === "string" && /^[a-z0-9]{4,12}$/.test(m.id) && m.id !== "host" ? m.id : null;
        const back = wanted && links.has(wanted);
        const refuse = !wanted ? "Couldn't join this race." : m.v !== VERSION ? "One of you has an older version of the site. Refresh the page on both devices."
          : racing ? "This race has already started. Try again when it's over." : !back && s.players.length >= MAX_PLAYERS ? "This race is full." : "";
        if (refuse) { conn.send({ t: "no", why: refuse, retry: racing }); setTimeout(() => conn.close(), 500); return; }
        id = wanted;
        if (back) { const old = links.get(id).conn; links.set(id, { conn, heard: performance.now() }); old.close(); } else {
          links.set(id, { conn, heard: performance.now() });
          s.players.push({ id, name: cleanName(m.name), team: teamCode(m.team), at: "" });
        }
        settle(); share();
        return;
      }
      const link = links.get(id);
      if (!link || link.conn !== conn) return;
      link.heard = performance.now();
      if (m.t === "ping") conn.send({ t: "pong", c: m.c, h: performance.now() });
      else if (m.t === "me") {
        const p = s.players.find((q) => q.id === id);
        const team = teamCode(m.team);
        p.name = cleanName(m.name); p.at = trackKey(m.at);
        if (!s.players.some((q) => q !== p && q.team === team)) p.team = team;
        share();
      } else if (m.t === "bye") dropPlayer(id);
      else s.onMessage?.(m, id);
    });
    conn.on("close", () => { if (id && links.get(id)?.conn === conn) dropPlayer(id); });
    conn.on("error", () => {});
  };

  // ---------------------------------------------------------------- guest
  const lostHost = () => {
    links.clear(); clock.reset();
    if (closed) return;
    if (racing) { s.close("The connection to the host was lost."); return; }
    s.status = "connecting"; changed();
    findUntil = performance.now() + FIND_FOR;
    find();
  };
  const retry = (why) => {
    clearTimeout(findTimer);
    if (closed || links.size) return;
    if (performance.now() > findUntil) { s.close(why); return; }
    findTimer = setTimeout(find, 2500);
  };
  const find = () => {
    clearTimeout(findTimer);
    if (closed || links.size || !peer) return;
    if (peer.disconnected) { if (!peer.destroyed) peer.reconnect(); retry("Couldn't reach the service that connects players. Try again in a minute."); return; }
    const mine = ++attempt;
    const conn = peer.connect(PREFIX + s.code, { serialization: "json", reliable: false });
    if (!conn) { retry("Couldn't connect."); return; }
    let answered = false;
    const giveUp = setTimeout(() => { if (!answered && mine === attempt) { attempt += 1; conn.close(); retry("Your devices couldn't reach each other. Try putting both on the same Wi-Fi, or switch one of them between Wi-Fi and mobile data."); } }, 15000);
    conn.on("open", () => { answered = true; conn.send({ t: "hello", v: VERSION, id: self.id, name: self.name, team: self.team }); });
    conn.on("data", (m) => {
      if (!m || typeof m !== "object" || closed || mine !== attempt) return;
      if (m.t === "no") { clearTimeout(giveUp); s.close(String(m.why || "Couldn't join this race.").slice(0, 120)); return; }
      if (m.t === "lobby") {
        if (!links.size) { links.set("host", { conn, heard: performance.now() }); s.status = "open"; for (let i = 0; i < 4; i += 1) setTimeout(ping, i * 150); if (self.at) s.send({ t: "me", name: self.name, team: self.team, at: self.at }); }
        s.players = (Array.isArray(m.players) ? m.players : []).slice(0, MAX_PLAYERS).filter((p) => typeof p?.id === "string").map((p) => ({ id: p.id.slice(0, 12), name: cleanName(p.name), team: teamCode(p.team), at: trackKey(p.at) }));
        // The host has the last word on who drives which car
        const me = s.players.find((p) => p.id === self.id);
        if (me) self.team = me.team;
        s.rules = cleanRules(m.rules); s.track = trackKey(m.track);
        changed();
      }
      const link = links.get("host"); if (!link) return;
      link.heard = performance.now();
      if (m.t === "pong") { if (Number.isFinite(m.c) && Number.isFinite(m.h)) clock.add(m.c, m.h, performance.now()); } else if (m.t === "bye") s.close("The host closed the race.");
      else if (m.t !== "lobby") s.onMessage?.(m, "host");
    });
    conn.on("close", () => { clearTimeout(giveUp); if (mine !== attempt) return; if (links.size) lostHost(); else retry("Couldn't connect to the race."); });
    conn.on("error", () => {});
  };
  const ping = () => { if (!isHost) s.send({ t: "ping", c: performance.now() }); };

  // ---------------------------------------------------------------- both
  const beat = setInterval(() => {
    if (isHost) s.send({ t: "beat" }); else ping();
    // A hidden page's timers barely run, so only judge silence while on screen
    if (document.hidden) return;
    for (const [id, link] of [...links]) {
      if (performance.now() - link.heard < (racing ? LOST_IN_RACE : LOST_IN_LOBBY)) continue;
      if (isHost) dropPlayer(id); else { attempt += 1; link.conn.close(); lostHost(); }
    }
  }, 1500);
  // Phones cut the connection while you are in another app (sending the code, say)
  const onVisible = () => {
    if (document.hidden || closed) return;
    for (const l of links.values()) l.heard = performance.now();
    clock.reset(); ping(); setTimeout(ping, 200); setTimeout(ping, 400);
    if (peer?.disconnected && !peer.destroyed) peer.reconnect();
  };
  const onHide = (e) => { if (!e.persisted) s.close(); };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("pagehide", onHide);

  const register = (Peer) => {
    if (closed) return;
    peer = isHost ? new Peer(PREFIX + s.code) : new Peer(PREFIX + "guest-" + self.id);
    peer.on("open", () => {
      if (closed) return;
      if (isHost) { s.status = "open"; changed(); } else if (!links.size && !findTimer) { findUntil = performance.now() + FIND_FOR; find(); }
    });
    if (isHost) peer.on("connection", onGuest);
    // Losing the introduction service doesn't touch a running race; get it back quietly
    peer.on("disconnected", () => { if (!closed) setTimeout(() => { if (!closed && !document.hidden && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 2000); });
    peer.on("error", (e) => {
      if (closed) return;
      if (e.type === "peer-unavailable") { retry("No race found with that code. Check it with the host, who needs to keep the page open."); return; }
      if (e.type === "unavailable-id" && isHost && s.status !== "open") { peer.destroy(); s.code = makeCode(); register(Peer); return; }
      if (e.type === "browser-incompatible") { s.close("This browser can't play online."); return; }
      if (links.size || (isHost && s.status === "open")) return;
      s.close("Couldn't reach the service that connects players. Check your connection and try again in a minute.");
    });
  };
  loadPeerJs().then(register, (e) => s.close(e.message));
  return s;
}
