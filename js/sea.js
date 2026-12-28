// Deepward Chapter 2 — The Black Sea. Pure sim (no DOM): boat, islands, light, eels, fog,
// island tasks, build slots, crew, boat parts, sea events and the Old One.
import {
  SEA_W, SEA_H, DOCK, ISLE_R, START_LIGHT, PROD, CAP_S, UP_GROWTH, ISLANDS, isle, MAX_LV, SUN_NEED, PROD_MUL,
  LINE_FRAC, lineCost, DOCK_UP, dockUp, EEL_WARN, EEL_HIT, BITE_LOSS, EEL_EVERY, FOG_DRAIN, DEEP_Y, BOTTLES, FISH_MAX, FISH_EVERY, FISH_SECS, FISH_MIN,
  BLOOM, KILN, NETS, BUOY, BEAM_MUL, BELLOWS, SLOTS, SLOT_BUILDS, slotCost, TOWER_MUL, TRAP_R, SEATS, CREW, PART_SLOTS, PARTS,
  EVENT_EVERY, STORM, SWARM, OLD,
} from './sea-data.js?v=30';

export const SEA_VERSION = 1;
const OFFLINE_MAX = 8 * 3600;
const ISL0 = () => ({ lit: false, lv: 0, store: 0, line: 0, slots: [], bloomT: 0, heat: 0, crackT: 0, netT: -1, aim: null });

export function createSea() {
  const s = {
    v: SEA_VERSION, bank: START_LIGHT, sunLit: false, endingSeen: false, introSeen: false,
    up: { speed: 0, hold: 0, lantern: 0, hull: 0 },
    isl: Object.fromEntries(ISLANDS.map((i) => [i.id, ISL0()])),
    bottles: {}, stats: { time: 0, made: 0, bites: 0, towed: 0, trips: 0 },
    boat: { x: DOCK.x, y: DOCK.y - 30, vx: 0, vy: 0, ang: -Math.PI / 2, hold: 0, lantern: 10, hull: 3 },
    buoys: [], buoysOwned: 0, clearT: 0, crewOpen: {}, crew: [], partsOwned: {}, parts: [], wreck: null, evT: 45, storm: null, offer: null,
    savedAt: Date.now(),
  };
  return init(s);
}
// runtime-only fields (not saved)
function init(s) {
  s.eels = []; s.fish = []; s.fishT = 0; s.events = []; s.eelT = 4; s.at = null; s.inDark = false; s.inFog = false; s.loadT = 0; s.bankT = 0;
  s.patchT = 20; s.harpT = 0;
  s.old = { x: SEA_W / 2, y: 160, state: 'lurk', t: 0, tx: 0, ty: 0, fleeT: 0 };
  s.fog = [0, 1, 2, 3, 4].map((k) => ({ x: (k * 137) % SEA_W, y: 380 + ((k * 211) % 520), r: 34 + (k % 3) * 10, vx: k % 2 ? 6 : -5 }));
  s.boat.lantern = Math.min(s.boat.lantern, lanternMax(s));
  return s;
}
const RUNTIME = ['eels', 'fish', 'fishT', 'events', 'eelT', 'at', 'inDark', 'inFog', 'loadT', 'bankT', 'fog', 'patchT', 'harpT', 'old'];
export function serializeSea(s) {
  const keep = {};
  for (const k of Object.keys(s)) if (!RUNTIME.includes(k)) keep[k] = s[k];
  return JSON.parse(JSON.stringify({ ...keep, savedAt: Date.now() }));
}
export function loadSea(d) {
  if (!d || d.v !== SEA_VERSION) return null;
  const s = createSea();
  const fresh = createSea();
  Object.assign(s, d);
  s.up = { ...fresh.up, ...d.up };
  for (const i of ISLANDS) s.isl[i.id] = { ...ISL0(), ...(d.isl || {})[i.id] };
  for (const k of ['buoys', 'crew', 'parts']) if (!Array.isArray(s[k])) s[k] = [];
  for (const k of ['crewOpen', 'partsOwned']) if (!s[k]) s[k] = {};
  if (typeof s.evT !== 'number') s.evT = 45;
  if (typeof s.buoysOwned !== 'number') s.buoysOwned = 0;
  if (typeof s.clearT !== 'number') s.clearT = 0;
  // crew from islands already lit (older saves)
  for (const c of CREW) if (s.isl[c.from].lit && !s.crewOpen[c.id]) { s.crewOpen[c.id] = true; if (s.crew.length < SEATS) s.crew.push(c.id); }
  if (s.isl.spire.lit && !s.isl.spire.aim) s.isl.spire.aim = 'kiln';
  if (s.isl.reef.lit && s.isl.reef.netT === -1 && !(d.isl && d.isl.reef && d.isl.reef.slots)) s.isl.reef.netT = 0;
  return init(s);
}

// ---------- derived numbers ----------
export const val = (s, id) => { const u = dockUp(id); return u.vals[Math.min(s.up[id], u.vals.length - 1)]; };
export const aboard = (s, id) => s.crew.includes(id);
export const fitted = (s, id) => s.parts.includes(id);
export const holdMax = (s) => val(s, 'hold');
export const hullMax = (s) => val(s, 'hull') + (fitted(s, 'iron') ? 1 : 0);
export const lanternMax = (s) => val(s, 'lantern') * (fitted(s, 'bigLamp') ? 1.4 : 1);
export const speedOf = (s) => val(s, 'speed') * (fitted(s, 'sail') ? 1.25 : 1);
export const dockCost = (s, id) => dockUp(id).costs[s.up[id]];
export const hasSlot = (s, id, b) => s.isl[id].slots.includes(b);
export const kilnMul = (s) => { const st = s.isl.kiln; return st.crackT > 0 ? 0 : 1 + (KILN.maxMul - 1) * Math.min(1, st.heat); };
function baseProd(s, id) {
  const i = isle(id), st = s.isl[id];
  if (!st.lit || i.final) return 0;
  return i.base * PROD_MUL * PROD[st.lv] * (s.isl.spire.lit && s.isl.spire.aim === id ? BEAM_MUL : 1);
}
export const prod = (s, id) => baseProd(s, id) * (id === 'kiln' ? kilnMul(s) : 1);
export const cap = (s, id) => Math.max(30, Math.round(baseProd(s, id) * (id === 'kiln' ? KILN.maxMul : 1) * CAP_S * (hasSlot(s, id, 'store') ? 2 : 1)));
export const upCost = (s, id) => { const i = isle(id), lv = s.isl[id].lv; return lv >= MAX_LV ? undefined : Math.round(i.up * Math.pow(UP_GROWTH, lv - 1)); };
export const totalProd = (s) => ISLANDS.reduce((a, i) => a + prod(s, i.id), 0);
export const litCount = (s) => ISLANDS.filter((i) => !i.final && s.isl[i.id].lit).length;
export const linesOpen = (s) => s.isl.pier.lit;
export const sunSeen = (s) => s.isl.fog.lit || s.isl.spire.lit;
export const nextLine = (s, id) => { const l = s.isl[id].line; return l >= LINE_FRAC.length - 1 ? undefined : lineCost(isle(id), l); };
export const isleR = (s, id) => ISLE_R * (hasSlot(s, id, 'tower') ? TOWER_MUL : 1);
export const nextBuoyCost = (s) => BUOY.costs[s.buoysOwned];
export const buoysLeft = (s) => s.buoysOwned - s.buoys.length;
export const bloomBright = (s) => { const t = s.isl.moss.bloomT; if (t < 0) return 0; const ph = (t % BLOOM.cycle) / BLOOM.cycle; return Math.sin(ph * Math.PI) ** 2; };
export const netCatch = (s) => (s.isl.reef.netT < 0 ? 0 : Math.min(NETS.max, s.isl.reef.netT) * NETS.rate * prod(s, 'reef'));

const d2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
export function inLight(s, x, y) {
  if (s.sunLit) return true;
  if (d2(x, y, DOCK.x, DOCK.y) < DOCK.r ** 2) return true;
  for (const i of ISLANDS) if (s.isl[i.id].lit && d2(x, y, i.x, i.y) < isleR(s, i.id) ** 2) return true;
  for (const q of s.buoys) if (d2(x, y, q.x, q.y) < BUOY.r ** 2) return true;
  return false;
}
export const fogGone = (s) => s.clearT > 0;
export function inFog(s, x, y) { return !s.sunLit && !fogGone(s) && s.fog.some((f) => d2(x, y, f.x, f.y) < f.r ** 2); }
export const danger = (y) => Math.max(0, Math.min(1, (DOCK.y - 80 - y) / (DOCK.y - 80 - DEEP_Y)));
export function eelEvery(y) { const k = danger(y); return y < DEEP_Y ? EEL_EVERY[1] : EEL_EVERY[0] + (EEL_EVERY[1] - EEL_EVERY[0]) * k; }
const trapped = (s, x, y) => ISLANDS.some((i) => s.isl[i.id].lit && hasSlot(s, i.id, 'trap') && d2(x, y, i.x, i.y) < TRAP_R ** 2);
const rnd = Math.random;

// ---------- one tick ----------
// target: {x, y} in sea pixels (the finger), or null to drift
export function stepSea(s, dt, target) {
  const b = s.boat;
  if (s.offer) return;
  // never stuck: with no island lit and too little light for the first one, Orla's spare light is back
  if (!s.isl.moss.lit && s.bank + b.hold < isle('moss').cost) s.bank = START_LIGHT - b.hold;
  s.stats.time += dt;
  // island tasks tick
  const moss = s.isl.moss, kiln = s.isl.kiln, reef = s.isl.reef;
  if (moss.lit) moss.bloomT += dt;
  if (kiln.lit) { if (kiln.crackT > 0) { kiln.crackT -= dt; if (kiln.crackT <= 0) { kiln.crackT = 0; s.events.push({ type: 'kiln_fixed' }); } } else kiln.heat = Math.max(0, kiln.heat - KILN.decay * dt); }
  if (reef.lit && reef.netT >= 0) {
    reef.netT += dt;
    if (reef.netT > NETS.safe && rnd() < NETS.tear * dt) { reef.netT = -1; s.events.push({ type: 'net_torn' }); }
  }
  if (s.clearT > 0) s.clearT = Math.max(0, s.clearT - dt);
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
  const sp = speedOf(s);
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
  if (s.storm) { if (!s.at) { b.x += Math.cos(s.storm.ang) * STORM.push * dt; b.y += Math.sin(s.storm.ang) * STORM.push * dt; } s.storm.t -= dt; if (s.storm.t <= 0) { s.storm = null; s.events.push({ type: 'storm_end' }); } }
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
  const maxL = lanternMax(s);
  if (s.inDark && !s.at) {   // tied up at any island = sheltered
    b.lantern -= dt * (s.inFog ? FOG_DRAIN : 1) * (s.isl.fog.lit ? 0.5 : 1) * (aboard(s, 'tobb') ? 0.7 : 1);
    if (b.lantern <= 0) return tow(s, 'dark');
  } else b.lantern = Math.min(maxL, b.lantern + dt * 10);
  // Brann patches the hull at sea
  if (aboard(s, 'brann') && b.hull < hullMax(s)) { s.patchT -= dt; if (s.patchT <= 0) { s.patchT = 20; b.hull++; s.events.push({ type: 'patch', x: b.x, y: b.y }); } } else s.patchT = 20;
  // load at an island, bank at the dock
  if (s.at && s.at !== 'dock') {
    const st = s.isl[s.at], room = holdMax(s) - b.hold;
    if (st.lit && st.store >= 1 && room >= 1) {
      const amt = Math.min(st.store, room, Math.max(60, cap(s, s.at) * 1.2) * (hasSlot(s, s.at, 'jetty') ? 3 : 1) * dt);
      st.store -= amt; b.hold += amt;
      s.loadT -= dt; if (s.loadT <= 0) { s.loadT = 0.12; s.events.push({ type: 'load', id: s.at }); }
      if (holdMax(s) - b.hold < 1) s.events.push({ type: 'full' });
    }
    if (st.lit && hasSlot(s, s.at, 'jetty') && b.hull < hullMax(s)) { b.hull = hullMax(s); s.events.push({ type: 'repair' }); }
  }
  if (s.at !== 'dock') s.carrying = false;
  if (s.at === 'dock') {
    if (b.hold >= 1 && !s.carrying) {
      const amt = Math.min(b.hold, Math.max(80, b.hold * 2.5) * dt);
      b.hold -= amt; s.bank += amt;
      s.bankT -= dt; if (s.bankT <= 0) { s.bankT = 0.1; s.events.push({ type: 'bank' }); }
      if (b.hold < 1) { s.bank += b.hold; b.hold = 0; s.stats.trips++; s.events.push({ type: 'banked' }); }
    }
    if (b.hull < hullMax(s)) { b.hull = hullMax(s); s.events.push({ type: 'repair' }); }
  }
  fishTick(s, dt);
  // bottles from Orla
  BOTTLES.forEach((bt, k) => {
    if (!s.bottles[k] && d2(b.x, b.y, bt.x, bt.y) < 12 ** 2) { s.bottles[k] = true; s.events.push({ type: 'bottle', k, x: bt.x, y: bt.y }); }
  });
  // a wreck to salvage
  if (s.wreck && d2(b.x, b.y, s.wreck.x, s.wreck.y) < 16 ** 2) {
    const left = PARTS.filter((p) => !s.partsOwned[p.id]);
    if (left.length) {
      const a = left.splice((rnd() * left.length) | 0, 1)[0], c = left.length ? left[(rnd() * left.length) | 0] : null;
      s.offer = { kind: 'wreck', cards: [a, c].filter(Boolean).map((p) => p.id) };
      s.events.push({ type: 'wreck_found' });
    } else { const n = Math.round(Math.max(100, totalProd(s) * 30)); b.hold = Math.min(holdMax(s), b.hold + n); s.events.push({ type: 'salvage', n, x: b.x, y: b.y }); }
    s.wreck = null;
  }
  // sea events
  if (!s.sunLit && litCount(s) >= 1) {
    s.evT -= dt;
    if (Object.keys(s.partsOwned).length === 0 && !s.wreck && litCount(s) >= 2 && s.evT > 8) s.evT = 8;   // the first wreck comes early
    if (s.evT <= 0) { s.evT = EVENT_EVERY[0] + rnd() * (EVENT_EVERY[1] - EVENT_EVERY[0]); seaEvent(s); }
  }
  eelTick(s, dt);
  oldOneTick(s, dt);
}

function darkSpot(s, nearX, nearY, R) {
  for (let k = 0; k < 60; k++) {
    const x = R ? nearX + (rnd() - 0.5) * 2 * R : 20 + rnd() * (SEA_W - 40);
    const y = R ? nearY + (rnd() - 0.5) * 2 * R : OLD.y + rnd() * (DOCK.y - OLD.y - 40);
    if (x < 14 || x > SEA_W - 14 || y < 50 || y > DOCK.y - 20) continue;
    if (inLight(s, x, y) || ISLANDS.some((i) => d2(x, y, i.x, i.y) < (i.land + 12) ** 2)) continue;
    return { x, y };
  }
  return null;
}
function seaEvent(s) {
  const b = s.boat;
  const owned = Object.keys(s.partsOwned).length;
  const pick = !s.wreck && owned < PARTS.length && (owned === 0 || rnd() < 0.4) ? 'wreck' : rnd() < 0.5 ? 'storm' : 'swarm';
  if (pick === 'wreck') {
    const p = darkSpot(s, b.x, Math.min(b.y, DOCK.y - 150), 200) || darkSpot(s);
    if (p) { s.wreck = p; s.events.push({ type: 'wreck', x: p.x, y: p.y }); }
  } else if (pick === 'storm') {
    s.storm = { t: STORM.dur, ang: rnd() < 0.5 ? 0 : Math.PI };
    s.events.push({ type: 'storm' });
  } else {
    const c = darkSpot(s, b.x, b.y - 120, 160) || darkSpot(s);
    if (!c) return;
    for (let k = 0; k < SWARM.n; k++) { const a = rnd() * 6.28, r = rnd() * SWARM.r; s.fish.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, ph: rnd() * 6.28 }); }
    s.events.push({ type: 'swarm', x: c.x, y: c.y });
  }
}

function fishTick(s, dt) {
  const b = s.boat;
  s.fishT -= dt;
  if (s.fishT <= 0 && s.fish.length < FISH_MAX && !s.sunLit) {
    s.fishT = s.fish.length < 6 ? 0.2 : FISH_EVERY;
    const ponds = ISLANDS.filter((i) => s.isl[i.id].lit && hasSlot(s, i.id, 'pond'));
    for (let k = 0; k < 8; k++) {
      let x, y;
      if (ponds.length && rnd() < 0.5) { const p = ponds[(rnd() * ponds.length) | 0], a = rnd() * 6.28, r = isleR(s, p.id) + 8 + rnd() * 40; x = p.x + Math.cos(a) * r; y = p.y + Math.sin(a) * r; }
      else { x = 20 + rnd() * (SEA_W - 40); y = Math.max(DEEP_Y - 120, b.y - 420) + rnd() * 520; }
      if (x < 10 || x > SEA_W - 10 || y > DOCK.y - 20 || inLight(s, x, y) || ISLANDS.some((i) => d2(x, y, i.x, i.y) < (i.land + 12) ** 2)) continue;
      s.fish.push({ x, y, ph: rnd() * 6.28 });
      break;
    }
  }
  const R = fitted(s, 'net') ? 22 : 11;
  for (let k = s.fish.length - 1; k >= 0; k--) {
    const f = s.fish[k];
    f.ph += dt; f.x += Math.cos(f.ph * 0.7) * 6 * dt; f.y += Math.sin(f.ph * 0.5) * 4 * dt;
    if (d2(b.x, b.y, f.x, f.y) < R ** 2) {
      const room = holdMax(s) - b.hold;
      if (room < 1) continue;
      const worth = Math.min(room, Math.round(Math.max(FISH_MIN, totalProd(s) * FISH_SECS) * (1 + 2 * danger(f.y)) * (aboard(s, 'pip') ? 1.5 : 1)));
      b.hold += worth; s.stats.fish = (s.stats.fish | 0) + 1;
      s.fish.splice(k, 1);
      s.events.push({ type: 'fish', x: f.x, y: f.y, n: worth });
    }
  }
}

function eelTick(s, dt) {
  const b = s.boat, warn = EEL_WARN * (aboard(s, 'cat') ? 1.5 : 1);
  if (s.harpT > 0) s.harpT -= dt;
  if (s.inDark && !s.at && !trapped(s, b.x, b.y)) {
    s.eelT -= dt;
    if (s.eelT <= 0) {
      s.eelT = eelEvery(b.y) * (0.75 + rnd() * 0.5);
      const ex = b.x + b.vx * warn * 0.9, ey = b.y + b.vy * warn * 0.9;
      s.eels.push({ x: ex, y: ey, t: 0, warn });
      s.events.push({ type: 'ripple', x: ex, y: ey });
    }
  } else s.eelT = Math.max(s.eelT, 1.2);
  for (let k = s.eels.length - 1; k >= 0; k--) {
    const e = s.eels[k];
    // the harpoon spears a coming eel
    if (fitted(s, 'harpoon') && s.harpT <= 0 && e.t < e.warn * 0.85 && e.t > 0.25 && d2(b.x, b.y, e.x, e.y) < 50 ** 2) {
      s.harpT = 6; s.eels.splice(k, 1);
      const n = Math.round(Math.max(10, totalProd(s) * 3));
      b.hold = Math.min(holdMax(s), b.hold + n);
      s.events.push({ type: 'harpoon', x: e.x, y: e.y, bx: b.x, by: b.y, n });
      continue;
    }
    const was = e.t; e.t += dt;
    if (was < e.warn && e.t >= e.warn) {
      s.events.push({ type: 'strike', x: e.x, y: e.y });
      if (d2(b.x, b.y, e.x, e.y) < EEL_HIT ** 2) {
        const lost = Math.floor(b.hold * (fitted(s, 'iron') ? 0.1 : BITE_LOSS));
        b.hold -= lost; b.hull--; s.stats.bites++;
        s.events.push({ type: 'bite', x: b.x, y: b.y, lost });
        if (b.hull <= 0) return tow(s, 'eel');
      }
    }
    if (e.t > e.warn + 0.7) s.eels.splice(k, 1);
  }
}

// the Old One: hunts you in the deep water north of OLD.y, can't enter light
function oldOneTick(s, dt) {
  const o = s.old, b = s.boat;
  if (s.sunLit) { o.state = 'gone'; return; }
  const deep = b.y < OLD.y && !inLight(s, b.x, b.y) && !s.at;
  if (o.fleeT > 0) { o.fleeT -= dt; o.y = Math.max(60, o.y - 40 * dt); if (o.fleeT <= 0) o.state = 'lurk'; return; }
  if (o.state === 'lurk' || o.state === 'hunt') {
    o.state = deep ? 'hunt' : 'lurk';
    const tx = deep ? b.x : SEA_W / 2 + Math.sin(s.stats.time * 0.1) * 150, ty = deep ? b.y : 170 + Math.cos(s.stats.time * 0.13) * 60;
    const dx = tx - o.x, dy = ty - o.y, L = Math.hypot(dx, dy) || 1, v = OLD.speed * (deep ? 1 : 0.5);
    const nx = o.x + (dx / L) * v * dt, ny = o.y + (dy / L) * v * dt;
    if (!inLight(s, nx, ny)) { o.x = nx; o.y = ny; }
    if (deep && L < 70) {
      o.state = 'warn'; o.t = 0;
      o.tx = b.x + b.vx * OLD.warn * 0.8; o.ty = b.y + b.vy * OLD.warn * 0.8;
      s.events.push({ type: 'old_warn', x: o.tx, y: o.ty });
    }
  } else if (o.state === 'warn') {
    o.t += dt;
    if (fitted(s, 'harpoon') && s.harpT <= 0 && o.t > 0.3) {
      s.harpT = 6; o.state = 'flee'; o.fleeT = OLD.flee;
      s.events.push({ type: 'old_harpoon', x: o.tx, y: o.ty, bx: b.x, by: b.y });
      return;
    }
    if (o.t >= OLD.warn) {
      o.state = 'rest'; o.t = 0; o.x = o.tx; o.y = o.ty;
      s.events.push({ type: 'old_strike', x: o.tx, y: o.ty });
      if (d2(b.x, b.y, o.tx, o.ty) < OLD.hit ** 2) {
        const lost = Math.floor(b.hold * OLD.loss);
        b.hold -= lost; b.hull -= OLD.dmg; s.stats.bites++;
        s.events.push({ type: 'bite', x: b.x, y: b.y, lost, big: true });
        if (b.hull <= 0) return tow(s, 'old');
      }
    }
  } else if (o.state === 'rest') { o.t += dt; if (o.t >= OLD.rest) o.state = 'lurk'; }
}

function tow(s, why) {
  const b = s.boat;
  const lost = Math.floor(b.hold);
  b.hold = 0; b.x = DOCK.x; b.y = DOCK.y - 30; b.vx = b.vy = 0; b.ang = -Math.PI / 2;
  b.lantern = lanternMax(s); b.hull = hullMax(s);
  s.eels.length = 0; s.eelT = 4; s.stats.towed++; s.storm = null; s.carrying = false;
  s.old.state = 'lurk'; s.old.x = SEA_W / 2; s.old.y = 160; s.old.fleeT = 0;
  s.events.push({ type: 'towed', why, lost });
}

// ---------- spending + island tasks ----------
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
    s.eels.length = 0; s.storm = null; s.wreck = null;
    s.events.push({ type: 'sunrise' });
    return true;
  }
  s.bank -= a.cost;
  if (a.kind === 'light') {
    st.lit = true; st.lv = 1; s.events.push({ type: 'lit', id });
    if (id === 'reef') st.netT = 0;
    if (id === 'spire') st.aim = 'kiln';
    const c = CREW.find((q) => q.from === id);
    if (c && !s.crewOpen[c.id]) { s.crewOpen[c.id] = true; if (s.crew.length < SEATS) s.crew.push(c.id); s.events.push({ type: 'crew', id: c.id }); }
  } else { st.lv++; s.events.push({ type: 'up', id, lv: st.lv }); }
  return true;
}
export function harvestBloom(s) {
  const st = s.isl.moss;
  if (s.at !== 'moss' || !st.lit || st.bloomT < 0) return 0;
  const br = bloomBright(s), n = Math.round(br * br * BLOOM.s * Math.max(prod(s, 'moss'), 0.35));
  const got = Math.max(0, Math.min(holdMax(s) - s.boat.hold, n));
  s.boat.hold += got; st.bloomT = -BLOOM.regrow;
  s.events.push({ type: 'bloom', n: got, br });
  return got;
}
export function stoke(s) {
  const st = s.isl.kiln;
  if (s.at !== 'kiln' || !st.lit || st.crackT > 0) return false;
  st.heat += KILN.add + (rnd() - 0.5) * 2 * KILN.jitter;
  if (st.heat > 1) { st.heat = 0; st.crackT = KILN.crackS; s.events.push({ type: 'crack' }); return false; }
  s.events.push({ type: 'stoke', heat: st.heat });
  return true;
}
export function haulNets(s) {
  const st = s.isl.reef;
  if (s.at !== 'reef' || !st.lit) return 0;
  const n = st.netT >= 0 ? Math.floor(Math.min(holdMax(s) - s.boat.hold, netCatch(s))) : 0;
  s.boat.hold += n;
  st.netT = 0;
  s.events.push({ type: 'nets', n });
  return n;
}
export function pumpBellows(s) {
  if (s.at !== 'fog' || !s.isl.fog.lit) return false;
  s.clearT = Math.min(BELLOWS.max, s.clearT + BELLOWS.add);
  s.events.push({ type: 'pump' });
  return true;
}
export function aimBeam(s, id) {
  if (s.at !== 'spire' || !s.isl.spire.lit || !s.isl[id] || !s.isl[id].lit || isle(id).final) return false;
  s.isl.spire.aim = id; s.events.push({ type: 'aim', id });
  return true;
}
export function buyBuoy(s) {
  const c = nextBuoyCost(s);
  if (c === undefined || s.at !== 'pier' || s.bank < c) return false;
  s.bank -= c; s.buoysOwned++; s.events.push({ type: 'buoy_buy' });
  return true;
}
export function dropBuoy(s) {
  const b = s.boat;
  if (buoysLeft(s) <= 0 || !s.inDark || s.at) return false;
  s.buoys.push({ x: Math.round(b.x), y: Math.round(b.y) });
  s.events.push({ type: 'buoy', x: b.x, y: b.y });
  return true;
}
export function buildSlot(s, id, what) {
  const st = s.isl[id], i = isle(id);
  if (s.at !== id || !st.lit || i.final || st.slots.length >= SLOTS || st.slots.includes(what) || !SLOT_BUILDS.some((q) => q.id === what)) return false;
  const c = slotCost(i, st.slots.length);
  if (s.bank < c) return false;
  s.bank -= c; st.slots.push(what);
  s.events.push({ type: 'slot', id, what });
  return true;
}
export function setCrew(s, id) {
  if (s.at !== 'dock' || !s.crewOpen[id]) return false;
  if (aboard(s, id)) s.crew = s.crew.filter((q) => q !== id);
  else if (s.crew.length < SEATS) s.crew.push(id);
  else return false;
  return true;
}
export function setPart(s, id) {
  if (s.at !== 'dock' || !s.partsOwned[id]) return false;
  if (fitted(s, id)) s.parts = s.parts.filter((q) => q !== id);
  else if (s.parts.length < PART_SLOTS) s.parts.push(id);
  else return false;
  s.boat.hull = Math.min(Math.max(s.boat.hull, 1), hullMax(s));
  if (s.at === 'dock') s.boat.hull = hullMax(s);
  return true;
}
export function chooseWreck(s, k) {
  const o = s.offer;
  if (!o || o.kind !== 'wreck' || !o.cards[k]) return false;
  const id = o.cards[k];
  s.partsOwned[id] = true;
  if (s.parts.length < PART_SLOTS) s.parts.push(id);
  s.offer = null;
  s.events.push({ type: 'part', id });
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
  if (id === 'lantern') b.lantern = lanternMax(s);
  if (id === 'hull') b.hull = hullMax(s);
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

// time away: islands keep making light (up to 8 h); the kiln cools, nets keep fishing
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
  const k = s.isl.kiln;
  if (k.lit) { k.heat = Math.max(0, k.heat - KILN.decay * secs); k.crackT = Math.max(0, k.crackT - secs); }
  const r = s.isl.reef;
  if (r.lit && r.netT >= 0) { r.netT += secs; if (r.netT > NETS.safe && Math.random() < 1 - Math.exp(-NETS.tear * secs)) r.netT = -1; }
  if (s.isl.moss.lit && s.isl.moss.bloomT < 0) s.isl.moss.bloomT = Math.min(0, s.isl.moss.bloomT + secs);
  s.clearT = Math.max(0, s.clearT - secs);
  s.stats.made += gain;
  return Math.floor(gain);
}
