// Deepward Chapter 3 — The Valley. Pure sim (no DOM): map, seasons, buildings, people, events.
import { RNG, noise2 } from './rng.js?v=30';
import {
  VW, VH, SEASON_LEN, SEASONS, EAT, HEAT, GROW_EVERY, LEAVE_EVERY, STORE_BASE, START, PRICE_GROWTH, BUILD, bdef,
  LAMP_R, MILL_BOOST, IDLE_WOOD, CHOP, RIVER_BOOST, HELPERS, RELICS, EVENT_CHANCE, EVENTS, TRADES,
  BELL_PARTS, FORGE, WISH_WHO, GIFTS, BOOST_STEP, WOLF, LAWS,
} from './valley-data.js?v=30';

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
    food: START.food, wood: START.wood, stone: START.stone, bronze: 0, people: START.people,
    bell: 0, wish: null, boost: { food: 0, wood: 0, stone: 0 }, laws: [], wishN: 0,
    ter, b: new Array(VW * VH).fill(null), helper: {}, seen: new Array(VW * VH).fill(false),
    relics: {}, helpersOpen: { pip: true, brann: true, tobb: true }, event: null, offer: null,
    built: [], stats: { left: 0, winters: 0, built: 0, ruins: 0, wishes: 0, wolves: 0 }, done: false, introSeen: false, lineN: 0,
  };
  reveal(s, HOME.x + 0.5, HOME.y, 5.5);
  return init(s);
}
function init(s) { s.events = []; s.growT = 0; s.leaveT = 0; s.cache = null; s.wolves = []; s.wolfT = 4; s.spook = {}; return s; }
export function serializeValley(s) { const { events, growT, leaveT, cache, wolves, wolfT, spook, ...keep } = s; return JSON.parse(JSON.stringify(keep)); }
export function loadValley(d) {
  if (!d || d.v !== VALLEY_VERSION) return null;
  const s = createValley(d.seed), fresh = createValley(d.seed);
  Object.assign(s, d);
  s.stats = { ...fresh.stats, ...d.stats }; s.boost = { ...fresh.boost, ...d.boost };
  if (!Array.isArray(s.laws)) s.laws = [];
  if (typeof s.bronze !== 'number') s.bronze = 0;
  if (typeof s.bell !== 'number') s.bell = s.done ? 3 : s.b.includes('bell') ? 1 : 0;
  return init(s);
}
export const law = (s, id) => s.laws.includes(id);

export const idx = (x, y) => y * VW + x;
export const inside = (x, y) => x >= 0 && y >= 0 && x < VW && y < VH;
export function reveal(s, cx, cy, r) {
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) s.seen[idx(x, y)] = true;
}
export const seasonOf = (s) => SEASONS[s.season];
export const count = (s, id) => s.b.filter((b) => b === id).length;
export const near = (s, x, y, ter) => N8.reduce((a, [dx, dy]) => a + (inside(x + dx, y + dy) && s.ter[idx(x + dx, y + dy)] === ter ? 1 : 0), 0);
const nearB = (s, x, y, id) => N8.reduce((a, [dx, dy]) => a + (inside(x + dx, y + dy) && s.b[idx(x + dx, y + dy)] === id ? 1 : 0), 0);
export const lampR = (s, i) => LAMP_R + (s.helper.orla === i ? 2 : 0) + (law(s, 'lamps') ? 1.5 : 0);
export const helperAt = (s, i) => Object.keys(s.helper).find((h) => s.helper[h] === i);

// ---------- derived numbers ----------
export function room(s) { return 6 + count(s, 'house') * (4 + (law(s, 'big') ? 2 : 0) - (law(s, 'hearth') ? 1 : 0)) + (s.helper.tobb !== undefined && s.b[s.helper.tobb] === 'house' ? 4 : 0); }
export function storeCap(s) { return STORE_BASE + count(s, 'store') * 100 + (s.helper.cat !== undefined && s.b[s.helper.cat] === 'store' ? 100 : 0); }
export function price(s, id) {
  const d = bdef(id), n = id === 'lamp' ? count(s, id) : Math.max(0, count(s, id) - (id === 'house' || id === 'field' ? 1 : 0));
  const k = Math.pow(PRICE_GROWTH, n) * (id === 'lamp' && law(s, 'lamps') ? 1.5 : 1);
  return Object.fromEntries(Object.entries(d.cost).map(([g, v]) => [g, Math.ceil(v * k)]));
}
export const canPay = (s, cost) => Object.entries(cost).every(([g, v]) => s[g] >= v);

// who works where: buildings in the order they were built get people first
export function staffing(s) {
  let free = Math.max(0, s.people - (law(s, 'watch') ? 2 : 0));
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
  if (!d || !d.make || !on[i] || s.spook[i] > 0) return 0;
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
  if (id === 'field' && law(s, 'feast')) r *= 0.85;
  if (id === 'quarry' && law(s, 'stonefirst')) r *= 1.5;
  if (id === 'cutter' && law(s, 'stonefirst')) r *= 0.8;
  if (id === 'quarry' && law(s, 'smiths')) r *= 0.85;
  if (id === 'forge') { r = FORGE.make * (law(s, 'smiths') ? 1.5 : 1); if (s.wood < 1 || s.stone < 1) r = 0; }
  if (law(s, 'long')) r *= 1.2;
  if (s.boost[d.make]) r *= 1 + s.boost[d.make];
  if (id === 'fisher' && s.relics.net) r *= 1.5;
  if (id === 'cutter' && s.relics.saw) r *= 1.25;
  if (id === 'quarry' && s.relics.pick) r *= 1.4;
  if ((h === 'pip' && (id === 'field' || id === 'fisher')) || (h === 'brann' && (id === 'cutter' || id === 'quarry'))) r *= 2;
  return r;
}
export function rates(s) {
  const { on, idle } = staffing(s);
  const out = { food: 0, wood: 0, stone: 0, bronze: 0, idle, on };
  for (const i of s.built) { const d = bdef(s.b[i]); if (d && d.make) { const v = rateAt(s, i, on); out[d.make] += v; if (s.b[i] === 'forge' && v > 0) { const u = FORGE.use * v / FORGE.make; out.wood -= u; out.stone -= u; } } }
  out.wood += idle * IDLE_WOOD;
  out.food -= s.people * EAT * (law(s, 'long') ? 1.25 : 1) * (law(s, 'big') ? 1.15 : 1);
  if (seasonOf(s).id === 'winter') out.wood -= heatUse(s);
  return out;
}
export function heatUse(s) { return count(s, 'house') * HEAT * (s.relics.stove ? 0.5 : 1) * (law(s, 'hearth') ? 0.6 : 1) * (s.event && s.event.id === 'cold' ? 2 : 1); }

// ---------- one tick ----------
export function stepValley(s, dt) {
  if (s.done || s.offer) return;
  s.t += dt;
  const r = rates(s), cap = storeCap(s);
  for (const g of ['food', 'wood', 'stone', 'bronze']) s[g] = Math.max(0, Math.min(cap, s[g] + r[g] * dt));
  // people come and go
  const hungry = s.food <= 0 && r.food < 0, cold = seasonOf(s).id === 'winter' && s.wood <= 0 && count(s, 'house') > 0;
  if ((hungry || cold) && s.people > 1) {
    s.leaveT += dt;
    if (s.leaveT >= LEAVE_EVERY) { s.leaveT = 0; s.people--; s.stats.left++; s.events.push({ type: 'leave', why: hungry ? 'hungry' : 'cold' }); }
  } else s.leaveT = 0;
  if (!hungry && !cold && s.food > 5 && s.people < room(s)) {
    s.growT += dt * (s.relics.horn ? 2 : 1) * (law(s, 'feast') ? 2 : 1);
    if (s.growT >= GROW_EVERY) { s.growT = 0; s.people++; s.events.push({ type: 'arrive' }); }
  } else s.growT = 0;
  if (s.people > room(s)) s.people = room(s);
  wolfTick(s, dt);
  wishTick(s);
  // seasons
  s.seasonT += dt;
  if (s.seasonT >= SEASON_LEN) {
    s.seasonT = 0;
    if (seasonOf(s).id === 'winter') { s.stats.winters++; s.year++; for (const w of s.wolves) w.flee = true; }
    s.season = (s.season + 1) % 4;
    if (s.wish) { s.events.push({ type: 'wish_missed', who: s.wish.who }); s.wish = null; }
    rollEvent(s);
    s.events.push({ type: 'season', season: s.season });
    newWish(s);
    if (seasonOf(s).id === 'spring' && s.year >= 2 && !s.offer) {
      const r = new RNG((s.seed * 17 + s.year * 101) >>> 0), left = LAWS.filter((q) => !law(s, q.id));
      if (left.length >= 2) { const a = left.splice(r.int(0, left.length - 1), 1)[0], b = left[r.int(0, left.length - 1)]; s.offer = { kind: 'law', cards: [a.id, b.id] }; }
    }
  }
}

// ---------- wishes: one villager wants one thing this season ----------
const seasonNo = (s) => s.year * 4 + s.season;
export function newWish(s) {
  if (s.done || (s.year === 1 && s.season === 0)) return;
  const r = new RNG((s.seed * 7919 + seasonNo(s) * 31) >>> 0), win = seasonOf(s).id === 'winter', cap = storeCap(s);
  const opts = [];
  if (win) { opts.push({ kind: 'good', g: 'wood', n: Math.min(cap - 5, Math.round(s.wood + 20)) }, { kind: 'good', g: 'food', n: Math.min(cap - 5, Math.round(s.food + 15)) }); }
  else {
    opts.push({ kind: 'build', id: 'house', n: 1 + (s.year > 1 ? 1 : 0) }, { kind: 'build', id: 'field', n: 2 }, { kind: 'people', n: s.people + 4 });
    if (count(s, 'cutter') || s.year > 1) opts.push({ kind: 'build', id: 'cutter', n: 1 });
    if (s.year >= 2) opts.push({ kind: 'build', id: 'lamp', n: 1 }, { kind: 'build', id: 'quarry', n: 1 }, { kind: 'good', g: 'stone', n: Math.min(cap - 5, Math.round(s.stone + 50)) });
    if (count(s, 'field') >= 3) opts.push({ kind: 'build', id: 'mill', n: 1 });
    if (count(s, 'store') || s.year >= 2) opts.push({ kind: 'build', id: 'store', n: 1 });
    if (s.bell >= 1) opts.push({ kind: 'build', id: 'forge', n: 1 }, { kind: 'good', g: 'bronze', n: Math.min(cap - 5, Math.round(s.bronze + 15)) });
    if (s.ter.some((t, i) => t === 'ruin' && s.seen[i])) opts.push({ kind: 'ruin', n: 1 });
  }
  const fair = opts.filter((o) => o.kind !== 'good' || o.n >= s[o.g] + 10);
  if (!fair.length) return;
  const w = r.pick(fair);
  w.who = WISH_WHO[w.kind === 'build' ? w.id : w.kind === 'good' ? w.g : w.kind] || 'tobb';
  w.base = w.kind === 'build' ? count(s, w.id) : w.kind === 'ruin' ? s.stats.ruins : 0;
  s.wish = w; s.wishN++;
  s.events.push({ type: 'wish', who: w.who });
}
export function wishHave(s) {
  const w = s.wish; if (!w) return 0;
  if (w.kind === 'build') return count(s, w.id) - w.base;
  if (w.kind === 'good') return Math.floor(s[w.g]);
  if (w.kind === 'people') return s.people;
  if (w.kind === 'ruin') return s.stats.ruins - w.base;
  return 0;
}
function wishTick(s) {
  const w = s.wish;
  if (!w || s.offer || wishHave(s) < w.n) return;
  const r = new RNG((s.seed * 131 + s.wishN * 977) >>> 0), pool = GIFTS.slice();
  const a = pool.splice(r.int(0, pool.length - 1), 1)[0], b = pool[r.int(0, pool.length - 1)];
  s.offer = { kind: 'gift', who: w.who, cards: [a.id, b.id] };
  s.wish = null; s.stats.wishes++;
  s.events.push({ type: 'wish_done', who: w.who });
}

// ---------- wolves (winter): out of the frost, toward food; lamps scare them, a tap chases them ----------
function wolfSpawn(s) {
  const r = Math.random, edge = [];
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
    const i = idx(x, y);
    if (!s.seen[i] && N8.some(([dx, dy]) => inside(x + dx, y + dy) && s.seen[idx(x + dx, y + dy)])) edge.push([x, y]);
  }
  if (!edge.length) for (let y = 0; y < VH - 3; y++) { edge.push([0, y]); edge.push([VW - 1, y]); }
  const [x, y] = edge[(r() * edge.length) | 0];
  return { x: x + 0.5, y: y + 0.5, flee: false, t: 0, id: Math.random() };
}
function wolfTarget(s, w) {
  let best = null;
  const cand = (x, y, kind) => { const d = (x + 0.5 - w.x) ** 2 + (y + 0.5 - w.y) ** 2; if (!best || d < best.d) best = { x: x + 0.5, y: y + 0.5, d, kind }; };
  for (const i of s.built) { const b = s.b[i]; if (b && b !== 'lamp' && b !== 'bell' && !(s.spook[i] > 0)) cand(i % VW, (i / VW) | 0, b); }
  cand(HOME.x + 0.5, HOME.y + 0.5, 'home');
  return best;
}
export const wolfEvery = (s) => Math.max(WOLF.every[1], WOLF.every[0] - (s.year - 1) * 2.5) * (s.event && s.event.id === 'wolves' ? 0.55 : 1) * (law(s, 'watch') ? 2 : 1);
function wolfTick(s, dt) {
  if (seasonOf(s).id === 'winter') {
    s.wolfT -= dt;
    if (s.wolfT <= 0) { s.wolfT = wolfEvery(s) * (0.8 + Math.random() * 0.4); const w = wolfSpawn(s); s.wolves.push(w); s.events.push({ type: 'wolf', x: w.x, y: w.y }); }
  } else s.wolfT = 3;
  for (const k in s.spook) { s.spook[k] -= dt; if (s.spook[k] <= 0) delete s.spook[k]; }
  const lamps = s.built.filter((i) => s.b[i] === 'lamp');
  for (let k = s.wolves.length - 1; k >= 0; k--) {
    const w = s.wolves[k];
    w.t += dt;
    if (w.flee) {
      const dx = w.x - (HOME.x + 1), dy = w.y - (HOME.y + 1), L = Math.hypot(dx, dy) || 1;
      w.x += (dx / L) * WOLF.speed * 2.2 * dt; w.y += (dy / L) * WOLF.speed * 2.2 * dt;
      if (w.x < -1 || w.y < -1 || w.x > VW + 1 || w.y > VH + 1 || w.t > 8) s.wolves.splice(k, 1);
      continue;
    }
    if (lamps.some((i) => ((i % VW) + 0.5 - w.x) ** 2 + (((i / VW) | 0) + 0.5 - w.y) ** 2 < WOLF.lampR ** 2)) { w.flee = true; w.t = 0; s.events.push({ type: 'wolf_lamp', x: w.x, y: w.y }); continue; }
    const tg = wolfTarget(s, w);
    const dx = tg.x - w.x, dy = tg.y - w.y, L = Math.hypot(dx, dy);
    if (L < 0.45) {
      if ((tg.kind === 'house' || tg.kind === 'home') && s.people > 1) { s.people--; s.stats.left++; s.events.push({ type: 'wolf_scare', x: w.x, y: w.y }); }
      else if (tg.kind === 'store' || tg.kind === 'field') { const n = Math.max(Math.min(s.food, 10), s.food * WOLF.steal); s.food -= n; s.events.push({ type: 'wolf_steal', x: w.x, y: w.y, n: Math.round(n) }); }
      if (tg.kind !== 'home') { s.spook[idx(Math.floor(tg.x), Math.floor(tg.y))] = WOLF.spook; s.events.push({ type: 'wolf_spook', x: w.x, y: w.y }); }
      w.flee = true; w.t = 0;
      continue;
    }
    w.x += (dx / L) * WOLF.speed * dt; w.y += (dy / L) * WOLF.speed * dt; w.dir = dx < 0 ? -1 : 1;
  }
}
// tap: tile coords (floats). Returns true if a wolf was chased off
export function scareWolf(s, x, y) {
  let best = null;
  for (const w of s.wolves) { if (w.flee) continue; const d = (w.x - x) ** 2 + (w.y - y) ** 2; if (d < WOLF.tapR ** 2 && (!best || d < best.d)) best = { w, d }; }
  if (!best) return false;
  best.w.flee = true; best.w.t = 0; s.stats.wolves++;
  s.events.push({ type: 'wolf_chased', x: best.w.x, y: best.w.y });
  return true;
}

// ---------- the Sun Bell, part by part ----------
export const nextPart = (s) => (s.bell >= 1 && s.bell < BELL_PARTS.length ? BELL_PARTS[s.bell] : null);
export function canPart(s) {
  const p = nextPart(s);
  if (!p) return { ok: false };
  if (Object.values(p.cost).some((v) => v > storeCap(s))) return { ok: false, cost: p.cost, why: `Stores hold only ${storeCap(s)}. Build Storehouses.` };
  if (p.needPeople && s.people < p.needPeople) return { ok: false, cost: p.cost, why: `Needs ${p.needPeople} people` };
  return { ok: canPay(s, p.cost), cost: p.cost, why: canPay(s, p.cost) ? '' : 'Not enough' };
}
export function buildPart(s) {
  const c = canPart(s);
  if (!c.ok) return false;
  for (const [g, v] of Object.entries(c.cost)) s[g] -= v;
  s.bell++;
  s.events.push({ type: 'part', n: s.bell });
  if (s.bell >= BELL_PARTS.length) { s.done = true; s.wish = null; s.wolves.length = 0; s.events.push({ type: 'bell' }); }
  return true;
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
  const safe = e.unless === 'cat' ? (s.helper.cat !== undefined && s.b[s.helper.cat] === 'store') : false;
  if (safe) text = e.unlessText;
  else if (e.id === 'rats') s.food *= 0.7;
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
  if (d.after === 'bell' && s.bell < 1) return { ok: false };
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
  if (id === 'lamp') { reveal(s, x, y, lampR(s, i)); if (!s.helpersOpen.orla) { s.helpersOpen.orla = true; s.events.push({ type: 'helper', id: 'orla' }); } }
  s.events.push({ type: 'built', id, x, y });
  if (id === 'bell') { s.bell = 1; s.events.push({ type: 'part', n: 1 }); }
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
  if (hid === 'orla' && s.b[i] === 'lamp') reveal(s, x, y, lampR(s, i));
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
    s.ter[o.i] = 'grass'; s.stats.ruins++;
    s.events.push({ type: 'relic', id });
    if (!s.helpersOpen.cat) { s.helpersOpen.cat = true; s.events.push({ type: 'helper', id: 'cat' }); }
  } else if (o.kind === 'gift') {
    const gft = GIFTS.find((q) => q.id === o.cards[k]);
    if (!gft) return false;
    if (gft.give) for (const [g, v] of Object.entries(gft.give)) s[g] = Math.min(storeCap(s), s[g] + v);
    if (gft.folk) s.people = Math.min(room(s) + gft.folk, s.people + gft.folk);
    if (gft.boost) s.boost[gft.boost] = (s.boost[gft.boost] || 0) + BOOST_STEP;
    s.events.push({ type: 'gift', id: gft.id });
  } else if (o.kind === 'law') {
    const id = o.cards[k];
    if (!id) return false;
    s.laws.push(id);
    if (id === 'lamps') for (const i of s.built) if (s.b[i] === 'lamp') reveal(s, i % VW, (i / VW) | 0, lampR(s, i));
    s.events.push({ type: 'law', id });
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
