// Deepward Chapter 2 — The Black Sea. Pure sim (no DOM): boat, islands, light, eels, fog.
import {
  SEA_W, SEA_H, DOCK, ISLE_R, START_LIGHT, PROD, CAP_S, UP_GROWTH, ISLANDS, isle, MAX_LV, PRISM_MUL, SUN_NEED, PROD_MUL,
  LINE_FRAC, lineCost, DOCK_UP, dockUp, EEL_WARN, EEL_HIT, BITE_LOSS, EEL_EVERY, FOG_DRAIN, DEEP_Y, BOTTLES, FISH_MAX, FISH_EVERY, FISH_SECS, FISH_MIN,
} from './sea-data.js?v=24';

export const SEA_VERSION = 1;
const OFFLINE_MAX = 8 * 3600;

export function createSea() {
  const s = {
    v: SEA_VERSION, bank: START_LIGHT, sunLit: false, endingSeen: false, introSeen: false,
    up: { speed: 0, hold: 0, lantern: 0, hull: 0 },
    isl: Object.fromEntries(ISLANDS.map((i) => [i.id, { lit: false, lv: 0, store: 0, line: 0 }])),
    bottles: {}, stats: { time: 0, made: 0, bites: 0, towed: 0, trips: 0 },
    boat: { x: DOCK.x, y: DOCK.y - 30, vx: 0, vy: 0, ang: -Math.PI / 2, hold: 0, lantern: 10, hull: 3 },
    savedAt: Date.now(),
  };
  return init(s);
}
// runtime-only fields (not saved)
function init(s) {
  s.eels = []; s.fish = []; s.fishT = 0; s.events = []; s.eelT = 4; s.at = null; s.inDark = false; s.inFog = false; s.loadT = 0; s.bankT = 0;
  s.fog = [0, 1, 2, 3, 4].map((k) => ({ x: (k * 137) % SEA_W, y: 380 + ((k * 211) % 520), r: 34 + (k % 3) * 10, vx: k % 2 ? 6 : -5 }));
  s.boat.lantern = Math.min(s.boat.lantern, val(s, 'lantern'));
  return s;
}
export function serializeSea(s) {
  const { eels, fish, fishT, events, eelT, at, inDark, inFog, loadT, bankT, fog, ...keep } = s;
  return JSON.parse(JSON.stringify({ ...keep, savedAt: Date.now() }));
}
export function loadSea(d) {
  if (!d || d.v !== SEA_VERSION) return null;
  const s = createSea();
  Object.assign(s, d);
  s.up = { ...createSea().up, ...d.up };
  for (const i of ISLANDS) s.isl[i.id] = { lit: false, lv: 0, store: 0, line: 0, ...(d.isl || {})[i.id] };
  return init(s);
}

// ---------- derived numbers ----------
export const val = (s, id) => { const u = dockUp(id); return u.vals[Math.min(s.up[id], u.vals.length - 1)]; };
export const holdMax = (s) => val(s, 'hold');
export const dockCost = (s, id) => dockUp(id).costs[s.up[id]];
export function prod(s, id) {
  const i = isle(id), st = s.isl[id];
  if (!st.lit || i.final) return 0;
  return i.base * PROD_MUL * PROD[st.lv] * (s.isl.spire.lit ? PRISM_MUL : 1);
}
export const cap = (s, id) => Math.max(30, Math.round(prod(s, id) * CAP_S));
export const upCost = (s, id) => { const i = isle(id), lv = s.isl[id].lv; return lv >= MAX_LV ? undefined : Math.round(i.up * Math.pow(UP_GROWTH, lv - 1)); };
export const totalProd = (s) => ISLANDS.reduce((a, i) => a + prod(s, i.id), 0);
export const litCount = (s) => ISLANDS.filter((i) => !i.final && s.isl[i.id].lit).length;
export const linesOpen = (s) => s.isl.pier.lit;
export const sunSeen = (s) => s.isl.fog.lit || s.isl.spire.lit;
export const nextLine = (s, id) => { const l = s.isl[id].line; return l >= LINE_FRAC.length - 1 ? undefined : lineCost(isle(id), l); };

const d2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
export function inLight(s, x, y) {
  if (s.sunLit) return true;
  if (d2(x, y, DOCK.x, DOCK.y) < DOCK.r ** 2) return true;
  for (const i of ISLANDS) if (s.isl[i.id].lit && d2(x, y, i.x, i.y) < ISLE_R ** 2) return true;
  return false;
}
export function inFog(s, x, y) { return !s.isl.fog.lit && !s.sunLit && s.fog.some((f) => d2(x, y, f.x, f.y) < f.r ** 2); }
export const danger = (y) => Math.max(0, Math.min(1, (DOCK.y - 80 - y) / (DOCK.y - 80 - DEEP_Y)));
export function eelEvery(y) { const k = danger(y); return y < DEEP_Y ? EEL_EVERY[1] : EEL_EVERY[0] + (EEL_EVERY[1] - EEL_EVERY[0]) * k; }

// ---------- one tick ----------
// target: {x, y} in sea pixels (the finger), or null to drift
export function stepSea(s, dt, target) {
  const b = s.boat;
  // never stuck: with no island lit and too little light for the first one, Orla's spare light is back
  if (!s.isl.moss.lit && s.bank + b.hold < isle('moss').cost) s.bank = START_LIGHT - b.hold;
  s.stats.time += dt;
  // islands make light
  for (const i of ISLANDS) {
    const st = s.isl[i.id], p = prod(s, i.id) * dt;
    if (!p) continue;
    const f = LINE_FRAC[st.line];
    s.bank += p * f; s.stats.made += p;
    st.store = Math.min(cap(s, i.id), st.store + p * (1 - f));
  }
  // fog drifts
  for (const f of s.fog) { f.x += f.vx * dt; if (f.x < -40) f.x = SEA_W + 40; if (f.x > SEA_W + 40) f.x = -40; }
  // steer
  const sp = val(s, 'speed');
  if (target) {
    const dx = target.x - b.x, dy = target.y - b.y, L = Math.hypot(dx, dy);
    if (L > 4) {
      const k = Math.min(1, L / 24);
      const tvx = (dx / L) * sp * k, tvy = (dy / L) * sp * k, a = Math.min(1, dt * 3);
      b.vx += (tvx - b.vx) * a; b.vy += (tvy - b.vy) * a;
    } else { b.vx *= Math.exp(-dt * 4); b.vy *= Math.exp(-dt * 4); }
  } else { b.vx *= Math.exp(-dt * 2); b.vy *= Math.exp(-dt * 2); }
  if (Math.hypot(b.vx, b.vy) > 3) b.ang = Math.atan2(b.vy, b.vx);
  b.x += b.vx * dt; b.y += b.vy * dt;
  // land is solid
  for (const i of ISLANDS) {
    const r = i.land + 5, dd = d2(b.x, b.y, i.x, i.y);
    if (dd < r * r) { const L = Math.sqrt(dd) || 1, nx = (b.x - i.x) / L, ny = (b.y - i.y) / L; b.x = i.x + nx * r; b.y = i.y + ny * r; const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= vn * nx; b.vy -= vn * ny; } }
  }
  b.x = Math.max(8, Math.min(SEA_W - 8, b.x)); b.y = Math.max(40, Math.min(DOCK.y - 6, b.y));
  // where are we
  s.at = null;
  if (d2(b.x, b.y, DOCK.x, DOCK.y) < 34 ** 2) s.at = 'dock';
  else for (const i of ISLANDS) if (d2(b.x, b.y, i.x, i.y) < (i.land + 16) ** 2) { s.at = i.id; break; }
  // the lantern
  s.inDark = !inLight(s, b.x, b.y);
  s.inFog = inFog(s, b.x, b.y);
  const maxL = val(s, 'lantern');
  if (s.inDark && !s.at) {   // tied up at any island = sheltered
    b.lantern -= dt * (s.inFog ? FOG_DRAIN : 1) * (s.isl.fog.lit ? 0.5 : 1);
    if (b.lantern <= 0) return tow(s, 'dark');
  } else b.lantern = Math.min(maxL, b.lantern + dt * 10);
  // load at an island, bank at the dock
  if (s.at && s.at !== 'dock') {
    const st = s.isl[s.at], room = holdMax(s) - b.hold;
    if (st.lit && st.store >= 1 && room >= 1) {
      const amt = Math.min(st.store, room, Math.max(60, cap(s, s.at) * 1.2) * dt);
      st.store -= amt; b.hold += amt;
      s.loadT -= dt; if (s.loadT <= 0) { s.loadT = 0.12; s.events.push({ type: 'load', id: s.at }); }
      if (holdMax(s) - b.hold < 1) s.events.push({ type: 'full' });
    }
  }
  if (s.at !== 'dock') s.carrying = false;
  if (s.at === 'dock') {
    if (b.hold >= 1 && !s.carrying) {
      const amt = Math.min(b.hold, Math.max(80, b.hold * 2.5) * dt);
      b.hold -= amt; s.bank += amt;
      s.bankT -= dt; if (s.bankT <= 0) { s.bankT = 0.1; s.events.push({ type: 'bank' }); }
      if (b.hold < 1) { s.bank += b.hold; b.hold = 0; s.stats.trips++; s.events.push({ type: 'banked' }); }
    }
    const hm = val(s, 'hull');
    if (b.hull < hm) { b.hull = hm; s.events.push({ type: 'repair' }); }
  }
  // glow fish: spawn in dark water, scoop by sailing through
  s.fishT -= dt;
  if (s.fishT <= 0 && s.fish.length < FISH_MAX && !s.sunLit) {
    s.fishT = s.fish.length < 6 ? 0.2 : FISH_EVERY;
    for (let k = 0; k < 8; k++) {
      const x = 20 + Math.random() * (SEA_W - 40), y = Math.max(DEEP_Y - 120, b.y - 420) + Math.random() * 520;
      if (y > DOCK.y - 20 || inLight(s, x, y) || ISLANDS.some((i) => d2(x, y, i.x, i.y) < (i.land + 12) ** 2)) continue;
      s.fish.push({ x, y, ph: Math.random() * 6.28 });
      break;
    }
  }
  for (let k = s.fish.length - 1; k >= 0; k--) {
    const f = s.fish[k];
    f.ph += dt; f.x += Math.cos(f.ph * 0.7) * 6 * dt; f.y += Math.sin(f.ph * 0.5) * 4 * dt;
    if (d2(b.x, b.y, f.x, f.y) < 11 ** 2) {
      const room = holdMax(s) - b.hold;
      if (room < 1) continue;
      const worth = Math.min(room, Math.round(Math.max(FISH_MIN, totalProd(s) * FISH_SECS) * (1 + 2 * danger(f.y))));
      b.hold += worth; s.stats.fish = (s.stats.fish | 0) + 1;
      s.fish.splice(k, 1);
      s.events.push({ type: 'fish', x: f.x, y: f.y, n: worth });
    }
  }
  // bottles from Orla
  BOTTLES.forEach((bt, k) => {
    if (!s.bottles[k] && d2(b.x, b.y, bt.x, bt.y) < 12 ** 2) { s.bottles[k] = true; s.events.push({ type: 'bottle', k, x: bt.x, y: bt.y }); }
  });
  // eels: only in dark water
  if (s.inDark && !s.at) {
    s.eelT -= dt;
    if (s.eelT <= 0) {
      s.eelT = eelEvery(b.y) * (0.75 + ((s.stats.time * 7.31) % 1) * 0.5);
      const ex = b.x + b.vx * EEL_WARN * 0.9, ey = b.y + b.vy * EEL_WARN * 0.9;
      s.eels.push({ x: ex, y: ey, t: 0, hit: false });
      s.events.push({ type: 'ripple', x: ex, y: ey });
    }
  } else s.eelT = Math.max(s.eelT, 1.2);
  for (let k = s.eels.length - 1; k >= 0; k--) {
    const e = s.eels[k];
    const was = e.t; e.t += dt;
    if (was < EEL_WARN && e.t >= EEL_WARN) {
      s.events.push({ type: 'strike', x: e.x, y: e.y });
      if (d2(b.x, b.y, e.x, e.y) < EEL_HIT ** 2) {
        e.hit = true;
        const lost = Math.floor(b.hold * BITE_LOSS);
        b.hold -= lost; b.hull--; s.stats.bites++;
        s.events.push({ type: 'bite', x: b.x, y: b.y, lost });
        if (b.hull <= 0) return tow(s, 'eel');
      }
    }
    if (e.t > EEL_WARN + 0.7) s.eels.splice(k, 1);
  }
}

function tow(s, why) {
  const b = s.boat;
  const lost = Math.floor(b.hold);
  b.hold = 0; b.x = DOCK.x; b.y = DOCK.y - 30; b.vx = b.vy = 0; b.ang = -Math.PI / 2;
  b.lantern = val(s, 'lantern'); b.hull = val(s, 'hull');
  s.eels.length = 0; s.eelT = 4; s.stats.towed++;
  s.events.push({ type: 'towed', why, lost });
}

// ---------- spending ----------
export function islandAction(s, id) {
  // what the big button at this island does right now
  const i = isle(id), st = s.isl[id];
  if (i.final) return s.sunLit ? null : { kind: 'sun', cost: SUN_NEED, ok: s.boat.hold >= SUN_NEED };
  if (!st.lit) return { kind: 'light', cost: i.cost, ok: s.bank >= i.cost };
  const c = upCost(s, id);
  return c === undefined ? null : { kind: 'up', cost: c, ok: s.bank >= c };
}
export function lightIsland(s, id) {
  const a = islandAction(s, id);
  if (!a || !a.ok || s.at !== id) return false;
  const st = s.isl[id];
  if (a.kind === 'sun') {
    s.boat.hold -= SUN_NEED; s.sunLit = true; st.lit = true;
    s.eels.length = 0;
    s.events.push({ type: 'sunrise' });
    return true;
  }
  s.bank -= a.cost;
  if (a.kind === 'light') { st.lit = true; st.lv = 1; s.events.push({ type: 'lit', id }); }
  else { st.lv++; s.events.push({ type: 'up', id, lv: st.lv }); }
  return true;
}
export function buyLine(s, id) {
  const c = nextLine(s, id);
  if (c === undefined || !linesOpen(s) || !s.isl[id].lit || s.bank < c || s.at !== id) return false;
  s.bank -= c; s.isl[id].line++;
  s.events.push({ type: 'line', id });
  return true;
}
export function buyDock(s, id) {
  const c = dockCost(s, id);
  if (c === undefined || s.bank < c || s.at !== 'dock') return false;
  s.bank -= c; s.up[id]++;
  const b = s.boat;
  if (id === 'lantern') b.lantern = val(s, 'lantern');
  if (id === 'hull') b.hull = val(s, 'hull');
  s.events.push({ type: 'dockup', id });
  return true;
}
// load light from the bank into the hold (for the Sun Isle trip)
export function carryLight(s) {
  if (s.at !== 'dock' || !sunSeen(s)) return 0;
  const amt = Math.floor(Math.min(s.bank, holdMax(s) - s.boat.hold));
  if (amt <= 0) return 0;
  s.bank -= amt; s.boat.hold += amt; s.carrying = true;
  return amt;
}

// time away: islands keep making light (up to 8 h)
export function applyOffline(s, secs) {
  secs = Math.max(0, Math.min(OFFLINE_MAX, secs));
  let gain = 0;
  for (const i of ISLANDS) {
    const st = s.isl[i.id], p = prod(s, i.id) * secs;
    if (!p) continue;
    const f = LINE_FRAC[st.line];
    s.bank += p * f; gain += p * f;
    const before = st.store;
    st.store = Math.min(cap(s, i.id), st.store + p * (1 - f));
    gain += st.store - before;
  }
  s.stats.made += gain;
  return Math.floor(gain);
}
