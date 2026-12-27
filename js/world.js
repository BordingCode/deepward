// Deepward simulation. Pure: no DOM, no canvas. main.js drives it and reads w.events.
//
// Two layers of state:
//   meta — survives between runs: the ore store, skill tree levels, lifetime stats.
//   run  — one dive into a freshly generated mine (the `w` passed around here, with w.meta).
//
// v4 core: gravity. Loose rock creaks, then falls when its support is dug away. You stand
// only on solid ground (no wall-clinging). Going up = step onto a 1-tile ledge. Going home =
// the Return button: you stand still while the teleport charges (longer the deeper you are),
// then you're back on the surface. The lamp keeps burning while it charges.
import {
  T, TILES, ORES, W, H, GROUND, SHAFT_X, DEEP_DEPTH, OIL_DRAIN, OIL_BASE, PACK_BASE, HEARTS,
  FALL_HURT, GRAVITY, MAX_FALL, WALK_TIME, CLIMB_DOWN_TIME, HOP_TIME, RECALL_BASE, RECALL_PER_M, TREE,
  CREAK_TIME, CHAIN_CREAK, ROCK_HURT,
} from './data.js?v=5';
import { generate } from './gen.js?v=5';
import { RNG } from './rng.js?v=5';

export const SAVE_VERSION = 4;
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

// ---------- meta + skill tree ----------
export function createMeta() {
  return {
    ore: Object.fromEntries(Object.keys(ORES).map((k) => [k, 0])), // the village store
    tree: {},                                   // node id -> level
    stats: { runs: 0, deepest: 0, mined: 0, faints: 0, oreLost: 0 },
  };
}
export const lvl = (meta, id) => meta.tree[id] | 0;
export const nodeDef = (id) => TREE.find((n) => n.id === id);

export function nodeState(meta, id) {
  const n = nodeDef(id), l = lvl(meta, id);
  const cost = n.costs[l];
  if (cost === undefined) return { state: 'max', level: l };
  if (n.req && lvl(meta, n.req) < (n.reqLevel || 1)) return { state: 'locked', level: l, cost, needs: nodeDef(n.req).name, needsLevel: n.reqLevel || 1 };
  return { state: canAfford(meta, cost) ? 'buy' : 'poor', level: l, cost };
}
export const canAfford = (meta, cost) => Object.entries(cost).every(([k, n]) => (meta.ore[k] | 0) >= n);
export function buyNode(meta, id) {
  const s = nodeState(meta, id);
  if (s.state !== 'buy') return false;
  for (const [k, n] of Object.entries(s.cost)) meta.ore[k] -= n;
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
    packMax: PACK_BASE + 5 * lvl(meta, 'slots') + 10 * lvl(meta, 'stack'), // pieces of ore
    double: 0.15 * lvl(meta, 'double'),
    recallMul: 1 - 0.25 * lvl(meta, 'beacon'),
    fallBonus: lvl(meta, 'boots'),
    helmet: lvl(meta, 'helmet'),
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
      underground: false, warned: 0, deepest: 0, recall: 0, recallDur: 0,
    },
    pack: { max: pk.packMax, slots: [] },
    home: { time: 0, needed: 0 },   // how long the teleport home takes from here, and the oil it burns
    checks: [],          // tiles to test for "lost its support" ([idx, chain])
    creaks: new Map(),   // idx -> seconds left before the rock drops
    rocks: [],           // falling rocks: { x, y, fy, vy, tile, from }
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
// You stand only on solid ground (or hang on the rope).
export const supported = (w, x, y) => isSolid(w, x, y + 1);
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

// The pack holds packMax pieces of ore in total, any mix. (slots = one group per ore type, for display.)
export function addOre(w, ore) {
  if (packCount(w.pack.slots) >= w.pack.max) return false;
  const slot = w.pack.slots.find((s) => s.ore === ore);
  if (slot) slot.n++; else w.pack.slots.push({ ore, n: 1 });
  return true;
}
export function packFull(w) { return packCount(w.pack.slots) >= w.pack.max; }
function addOil(w, amt) {
  const p = w.player;
  const before = p.oil;
  p.oil = Math.min(p.maxOil, p.oil + amt);
  if (p.oil - w.home.needed > 20) p.warned = 0; // warnings can fire again later
  return p.oil - before;
}

// ---------- gravity: loose rock ----------
function setTile(w, x, y, t) {
  w.tiles[idx(x, y)] = t;
  if (!TILES[t].solid) w.checks.push([idx(x, y - 1), false]); // whatever rested on this may now hang free
}

function processChecks(w) {
  if (!w.checks.length) return;
  const list = w.checks; w.checks = [];
  for (const [i, chain] of list) {
    if (i < 0 || w.creaks.has(i)) continue;
    const x = i % W, y = (i / W) | 0;
    if (!TILES[w.tiles[i]].loose || isSolid(w, x, y + 1)) continue;
    w.creaks.set(i, chain ? CHAIN_CREAK : CREAK_TIME);
    if (!chain) emit(w, 'creak', { x, y, tile: w.tiles[i] });
  }
}

function updateCreaks(w, dt) {
  for (const [i, t] of w.creaks) {
    const left = t - dt;
    if (left > 0) { w.creaks.set(i, left); continue; }
    w.creaks.delete(i);
    const x = i % W, y = (i / W) | 0;
    const tile = w.tiles[i];
    if (!TILES[tile].loose || isSolid(w, x, y + 1)) continue; // something propped it up
    w.tiles[i] = T.AIR;
    w.rocks.push({ x, y, fy: y, vy: 1, tile, from: y });
    w.checks.push([idx(x, y - 1), true]); // the rock on top follows almost at once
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
      if (isSolid(w, r.x, r.y + 1)) { landed = true; break; }
      r.y++;
    }
    if (landed) r.fy = r.y;
    // does it hit the miner?
    if (p.state !== 'fainted' && Math.abs(p.rx - r.x) < 0.65 && Math.abs(p.ry - r.fy) < 0.75) {
      const dist = r.y - r.from;
      const dmg = Math.max(0, (dist >= 3 ? ROCK_HURT[1] : ROCK_HURT[0]) - w.perks.helmet);
      p.hearts = Math.max(0, p.hearts - dmg);
      w.rocks.splice(k, 1);
      emit(w, 'rock_hit', { x: r.x, y: Math.round(r.fy), dmg, tile: r.tile });
      if (p.hearts <= 0) { faint(w, 'rock'); return; }
      continue;
    }
    if (landed) {
      w.tiles[idx(r.x, r.y)] = r.tile;   // it comes to rest and fills the gap (a lantern there is buried)
      w.rocks.splice(k, 1);
      emit(w, 'rock_land', { x: r.x, y: r.y, dist: r.y - r.from, tile: r.tile });
    }
  }
}

// ---------- going home: the teleport ----------
export function recallTime(w, y = w.player.y) {
  return (RECALL_BASE + RECALL_PER_M * depthOf(y)) * w.perks.recallMul;
}
function updateHome(w) {
  w.home.time = recallTime(w);
  w.home.needed = w.home.time * OIL_DRAIN * 1.1 + 1; // with a little safety margin
}
// Tap Return: start charging (you can't move or dig meanwhile). Tap again to cancel.
export function toggleRecall(w) {
  const p = w.player;
  if (w.done || !p.underground) return false;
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
  if (w.done) return;
  w.time += dt;
  const p = w.player;

  processChecks(w);
  updateCreaks(w, dt);
  updateRocks(w, dt);
  if (w.done) return;

  // lamp oil burns underground
  if (p.y >= GROUND) {
    if (!p.underground) { p.underground = true; emit(w, 'descend'); }
    updateHome(w);
    if (p.oil > 0) {
      p.oil = Math.max(0, p.oil - OIL_DRAIN * dt);
      const margin = p.oil - w.home.needed; // oil left after the teleport
      if (p.state !== 'recall') {
        if (margin < 20 && p.warned < 1) { p.warned = 1; emit(w, 'go_soon'); }
        if (margin < 0 && p.warned < 2) { p.warned = 2; emit(w, 'must_go'); }
      }
      if (p.oil <= 0 && p.ember > 0) emit(w, 'ember');
    } else if (p.ember > 0) {
      p.ember = Math.max(0, p.ember - dt);
    }
    if (p.oil <= 0 && p.ember <= 0) { faint(w, 'oil'); return; }
  } else if (p.underground && p.state === 'idle') {
    arriveHome(w); // stepped out onto the grass by hand
    return;
  }

  switch (p.state) {
    case 'recall': {
      p.recall += dt;
      if (p.recall >= p.recallDur) teleportHome(w);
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

function beginMove(w, nx, ny, dur, kind = 'walk') {
  const p = w.player;
  p.fx = p.x; p.fy = p.y; p.x = nx; p.y = ny; p.t = 0; p.dur = dur; p.state = 'move'; p.moveKind = kind;
}

// Can we step up onto a 1-tile ledge on side dx?
function canHop(w, dx) {
  const p = w.player;
  return isSolid(w, p.x + dx, p.y) && !isSolid(w, p.x + dx, p.y - 1) && !isSolid(w, p.x, p.y - 1);
}

function act(w, dir) {
  const p = w.player;
  const [dx, dy] = DIRS[dir];
  if (dx) p.facing = dx;
  const tx = p.x + dx, ty = p.y + dy;

  if (dir === 'up') {
    if (isSolid(w, tx, ty)) { tryDig(w, tx, ty, dir); return; }
    if (p.y < GROUND && !p.underground) return; // open sky
    for (const side of [p.facing, -p.facing]) {
      if (canHop(w, side)) { p.facing = side; beginMove(w, p.x + side, p.y - 1, HOP_TIME, 'hop'); emit(w, 'hop'); return; }
    }
    nag(w, 'no_climb');
    return;
  }
  if (dir === 'down') {
    if (isSolid(w, tx, ty)) { tryDig(w, tx, ty, dir); return; }
    beginMove(w, tx, ty, CLIMB_DOWN_TIME, 'down');
    return;
  }
  // sideways: step up a 1-tile ledge, else dig the wall, else walk
  if (canHop(w, dx)) { beginMove(w, tx, p.y - 1, HOP_TIME, 'hop'); emit(w, 'hop'); return; }
  if (isSolid(w, tx, ty)) { tryDig(w, tx, ty, dir); return; }
  beginMove(w, tx, ty, WALK_TIME);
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
  setTile(w, d.x, d.y, T.AIR);
  w.dug++;
  const def = TILES[d.tile];
  const ore = def.ore || null;
  let kept = false, n = 0;
  if (ore) {
    const tries = w.rng.chance(w.perks.double) ? 2 : 1;
    for (let i = 0; i < tries; i++) if (addOre(w, ore)) n++;
    kept = n > 0;
  }
  let oil = 0;
  if (def.oil) oil = addOil(w, def.oil);
  emit(w, 'dug', { x: d.x, y: d.y, tile: d.tile, ore, kept, n, oil });
  if (ore && !kept) nag(w, 'pack_full', {}, 2);
  p.state = 'idle'; p.dig = null;
}

function enterTile(w) {
  const p = w.player;
  const dep = depthOf(p.y);
  if (dep > p.deepest) p.deepest = dep;
  if (p.y >= 0 && tileAt(w, p.x, p.y) === T.LANTERN) {
    w.tiles[idx(p.x, p.y)] = T.AIR;
    const got = addOil(w, TILES[T.LANTERN].oil);
    emit(w, 'lantern', { x: p.x, y: p.y, oil: got });
  }
}

// ---------- ending a run ----------
function teleportHome(w) {
  const p = w.player;
  const from = { x: p.x, y: p.y };
  p.x = p.rx = SHAFT_X; p.y = p.ry = GROUND - 1; p.facing = 1;
  emit(w, 'teleport', from);
  arriveHome(w);
}

function arriveHome(w) {
  const p = w.player, m = w.meta;
  p.state = 'home'; p.underground = false; p.recall = 0;
  const value = packValue(w.pack.slots), count = packCount(w.pack.slots);
  const haul = w.pack.slots.map((s) => ({ ...s }));
  for (const s of haul) m.ore[s.ore] = (m.ore[s.ore] | 0) + s.n; // into the village store
  m.stats.runs++; m.stats.mined += count;
  if (p.deepest > m.stats.deepest) m.stats.deepest = p.deepest;
  w.pack.slots = [];
  w.done = { kind: 'home', value, count, haul, depth: p.deepest, oilLeft: p.oil / p.maxOil };
  emit(w, 'home', w.done);
}

export function faint(w, reason, extra = {}) {
  const p = w.player, m = w.meta;
  p.state = 'fainted'; p.dig = null; p.recall = 0;
  const value = packValue(w.pack.slots), count = packCount(w.pack.slots);
  m.stats.runs++; m.stats.faints++; m.stats.oreLost += count;
  if (p.deepest > m.stats.deepest) m.stats.deepest = p.deepest;
  w.done = {
    kind: 'faint', reason, value, count, depth: depthOf(p.y), deepest: p.deepest,
    ...extra,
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
    // falling rocks are saved as already landed
    const tiles = w.tiles.slice();
    for (const r of w.rocks) {
      let y = r.y; while (!TILES[tiles[idx(r.x, y + 1)]].solid && y < H - 2) y++;
      tiles[idx(r.x, y)] = r.tile;
    }
    run = {
      seed: w.seed, tiles: toB64(tiles), pack: w.pack.slots, dug: w.dug,
      player: { x: p.x, y: p.y, hearts: p.hearts, oil: p.oil, ember: p.ember, facing: p.facing, underground: p.underground, warned: p.warned, deepest: p.deepest },
    };
  }
  return { v: SAVE_VERSION, meta, run };
}

export function deserialize(data) {
  if (!data || data.v !== SAVE_VERSION) return null;
  const meta = Object.assign(createMeta(), data.meta);
  meta.stats = Object.assign(createMeta().stats, data.meta && data.meta.stats);
  meta.ore = Object.assign(createMeta().ore, data.meta && data.meta.ore);
  let w = null;
  if (data.run) {
    const r = data.run;
    w = createRun(meta, r.seed);
    w.tiles = fromB64(r.tiles, W * H);
    w.pack.slots = r.pack || [];
    w.dug = r.dug | 0;
    const p = w.player, sp = r.player || {};
    if (Number.isInteger(sp.x) && Number.isInteger(sp.y)) { p.x = p.rx = sp.x; p.y = p.ry = sp.y; }
    p.hearts = sp.hearts > 0 ? sp.hearts : p.maxHearts;
    p.oil = typeof sp.oil === 'number' ? Math.min(sp.oil, p.maxOil) : p.maxOil;
    if (typeof sp.ember === 'number') p.ember = sp.ember;
    p.facing = sp.facing || 1;
    p.underground = !!sp.underground; p.warned = sp.warned | 0; p.deepest = sp.deepest | 0;
    if (p.oil <= 0 && p.ember <= 0) p.oil = 1; // never resume straight into a faint
    // any loose rock left hanging gets its warning again
    for (let i = 0; i < w.tiles.length; i++) if (TILES[w.tiles[i]].loose) w.checks.push([i, false]);
  }
  return { meta, run: w };
}
