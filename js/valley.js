// Deepward Chapter 3 — The Valley. Pure sim (no DOM): map, seasons, buildings, people, events.
import { RNG, noise2 } from './rng.js?v=28';
import {
  VW, VH, SEASON_LEN, SEASONS, EAT, HEAT, GROW_EVERY, LEAVE_EVERY, STORE_BASE, START, PRICE_GROWTH, BUILD, bdef,
  LAMP_R, MILL_BOOST, IDLE_WOOD, CHOP, RIVER_BOOST, HELPERS, RELICS, EVENT_CHANCE, EVENTS, TRADES,
} from './valley-data.js?v=28';

export const VALLEY_VERSION = 1;
export const HOME = { x: 5, y: VH - 2 };   // the village (2×2) at the bottom
export const HILL = { x: 6, y: 1 };
const N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

export function makeMap(seed = 7) {
  const r = new RNG(seed);
  const t = new Array(VW * VH).fill('grass');
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < VW && y < VH) t[y * VW + x] = v; };
  // the river: from the top right, winding down past the village
  let rx = 9;
  for (let y = 0; y < VH; y++) {
    set(rx, y, 'water');
    if (y % 3 === 2) { const nx = Math.max(7, Math.min(10, rx + (r.chance(0.5) ? 1 : -1))); set(nx, y, 'water'); rx = nx; }
  }
  // forests left, rocks right and up high
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
    if (t[y * VW + x] !== 'grass') continue;
    const f = noise2(x, y, 3.2, seed), k = noise2(x + 40, y, 2.6, seed + 1);
    if (f > 0.6 && x < 8) t[y * VW + x] = 'forest';
    else if (k > 0.66 && (x > 6 || y < 8)) t[y * VW + x] = 'rock';
  }
  // a little forest and rock near home so the start works
  set(2, VH - 4, 'forest'); set(3, VH - 4, 'forest'); set(2, VH - 5, 'forest');
  set(7, VH - 8, 'rock'); set(6, VH - 9, 'rock');
  // the hill
  for (const [dx, dy] of N8) set(HILL.x + dx, HILL.y + dy, 'grass');
  set(HILL.x, HILL.y, 'hill');
  // the village
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) set(HOME.x + dx, HOME.y + dy, 'home');
  set(HOME.x - 1, HOME.y, 'grass'); set(HOME.x + 2, HOME.y, 'grass'); set(HOME.x, HOME.y - 1, 'grass'); set(HOME.x + 1, HOME.y - 1, 'grass');
  // old ruins
  for (const [x, y] of [[1, 15], [10, 13], [3, 9], [8, 6], [2, 3], [10, 2]]) set(x, y, 'ruin');
  return t;
}

export function createValley(seed = 7) {
  const ter = makeMap(seed);
  const s = {
    v: VALLEY_VERSION, seed, t: 0, season: 0, seasonT: 0, year: 1,
    food: START.food, wood: START.wood, stone: START.stone, people: START.people,
    ter, b: new Array(VW * VH).fill(null), helper: {}, seen: new Array(VW * VH).fill(false),
    relics: {}, helpersOpen: { pip: true, brann: true, tobb: true }, event: null, offer: null,
    built: [], stats: { left: 0, winters: 0, built: 0 }, done: false, introSeen: false, lineN: 0,
  };
  reveal(s, HOME.x + 0.5, HOME.y, 5.5);
  return init(s);
}
function init(s) { s.events = []; s.growT = 0; s.leaveT = 0; s.cache = null; return s; }
export function serializeValley(s) { const { events, growT, leaveT, cache, ...keep } = s; return JSON.parse(JSON.stringify(keep)); }
export function loadValley(d) { if (!d || d.v !== VALLEY_VERSION) return null; return init(Object.assign(createValley(d.seed), d)); }

export const idx = (x, y) => y * VW + x;
export const inside = (x, y) => x >= 0 && y >= 0 && x < VW && y < VH;
export function reveal(s, cx, cy, r) {
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) s.seen[idx(x, y)] = true;
}
export const seasonOf = (s) => SEASONS[s.season];
export const count = (s, id) => s.b.filter((b) => b === id).length;
export const near = (s, x, y, ter) => N8.reduce((a, [dx, dy]) => a + (inside(x + dx, y + dy) && s.ter[idx(x + dx, y + dy)] === ter ? 1 : 0), 0);
const nearB = (s, x, y, id) => N8.reduce((a, [dx, dy]) => a + (inside(x + dx, y + dy) && s.b[idx(x + dx, y + dy)] === id ? 1 : 0), 0);
export const helperAt = (s, i) => Object.keys(s.helper).find((h) => s.helper[h] === i);

// ---------- derived numbers ----------
export function room(s) { return 6 + count(s, 'house') * 4 + (s.helper.tobb !== undefined && s.b[s.helper.tobb] === 'house' ? 4 : 0); }
export function storeCap(s) { return STORE_BASE + count(s, 'store') * 100 + (s.helper.cat !== undefined && s.b[s.helper.cat] === 'store' ? 100 : 0); }
export function price(s, id) {
  const d = bdef(id), n = id === 'lamp' ? count(s, id) : Math.max(0, count(s, id) - (id === 'house' || id === 'field' ? 1 : 0));
  const k = Math.pow(PRICE_GROWTH, n);
  return Object.fromEntries(Object.entries(d.cost).map(([g, v]) => [g, Math.ceil(v * k)]));
}
export const canPay = (s, cost) => Object.entries(cost).every(([g, v]) => s[g] >= v);

// who works where: buildings in the order they were built get people first
export function staffing(s) {
  let free = s.people;
  const on = {};
  for (const i of s.built) {
    const d = bdef(s.b[i]);
    if (!d || !d.work) continue;
    if (free >= d.work) { on[i] = true; free -= d.work; } else on[i] = false;
  }
  return { on, idle: free };
}
// what one building makes per second right now
export function rateAt(s, i, on) {
  const id = s.b[i], d = bdef(id);
  if (!d || !d.make || !on[i]) return 0;
  const x = i % VW, y = (i / VW) | 0, h = helperAt(s, i), ev = s.event && s.event.id;
  let r = d.rate;
  if (d.per) r *= near(s, x, y, d.per) + (id === 'quarry' && s.ter[i] === 'rock' ? 2 : 0);
  if (id === 'field') {
    const sea = seasonOf(s).field || (s.relics.seed ? 0.3 : 0);
    const wet = near(s, x, y, 'water') > 0;
    r *= sea * (wet ? 1 + RIVER_BOOST : 1);
    let mills = 0;
    for (const [dx, dy] of N8) { const j = idx(x + dx, y + dy); if (inside(x + dx, y + dy) && s.b[j] === 'mill' && on[j]) mills++; }
    r *= 1 + MILL_BOOST * mills;
    if (s.relics.plough) r *= 1.25;
    if (ev === 'sunny') r *= 1.5;
    if (ev === 'flood' && wet) r = 0;
  }
  if (id === 'fisher' && s.relics.net) r *= 1.5;
  if (id === 'cutter' && s.relics.saw) r *= 1.25;
  if (id === 'quarry' && s.relics.pick) r *= 1.4;
  if ((h === 'pip' && (id === 'field' || id === 'fisher')) || (h === 'brann' && (id === 'cutter' || id === 'quarry'))) r *= 2;
  return r;
}
export function rates(s) {
  const { on, idle } = staffing(s);
  const out = { food: 0, wood: 0, stone: 0, idle, on };
  for (const i of s.built) { const d = bdef(s.b[i]); if (d && d.make) out[d.make] += rateAt(s, i, on); }
  out.wood += idle * IDLE_WOOD;
  out.food -= s.people * EAT;
  if (seasonOf(s).id === 'winter') out.wood -= heatUse(s);
  return out;
}
export function heatUse(s) { return count(s, 'house') * HEAT * (s.relics.stove ? 0.5 : 1) * (s.event && s.event.id === 'cold' ? 2 : 1); }

// ---------- one tick ----------
export function stepValley(s, dt) {
  if (s.done || s.offer) return;
  s.t += dt;
  const r = rates(s), cap = storeCap(s);
  for (const g of ['food', 'wood', 'stone']) s[g] = Math.max(0, Math.min(cap, s[g] + r[g] * dt));
  // people come and go
  const hungry = s.food <= 0 && r.food < 0, cold = seasonOf(s).id === 'winter' && s.wood <= 0 && count(s, 'house') > 0;
  if ((hungry || cold) && s.people > 1) {
    s.leaveT += dt;
    if (s.leaveT >= LEAVE_EVERY) { s.leaveT = 0; s.people--; s.stats.left++; s.events.push({ type: 'leave', why: hungry ? 'hungry' : 'cold' }); }
  } else s.leaveT = 0;
  if (!hungry && !cold && s.food > 5 && s.people < room(s)) {
    s.growT += dt * (s.relics.horn ? 2 : 1);
    if (s.growT >= GROW_EVERY) { s.growT = 0; s.people++; s.events.push({ type: 'arrive' }); }
  } else s.growT = 0;
  if (s.people > room(s)) s.people = room(s);
  // seasons
  s.seasonT += dt;
  if (s.seasonT >= SEASON_LEN) {
    s.seasonT = 0;
    if (seasonOf(s).id === 'winter') { s.stats.winters++; s.year++; }
    s.season = (s.season + 1) % 4;
    rollEvent(s);
    s.events.push({ type: 'season', season: s.season });
  }
}
function rollEvent(s) {
  s.event = null;
  const sid = seasonOf(s).id;
  const r = new RNG((s.seed * 31 + s.year * 7 + s.season) >>> 0);
  if (s.year === 1 && sid !== 'winter') return;           // a calm first year (but winter still comes)
  if (!r.chance(EVENT_CHANCE)) return;
  const pool = EVENTS.filter((e) => [].concat(e.when).includes(sid));
  if (!pool.length) return;
  const e = r.pick(pool);
  let text = e.text;
  const safe = e.unless === 'cat' ? (s.helper.cat !== undefined && s.b[s.helper.cat] === 'store') : e.unless === 'lamps3' ? count(s, 'lamp') >= 3 : false;
  if (safe) text = e.unlessText;
  else if (e.id === 'rats') s.food *= 0.7;
  else if (e.id === 'wolves') s.food *= 0.75;
  else if (e.id === 'travelers') s.people = Math.min(room(s), s.people + 3);
  s.event = { id: safe ? null : e.id, text };
  if (e.trade && !safe) {
    const k = r.int(0, TRADES.length - 1);
    s.offer = { kind: 'trade', trade: TRADES[k] };
  }
  s.events.push({ type: 'event', id: e.id, text });
}

// ---------- actions ----------
export function canBuild(s, x, y, id) {
  const i = idx(x, y), d = bdef(id);
  if (!inside(x, y) || !s.seen[i] || s.b[i] || !d.on.includes(s.ter[i])) return { ok: false };
  if (d.near && near(s, x, y, d.near) === 0) return { ok: false, why: `Needs ${d.near === 'water' ? 'the river' : d.near} next to it` };
  const cost = price(s, id);
  const big = Object.values(cost).some((v) => v > storeCap(s));
  if (big) return { ok: false, cost, why: `Stores hold only ${storeCap(s)}. Build Storehouses.`, show: true };
  if (d.needPeople && s.people < d.needPeople) return { ok: false, cost, why: `Needs ${d.needPeople} people`, show: true };
  return { ok: canPay(s, cost), cost, show: true, why: canPay(s, cost) ? '' : 'Not enough' };
}
export function build(s, x, y, id) {
  const c = canBuild(s, x, y, id);
  if (!c.ok) return false;
  for (const [g, v] of Object.entries(c.cost)) s[g] -= v;
  const i = idx(x, y);
  s.b[i] = id; s.built.push(i); s.stats.built++;
  if (id === 'lamp') { reveal(s, x, y, LAMP_R + (s.helper.orla === i ? 2 : 0)); if (!s.helpersOpen.orla) { s.helpersOpen.orla = true; s.events.push({ type: 'helper', id: 'orla' }); } }
  s.events.push({ type: 'built', id, x, y });
  if (id === 'bell') { s.done = true; s.events.push({ type: 'bell' }); }
  return true;
}
export function demolish(s, x, y) {
  const i = idx(x, y), id = s.b[i];
  if (!id || id === 'bell') return false;
  const cost = bdef(id).cost;
  for (const [g, v] of Object.entries(cost)) s[g] = Math.min(storeCap(s), s[g] + Math.floor(v / 2));
  s.b[i] = null; s.built = s.built.filter((j) => j !== i);
  const h = helperAt(s, i); if (h) delete s.helper[h];
  s.events.push({ type: 'demolish', x, y });
  return true;
}
export function placeHelper(s, hid, x, y) {
  const h = HELPERS.find((q) => q.id === hid), i = idx(x, y);
  if (!h || !s.helpersOpen[hid] || !h.on.includes(s.b[i])) return false;
  const other = helperAt(s, i); if (other) delete s.helper[other];
  s.helper[hid] = i;
  if (hid === 'orla' && s.b[i] === 'lamp') reveal(s, x, y, LAMP_R + 2);
  s.events.push({ type: 'helper_set', id: hid, x, y });
  return true;
}
export function salvage(s, x, y) {
  const i = idx(x, y);
  if (s.ter[i] !== 'ruin' || !s.seen[i]) return false;
  const left = RELICS.filter((r) => !s.relics[r.id]);
  const r = new RNG((s.seed + i * 13) >>> 0);
  const a = left.splice(r.int(0, left.length - 1), 1)[0], b = left.length ? left[r.int(0, left.length - 1)] : null;
  s.offer = { kind: 'ruin', i, cards: [a, b].filter(Boolean).map((q) => q.id) };
  return true;
}
export function choose(s, k) {
  const o = s.offer;
  if (!o) return false;
  if (o.kind === 'ruin') {
    const id = o.cards[k];
    if (!id) return false;
    const rel = RELICS.find((q) => q.id === id);
    if (rel.once) for (const [g, v] of Object.entries(rel.once)) s[g] = Math.min(storeCap(s) + v, s[g] + v);
    else s.relics[id] = true;
    s.ter[o.i] = 'grass';
    s.events.push({ type: 'relic', id });
    if (!s.helpersOpen.cat) { s.helpersOpen.cat = true; s.events.push({ type: 'helper', id: 'cat' }); }
  } else if (o.kind === 'trade' && k === 0) {
    const tr = o.trade;
    if (!canPay(s, tr.give)) return false;
    for (const [g, v] of Object.entries(tr.give)) s[g] -= v;
    for (const [g, v] of Object.entries(tr.get)) s[g] = Math.min(storeCap(s), s[g] + v);
    s.events.push({ type: 'traded' });
  }
  s.offer = null;
  return true;
}

// by hand: tap a forest for wood, rocks for stone
export function chop(s, x, y) {
  const i = idx(x, y), c = CHOP[s.ter[i]];
  if (!c || !s.seen[i] || s.b[i]) return 0;
  const [g, n] = c;
  s[g] = Math.min(storeCap(s), s[g] + n);
  s.events.push({ type: 'chop', x, y, g, n });
  return n;
}
