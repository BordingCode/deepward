// Headless tests for the Deepward simulation. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { T, W, GROUND, SHAFT_X, OIL_DRAIN } from '../js/data.js';
import {
  createWorld, step, tileAt, hasLadder, idx, serialize, deserialize, wake, sellAll,
  buyUpgrade, packCount, supported,
} from '../js/world.js';

const DT = 1 / 60;
function run(w, dir, secs) {
  const evs = [];
  for (let i = 0; i < Math.round(secs / DT); i++) { step(w, DT, dir); evs.push(...w.events); w.events.length = 0; }
  return evs;
}
// carve a test room: solid stone everywhere around (x0..x1, y0..y1) set to given tile
function fill(w, x0, y0, x1, y1, t) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) w.tiles[idx(x, y)] = t;
}
function place(w, x, y) { const p = w.player; p.x = p.rx = x; p.y = p.ry = y; p.state = 'idle'; }

test('same seed makes the same mine', () => {
  const a = createWorld(42), b = createWorld(42), c = createWorld(43);
  assert.deepEqual(a.tiles, b.tiles);
  assert.notDeepEqual(a.tiles, c.tiles);
});

test('starts on the surface, standing on grass, with the shaft ladders in place', () => {
  const w = createWorld(1);
  const p = w.player;
  assert.equal(p.y, GROUND - 1);
  assert.ok(supported(w, p.x, p.y));
  for (let y = GROUND; y < GROUND + 4; y++) assert.ok(hasLadder(w, SHAFT_X, y));
  run(w, null, 1);
  assert.equal(w.player.y, GROUND - 1, 'does not fall');
});

test('digging sideways removes the tile, then walking moves in', () => {
  const w = createWorld(5);
  fill(w, 5, 40, 10, 44, T.STONE);
  fill(w, 6, 42, 6, 42, T.AIR);
  w.tiles[idx(7, 42)] = T.DIRT;
  place(w, 6, 42);
  run(w, 'right', 0.3);
  assert.equal(tileAt(w, 7, 42), T.AIR, 'dirt dug');
  run(w, 'right', 0.3);
  assert.equal(w.player.x, 7, 'walked in');
});

test('letting go stops a dig half-way', () => {
  const w = createWorld(5);
  fill(w, 5, 40, 10, 44, T.STONE);
  fill(w, 6, 42, 6, 42, T.AIR);
  place(w, 6, 42);
  run(w, 'right', 0.2);
  run(w, null, 1);
  assert.equal(tileAt(w, 7, 42), T.STONE);
});

test('ore goes into the pack; a full pack crumbles the ore', () => {
  const w = createWorld(5);
  w.pack.max = 1;
  fill(w, 2, 40, 20, 44, T.STONE);
  fill(w, 3, 42, 3, 42, T.AIR);
  fill(w, 4, 42, 10, 42, T.COAL);
  w.tiles[idx(10, 42)] = T.COPPER;
  place(w, 3, 42);
  const evs = run(w, 'right', 8);
  assert.equal(w.pack.slots.length, 1);
  assert.deepEqual(w.pack.slots[0], { ore: 'coal', n: 5 });
  assert.ok(evs.some((e) => e.type === 'pack_full'));
});

test('climbing up places ladders, one per tile, and runs out', () => {
  const w = createWorld(5);
  fill(w, 2, 30, 20, 50, T.STONE);
  fill(w, 5, 35, 5, 45, T.AIR);
  place(w, 5, 45);
  w.ladders = 3;
  const evs = run(w, 'up', 3);
  assert.equal(w.ladders, 0);
  assert.equal(w.player.y, 42, 'climbed 3 tiles');
  assert.ok(evs.some((e) => e.type === 'no_ladder'));
  assert.equal(w.player.state, 'idle', 'stands on top of the ladder');
});

test('a long fall hurts, a short one does not, and a ladder catches you', () => {
  const w = createWorld(5);
  fill(w, 2, 20, 20, 60, T.STONE);
  fill(w, 5, 30, 5, 39, T.AIR); // shaft 10 tall, floor at 40
  place(w, 5, 30);
  let evs = run(w, null, 2);
  const land = evs.find((e) => e.type === 'land');
  assert.equal(land.dist, 9);
  assert.equal(w.player.hearts, 1, '9 tiles = 2 hearts');

  const w2 = createWorld(5);
  fill(w2, 2, 20, 20, 60, T.STONE);
  fill(w2, 5, 30, 5, 32, T.AIR);
  place(w2, 5, 30);
  run(w2, null, 2);
  assert.equal(w2.player.hearts, 3, '2-tile drop is free');

  const w3 = createWorld(5);
  fill(w3, 2, 20, 20, 60, T.STONE);
  fill(w3, 5, 30, 5, 39, T.AIR);
  w3.flags[idx(5, 36)] = 1;
  place(w3, 5, 30);
  evs = run(w3, null, 2);
  assert.equal(w3.player.y, 35, 'caught on top of the ladder');
  assert.equal(w3.player.hearts, 3);
});

test('oil burns underground, refills on the surface', () => {
  const w = createWorld(5);
  fill(w, 2, 20, 20, 60, T.STONE);
  fill(w, 5, 40, 5, 40, T.AIR);
  place(w, 5, 40);
  run(w, null, 30);
  assert.ok(Math.abs(w.player.oil - (100 - 30 * OIL_DRAIN)) < 0.5);
  place(w, SHAFT_X - 2, GROUND - 1);
  run(w, null, 2);
  assert.equal(w.player.oil, w.player.maxOil);
});

test('running out of oil: faint, the pack drops where you fell, and you get ONE chance', () => {
  const w = createWorld(5);
  fill(w, 2, 20, 20, 60, T.STONE);
  fill(w, 5, 40, 6, 40, T.AIR);
  place(w, 5, 40);
  w.pack.slots = [{ ore: 'iron', n: 4 }];
  w.player.oil = 1;
  let evs = run(w, null, 3);
  const f = evs.find((e) => e.type === 'faint');
  assert.equal(f.reason, 'oil');
  assert.equal(f.dropped, 4);
  assert.deepEqual(w.lost, { x: 5, y: 40, slots: [{ ore: 'iron', n: 4 }] });
  assert.equal(w.pack.slots.length, 0);

  // wake up, go back, step on the spot: recovered
  wake(w);
  assert.equal(w.player.y, GROUND - 1);
  place(w, 6, 40);
  evs = run(w, 'left', 0.5);
  assert.ok(evs.some((e) => e.type === 'pack_recovered'));
  assert.equal(w.lost, null);
  assert.equal(packCount(w.pack.slots), 4);
});

test('fainting again before reaching the dropped pack loses it for good', () => {
  const w = createWorld(5);
  fill(w, 2, 20, 20, 60, T.STONE);
  fill(w, 5, 40, 5, 40, T.AIR);
  w.lost = { x: 9, y: 50, slots: [{ ore: 'gold', n: 3 }] };
  w.pack.slots = [{ ore: 'coal', n: 2 }];
  place(w, 5, 40);
  w.player.oil = 0.1;
  const evs = run(w, null, 1);
  const f = evs.find((e) => e.type === 'faint');
  assert.equal(f.oldLost.count, 3);
  assert.deepEqual(w.lost, { x: 5, y: 40, slots: [{ ore: 'coal', n: 2 }] }, 'only the new pack is waiting');
  assert.equal(w.stats.packsLost, 1);
});

test('selling and upgrades', () => {
  const w = createWorld(5);
  w.pack.slots = [{ ore: 'copper', n: 5 }, { ore: 'gold', n: 1 }];
  assert.equal(sellAll(w), 70);
  assert.equal(w.coins, 70);
  assert.ok(buyUpgrade(w, 'pack'));
  assert.equal(w.pack.max, 7);
  assert.ok(buyUpgrade(w, 'tank'));
  assert.equal(w.player.maxOil, 140);
  assert.ok(!buyUpgrade(w, 'pack'), 'too poor');
});

test('save and load keep the mine as you left it', () => {
  const w = createWorld(77);
  w.tiles[idx(10, 30)] = T.AIR;
  w.flags[idx(10, 30)] = 1;
  w.coins = 55; w.upgrades.pack = 1; w.lost = { x: 3, y: 33, slots: [{ ore: 'coal', n: 1 }] };
  const json = JSON.parse(JSON.stringify(serialize(w)));
  const w2 = deserialize(json);
  assert.deepEqual(w2.tiles, w.tiles);
  assert.deepEqual(w2.flags, w.flags);
  assert.equal(w2.coins, 55);
  assert.equal(w2.pack.max, 7);
  assert.deepEqual(w2.lost, w.lost);
  assert.equal(deserialize({ v: 999 }), null);
});

test('a real dive from the surface: down the shaft and dig to 15 m', () => {
  const w = createWorld(2024);
  place(w, SHAFT_X, GROUND - 1);
  for (let i = 0; i < 400 && w.player.y < GROUND + 14; i++) {
    run(w, 'down', 0.1);
  }
  assert.ok(w.player.y >= GROUND + 14, `got to y=${w.player.y}`);
  assert.ok(w.player.underground);
  assert.ok(w.player.oil < 100);
});

test('the mine is enclosed: edges are bedrock everywhere below ground', () => {
  const w = createWorld(9);
  for (let y = GROUND; y < GROUND + 120; y++) {
    assert.equal(tileAt(w, 0, y), T.EDGE);
    assert.equal(tileAt(w, W - 1, y), T.EDGE);
  }
});
