// Headless tests for the Deepward simulation. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { T, W, GROUND, SHAFT_X, OIL_DRAIN, DEEP_DEPTH, REEL_BASE } from '../js/data.js';
import {
  createMeta, createRun, step, tileAt, idx, serialize, deserialize, reelUp, ropePath,
  buyNode, nodeState, perks, packCount, supported,
} from '../js/world.js';

const DT = 1 / 60;
function run(w, dir, secs) {
  const evs = [];
  for (let i = 0; i < Math.round(secs / DT); i++) { step(w, DT, dir); evs.push(...w.events); w.events.length = 0; }
  return evs;
}
function fill(w, x0, y0, x1, y1, t) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) w.tiles[idx(x, y)] = t;
}
function place(w, x, y) { const p = w.player; p.x = p.rx = x; p.y = p.ry = y; p.state = 'idle'; if (y >= GROUND) p.underground = true; }
const fresh = (seed = 5) => createRun(createMeta(), seed);
// a sealed stone block with a vertical tunnel from the surface down to (x, bottom)
function tunnel(w, x, bottom) {
  fill(w, 1, GROUND, W - 2, GROUND + 60, T.STONE);
  fill(w, x, GROUND, x, bottom, T.AIR);
}

test('every run is a new mine; the same seed repeats it', () => {
  const m = createMeta();
  const a = createRun(m, 42), b = createRun(m, 42), c = createRun(m, 43);
  assert.deepEqual(a.tiles, b.tiles);
  assert.notDeepEqual(a.tiles, c.tiles);
});

test('starts on the surface above the shaft, not burning oil', () => {
  const w = fresh(1);
  assert.equal(w.player.y, GROUND - 1);
  assert.equal(w.player.x, SHAFT_X);
  run(w, null, 2);
  assert.equal(w.player.oil, w.player.maxOil);
});

test('digging sideways removes the tile, then walking moves in', () => {
  const w = fresh();
  fill(w, 5, 40, 10, 44, T.STONE);
  w.tiles[idx(6, 42)] = T.AIR; w.tiles[idx(7, 42)] = T.DIRT;
  place(w, 6, 42);
  run(w, 'right', 0.45);
  assert.equal(tileAt(w, 7, 42), T.AIR);
  run(w, 'right', 0.3);
  assert.equal(w.player.x, 7);
});

test('letting go stops a dig half-way', () => {
  const w = fresh();
  fill(w, 5, 40, 10, 44, T.STONE);
  w.tiles[idx(6, 42)] = T.AIR;
  place(w, 6, 42);
  run(w, 'right', 0.2); run(w, null, 1);
  assert.equal(tileAt(w, 7, 42), T.STONE);
});

test('you can climb a tunnel by hand (walls to grip), slowly', () => {
  const w = fresh();
  tunnel(w, 10, GROUND + 20);
  place(w, 10, GROUND + 20);
  run(w, 'up', 0.42 * 5 + 0.01);
  assert.equal(w.player.y, GROUND + 15, 'about 5 tiles in 2 s');
});

test('no ladders needed, but open caves have nothing to grip: you fall', () => {
  const w = fresh();
  fill(w, 1, 30, W - 2, 60, T.STONE);
  fill(w, 5, 35, 15, 44, T.AIR); // a wide cave
  place(w, 10, 35);
  assert.ok(!supported(w, 10, 35));
  const evs = run(w, null, 2);
  const land = evs.find((e) => e.type === 'land');
  assert.equal(land.dist, 9);
  assert.equal(w.done && w.done.kind, 'faint', '9 m fall = all 3 hearts');
});

test('sturdy boots make falls hurt less', () => {
  const m = createMeta(); m.tree.boots = 2;
  const w = createRun(m, 5);
  fill(w, 1, 30, W - 2, 60, T.STONE);
  fill(w, 5, 35, 15, 44, T.AIR);
  fill(w, 5, 41, 15, 44, T.STONE); // 5 m drop instead
  place(w, 10, 35);
  run(w, null, 2);
  assert.equal(w.player.hearts, 2, 'boots II: a 5 m fall costs only 1 heart (2 without)');
});

test('ore goes into the pack; a full pack crumbles the ore', () => {
  const w = fresh();
  w.pack.max = 1;
  fill(w, 2, 40, 20, 44, T.STONE);
  w.tiles[idx(3, 42)] = T.AIR;
  fill(w, 4, 42, 10, 42, T.COAL);
  place(w, 3, 42);
  const evs = run(w, 'right', 8);
  assert.deepEqual(w.pack.slots, [{ ore: 'coal', n: 5 }]);
  assert.ok(evs.some((e) => e.type === 'pack_full'));
});

test('deeprock needs the Tempered pick', () => {
  const w = fresh();
  const y = GROUND + DEEP_DEPTH + 6;
  fill(w, 2, y - 2, 20, y + 2, T.DEEP);
  w.tiles[idx(5, y)] = T.AIR;
  place(w, 5, y);
  let evs = run(w, 'right', 1.5);
  assert.ok(evs.some((e) => e.type === 'need_pick'));
  assert.equal(tileAt(w, 6, y), T.DEEP);
  w.perks.pickTier = 1;
  run(w, 'right', 1.6);
  assert.equal(tileAt(w, 6, y), T.AIR);
});

test('the rope finds the way up through your tunnels', () => {
  const w = fresh();
  tunnel(w, 10, GROUND + 12);
  fill(w, 10, GROUND + 12, 16, GROUND + 12, T.AIR); // side passage
  const path = ropePath(w, 16, GROUND + 12);
  assert.equal(path.length - 1, 6 + 13, '6 sideways + 13 up to the sky');
  assert.deepEqual(path[0], [16, GROUND + 12]);
  assert.ok(path[path.length - 1][1] < GROUND);
});

test('reeling up brings you home and banks the haul', () => {
  const w = fresh();
  tunnel(w, 10, GROUND + 15);
  place(w, 10, GROUND + 15);
  w.pack.slots = [{ ore: 'iron', n: 3 }];
  run(w, null, 0.3);
  assert.ok(reelUp(w));
  const evs = run(w, null, 12);
  const home = evs.find((e) => e.type === 'home');
  assert.ok(home, 'arrived');
  assert.equal(home.value, 36);
  assert.equal(w.meta.coins, 36);
  assert.equal(w.meta.stats.runs, 1);
});

test('the oil bar knows what the trip home costs, and warns you in time', () => {
  const w = fresh();
  tunnel(w, 10, GROUND + 30);
  place(w, 10, GROUND + 30);
  run(w, null, 0.5);
  const expect = (31 / REEL_BASE) * OIL_DRAIN * 1.1 + 1;
  assert.ok(Math.abs(w.rope.needed - expect) < 0.5, `needed ${w.rope.needed}`);
  w.player.oil = w.rope.needed + 19;
  let evs = run(w, null, 0.3);
  assert.ok(evs.some((e) => e.type === 'go_soon'));
  w.player.oil = w.rope.needed - 0.5;
  evs = run(w, null, 0.3);
  assert.ok(evs.some((e) => e.type === 'must_go'));
});

test('reeling with enough oil gets you home; too little and you faint on the rope', () => {
  const w = fresh();
  tunnel(w, 10, GROUND + 30);
  place(w, 10, GROUND + 30);
  run(w, null, 0.3);
  w.player.oil = w.rope.needed;
  reelUp(w);
  let evs = run(w, null, 25);
  assert.ok(evs.some((e) => e.type === 'home'), 'exactly the marker is enough');

  const w2 = fresh();
  tunnel(w2, 10, GROUND + 30);
  place(w2, 10, GROUND + 30);
  w2.pack.slots = [{ ore: 'gold', n: 2 }];
  run(w2, null, 0.3);
  w2.player.oil = 3;
  reelUp(w2);
  evs = run(w2, null, 25);
  const f = evs.find((e) => e.type === 'faint');
  assert.ok(f, 'fainted on the way');
  assert.equal(f.count, 2);
  assert.equal(w2.meta.coins, 0, 'the whole pack is lost');
});

test('ember reserve: a few seconds of glow after the oil is gone', () => {
  const m = createMeta(); m.tree.ember = 1;
  const w = createRun(m, 5);
  tunnel(w, 10, GROUND + 20);
  place(w, 10, GROUND + 20);
  w.player.oil = 0.2;
  let evs = run(w, null, 3);
  assert.ok(evs.some((e) => e.type === 'ember'));
  assert.ok(!w.done, 'still going');
  evs = run(w, null, 4);
  assert.equal(w.done.kind, 'faint');
});

test('climbing out by hand also ends the run safely', () => {
  const w = fresh();
  tunnel(w, 10, GROUND + 2);
  place(w, 10, GROUND + 2);
  w.pack.slots = [{ ore: 'coal', n: 2 }];
  const evs = run(w, 'up', 3);
  assert.ok(evs.some((e) => e.type === 'home'));
  assert.equal(w.meta.coins, 6);
});

test('skill tree: costs, requirements and effects', () => {
  const m = createMeta();
  assert.equal(nodeState(m, 'bright').state, 'locked');
  assert.equal(nodeState(m, 'tank').state, 'poor');
  m.coins = 100;
  assert.ok(buyNode(m, 'tank'));
  assert.equal(m.coins, 60);
  assert.equal(nodeState(m, 'bright').state, 'poor', 'unlocked, but 70 > 60 coins');
  assert.equal(perks(m).maxOil, 120);
  assert.equal(nodeState(m, 'tempered').state, 'locked', 'needs Sharper pick II');
  m.tree.sharp = 2;
  assert.notEqual(nodeState(m, 'tempered').state, 'locked');
  m.tree.tank = 4;
  assert.equal(nodeState(m, 'tank').state, 'max');
  assert.ok(!buyNode(m, 'tank'));
  m.tree.stack = 1; m.tree.slots = 1;
  const w = createRun(m, 1);
  assert.equal(w.pack.max, 6);
  assert.equal(w.perks.stack, 8);
});

test('save mid-run and load: same mine, same pack, same coins', () => {
  const m = createMeta(); m.coins = 55; m.tree.slots = 1;
  const w = createRun(m, 77);
  w.tiles[idx(10, 30)] = T.AIR;
  w.pack.slots = [{ ore: 'coal', n: 1 }];
  place(w, 10, 30);
  const json = JSON.parse(JSON.stringify(serialize(m, w)));
  const back = deserialize(json);
  assert.equal(back.meta.coins, 55);
  assert.deepEqual(back.run.tiles, w.tiles);
  assert.deepEqual(back.run.pack.slots, w.pack.slots);
  assert.equal(back.run.pack.max, 6);
  assert.equal(back.run.player.y, 30);
  assert.equal(deserialize({ v: 1 }), null, 'old ladder saves are not loaded');
  // between runs: no run in the save
  w.done = { kind: 'home' };
  assert.equal(serialize(m, w).run, null);
});

test('a real dive from the surface: dig down to 15 m, then reel home', () => {
  const w = fresh(2024);
  for (let i = 0; i < 400 && w.player.y < GROUND + 14; i++) run(w, 'down', 0.1);
  assert.ok(w.player.y >= GROUND + 14, `got to y=${w.player.y}`);
  assert.ok(w.player.oil < w.player.maxOil);
  const got = packCount(w.pack.slots);
  assert.ok(reelUp(w));
  run(w, null, 10);
  assert.equal(w.done && w.done.kind, 'home');
  assert.equal(w.done.count, got);
});

test('the mine is enclosed: edges are bedrock everywhere below ground', () => {
  const w = fresh(9);
  for (let y = GROUND; y < GROUND + 120; y++) {
    assert.equal(tileAt(w, 0, y), T.EDGE);
    assert.equal(tileAt(w, W - 1, y), T.EDGE);
  }
});
