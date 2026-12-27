// Deepward simulation. Pure: no DOM, no canvas. main.js drives it and reads w.events.
import {
  T, TILES, ORES, W, H, GROUND, SHAFT_X, OIL_DRAIN, OIL_BASE, OIL_PER_TANK, PACK_BASE,
  PACK_PER_UPGRADE, PACK_STACK, START_LADDERS, LADDER_PRICE, HEARTS, FALL_HURT, GRAVITY,
  MAX_FALL, WALK_TIME, CLIMB_TIME, UPGRADES,
} from './data.js?v=1';
import { generate, FLAG_LADDER } from './gen.js?v=1';

export const SAVE_VERSION = 1;
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

export function createWorld(seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0) {
  const { tiles, flags } = generate(seed);
  return {
    seed, tiles, flags,
    player: newPlayer(),
    coins: 0,
    ladders: START_LADDERS,
    pack: { max: PACK_BASE, slots: [] },
    lost: null,                         // { x, y, slots } — the pack you dropped when you fainted
    upgrades: { pack: 0, tank: 0 },
    stats: { deepest: 0, dives: 0, faints: 0, earned: 0, packsLost: 0, packsRecovered: 0 },
    events: [],
    time: 0,
    cool: {},
  };
}

function newPlayer() {
  return {
    x: SHAFT_X - 2, y: GROUND - 1, rx: SHAFT_X - 2, ry: GROUND - 1,
    state: 'idle', t: 0, dur: 0, fx: 0, fy: 0, vy: 0, fallFrom: 0, facing: 1,
    dig: null, hearts: HEARTS, maxHearts: HEARTS, oil: OIL_BASE, maxOil: OIL_BASE,
    underground: false, warned: 0, diveDeepest: 0,
  };
}

// ---------- queries ----------
export const idx = (x, y) => y * W + x;
export function tileAt(w, x, y) {
  if (x < 0 || x >= W) return T.EDGE;
  if (y < 0) return T.AIR;
  if (y >= H) return T.HARD;
  return w.tiles[idx(x, y)];
}
export const isSolid = (w, x, y) => TILES[tileAt(w, x, y)].solid;
export function hasLadder(w, x, y) {
  if (x < 0 || x >= W || y < 0 || y >= H) return false;
  return (w.flags[idx(x, y)] & FLAG_LADDER) !== 0;
}
export function supported(w, x, y) {
  return hasLadder(w, x, y) || isSolid(w, x, y + 1) || hasLadder(w, x, y + 1);
}
export const depthOf = (y) => Math.max(0, y - (GROUND - 1));
export function packCount(slots) { return slots.reduce((s, sl) => s + sl.n, 0); }
export function packValue(slots) { return slots.reduce((s, sl) => s + sl.n * ORES[sl.ore].value, 0); }

function emit(w, type, data = {}) { w.events.push({ type, ...data }); }
// rate-limited emit for repeated nags ("no ladders!")
function nag(w, type, data, gap = 1.2) {
  if ((w.cool[type] || 0) > w.time) return;
  w.cool[type] = w.time + gap;
  emit(w, type, data);
}

export function addOre(w, ore) {
  const slot = w.pack.slots.find((s) => s.ore === ore && s.n < PACK_STACK);
  if (slot) { slot.n++; return true; }
  if (w.pack.slots.length < w.pack.max) { w.pack.slots.push({ ore, n: 1 }); return true; }
  return false;
}

// ---------- the step ----------
export function step(w, dt, dir) {
  w.time += dt;
  const p = w.player;
  if (p.state === 'fainted') return;

  // lamp oil: burns underground, refills on the surface
  if (p.y >= GROUND) {
    if (!p.underground) { p.underground = true; p.warned = 0; p.diveDeepest = 0; w.stats.dives++; emit(w, 'descend'); }
    p.oil = Math.max(0, p.oil - OIL_DRAIN * dt);
    const f = p.oil / p.maxOil;
    if (f < 0.3 && p.warned < 1) { p.warned = 1; emit(w, 'oil_low'); }
    if (f < 0.12 && p.warned < 2) { p.warned = 2; emit(w, 'oil_critical'); }
    if (p.oil <= 0) { faint(w, 'oil'); return; }
  } else {
    if (p.underground) { p.underground = false; emit(w, 'surface', { depth: p.diveDeepest }); }
    p.oil = Math.min(p.maxOil, p.oil + p.maxOil * 0.9 * dt);
    p.hearts = p.maxHearts;
  }

  switch (p.state) {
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
      if (dir !== d.dir) { p.state = 'idle'; p.dig = null; break; } // let go = stop digging
      d.prog += dt / d.time;
      d.hitT -= dt;
      if (d.hitT <= 0) { d.hitT = 0.16; emit(w, 'dig_hit', { x: d.x, y: d.y, tile: d.tile }); }
      if (d.prog >= 1) finishDig(w);
      break;
    }
    case 'fall': {
      p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
      p.ry += p.vy * dt;
      while (p.ry >= p.y + 1) {
        if (isSolid(w, p.x, p.y + 1)) { p.ry = p.y; land(w, false); break; }
        p.y++;
        enterTile(w);
        if (supported(w, p.x, p.y)) { p.ry = p.y; land(w, hasLadder(w, p.x, p.y) || hasLadder(w, p.x, p.y + 1)); break; }
        if (p.y >= H - 1) { p.ry = p.y; land(w, false); break; }
      }
      break;
    }
    case 'idle':
    default: {
      if (!supported(w, p.x, p.y)) { startFall(w); break; }
      if (dir) act(w, dir);
    }
  }
}

function startFall(w) {
  const p = w.player;
  p.state = 'fall'; p.vy = 3; p.fallFrom = p.y; p.ry = p.y; p.rx = p.x;
}

function land(w, caughtLadder) {
  const p = w.player;
  const dist = p.y - p.fallFrom;
  p.state = 'idle'; p.vy = 0;
  let dmg = 0;
  if (!caughtLadder) for (const h of FALL_HURT) if (dist >= h) dmg++;
  if (dmg) p.hearts = Math.max(0, p.hearts - dmg);
  emit(w, 'land', { dist, dmg, ladder: caughtLadder, x: p.x, y: p.y });
  if (p.hearts <= 0) faint(w, 'fall', { dist });
}

function beginMove(w, nx, ny, dur) {
  const p = w.player;
  p.fx = p.x; p.fy = p.y; p.x = nx; p.y = ny; p.t = 0; p.dur = dur; p.state = 'move';
}

function act(w, dir) {
  const p = w.player;
  const [dx, dy] = DIRS[dir];
  if (dx) p.facing = dx;
  const tx = p.x + dx, ty = p.y + dy;
  if (isSolid(w, tx, ty)) { tryDig(w, tx, ty, dir); return; }

  if (dir === 'up') {
    if (ty < 0) return;
    if (!hasLadder(w, p.x, p.y)) {
      if (p.y < GROUND) return; // open sky: nothing to climb
      if (w.ladders <= 0) { nag(w, 'no_ladder'); return; }
      w.ladders--;
      w.flags[idx(p.x, p.y)] |= FLAG_LADDER;
      emit(w, 'ladder', { x: p.x, y: p.y, left: w.ladders });
    }
    beginMove(w, tx, ty, CLIMB_TIME);
  } else if (dir === 'down') {
    beginMove(w, tx, ty, hasLadder(w, tx, ty) || hasLadder(w, p.x, p.y) ? CLIMB_TIME : WALK_TIME);
  } else {
    beginMove(w, tx, ty, WALK_TIME);
  }
}

function tryDig(w, x, y, dir) {
  const t = tileAt(w, x, y);
  const def = TILES[t];
  if (def.dig === false) { nag(w, t === T.HARD ? 'too_hard' : 'bump', { x, y }); return; }
  const p = w.player;
  p.state = 'dig';
  p.dig = { x, y, dir, tile: t, prog: 0, time: def.hard, hitT: 0 };
  emit(w, 'dig_start', { x, y, tile: t });
}

function finishDig(w) {
  const p = w.player;
  const d = p.dig;
  w.tiles[idx(d.x, d.y)] = T.AIR;
  const ore = TILES[d.tile].ore || null;
  const kept = ore ? addOre(w, ore) : false;
  emit(w, 'dug', { x: d.x, y: d.y, tile: d.tile, ore, kept });
  if (ore && !kept) nag(w, 'pack_full', {}, 2);
  p.state = 'idle'; p.dig = null;
}

function enterTile(w) {
  const p = w.player;
  const dep = depthOf(p.y);
  if (dep > p.diveDeepest) p.diveDeepest = dep;
  if (dep > w.stats.deepest) w.stats.deepest = dep;
  const L = w.lost;
  if (L && L.x === p.x && L.y === p.y) {
    const before = packCount(L.slots);
    const rest = [];
    for (const sl of L.slots) {
      let n = sl.n;
      while (n > 0 && addOre(w, sl.ore)) n--;
      if (n > 0) rest.push({ ore: sl.ore, n });
    }
    const got = before - packCount(rest);
    if (rest.length) L.slots = rest; else { w.lost = null; w.stats.packsRecovered++; }
    emit(w, 'pack_recovered', { got, left: packCount(rest) });
  }
}

// ---------- fainting ----------
export function faint(w, reason, extra = {}) {
  const p = w.player;
  p.state = 'fainted'; p.dig = null;
  w.stats.faints++;
  const oldLost = w.lost ? { count: packCount(w.lost.slots), value: packValue(w.lost.slots), depth: depthOf(w.lost.y) } : null;
  if (oldLost) w.stats.packsLost++;
  const dropped = packCount(w.pack.slots);
  const droppedValue = packValue(w.pack.slots);
  w.lost = dropped ? { x: p.x, y: p.y, slots: w.pack.slots } : null;
  w.pack.slots = [];
  emit(w, 'faint', {
    reason, depth: depthOf(p.y), x: p.x, y: p.y, ladders: w.ladders,
    dropped, droppedValue, oldLost, ...extra,
  });
}

// Wake up in the village. Called by the UI after the faint screen.
export function wake(w) {
  const p = w.player;
  Object.assign(p, {
    x: SHAFT_X - 2, y: GROUND - 1, rx: SHAFT_X - 2, ry: GROUND - 1, state: 'idle', dig: null,
    hearts: p.maxHearts, oil: p.maxOil, underground: false, warned: 0, vy: 0,
  });
}

// ---------- village ----------
export function onSurface(w) { return w.player.y < GROUND && w.player.state !== 'fainted'; }

export function sellAll(w) {
  const v = packValue(w.pack.slots);
  w.coins += v; w.stats.earned += v; w.pack.slots = [];
  return v;
}
export function buyLadders(w, n) {
  const cost = n * LADDER_PRICE;
  if (w.coins < cost) return false;
  w.coins -= cost; w.ladders += n;
  return true;
}
export function upgradeCost(w, key) {
  const c = UPGRADES[key].costs[w.upgrades[key]];
  return c === undefined ? null : c;
}
export function buyUpgrade(w, key) {
  const c = upgradeCost(w, key);
  if (c === null || w.coins < c) return false;
  w.coins -= c; w.upgrades[key]++;
  applyUpgrades(w);
  return true;
}
function applyUpgrades(w) {
  w.pack.max = PACK_BASE + PACK_PER_UPGRADE * w.upgrades.pack;
  w.player.maxOil = OIL_BASE + OIL_PER_TANK * w.upgrades.tank;
}

// ---------- save / load ----------
function toB64(u8) { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }
function fromB64(str, len) {
  const s = atob(str); const u8 = new Uint8Array(len);
  for (let i = 0; i < len && i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

export function serialize(w) {
  const p = w.player;
  return {
    v: SAVE_VERSION, seed: w.seed, tiles: toB64(w.tiles), flags: toB64(w.flags),
    player: { x: p.x, y: p.y, hearts: p.hearts, oil: p.oil, facing: p.facing, underground: p.underground, warned: p.warned, diveDeepest: p.diveDeepest },
    coins: w.coins, ladders: w.ladders, pack: w.pack, lost: w.lost, upgrades: w.upgrades, stats: w.stats,
  };
}

export function deserialize(data) {
  if (!data || data.v !== SAVE_VERSION) return null;
  const w = createWorld(data.seed);
  w.tiles = fromB64(data.tiles, W * H);
  w.flags = fromB64(data.flags, W * H);
  w.coins = data.coins | 0;
  w.ladders = data.ladders | 0;
  w.pack = { max: PACK_BASE, slots: (data.pack && data.pack.slots) || [] };
  w.lost = data.lost || null;
  w.upgrades = Object.assign({ pack: 0, tank: 0 }, data.upgrades);
  w.stats = Object.assign(w.stats, data.stats);
  applyUpgrades(w);
  const p = w.player, sp = data.player || {};
  // A save taken mid-move/mid-fall resumes standing still on that tile; gravity handles the rest.
  if (Number.isInteger(sp.x) && Number.isInteger(sp.y)) { p.x = p.rx = sp.x; p.y = p.ry = sp.y; }
  p.hearts = sp.hearts > 0 ? sp.hearts : p.maxHearts;
  p.oil = sp.oil > 0 ? Math.min(sp.oil, p.maxOil) : p.maxOil;
  p.facing = sp.facing || 1;
  p.underground = !!sp.underground; p.warned = sp.warned | 0; p.diveDeepest = sp.diveDeepest | 0;
  return w;
}
