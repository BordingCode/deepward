// Deepward simulation. Pure: no DOM, no canvas. main.js drives it and reads w.events.
//
// Two layers of state:
//   meta — survives between runs: coins, skill tree levels, lifetime stats.
//   run  — one dive into a freshly generated mine (the `w` passed around here, with w.meta).
import {
  T, TILES, ORES, W, H, GROUND, SHAFT_X, DEEP_DEPTH, OIL_DRAIN, OIL_BASE, PACK_BASE, HEARTS,
  FALL_HURT, GRAVITY, MAX_FALL, WALK_TIME, CLIMB_DOWN_TIME, CLIMB_UP_TIME, REEL_BASE, TREE,
} from './data.js?v=2';
import { generate } from './gen.js?v=2';
import { RNG } from './rng.js?v=2';

export const SAVE_VERSION = 2;
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

// ---------- meta + skill tree ----------
export function createMeta() {
  return {
    coins: 0,
    tree: {},                                   // node id -> level
    stats: { runs: 0, deepest: 0, earned: 0, faints: 0, oreLost: 0 },
  };
}
export const lvl = (meta, id) => meta.tree[id] | 0;
export const nodeDef = (id) => TREE.find((n) => n.id === id);

export function nodeState(meta, id) {
  const n = nodeDef(id), l = lvl(meta, id);
  const cost = n.costs[l];
  if (cost === undefined) return { state: 'max', level: l };
  if (n.req && lvl(meta, n.req) < (n.reqLevel || 1)) return { state: 'locked', level: l, cost, needs: nodeDef(n.req).name, needsLevel: n.reqLevel || 1 };
  return { state: meta.coins >= cost ? 'buy' : 'poor', level: l, cost };
}
export function buyNode(meta, id) {
  const s = nodeState(meta, id);
  if (s.state !== 'buy') return false;
  meta.coins -= s.cost;
  meta.tree[id] = s.level + 1;
  return true;
}

// Everything the tree changes, in one place.
export function perks(meta) {
  return {
    maxOil: OIL_BASE + 20 * lvl(meta, 'tank'),
    lampBonus: lvl(meta, 'bright'),
    ember: 6 * lvl(meta, 'ember'),
    digMul: 1 - 0.15 * lvl(meta, 'sharp'),
    eye: lvl(meta, 'eye') > 0,
    pickTier: lvl(meta, 'tempered'),
    packMax: PACK_BASE + 2 * lvl(meta, 'slots'),
    stack: [5, 8, 12][lvl(meta, 'stack')],
    double: 0.15 * lvl(meta, 'double'),
    reel: REEL_BASE + 1.5 * lvl(meta, 'winch'),
    fallBonus: 2 * lvl(meta, 'boots'),
    climbTime: lvl(meta, 'claws') ? CLIMB_UP_TIME / 2 : CLIMB_UP_TIME,
  };
}

// ---------- a run ----------
export function createRun(meta, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0) {
  const { tiles } = generate(seed);
  const pk = perks(meta);
  return {
    meta, seed, tiles, perks: pk,
    rng: new RNG(seed ^ 0x5eed),
    player: {
      x: SHAFT_X, y: GROUND - 1, rx: SHAFT_X, ry: GROUND - 1,
      state: 'idle', t: 0, dur: 0, fx: 0, fy: 0, vy: 0, fallFrom: 0, facing: 1, dig: null,
      hearts: HEARTS, maxHearts: HEARTS, oil: pk.maxOil, maxOil: pk.maxOil, ember: pk.ember,
      underground: false, warned: 0, deepest: 0, reel: null,
    },
    pack: { max: pk.packMax, slots: [] },
    rope: { path: [], dist: 0, needed: 0, t: 0 },
    done: null,          // set when the run ends: { kind: 'home' | 'faint', ... }
    dug: 0,
    events: [], time: 0, cool: {},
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
// You stand on solid ground, or cling to a wall beside you.
export function supported(w, x, y) {
  return isSolid(w, x, y + 1) || isSolid(w, x - 1, y) || isSolid(w, x + 1, y);
}
export const depthOf = (y) => Math.max(0, y - (GROUND - 1));
export function packCount(slots) { return slots.reduce((s, sl) => s + sl.n, 0); }
export function packValue(slots) { return slots.reduce((s, sl) => s + sl.n * ORES[sl.ore].value, 0); }

// How hard is this tile to dig, and can we at all?
export function digInfo(w, x, y) {
  const t = tileAt(w, x, y), def = TILES[t];
  if (def.dig === false) return { ok: false, why: t === T.HARD ? 'deep' : 'edge', tile: t };
  let hard = def.hard, tier = def.pick || 0;
  if (def.ore && y - GROUND >= DEEP_DEPTH) { hard = Math.max(hard, TILES[T.DEEP].hard); tier = 1; } // ore set in deeprock
  if (tier > w.perks.pickTier) return { ok: false, why: 'pick', tile: t };
  return { ok: true, tile: t, time: hard * w.perks.digMul };
}

function emit(w, type, data = {}) { w.events.push({ type, ...data }); }
function nag(w, type, data, gap = 1.2) {
  if ((w.cool[type] || 0) > w.time) return;
  w.cool[type] = w.time + gap;
  emit(w, type, data);
}

export function addOre(w, ore) {
  const st = w.perks.stack;
  const slot = w.pack.slots.find((s) => s.ore === ore && s.n < st);
  if (slot) { slot.n++; return true; }
  if (w.pack.slots.length < w.pack.max) { w.pack.slots.push({ ore, n: 1 }); return true; }
  return false;
}
export function packFull(w) {
  return w.pack.slots.length >= w.pack.max && w.pack.slots.every((s) => s.n >= w.perks.stack);
}

// ---------- the rope: shortest open path from the miner up to the surface ----------
export function ropePath(w, sx, sy) {
  if (sy < GROUND) return [[sx, sy]];
  const prev = new Int32Array(W * H).fill(-1);
  const start = idx(sx, sy);
  prev[start] = start;
  const q = [start];
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi], cx = c % W, cy = (c / W) | 0;
    if (cy < GROUND) { // reached open sky: walk back
      const path = [];
      for (let k = c; ; k = prev[k]) { path.push([k % W, (k / W) | 0]); if (k === start) break; }
      return path.reverse(); // miner -> surface
    }
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const n = idx(nx, ny);
      if (prev[n] !== -1 || TILES[w.tiles[n]].solid) continue;
      prev[n] = c; q.push(n);
    }
  }
  return null;
}
function updateRope(w) {
  const p = w.player;
  const path = ropePath(w, p.x, p.y);
  w.rope.path = path || [];
  w.rope.dist = path ? path.length - 1 : Infinity;
  // oil the trip home will burn, with a little safety margin
  w.rope.needed = path ? (w.rope.dist / w.perks.reel) * OIL_DRAIN * 1.1 + 1 : Infinity;
}

// Start the winch. Returns false if there's no way up (shouldn't happen: you dug in).
export function reelUp(w) {
  const p = w.player;
  if (!p.underground || p.state === 'fainted' || p.state === 'reel') return false;
  updateRope(w);
  if (!w.rope.path.length || w.rope.dist === Infinity) return false;
  p.state = 'reel'; p.dig = null;
  p.reel = { path: w.rope.path, pos: 0 };
  emit(w, 'reel');
  return true;
}

// ---------- the step ----------
export function step(w, dt, dir) {
  if (w.done) return;
  w.time += dt;
  const p = w.player;

  // lamp oil burns underground
  if (p.y >= GROUND || p.state === 'reel') {
    if (!p.underground) { p.underground = true; emit(w, 'descend'); }
    w.rope.t -= dt;
    if (w.rope.t <= 0 && p.state !== 'reel') { w.rope.t = 0.2; updateRope(w); }
    if (p.oil > 0) {
      p.oil = Math.max(0, p.oil - OIL_DRAIN * dt);
      const margin = p.oil - w.rope.needed; // oil left after the trip home
      if (p.state !== 'reel') {
        if (margin < 20 && p.warned < 1) { p.warned = 1; emit(w, 'go_soon'); }
        if (margin < 0 && p.warned < 2) { p.warned = 2; emit(w, 'must_go'); }
      }
      if (p.oil <= 0 && p.ember > 0) emit(w, 'ember');
    } else if (p.ember > 0) {
      p.ember = Math.max(0, p.ember - dt);
    }
    if (p.oil <= 0 && p.ember <= 0) { faint(w, 'oil'); return; }
  } else if (p.underground) {
    // climbed out by hand
    arriveHome(w);
    return;
  }

  switch (p.state) {
    case 'reel': {
      const r = p.reel;
      r.pos = Math.min(r.path.length - 1, r.pos + w.perks.reel * dt);
      const i = Math.floor(r.pos), f = r.pos - i;
      const a = r.path[i], b = r.path[Math.min(i + 1, r.path.length - 1)];
      p.rx = a[0] + (b[0] - a[0]) * f; p.ry = a[1] + (b[1] - a[1]) * f;
      p.x = Math.round(p.rx); p.y = Math.round(p.ry);
      if (b[0] !== a[0]) p.facing = b[0] > a[0] ? 1 : -1;
      if (r.pos >= r.path.length - 1) { p.x = b[0]; p.y = b[1]; p.rx = p.x; p.ry = p.y; arriveHome(w); }
      break;
    }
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
        if (isSolid(w, p.x, p.y + 1)) { p.ry = p.y; land(w); break; }
        p.y++;
        enterTile(w);
        if (supported(w, p.x, p.y)) { p.ry = p.y; land(w); break; }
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

function land(w) {
  const p = w.player;
  const dist = p.y - p.fallFrom;
  p.state = 'idle'; p.vy = 0;
  let dmg = 0;
  for (const h of FALL_HURT) if (dist >= h + w.perks.fallBonus) dmg++;
  if (dmg) p.hearts = Math.max(0, p.hearts - dmg);
  emit(w, 'land', { dist, dmg, x: p.x, y: p.y });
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
    if (ty < 0 || p.y < GROUND) return;               // open sky: nothing to climb
    if (ty >= GROUND && !supported(w, tx, ty)) { nag(w, 'no_grip'); return; } // nothing to hold on to up there
    beginMove(w, tx, ty, w.perks.climbTime);
  } else if (dir === 'down') {
    beginMove(w, tx, ty, CLIMB_DOWN_TIME);
  } else {
    beginMove(w, tx, ty, WALK_TIME);
  }
}

function tryDig(w, x, y, dir) {
  const info = digInfo(w, x, y);
  if (!info.ok) { nag(w, info.why === 'pick' ? 'need_pick' : info.why === 'deep' ? 'too_deep' : 'bump', { x, y }); return; }
  const p = w.player;
  p.state = 'dig';
  p.dig = { x, y, dir, tile: info.tile, prog: 0, time: info.time, hitT: 0 };
  emit(w, 'dig_start', { x, y, tile: info.tile });
}

function finishDig(w) {
  const p = w.player;
  const d = p.dig;
  w.tiles[idx(d.x, d.y)] = T.AIR;
  w.dug++;
  const ore = TILES[d.tile].ore || null;
  let kept = false, n = 0;
  if (ore) {
    const tries = w.rng.chance(w.perks.double) ? 2 : 1;
    for (let i = 0; i < tries; i++) if (addOre(w, ore)) n++;
    kept = n > 0;
  }
  emit(w, 'dug', { x: d.x, y: d.y, tile: d.tile, ore, kept, n });
  if (ore && !kept) nag(w, 'pack_full', {}, 2);
  p.state = 'idle'; p.dig = null;
  w.rope.t = 0; // refresh the rope next step
}

function enterTile(w) {
  const p = w.player;
  const dep = depthOf(p.y);
  if (dep > p.deepest) p.deepest = dep;
}

// ---------- ending a run ----------
function arriveHome(w) {
  const p = w.player, m = w.meta;
  p.state = 'home'; p.underground = false;
  const value = packValue(w.pack.slots), count = packCount(w.pack.slots);
  const haul = w.pack.slots.map((s) => ({ ...s }));
  m.coins += value;
  m.stats.runs++; m.stats.earned += value;
  if (p.deepest > m.stats.deepest) m.stats.deepest = p.deepest;
  w.pack.slots = [];
  w.done = { kind: 'home', value, count, haul, depth: p.deepest, oilLeft: p.oil / p.maxOil };
  emit(w, 'home', w.done);
}

export function faint(w, reason, extra = {}) {
  const p = w.player, m = w.meta;
  p.state = 'fainted'; p.dig = null;
  const value = packValue(w.pack.slots), count = packCount(w.pack.slots);
  m.stats.runs++; m.stats.faints++; m.stats.oreLost += count;
  if (p.deepest > m.stats.deepest) m.stats.deepest = p.deepest;
  w.done = {
    kind: 'faint', reason, value, count, depth: depthOf(p.y), deepest: p.deepest,
    ropeDist: w.rope.dist, reel: w.perks.reel, ...extra,
  };
  w.pack.slots = [];
  emit(w, 'faint', w.done);
}

// ---------- save / load ----------
function toB64(u8) { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }
function fromB64(str, len) {
  const s = atob(str); const u8 = new Uint8Array(len);
  for (let i = 0; i < len && i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

export function serialize(meta, w) {
  let run = null;
  if (w && !w.done) {
    const p = w.player;
    run = {
      seed: w.seed, tiles: toB64(w.tiles), pack: w.pack.slots, dug: w.dug,
      player: { x: p.x, y: p.y, hearts: p.hearts, oil: p.oil, ember: p.ember, facing: p.facing, underground: p.underground, warned: p.warned, deepest: p.deepest },
    };
  }
  return { v: SAVE_VERSION, meta, run };
}

export function deserialize(data) {
  if (!data || data.v !== SAVE_VERSION) return null;
  const meta = Object.assign(createMeta(), data.meta);
  meta.stats = Object.assign(createMeta().stats, data.meta && data.meta.stats);
  let w = null;
  if (data.run) {
    const r = data.run;
    w = createRun(meta, r.seed);
    w.tiles = fromB64(r.tiles, W * H);
    w.pack.slots = r.pack || [];
    w.dug = r.dug | 0;
    const p = w.player, sp = r.player || {};
    // A save taken mid-move/mid-reel resumes standing still on that tile.
    if (Number.isInteger(sp.x) && Number.isInteger(sp.y)) { p.x = p.rx = sp.x; p.y = p.ry = sp.y; }
    p.hearts = sp.hearts > 0 ? sp.hearts : p.maxHearts;
    p.oil = typeof sp.oil === 'number' ? Math.min(sp.oil, p.maxOil) : p.maxOil;
    if (typeof sp.ember === 'number') p.ember = sp.ember;
    p.facing = sp.facing || 1;
    p.underground = !!sp.underground; p.warned = sp.warned | 0; p.deepest = sp.deepest | 0;
    if (p.oil <= 0 && p.ember <= 0) p.oil = 1; // never resume straight into a faint
  }
  return { meta, run: w };
}
