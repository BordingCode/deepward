// Deepward simulation of ONE dive. Pure: no DOM, no canvas. main.js drives it and reads w.events.
//
// Digging is a numbers race: every block has toughness (hp, grows with depth), your pick has
// power (damage per hit) and speed (hits per second). Gates between layers need a better pick head.
// Inside a dive you pick 1 of 3 boons every 10 m. Going home = the charging teleport.
import {
  T, TILES, ORES, W, H, GROUND, SHAFT_X, GATES, LAYERS, POWER_BASE, SPEED_BASE, TIER_MUL, TIER_NAMES,
  FALL_HURT, GRAVITY, MAX_FALL, WALK_TIME, CLIMB_DOWN_TIME, HOP_TIME, RECALL_BASE, RECALL_PER_M,
  CREAK_TIME, CHAIN_CREAK, LAVA_WARN, LAVA_TICK, LAVA_HURT_EVERY, TREMOR_GAP, TREMOR_WARN, HEART_DEPTH,
  HEAT_MAX, BOONS, PAGES, ROOMS, ROOM_CHANCE, EVENTS, EVENT_CHANCE, MOLE_PRICE, LAMP_NEED, DARK_DRAIN, DARK_LIGHT, hardAt, layerIndex, heatMods,
} from './data.js?v=20';
import { generate } from './gen.js?v=20';
import { RNG } from './rng.js?v=20';
import { perks, boonPool, checkMilestones, nextPage } from './meta.js?v=20';

export const SAVE_VERSION = 5;
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
export const boonDef = (id) => BOONS.find((b) => b.id === id);

// ---------- a dive ----------
export function createRun(meta, opts = {}) {
  const seed = (opts.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0)) >>> 0;
  const pk = perks(meta);
  const start = opts.start | 0;
  const heat = meta.heat | 0;
  const pageIdx = nextPage(meta);
  const deep = !!meta.heartBroken;
  // a rare room and maybe a "today" event (not in the first few dives: learn the basics first)
  const vr = new RNG(seed ^ 0xa11ce);
  let room = null, event = null;
  if ((meta.stats.runs | 0) >= 3 && vr.next() < ROOM_CHANCE) {
    let k = vr.next();
    room = ROOMS.find((r) => (k -= r.w) < 0)?.id || 'vault';
  }
  if ((meta.stats.runs | 0) >= 5 && vr.next() < EVENT_CHANCE) event = EVENTS[Math.floor(vr.next() * EVENTS.length)].id;
  const g = generate(seed, {
    room, calm: event === 'calm', oreBoost: event === 'rich' ? 1.4 : event === 'stale' ? 1.25 : 1,
    heat, seams: pk.seams, lanterns: pk.lanterns, crates: pk.crates, start, deep,
    page: pageIdx == null ? null : PAGES[pageIdx].d, camp: pageIdx != null && !!PAGES[pageIdx].camp,
  });
  const sy = start ? GROUND + start + 1 : GROUND - 1;
  const w = {
    meta, seed, start, heat, pageIdx, page: null, deep, room, event, moleDone: false, oreBlocks: 0, lampPos: g.lamp, fed: 0, hm: heatMods(heat), tiles: g.tiles, heartPos: g.heart, perks: pk,
    rng: new RNG(seed ^ 0x5eed),
    boons: {}, offer: null, offerQueue: [], rerolls: pk.rerolls, picked: [],
    nextBoon: Math.floor(start / 10) * 10 + 10,
    player: {
      x: SHAFT_X, y: sy, rx: SHAFT_X, ry: sy,
      state: 'idle', t: 0, dur: 0, fx: 0, fy: 0, vy: 0, fallFrom: 0, facing: 1, dig: null,
      hearts: Math.max(1, pk.hearts + heatMods(heat).hearts), maxHearts: Math.max(1, pk.hearts + heatMods(heat).hearts),
      oil: pk.maxOil + heatMods(heat).oil, maxOil: pk.maxOil + heatMods(heat).oil, ember: pk.ember,
      underground: start > 0, warned: 0, deepest: start, recall: 0, recallDur: 0, lavaT: 0,
    },
    pack: { max: pk.packMax, slots: [] },
    home: { time: 0, needed: 0, rate: 1 },
    checks: [], creaks: new Map(), forced: new Set(), rocks: [], dmg: new Map(),
    gas: new Map(), gasHurtT: 0, lavaWait: new Map(), lavaActive: new Set(), lavaT: 0, heatT: 0, nearLava: false,
    tremor: { t: TREMOR_GAP[0], warn: 0 }, magT: 0, hb: { awake: false, t: 0 },
    hitCount: 0, momentum: 0, lastBreak: -9, hardhat: 0, secondUsed: false, gatesPassed: 0,
    heartHp: TILES[T.HEART].hp * hardAt(HEART_DEPTH) * heatMods(heat).hard, heartMax: 0,
    done: null, dug: 0, oreGot: 0, events: [], time: 0, cool: {}, endT: 0, s: null,
  };
  w.heartMax = w.heartHp;
  if (event === 'stale') { w.player.maxOil -= 10; w.player.oil -= 10; }
  if (event === 'cat') { w.player.maxHearts++; w.player.hearts++; }
  refresh(w);
  if (pk.blessed) makeOffer(w, 'start');
  return w;
}

// ---------- boons + derived stats ----------
const bn = (w, id) => w.boons[id] | 0;
export function tagCount(w, tag) {
  let n = 0;
  for (const [id, c] of Object.entries(w.boons)) if (c && boonDef(id).tag === tag) n += c;
  return n;
}
export function refresh(w) {
  const pk = w.perks, b = (id) => bn(w, id);
  const s = {
    tier: pk.tier,
    power: POWER_BASE * TIER_MUL[pk.tier] * pk.powerMul * (1 + 0.4 * b('heavy')) * (1 + 0.12 * tagCount(w, 'Speed') * b('tunnel')) * (b('oath') ? 1.8 : 1),
    speed: SPEED_BASE * pk.speedMul * (1 + 0.25 * b('frenzy')) * (b('heavy') ? 0.85 : 1),
    crit: pk.crit + 0.15 * b('keen'), critMul: pk.critMul,
    double: pk.double + 0.15 * b('lucky'),
    oreSoft: pk.oreSoft * (b('rich') ? 0.5 : 1),
    soft: b('brittle') ? 0.6 : 1,
    drain: Math.max(0.35, pk.drainMul * w.hm.drain * (b('slowburn') ? 0.8 : 1) * (1 - 0.06 * tagCount(w, 'Light') * b('lamplighter'))),
    recallMul: pk.recallMul * (b('breath') ? 1.5 : 1) * (b('recall') ? 0.6 : 1),
    fallBonus: pk.fallBonus + 2 * b('feather') - (b('brittle') ? 1 : 0) + (b('catnap') ? 99 : 0),
    lamp: pk.lampBonus + 2 * b('beam'),
    oilMul: pk.oilMul * (b('oilsense') ? 2 : 1),
    blastEvery: (b('blast') || b('fuse')) ? Math.max(3, 8 - 2 * b('fuse')) : 0,
    blastR: b('demo') ? 2 : 1,
    creakMul: w.hm.creak * (b('foolsgold') ? 0.5 : 1),
    oreBase: b('foolsgold') ? 2 : 1, greed: b('greed'),
    glint: pk.eye, prospect: b('prospect') > 0,
    moveMul: b('sprint') ? 0.6 : 1,
    packMax: Math.max(5, pk.packMax + 8 * b('pockets') - 6 * b('greed') + 3 * tagCount(w, 'Ore') * b('collector') + 20 * b('bargain')),
  };
  w.s = s;
  w.pack.max = s.packMax;
  return s;
}

function drawCards(w, kind) {
  const pool = boonPool(w.meta).filter((b) => !b.curse && bn(w, b.id) < (b.stack || 1));
  const cards = [];
  const bag = pool.slice();
  while (cards.length < w.perks.cards && bag.length) cards.push(bag.splice(Math.floor(w.rng.next() * bag.length), 1)[0].id);
  if (w.perks.altar && kind === 'depth' && w.rng.chance(0.35)) {
    const curses = boonPool(w.meta).filter((b) => b.curse && !bn(w, b.id));
    if (curses.length && cards.length) cards[cards.length - 1] = curses[Math.floor(w.rng.next() * curses.length)].id;
  }
  return cards;
}
export function makeOffer(w, kind) {
  if (w.offer) { w.offerQueue.push(kind); return; }
  const cards = drawCards(w, kind);
  if (!cards.length) { addOil(w, 8); emit(w, 'no_boons'); return; }
  w.offer = { kind, cards };
  emit(w, 'offer', { kind });
}
// The mole: a boon for MOLE_PRICE ore from your pack (taken from your biggest piles first).
function payMole(w) {
  let left = MOLE_PRICE;
  while (left > 0) {
    const s = w.pack.slots.slice().sort((a, b) => b.n - a.n)[0];
    if (!s) break;
    const take = Math.min(left, s.n);
    s.n -= take; left -= take;
    if (!s.n) w.pack.slots.splice(w.pack.slots.indexOf(s), 1);
  }
  w.moleDone = true;
}
export function declineOffer(w) {
  if (!w.offer || w.offer.kind !== 'mole') return false;
  w.offer = null; w.moleDone = true;
  emit(w, 'mole_bye');
  if (w.offerQueue.length) makeOffer(w, w.offerQueue.shift());
  return true;
}
export function rerollOffer(w) {
  if (!w.offer || w.rerolls <= 0) return false;
  w.rerolls--;
  w.offer.cards = drawCards(w, w.offer.kind);
  emit(w, 'reroll');
  return true;
}
export function pickBoon(w, id) {
  if (!w.offer || !w.offer.cards.includes(id)) return false;
  const p = w.player;
  if (w.offer.kind === 'mole') payMole(w);
  w.boons[id] = bn(w, id) + 1;
  w.picked.push(id);
  switch (id) {
    case 'skin': p.maxHearts++; p.hearts++; break;
    case 'bedrock': { const extra = 1 + Math.floor((tagCount(w, 'Rock') - 1) / 2); p.maxHearts += extra; p.hearts += extra; break; }
    case 'breath': p.maxOil += 20; p.oil += 20; break;
    case 'bargain': p.oil = Math.max(1, p.oil - 25); break;
    case 'oath': p.hearts = 1; p.maxHearts = 1; break;
    case 'hardhat': w.hardhat += 2; break;
    case 'rush': w.rush = (w.rush | 0) + 12; break;
  }
  if (bn(w, 'quake')) w.quakeNext = true;
  if (w.perks.kit && !bn(w, 'oath')) p.hearts = Math.min(p.maxHearts, p.hearts + 1);
  refresh(w);
  w.offer = null;
  emit(w, 'boon', { id });
  if (w.quakeNext) { w.quakeNext = false; blast(w, p.x, p.y, 2, 'quake'); }
  if (w.offerQueue.length) makeOffer(w, w.offerQueue.shift());
  return true;
}

// ---------- queries ----------
export const idx = (x, y) => y * W + x;
export function tileAt(w, x, y) {
  if (x < 0 || x >= W) return T.EDGE;
  if (y < 0) return T.AIR;
  if (y >= H) return T.BEDROCK;
  return w.tiles[idx(x, y)];
}
export const isSolid = (w, x, y) => TILES[tileAt(w, x, y)].solid;
// You stand on solid ground — or on the crust of a lava pool, which burns.
export const supported = (w, x, y) => isSolid(w, x, y + 1) || tileAt(w, x, y + 1) === T.LAVA;
export const depthOf = (y) => Math.max(0, y - (GROUND - 1));
export const packCount = (slots) => slots.reduce((s, sl) => s + sl.n, 0);
export const packFull = (w) => packCount(w.pack.slots) >= w.pack.max;
export const layerOf = (y) => LAYERS[layerIndex(y - GROUND)];

function gateTier(d) {
  for (let i = 0; i < GATES.length; i++) if (d === GATES[i] || d === GATES[i] + 1) return i + 1;
  return 0;
}
// Toughness of a tile before any hits.
export function tileHp(w, x, y) {
  const def = TILES[tileAt(w, x, y)];
  if (!def.hp) return Infinity;
  if (def.heart) return w.heartMax;
  let hp = def.hp * hardAt(y - GROUND) * w.hm.hard * w.s.soft;
  if (def.hp === 2 && !def.ore && bn(w, 'mole')) hp /= 2;
  if (def.ore) hp *= w.s.oreSoft;
  return hp;
}
// What happens if we dig here: ok, hits left, or why not.
export function digInfo(w, x, y) {
  const t = tileAt(w, x, y), def = TILES[t];
  if (!def.solid) return { ok: false, why: 'air', tile: t };
  if (def.dig === false) return { ok: false, why: t === T.BEDROCK ? 'bottom' : 'edge', tile: t };
  if (def.firstLamp) return { ok: true, tile: t, hp: LAMP_NEED - w.fed, max: LAMP_NEED, hits: LAMP_NEED - w.fed, lamp: true };
  const need = def.gate ? gateTier(y - GROUND) : 0;
  if (need > w.s.tier) return { ok: false, why: 'gate', tile: t, need, needName: TIER_NAMES[need] };
  const max = tileHp(w, x, y);
  const hp = def.heart ? w.heartHp : (w.dmg.get(idx(x, y)) ?? max);
  const dmg = w.s.power * (def.heart ? w.perks.heartMul : 1);
  return { ok: true, tile: t, hp, max, hits: Math.max(1, Math.ceil(hp / dmg - 1e-9)) };
}

function emit(w, type, data = {}) { w.events.push({ type, ...data }); }
function nag(w, type, data, gap = 1.2) {
  if ((w.cool[type] || 0) > w.time) return;
  w.cool[type] = w.time + gap;
  emit(w, type, data);
}

export function addOre(w, ore, n = 1) {
  let kept = 0;
  for (let i = 0; i < n; i++) {
    if (packCount(w.pack.slots) >= w.pack.max) break;
    const slot = w.pack.slots.find((s) => s.ore === ore);
    if (slot) slot.n++; else w.pack.slots.push({ ore, n: 1 });
    kept++;
  }
  w.oreGot += kept;
  return kept;
}
function addOil(w, amt) {
  const p = w.player, before = p.oil;
  p.oil = Math.min(p.maxOil, p.oil + amt);
  if (p.oil - w.home.needed > 15) p.warned = 0;
  return p.oil - before;
}
function hurt(w, n, reason, extra = {}) {
  const p = w.player;
  if (n <= 0 || w.done) return;
  // tools only: a robot "expert" dodges most hazards the way a careful human does
  if (w.dodge && reason !== 'oil' && Math.random() < w.dodge) return;
  p.hearts = Math.max(0, p.hearts - n);
  emit(w, 'hurt', { n, reason, x: p.x, y: p.y });
  if (p.hearts <= 0) faint(w, reason, extra);
}

// ---------- tiles changing ----------
function setTile(w, x, y, t) {
  const i = idx(x, y);
  w.tiles[i] = t;
  w.dmg.delete(i);
  if (!TILES[t].solid) opened(w, x, y);
}
// A cell just became open: rock above may fall, lava next to it may flow, gas next to it hears the lamp.
function opened(w, x, y) {
  w.checks.push([idx(x, y - 1), false]);
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
    const nx = x + dx, ny = y + dy, t = tileAt(w, nx, ny);
    if (t === T.LAVA) wakeLava(w, nx, ny);
  }
}

// ---------- gravity: loose rock ----------
function processChecks(w) {
  if (!w.checks.length) return;
  const list = w.checks; w.checks = [];
  for (const [i, chain] of list) {
    if (i < 0 || i >= w.tiles.length || w.creaks.has(i)) continue;
    const x = i % W, y = (i / W) | 0;
    if (!TILES[w.tiles[i]].loose || isSolid(w, x, y + 1)) continue;
    w.creaks.set(i, chain ? CHAIN_CREAK : CREAK_TIME * w.s.creakMul);
    if (!chain) emit(w, 'creak', { x, y, tile: w.tiles[i] });
  }
}
function updateCreaks(w, dt) {
  for (const [i, t] of w.creaks) {
    const left = t - dt;
    if (left > 0) { w.creaks.set(i, left); continue; }
    w.creaks.delete(i);
    const forced = w.forced.delete(i);
    const x = i % W, y = (i / W) | 0;
    const tile = w.tiles[i];
    if (!TILES[tile].solid || (!TILES[tile].loose && !forced) || isSolid(w, x, y + 1)) continue;
    w.tiles[i] = T.AIR; w.dmg.delete(i);
    w.rocks.push({ x, y, fy: y, vy: 1, tile, from: y, smashed: false });
    w.checks.push([idx(x, y - 1), true]);
    opened(w, x, y);
    emit(w, 'rock_drop', { x, y, tile });
  }
}
function updateRocks(w, dt) {
  const p = w.player;
  for (let k = w.rocks.length - 1; k >= 0; k--) {
    const r = w.rocks[k];
    r.vy = Math.min(MAX_FALL, r.vy + GRAVITY * dt);
    r.fy += r.vy * dt;
    let landed = false;
    while (r.fy >= r.y + 1) {
      if (isSolid(w, r.x, r.y + 1)) {
        // Avalanche: the rock smashes the block it lands on, once
        if (bn(w, 'avalanche') && !r.smashed && digInfo(w, r.x, r.y + 1).ok && !TILES[tileAt(w, r.x, r.y + 1)].heart && !TILES[tileAt(w, r.x, r.y + 1)].firstLamp) {
          r.smashed = true; breakTile(w, r.x, r.y + 1, 'avalanche'); continue;
        }
        landed = true; break;
      }
      r.y++;
      if (tileAt(w, r.x, r.y) === T.LAVA || tileAt(w, r.x, r.y) === T.GAS || tileAt(w, r.x, r.y) === T.LANTERN) w.tiles[idx(r.x, r.y)] = T.AIR;
    }
    if (landed) r.fy = r.y;
    if (p.state !== 'fainted' && p.state !== 'home' && Math.abs(p.rx - r.x) < 0.65 && Math.abs(p.ry - r.fy) < 0.75) {
      const def = TILES[r.tile];
      const dist = r.y - r.from;
      let dmg = Math.max(0, (def.rockDmg || 1) + (dist >= 3 && (def.rockDmg || 1) < 2 ? 1 : 0) - w.perks.helmet);
      let note = null;
      if (dmg && bn(w, 'eater')) { addOil(w, 6); dmg = 0; note = 'eater'; }
      else if (dmg && w.hardhat > 0) { w.hardhat--; dmg = 0; note = 'hardhat'; }
      w.rocks.splice(k, 1);
      emit(w, 'rock_hit', { x: r.x, y: Math.round(r.fy), dmg, tile: r.tile, note });
      if (dmg) { hurt(w, dmg, 'rock'); if (w.done) return; }
      continue;
    }
    if (landed) {
      w.tiles[idx(r.x, r.y)] = r.tile;
      w.rocks.splice(k, 1);
      emit(w, 'rock_land', { x: r.x, y: r.y, dist: r.y - r.from, tile: r.tile });
    }
  }
}

// ---------- gas (crystal caves) ----------
function igniteGas(w, x, y, fuse) {
  const start = idx(x, y);
  if (w.gas.has(start) || w.tiles[start] !== T.GAS) return;
  const stack = [start], seen = new Set([start]);
  while (stack.length && seen.size < 80) {
    const i = stack.pop();
    w.gas.set(i, fuse);
    const cx = i % W, cy = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = idx(cx + dx, cy + dy);
      if (cx + dx > 0 && cx + dx < W - 1 && !seen.has(j) && w.tiles[j] === T.GAS) { seen.add(j); stack.push(j); }
    }
  }
  emit(w, 'gas_hiss', { x, y, n: seen.size });
}
function updateGas(w, dt) {
  const p = w.player;
  // the lamp lights gas it comes near
  if (p.underground && p.y - GROUND >= 80 && p.y - GROUND < 125) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (tileAt(w, p.x + dx, p.y + dy) === T.GAS) igniteGas(w, p.x + dx, p.y + dy, w.perks.gasFuse);
    }
  }
  if (!w.gas.size) return;
  w.gasHurtT -= dt;
  let hit = false;
  for (const [i, t] of w.gas) {
    const left = t - dt;
    if (left > 0) { w.gas.set(i, left); continue; }
    w.gas.delete(i);
    if (w.tiles[i] !== T.GAS) continue;
    const x = i % W, y = (i / W) | 0;
    w.tiles[i] = T.AIR;
    opened(w, x, y);
    emit(w, 'gas_boom', { x, y });
    if (Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1) hit = true;
  }
  if (hit && w.gasHurtT <= 0) { w.gasHurtT = 0.6; hurt(w, 1, 'gas'); }
}

// ---------- lava (magma) ----------
function wakeLava(w, x, y) {
  const i = idx(x, y);
  if (w.lavaActive.has(i) || w.lavaWait.has(i)) return;
  w.lavaWait.set(i, LAVA_WARN);
  nag(w, 'lava_warn', { x, y }, 0.8);
}
function updateLava(w, dt) {
  for (const [i, t] of w.lavaWait) {
    const left = t - dt;
    if (left > 0) { w.lavaWait.set(i, left); continue; }
    w.lavaWait.delete(i);
    if (w.tiles[i] === T.LAVA) w.lavaActive.add(i);
  }
  w.lavaT += dt;
  if (w.lavaT < LAVA_TICK || !w.lavaActive.size) return;
  w.lavaT = 0;
  const open = (t) => t === T.AIR || t === T.GAS || t === T.LANTERN;
  const list = [...w.lavaActive].sort((a, b) => b - a); // bottom rows first
  w.lavaActive.clear();
  for (const i of list) {
    if (w.tiles[i] !== T.LAVA) continue;
    const x = i % W, y = (i / W) | 0;
    let to = -1;
    if (open(tileAt(w, x, y + 1))) to = idx(x, y + 1);
    else {
      const pushed = tileAt(w, x, y - 1) === T.LAVA || tileAt(w, x - 1, y) === T.LAVA || tileAt(w, x + 1, y) === T.LAVA;
      const sides = [-1, 1].filter((dx) => x + dx > 0 && x + dx < W - 1 && open(tileAt(w, x + dx, y)));
      if (pushed && sides.length) to = idx(x + sides[Math.floor(w.rng.next() * sides.length)], y);
    }
    if (to < 0) continue;
    if (to === idx(w.player.x, w.player.y)) { w.lavaActive.add(i); continue; } // it pools against you, it doesn't swallow you
    w.tiles[i] = T.AIR;
    w.tiles[to] = T.LAVA;
    w.lavaActive.add(to);
    for (const j of [i - W, i - 1, i + 1]) if (w.tiles[j] === T.LAVA) w.lavaActive.add(j);
    w.checks.push([i - W, false]);
  }
}
function updateHeat(w, dt) {
  const p = w.player;
  w.heatT -= dt;
  if (w.heatT <= 0) {
    w.heatT = 0.25;
    w.nearLava = false;
    if (p.y - GROUND >= 118) for (let dy = -2; dy <= 2 && !w.nearLava; dy++) for (let dx = -2; dx <= 2; dx++) if (tileAt(w, p.x + dx, p.y + dy) === T.LAVA) { w.nearLava = true; break; }
  }
  // standing in lava burns
  const onLava = tileAt(w, p.x, p.y) === T.LAVA || (tileAt(w, p.x, p.y + 1) === T.LAVA && p.state !== 'fall' && p.state !== 'move');
  if (onLava && p.state !== 'home' && p.underground) {
    p.lavaT -= dt;
    if (p.lavaT <= 0) { p.lavaT = LAVA_HURT_EVERY * (w.perks.firewalk ? 2 : 1); hurt(w, 1, 'lava'); }
  } else p.lavaT = 0;
}

// ---------- tremors (the Heart layer) ----------
function updateTremor(w, dt) {
  const p = w.player;
  if (p.y - GROUND < 162 || p.y - GROUND >= 200 || w.done) return;
  const tr = w.tremor;
  if (tr.warn > 0) {
    tr.warn -= dt;
    if (tr.warn <= 0) {
      const n = Math.round((w.perks.sense ? 3 : 5) * w.hm.hazards);
      const cand = [];
      for (let dy = -7; dy <= 1; dy++) for (let dx = -6; dx <= 6; dx++) {
        const x = p.x + dx, y = p.y + dy;
        if (y <= GROUND + 162 || x <= 0 || x >= W - 1) continue;
        const def = TILES[tileAt(w, x, y)];
        if (def.solid && def.hp && !def.gate && !def.heart && !isSolid(w, x, y + 1) && !w.creaks.has(idx(x, y))) cand.push(idx(x, y));
      }
      for (let k = 0; k < n && cand.length; k++) {
        const i = cand.splice(Math.floor(w.rng.next() * cand.length), 1)[0];
        w.forced.add(i); w.creaks.set(i, CREAK_TIME * 0.6);
      }
      emit(w, 'tremor');
      tr.t = TREMOR_GAP[0] + w.rng.next() * (TREMOR_GAP[1] - TREMOR_GAP[0]);
      tr.t /= w.hm.hazards;
    }
    return;
  }
  tr.t -= dt;
  if (tr.t <= 0) { tr.warn = TREMOR_WARN + (w.perks.sense ? 1 : 0); emit(w, 'tremor_warn'); }
}

// ---------- the Dark: below 242 m the lamp burns faster and lights less ----------
export const inDark = (w) => w.player.underground && w.player.y - GROUND >= 242;
export const lampRadiusCut = (w) => (inDark(w) ? DARK_LIGHT + w.perks.lens : Infinity);

// ---------- the Heart fights back ----------
// Once you are in its chamber it beats: each beat shakes rock loose from the chamber roof,
// one piece right above you (it creaks first, so you can step aside). Below 2/3 it also drinks
// your light, below 1/3 it beats faster.
export const heartPhase = (w) => (w.heartHp > w.heartMax * 0.66 ? 1 : w.heartHp > w.heartMax * 0.33 ? 2 : 3);
function updateHeartBoss(w, dt) {
  const p = w.player, hp = w.heartPos, hb = w.hb;
  if (w.deep || w.done || p.state === 'ending' || w.heartHp <= 0) return;
  if (!hb.awake) {
    const near = Math.abs(p.x - hp.x) <= 6 && p.y >= hp.y - 4 && p.y <= hp.y + 2;
    if (!near && w.heartHp >= w.heartMax) return;
    hb.awake = true; hb.t = 1.5; emit(w, 'heart_wake');
  }
  hb.t -= dt;
  if (hb.t > 0) return;
  const ph = heartPhase(w);
  hb.t = [4, 3.2, 2.4][ph - 1] / Math.sqrt(w.hm.hazards);
  const roof = hp.y - 5;
  const cols = [Math.max(hp.x - 5, Math.min(hp.x + 5, p.x))];
  while (cols.length < ph + 1) {
    const x = hp.x - 5 + Math.floor(w.rng.next() * 11);
    if (!cols.includes(x)) cols.push(x);
  }
  for (const x of cols) {
    const i = idx(x, roof);
    if (w.creaks.has(i) || TILES[w.tiles[i]].dig === false) continue;
    w.tiles[i] = T.CINDER; w.dmg.delete(i);
    w.forced.add(i); w.creaks.set(i, CREAK_TIME * 0.9);
  }
  emit(w, 'heart_beat', { phase: ph, x: hp.x, y: hp.y + 1 });
}

// ---------- going home: the teleport ----------
export function recallTime(w, y = w.player.y) {
  return (RECALL_BASE + RECALL_PER_M * depthOf(y)) * w.s.recallMul;
}
function updateHome(w) {
  w.home.rate = w.s.drain * (inDark(w) ? DARK_DRAIN : 1) * (w.nearLava && !w.perks.heatShield ? 1.5 : 1) * (w.hb.awake && heartPhase(w) >= 2 ? 1.3 : 1);
  w.home.time = recallTime(w);
  w.home.needed = w.home.time * w.home.rate * 1.1 + 1;
}
export function toggleRecall(w) {
  const p = w.player;
  if (w.done || w.offer || !p.underground || p.state === 'ending') return false;
  if (p.state === 'recall') { p.state = 'idle'; p.recall = 0; emit(w, 'recall_cancel'); return true; }
  if (p.state === 'fall') { nag(w, 'recall_falling'); return false; }
  if (p.state === 'move') { p.rx = p.x; p.ry = p.y; }
  p.state = 'recall'; p.dig = null; p.recall = 0; p.recallDur = recallTime(w);
  emit(w, 'recall_start', { time: p.recallDur });
  return true;
}

// ---------- the step ----------
// dir: 'left'|'right'|'up'|'down'|null
export function step(w, dt, dir) {
  if (w.done || w.offer) return;
  w.time += dt;
  const p = w.player;

  if (p.state === 'ending') {
    w.endT -= dt;
    if (w.endT <= 0) arriveHome(w, w.fed >= LAMP_NEED ? 'lamp' : 'heart');
    return;
  }

  processChecks(w);
  updateCreaks(w, dt);
  updateRocks(w, dt);
  if (w.done) return;
  updateGas(w, dt);
  updateLava(w, dt);
  updateHeat(w, dt);
  updateTremor(w, dt);
  updateHeartBoss(w, dt);
  if (w.done) return;
  updateMagnet(w, dt);
  if (w.done || w.offer) return;

  // lamp oil burns underground
  if (p.y >= GROUND) {
    if (!p.underground) { p.underground = true; emit(w, 'descend'); }
    updateHome(w);
    if (p.oil > 0) {
      if (!(p.state === 'recall' && bn(w, 'thrifty'))) p.oil = Math.max(0, p.oil - w.home.rate * dt);
      const margin = p.oil - w.home.needed;
      if (p.state !== 'recall') {
        if (margin < 15 && p.warned < 1) { p.warned = 1; emit(w, 'go_soon'); }
        if (margin < 0 && p.warned < 2) { p.warned = 2; emit(w, 'must_go'); }
      }
      if (p.oil <= 0 && p.ember > 0) emit(w, 'ember');
    } else if (p.ember > 0) {
      p.ember = Math.max(0, p.ember - dt);
    }
    if (p.oil <= 0 && p.ember <= 0) { faint(w, 'oil'); return; }
  } else if (p.underground && p.state === 'idle') {
    if (p.deepest >= 3) { arriveHome(w); return; } // climbed out onto the grass by hand
    p.underground = false;                          // just popped back up at the start
  }

  switch (p.state) {
    case 'recall':
      p.recall += dt;
      if (p.recall >= p.recallDur) teleportHome(w);
      break;
    case 'move': {
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      p.rx = p.fx + (p.x - p.fx) * k;
      p.ry = p.fy + (p.y - p.fy) * k;
      if (k >= 1) { p.state = 'idle'; p.rx = p.x; p.ry = p.y; enterTile(w); }
      break;
    }
    case 'dig': {
      const d = p.dig;
      if (dir !== d.dir) { p.state = 'idle'; p.dig = null; break; }
      if (!isSolid(w, d.x, d.y)) { p.state = 'idle'; p.dig = null; break; } // a blast or rock took it
      d.hitT -= dt;
      if (d.hitT <= 0) {
        const spd = w.s.speed * (1 + 0.06 * Math.min(10, w.momentum) * bn(w, 'momentum'));
        d.hitT += 1 / spd;
        pickHit(w, d);
      }
      break;
    }
    case 'fall': {
      p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
      p.ry += p.vy * dt;
      while (p.ry >= p.y + 1) {
        if (isSolid(w, p.x, p.y + 1)) { p.ry = p.y; land(w); break; }
        p.y++;
        enterTile(w);
        if (w.done || w.offer) break;
        if (supported(w, p.x, p.y)) { p.ry = p.y; land(w); break; }
      }
      break;
    }
    case 'idle':
    default:
      if (!supported(w, p.x, p.y)) { startFall(w); break; }
      if (dir) act(w, dir);
  }
}

function startFall(w) {
  const p = w.player;
  p.state = 'fall'; p.vy = 3; p.fallFrom = p.y; p.ry = p.y; p.rx = p.x; p.dig = null;
}
function land(w) {
  const p = w.player;
  const dist = p.y - p.fallFrom;
  p.state = 'idle'; p.vy = 0;
  let dmg = 0;
  for (const h of FALL_HURT) if (dist >= h + w.s.fallBonus) dmg++;
  if (bn(w, 'pound') && dist >= 3) { dmg = Math.max(0, dmg - 1); blast(w, p.x, p.y + 1, 1, 'pound'); }
  emit(w, 'land', { dist, dmg, x: p.x, y: p.y });
  if (dmg) hurt(w, dmg, 'fall', { dist });
}
function beginMove(w, nx, ny, dur, kind = 'walk') {
  const p = w.player;
  p.fx = p.x; p.fy = p.y; p.x = nx; p.y = ny; p.t = 0; p.dur = dur * w.s.moveMul; p.state = 'move'; p.moveKind = kind;
}
const blocked = (w, x, y) => isSolid(w, x, y) || tileAt(w, x, y) === T.LAVA;
function canHop(w, dx) {
  const p = w.player;
  return isSolid(w, p.x + dx, p.y) && !blocked(w, p.x + dx, p.y - 1) && !isSolid(w, p.x, p.y - 1);
}
function canHop2(w, dx) {
  const p = w.player;
  return w.perks.hop2 && isSolid(w, p.x + dx, p.y) && isSolid(w, p.x + dx, p.y - 1) && !blocked(w, p.x + dx, p.y - 2) && !isSolid(w, p.x, p.y - 1) && !isSolid(w, p.x, p.y - 2);
}

function act(w, dir) {
  const p = w.player;
  const [dx, dy] = DIRS[dir];
  if (dx) p.facing = dx;
  const tx = p.x + dx, ty = p.y + dy;

  if (dir === 'up') {
    if (isSolid(w, tx, ty)) { tryDig(w, tx, ty, dir); return; }
    if (p.y < GROUND && !p.underground) return;
    for (const side of [p.facing, -p.facing]) {
      if (canHop(w, side)) { p.facing = side; beginMove(w, p.x + side, p.y - 1, HOP_TIME, 'hop'); emit(w, 'hop'); return; }
    }
    for (const side of [p.facing, -p.facing]) {
      if (canHop2(w, side)) { p.facing = side; beginMove(w, p.x + side, p.y - 2, HOP_TIME * 1.6, 'hop'); emit(w, 'hop'); return; }
    }
    nag(w, 'no_climb');
    return;
  }
  if (dir === 'down') {
    if (isSolid(w, tx, ty)) { tryDig(w, tx, ty, dir); return; }
    if (tileAt(w, tx, ty) === T.LAVA) { nag(w, 'lava_block'); return; }
    beginMove(w, tx, ty, CLIMB_DOWN_TIME, 'down');
    return;
  }
  if (canHop(w, dx)) { beginMove(w, tx, p.y - 1, HOP_TIME, 'hop'); emit(w, 'hop'); return; }
  if (isSolid(w, tx, ty)) { tryDig(w, tx, ty, dir); return; }
  if (tileAt(w, tx, ty) === T.LAVA) { nag(w, 'lava_block'); return; }
  const onLava = tileAt(w, p.x, p.y + 1) === T.LAVA;
  if (!onLava && tileAt(w, tx, ty + 1) === T.LAVA) { nag(w, 'lava_block'); return; } // don't step out onto lava
  beginMove(w, tx, ty, WALK_TIME);
}

function tryDig(w, x, y, dir) {
  const info = digInfo(w, x, y);
  if (!info.ok) {
    if (info.why === 'gate') nag(w, 'gate', { x, y, need: info.need, needName: info.needName }, 2.5);
    else if (info.why === 'bottom') nag(w, 'bottom');
    else nag(w, 'bump');
    return;
  }
  const p = w.player;
  p.state = 'dig';
  p.dig = { x, y, dir, tile: info.tile, hitT: 0.5 / w.s.speed };
  emit(w, 'dig_start', { x, y, tile: info.tile, hits: info.hits });
}

function pickHit(w, d) {
  const def = TILES[tileAt(w, d.x, d.y)];
  let dmg = w.s.power * (def.heart ? w.perks.heartMul : 1);
  if (bn(w, 'diver')) dmg *= 1 + 0.03 * Math.max(0, Math.floor((depthOf(w.player.y) - w.start) / 10));
  const i = idx(d.x, d.y);
  if (w.perks.opening && !def.heart && !w.dmg.has(i)) dmg *= 1 + w.perks.opening;
  let crit = false;
  if (w.s.crit > 0 && w.rng.chance(w.s.crit)) { dmg *= w.s.critMul; crit = true; }
  w.hitCount++;
  emit(w, 'dig_hit', { x: d.x, y: d.y, tile: d.tile, crit });
  const broke = damageTile(w, d.x, d.y, dmg, 'pick');
  if (w.s.blastEvery && w.hitCount % w.s.blastEvery === 0) blast(w, d.x, d.y, w.s.blastR, 'pick');
  if (broke && w.player.state === 'dig') { w.player.state = 'idle'; w.player.dig = null; }
}

// Damage a tile; returns true if it broke.
export function damageTile(w, x, y, dmg, src) {
  const info = digInfo(w, x, y);
  if (!info.ok) return false;
  const def = TILES[info.tile];
  if (def.firstLamp) return feedLamp(w);
  if (def.heart) {
    w.heartHp -= dmg;
    emit(w, 'heart_hit', { x, y, left: w.heartHp / w.heartMax });
    if (w.heartHp <= 0) breakHeart(w);
    return w.heartHp <= 0;
  }
  const i = idx(x, y);
  const hp = info.hp - dmg;
  if (hp > 1e-6) { w.dmg.set(i, hp); return false; }
  breakTile(w, x, y, src);
  return true;
}

function breakTile(w, x, y, src) {
  const t = tileAt(w, x, y), def = TILES[t];
  setTile(w, x, y, T.AIR);
  w.dug++;
  if (src === 'pick') {
    w.momentum = w.time - w.lastBreak < 1.2 ? w.momentum + 1 : 0;
    w.lastBreak = w.time;
  }
  let kept = 0, n = 0, oil = 0;
  const ore = def.ore || null;
  if (ore) {
    const base = w.s.oreBase + w.s.greed;
    n = base + (w.rng.chance(w.s.double) ? base : 0);
    if (w.rush > 0) { w.rush--; n *= 3; }
    w.oreBlocks++;
    if (bn(w, 'mender') && w.oreBlocks % 12 === 0 && !bn(w, 'oath') && w.player.hearts < w.player.maxHearts) { w.player.hearts++; emit(w, 'heal', { x, y }); }
    if (bn(w, 'firefly')) oil += addOil(w, 1);
    kept = addOre(w, ore, n);
  }
  if (def.oil) oil += addOil(w, def.oil * w.s.oilMul);
  if (def.oilGive) oil += addOil(w, def.oilGive);
  emit(w, 'dug', { x, y, tile: t, ore, n: kept, lost: n - kept, oil, src });
  if (ore && kept < n) nag(w, 'pack_full', {}, 2);
  // gas next to a freshly opened cell hears the lamp
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (tileAt(w, x + dx, y + dy) === T.GAS) igniteGas(w, x + dx, y + dy, w.perks.gasFuse);
  if (def.crate) makeOffer(w, 'crate');
  if (def.page && w.pageIdx != null) { w.page = w.pageIdx; emit(w, 'page', { x, y }); }
  if (def.oil && bn(w, 'keg') && src !== 'keg') blast(w, x, y, 2, 'keg');
  if (ore && bn(w, 'chain') && src !== 'chain') {
    const stack = [[x, y]]; let left = 8;
    while (stack.length && left > 0) {
      const [cx, cy] = stack.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (left <= 0) break;
        const nx = cx + dx, ny = cy + dy;
        if (TILES[tileAt(w, nx, ny)].ore === ore) { left--; breakTile(w, nx, ny, 'chain'); stack.push([nx, ny]); }
      }
    }
  }
  if (src === 'pick' && w.perks.magnet > 0) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (TILES[tileAt(w, x + dx, y + dy)].ore && w.rng.chance(w.perks.magnet)) breakTile(w, x + dx, y + dy, 'magnet');
    }
  }
}

export function blast(w, cx, cy, r, src) {
  emit(w, 'blast', { x: cx, y: cy, r });
  let broke = 0;
  const dmg = w.s.power * 4;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    const t = tileAt(w, x, y);
    if (t === T.GAS) { igniteGas(w, x, y, 0.15); continue; }
    if (!TILES[t].solid || TILES[t].heart || TILES[t].firstLamp) continue;
    if (damageTile(w, x, y, dmg, 'blast')) broke++;
  }
  if (broke && bn(w, 'fireworks')) addOil(w, 0.5 * broke);
  return broke;
}

// Magnet boon: ore near you cracks by itself
function updateMagnet(w, dt) {
  if (!bn(w, 'magnet')) return;
  w.magT -= dt;
  if (w.magT > 0) return;
  w.magT = 0.5;
  const p = w.player;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (TILES[tileAt(w, p.x + dx, p.y + dy)].ore) { damageTile(w, p.x + dx, p.y + dy, w.s.power, 'magnet'); emit(w, 'magnet', { x: p.x + dx, y: p.y + dy }); return; }
  }
}

// The First Lamp eats one sunstone from your pack per hit. LAMP_NEED of them light it.
function feedLamp(w) {
  const slot = w.pack.slots.find((s) => s.ore === 'sun' && s.n > 0);
  if (!slot) { nag(w, 'lamp_hungry', {}, 2.5); const p = w.player; p.state = 'idle'; p.dig = null; return false; }
  slot.n--; if (!slot.n) w.pack.slots.splice(w.pack.slots.indexOf(slot), 1);
  w.fed++;
  const { x, y } = w.lampPos;
  emit(w, 'lamp_feed', { x, y: y + 1, left: LAMP_NEED - w.fed });
  if (w.fed < LAMP_NEED) return false;
  const p = w.player;
  p.state = 'ending'; p.dig = null; w.endT = 3.5;
  emit(w, 'lamp_lit', { x, y: y + 1 });
  return true;
}

function breakHeart(w) {
  const { x: hx, y: hy } = w.heartPos;
  for (let dy = 0; dy < 3; dy++) for (let dx = -1; dx <= 1; dx++) if (tileAt(w, hx + dx, hy + dy) === T.HEART) w.tiles[idx(hx + dx, hy + dy)] = T.AIR;
  w.pack.max += 25;
  addOre(w, 'heart', 25);
  const p = w.player;
  p.state = 'ending'; p.dig = null; w.endT = 3;
  emit(w, 'heart_break', { x: hx, y: hy + 1 });
}

function enterTile(w) {
  const p = w.player;
  const dep = depthOf(p.y);
  if (dep > p.deepest) {
    // passed through a gate band?
    for (const g of GATES) if (p.deepest < g + 2 && dep >= g + 2) {
      w.gatesPassed++;
      emit(w, 'gate_through', { layer: LAYERS[layerIndex(g + 2)].name });
      if (w.perks.gateBoon) makeOffer(w, 'gate');
    }
    p.deepest = dep;
  }
  while (p.deepest >= w.nextBoon) { w.nextBoon += 10; makeOffer(w, 'depth'); }
  if (tileAt(w, p.x, p.y) === T.MOLE && !w.moleDone) {
    if (packCount(w.pack.slots) >= MOLE_PRICE) makeOffer(w, 'mole');
    else nag(w, 'mole_poor', {}, 3);
  }
  if (w.lampPos && !w.catSeen && Math.abs(p.x - (w.lampPos.x + 3)) <= 2 && Math.abs(p.y - (w.lampPos.y + 2)) <= 1) {
    w.catSeen = true; emit(w, 'cat', { x: w.lampPos.x + 3, y: w.lampPos.y + 2 });
  }
  if (p.y >= 0 && tileAt(w, p.x, p.y) === T.LANTERN) {
    w.tiles[idx(p.x, p.y)] = T.AIR;
    const got = addOil(w, TILES[T.LANTERN].oil * w.s.oilMul);
    emit(w, 'lantern', { x: p.x, y: p.y, oil: got });
  }
}

// ---------- ending a dive ----------
function teleportHome(w) {
  const p = w.player;
  const from = { x: p.x, y: p.y };
  p.x = p.rx = SHAFT_X; p.y = p.ry = GROUND - 1; p.facing = 1;
  emit(w, 'teleport', from);
  arriveHome(w);
}

const RIG_ORE = ['copper', 'silver', 'crystal', 'ember', 'heart', 'root', 'sun'];
function arriveHome(w, kind = 'home') {
  const p = w.player, m = w.meta;
  p.state = 'home'; p.underground = false; p.recall = 0;
  const count = packCount(w.pack.slots), full = count >= w.pack.max;
  const haul = w.pack.slots.map((s) => ({ ...s }));
  for (const s of haul) {
    m.ore[s.ore] = (m.ore[s.ore] | 0) + s.n;
    m.stats.got[s.ore] = (m.stats.got[s.ore] | 0) + s.n;
  }
  const rec = { deepest: p.deepest > m.stats.deepest, haul: count > m.stats.bestHaul };
  m.stats.runs++; m.stats.mined += count; m.stats.streak++;
  m.stats.deepest = Math.max(m.stats.deepest, p.deepest);
  m.stats.bestHaul = Math.max(m.stats.bestHaul, count);
  // the drill rig brings ore from the deepest layer you've opened
  let rig = null;
  if (w.perks.rig) {
    const ore = RIG_ORE[layerIndex(m.stats.deepest)];
    const n = 3 * w.perks.rig;
    m.ore[ore] = (m.ore[ore] | 0) + n;
    rig = { ore, n };
  }
  if (kind === 'heart' || kind === 'lamp') {
    if (kind === 'heart') m.heartBroken = true; else m.lampLit = true;
    if (w.heat > 0) m.badges[w.heat] = true;
    m.heatMax = Math.min(HEAT_MAX, Math.max(m.heatMax, w.heat + 1));
  }
  if (w.page != null) m.pages[w.page] = true;
  w.pack.slots = [];
  w.done = { kind, count, haul, full, depth: p.deepest, rig, rec, boons: w.picked.slice(), heat: w.heat, page: w.page };
  w.done.miles = checkMilestones(m, w.done);
  emit(w, kind === 'heart' || kind === 'lamp' ? 'ending' : 'home', w.done);
}

export function faint(w, reason, extra = {}) {
  const p = w.player, m = w.meta;
  if (w.done) return;
  // Second wind: once per dive, the first faint becomes a reprieve
  if (bn(w, 'second') && !w.secondUsed) {
    w.secondUsed = true;
    p.oil = Math.max(p.oil, 12); p.hearts = Math.max(p.hearts, 1);
    emit(w, 'second_wind');
    return;
  }
  p.state = 'fainted'; p.dig = null; p.recall = 0;
  const count = packCount(w.pack.slots);
  const rec = { deepest: p.deepest > m.stats.deepest };
  m.stats.runs++; m.stats.faints++; m.stats.oreLost += count; m.stats.streak = 0;
  m.stats.deepest = Math.max(m.stats.deepest, p.deepest);
  w.done = { kind: 'faint', reason, count, depth: depthOf(p.y), deepest: p.deepest, rec, boons: w.picked.slice(), heat: w.heat, pageLost: w.page != null, ...extra };
  w.done.miles = checkMilestones(m, w.done);
  w.pack.slots = [];
  emit(w, 'faint', w.done);
}

// ---------- save / load of a dive in progress ----------
function toB64(u8) { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }
function fromB64(str, len) {
  const s = atob(str); const u8 = new Uint8Array(len);
  for (let i = 0; i < len && i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}
export function serializeRun(w) {
  if (!w || w.done) return null;
  const p = w.player;
  const tiles = w.tiles.slice();
  for (const r of w.rocks) {
    let y = r.y; while (!TILES[tiles[idx(r.x, y + 1)]].solid && y < H - 2) y++;
    tiles[idx(r.x, y)] = r.tile;
  }
  return {
    seed: w.seed, start: w.start, tiles: toB64(tiles), pack: w.pack.slots, dug: w.dug, boons: w.boons, picked: w.picked,
    nextBoon: w.nextBoon, rerolls: w.rerolls, page: w.page, fed: w.fed, hardhat: w.hardhat, secondUsed: w.secondUsed, heartHp: w.heartHp,
    offer: w.offer, offerQueue: w.offerQueue,
    player: { x: p.x, y: p.y, hearts: p.hearts, maxHearts: p.maxHearts, oil: p.oil, maxOil: p.maxOil, ember: p.ember, facing: p.facing, underground: p.underground, warned: p.warned, deepest: p.deepest },
  };
}
export function deserializeRun(meta, r) {
  if (!r) return null;
  const w = createRun(meta, { seed: r.seed, start: r.start });
  w.tiles = fromB64(r.tiles, W * H);
  w.pack.slots = r.pack || [];
  w.dug = r.dug | 0;
  w.boons = r.boons || {}; w.picked = r.picked || [];
  w.nextBoon = r.nextBoon || w.nextBoon; w.rerolls = r.rerolls | 0; w.hardhat = r.hardhat | 0;
  w.page = r.page ?? null; w.fed = r.fed | 0;
  w.secondUsed = !!r.secondUsed; if (typeof r.heartHp === 'number') w.heartHp = r.heartHp;
  w.offer = r.offer || null; w.offerQueue = r.offerQueue || [];
  refresh(w);
  const p = w.player, sp = r.player || {};
  if (Number.isInteger(sp.x) && Number.isInteger(sp.y)) { p.x = p.rx = sp.x; p.y = p.ry = sp.y; }
  p.maxHearts = sp.maxHearts || p.maxHearts; p.hearts = sp.hearts > 0 ? sp.hearts : p.maxHearts;
  p.maxOil = sp.maxOil || p.maxOil;
  p.oil = typeof sp.oil === 'number' ? Math.min(sp.oil, p.maxOil) : p.maxOil;
  if (typeof sp.ember === 'number') p.ember = sp.ember;
  p.facing = sp.facing || 1;
  p.underground = !!sp.underground; p.warned = sp.warned | 0; p.deepest = sp.deepest | 0;
  if (p.oil <= 0 && p.ember <= 0) p.oil = 1;
  for (let i = 0; i < w.tiles.length; i++) if (TILES[w.tiles[i]].loose) w.checks.push([i, false]);
  return w;
}
