// Online races with friends, straight from browser to browser (WebRTC). The site has
// no server of its own: PeerJS's free public service only introduces the devices to
// each other by race code, and the race itself then runs directly between them.
//
// One player hosts. The others connect to the host, who passes everyone's cars on.
// There is one session at a time, and it outlives the page: changing circuit in the
// lobby loads a new page while the players stay connected.

import { MAX_PLAYERS, cleanCode, cleanName, cleanRules, createClock, makeCode } from "./netplay.js";

const PREFIX = "f1iq-race-";
const VERSION = 3; // raise when messages or handling change, so old and new pages don't mix
const LOST_IN_RACE = 8000; const LOST_IN_LOBBY = 20000; // ms without a word
export const ROOM_FOR = 30 * 60000; // ms a room stays open; joining or finishing a race starts it again
const NO_ANSWER = 7000; const NO_ROUTE = 15000; // ms for the host's page to answer, then for a route between the devices
const CLOSED = "The room closed after 30 minutes. Create a new one to race again.";
const HOST_AWAY = "Waiting for the host. They need to come back to the race page and keep it on their screen.";
const BLOCKED = "The host answered, but your two networks block direct connections. Put both phones on the same Wi-Fi, or switch one of them to mobile data.";
// Finds each device's public address. PeerJS's own list also names relay servers that no longer exist.
const ICE = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] };

// Phones may throw the page away while you are in another app. This brings you back to the same race.
const SAVED = "f1iq-online";
const store = (value) => { try { if (value) sessionStorage.setItem(SAVED, JSON.stringify(value)); else sessionStorage.removeItem(SAVED); } catch { /* storage blocked */ } };
/** The race this tab was in before it reloaded, as options for openSession, or null. */
export function savedSession() {
  try {
    const v = JSON.parse(sessionStorage.getItem(SAVED));
    return v && v.until > Date.now() && cleanCode(v.code) ? { until: v.until, host: !!v.host, code: cleanCode(v.code), id: v.id, token: v.token } : null;
  } catch { return null; }
}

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
 * Coming back after a reload, also what savedSession() returned.
 * Set session.onMessage(message, playerId) and session.onChange() to follow it.
 */
export function openSession(options) {
  session?.close();
  const isHost = !!options.host;
  const self = { id: isHost ? "host" : /^[a-z0-9]{4,12}$/.test(options.id || "") ? options.id : newId(), name: cleanName(options.name), team: teamCode(options.team), at: "", away: false };
  const clock = createClock();
  const links = new Map(); // host: player id -> { conn, heard }; guest: "host" -> the same
  let peer = null; let closed = false; let racing = false; let findTimer = null; let attempt = 0;
  let blocked = 0; let hiddenAt = 0; let wake = null;
  const token = typeof options.token === "string" && options.token ? options.token : newId() + newId(); // proves to PeerJS that a returning page is the same player

  const s = session = {
    isHost, id: self.id, code: cleanCode(options.code) || (isHost ? makeCode() : ""),
    status: "connecting", // connecting, open, closed
    error: "", detail: "", players: [self], rules: cleanRules(options.rules), track: trackKey(options.track),
    onMessage: null, onChange: null,
    until: Number.isFinite(options.until) ? Math.min(options.until, Date.now() + ROOM_FOR) : Date.now() + ROOM_FOR, // when the room closes, by this device's own clock
    /** Now on the host's clock, in ms. */
    now: () => performance.now() + (isHost ? 0 : clock.offset()),
    get ping() { return clock.ping; },
    get clockReady() { return isHost || clock.ready; },
    me: () => s.players.find((p) => p.id === self.id) || self,
    get racing() { return racing; },
    set racing(v) {
      if (racing && !v) s.keepOpen();
      racing = v; for (const l of links.values()) l.heard = performance.now();
    },
    /** Host: start the room's 30 minutes again. */
    keepOpen() { if (isHost) { s.until = Date.now() + ROOM_FOR; remember(); } },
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
    /** End the session. `keep` leaves the way back open (see savedSession). */
    close(error = "", keep = false) {
      if (closed) return;
      if (!keep) s.send({ t: "bye" });
      closed = true; s.status = "closed"; s.error = error;
      if (keep) store(ticket()); else store(null);
      wake?.release?.().catch(() => {}); wake = null;
      clearInterval(beat); clearTimeout(findTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.removeEventListener("pagehide", onHide);
      if (session === s) session = null;
      const old = peer; setTimeout(() => old?.destroy(), 200); // let the goodbye out first
      changed();
    },
  };
  const changed = () => s.onChange?.();
  const ticket = () => ({ host: isHost, code: s.code, id: self.id, token, until: s.until });
  const remember = () => { if (!closed) store(ticket()); };
  const explain = (text) => { if (s.detail !== text) { s.detail = text; changed(); } };
  // A sleeping screen freezes the page too, so keep it on while you are in a race
  const stayAwake = () => { if (!document.hidden && !closed) navigator.wakeLock?.request("screen").then((w) => { if (closed) w.release(); else wake = w; }).catch(() => {}); };
  const lobby = () => ({ t: "lobby", v: VERSION, players: s.players.map(({ id, name, team, at, away }) => ({ id, name, team, at, away })), rules: s.rules, track: s.track, left: s.until - Date.now() });
  const share = () => { s.send(lobby()); changed(); };
  /** Two players can't drive the same car: whoever was there first keeps it. */
  const settle = () => { const seen = new Set(); for (const p of s.players) { if (seen.has(p.team)) p.team = ""; if (p.team) seen.add(p.team); } };

  // ---------------------------------------------------------------- host
  /** A player's connection is gone. Unless they chose to leave, their place and car are kept for them. */
  const dropPlayer = (id, gone = false) => {
    const link = links.get(id); if (!link) return;
    links.delete(id); link.conn.close();
    const player = s.players.find((p) => p.id === id);
    if (gone) s.players = s.players.filter((p) => p.id !== id); else if (player) player.away = true;
    s.send({ t: "left", id });
    s.onMessage?.({ t: "left", id }, id);
    share();
  };
  const onGuest = (conn) => {
    let id = null;
    conn.on("data", (m) => {
      if (!m || typeof m !== "object" || closed) return;
      if (m.t === "hello" && !id) {
        const wanted = typeof m.id === "string" && /^[a-z0-9]{4,12}$/.test(m.id) && m.id !== "host" ? m.id : null;
        const back = wanted && s.players.find((p) => p.id === wanted);
        const spare = s.players.length < MAX_PLAYERS ? null : s.players.find((p) => p.away); // when full, someone who is away makes room
        const refuse = !wanted ? "Couldn't join this race." : m.v !== VERSION ? "One of you has an older version of the site. Refresh the page on both devices."
          : racing ? "The race is on. You'll join the room when it finishes." : !back && !spare && s.players.length >= MAX_PLAYERS ? "This race is full." : "";
        if (refuse) { conn.send({ t: "no", why: refuse, retry: racing && wanted && m.v === VERSION }); setTimeout(() => conn.close(), 500); return; }
        id = wanted;
        const old = links.get(id)?.conn;
        links.set(id, { conn, heard: performance.now() });
        old?.close();
        if (back) back.away = false; else {
          if (spare) s.players = s.players.filter((p) => p !== spare);
          s.players.push({ id, name: cleanName(m.name), team: teamCode(m.team), at: "", away: false });
          s.keepOpen();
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
      } else if (m.t === "bye") dropPlayer(id, true);
      else s.onMessage?.(m, id);
    });
    conn.on("close", () => { if (id && links.get(id)?.conn === conn) dropPlayer(id); });
    conn.on("error", () => {});
  };

  // ---------------------------------------------------------------- guest
  const lostHost = () => {
    links.clear(); clock.reset();
    if (closed) return;
    if (racing) { s.close("The connection to the host was lost.", true); return; }
    s.status = "connecting"; s.detail = HOST_AWAY; changed();
    find();
  };
  const retry = (why, wait = 2500) => {
    clearTimeout(findTimer);
    if (closed || links.size) return;
    if (Date.now() > s.until) { s.close(CLOSED); return; }
    explain(why);
    findTimer = setTimeout(find, wait);
  };
  const find = () => {
    clearTimeout(findTimer);
    if (closed || links.size || !peer) return;
    if (!peer.open) { revive(); retry("Reaching the service that connects players."); return; }
    const mine = ++attempt;
    const conn = peer.connect(PREFIX + s.code, { serialization: "json", reliable: false });
    if (!conn) { retry("Reaching the service that connects players."); return; }
    // The host's page answers at once if it is awake. An answer but no connection means the networks are in the way.
    const answered = () => !!conn.peerConnection?.remoteDescription;
    const drop = (why) => { attempt += 1; conn.close(); retry(why, 500); };
    let giveUp = setTimeout(() => {
      if (mine !== attempt || conn.open) return;
      if (!answered()) { drop(HOST_AWAY); return; }
      giveUp = setTimeout(() => { if (mine === attempt && !conn.open) noRoute(); }, NO_ROUTE);
    }, NO_ANSWER);
    const noRoute = () => {
      clearTimeout(giveUp); blocked += 1;
      if (blocked >= 2) { attempt += 1; conn.close(); s.close(BLOCKED); } else drop("The host answered. Trying another way to connect.");
    };
    conn.on("open", () => { clearTimeout(giveUp); conn.send({ t: "hello", v: VERSION, id: self.id, name: self.name, team: self.team }); });
    conn.on("data", (m) => {
      if (!m || typeof m !== "object" || closed || mine !== attempt) return;
      if (m.t === "no" && m.retry) { attempt += 1; clearTimeout(giveUp); conn.close(); retry(String(m.why).slice(0, 120), 5000); return; }
      if (m.t === "no") { clearTimeout(giveUp); s.close(String(m.why || "Couldn't join this race.").slice(0, 120)); return; }
      if (m.t === "lobby") {
        if (!links.size) { links.set("host", { conn, heard: performance.now() }); s.status = "open"; s.detail = ""; blocked = 0; remember(); for (let i = 0; i < 4; i += 1) setTimeout(ping, i * 150); if (self.at) s.send({ t: "me", name: self.name, team: self.team, at: self.at }); }
        s.players = (Array.isArray(m.players) ? m.players : []).slice(0, MAX_PLAYERS).filter((p) => typeof p?.id === "string").map((p) => ({ id: p.id.slice(0, 12), name: cleanName(p.name), team: teamCode(p.team), at: trackKey(p.at), away: p.away === true }));
        // The host has the last word on who drives which car
        const me = s.players.find((p) => p.id === self.id);
        if (me) self.team = me.team;
        if (Number.isFinite(m.left)) { s.until = Date.now() + Math.max(0, Math.min(ROOM_FOR, m.left)); remember(); }
        s.rules = cleanRules(m.rules); s.track = trackKey(m.track);
        changed();
      }
      const link = links.get("host"); if (!link) return;
      link.heard = performance.now();
      if (m.t === "pong") { if (Number.isFinite(m.c) && Number.isFinite(m.h)) clock.add(m.c, m.h, performance.now()); } else if (m.t === "bye") s.close("The host closed the race.");
      else if (m.t !== "lobby") s.onMessage?.(m, "host");
    });
    conn.on("close", () => { clearTimeout(giveUp); if (mine !== attempt) return; if (links.size) lostHost(); else if (answered()) noRoute(); else retry(HOST_AWAY); });
    conn.on("error", () => {});
  };
  const ping = () => { if (!isHost) s.send({ t: "ping", c: performance.now() }); };

  // ---------------------------------------------------------------- both
  const beat = setInterval(() => {
    if (isHost) s.send({ t: "beat" }); else ping();
    // A hidden page's timers barely run, so only judge silence while on screen
    if (document.hidden) return;
    if (!racing && Date.now() > s.until && (isHost || !links.size)) { s.close(CLOSED); return; }
    for (const [id, link] of [...links]) {
      if (performance.now() - link.heard < (racing ? LOST_IN_RACE : LOST_IN_LOBBY)) continue;
      if (isHost) dropPlayer(id); else { attempt += 1; link.conn.close(); lostHost(); }
    }
  }, 1500);
  // Phones freeze the page while you are in another app (sending the code, say) and cut
  // its connections, sometimes without telling it. So on return, always sign in again.
  const revive = () => {
    if (closed || document.hidden || !peer) return;
    if (peer.destroyed) register(window.Peer); else if (peer.disconnected) peer.reconnect();
  };
  const onVisible = () => {
    if (closed) return;
    if (document.hidden) { hiddenAt = performance.now(); remember(); return; }
    for (const l of links.values()) l.heard = performance.now();
    clock.reset(); ping(); setTimeout(ping, 200); setTimeout(ping, 400);
    stayAwake();
    if (hiddenAt && performance.now() - hiddenAt > 2000 && peer?.open) peer.disconnect();
    hiddenAt = 0;
    revive();
    if (!isHost && !links.size && peer) { attempt += 1; retry(HOST_AWAY, 800); }
  };
  // Closing or reloading the page: the others see the connection drop, and a reload can rejoin
  const onHide = (e) => { if (!e.persisted) { remember(); s.onChange = null; closed = true; clearInterval(beat); peer?.destroy(); if (session === s) session = null; } };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("pageshow", onVisible);
  window.addEventListener("pagehide", onHide);

  const register = (Peer) => {
    if (closed) return;
    const mine = peer = new Peer(PREFIX + (isHost ? s.code : `guest-${self.id}`), { token, config: ICE });
    peer.on("open", () => {
      if (closed || mine !== peer) return;
      remember();
      if (isHost) { s.status = "open"; changed(); } else if (!links.size && !findTimer) find();
    });
    if (isHost) peer.on("connection", onGuest);
    // Losing the introduction service doesn't touch a running race; get it back quietly
    peer.on("disconnected", () => { if (!closed) setTimeout(() => { if (mine === peer && !mine.destroyed) revive(); }, 2000); });
    peer.on("error", (e) => {
      if (closed || mine !== peer) return;
      if (e.type === "peer-unavailable") { attempt += 1; retry(`No open race with the code ${s.code} yet. Check the code, and ask the host to go back to the race page.`); return; }
      if (e.type === "unavailable-id" && isHost && s.status !== "open") { peer.destroy(); s.code = makeCode(); register(Peer); return; }
      if (e.type === "browser-incompatible") { s.close("This browser can't play online."); return; }
      if (links.size || s.detail || document.hidden || (isHost && s.status === "open")) return;
      s.close("Couldn't reach the service that connects players. Check your connection and try again in a minute.");
    });
  };
  stayAwake();
  loadPeerJs().then(register, (e) => s.close(e.message));
  return s;
}
