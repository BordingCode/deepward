// Headless tests for the Deepward simulation. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { T, W, GROUND, SHAFT_X, OIL_DRAIN, DEEP_DEPTH, REEL_BASE, CREAK_TIME } from '../js/data.js';
import {
  createMeta, createRun, step, tileAt, idx, serialize, deserialize, ropePath,
  buyNode, nodeState, perks, packCount, supported,
} from '../js/world.js';

const DT = 1 / 60;
function run(w, dir, secs, reel = false) {
  const evs = [];
  for (let i = 0; i < Math.round(secs / DT); i++) { step(w, DT, dir, reel); evs.push(...w.events); w.events.length = 0; }
  return evs;
}
const reelFor = (w, secs) => run(w, null, secs, true);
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

test('open caves: you fall, and 3+ m hurts', () => {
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
  const evs = reelFor(w, 12);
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
  let evs = reelFor(w, 25);
  assert.ok(evs.some((e) => e.type === 'home'), 'exactly the marker is enough');

  const w2 = fresh();
  tunnel(w2, 10, GROUND + 30);
  place(w2, 10, GROUND + 30);
  w2.pack.slots = [{ ore: 'gold', n: 2 }];
  run(w2, null, 0.3);
  w2.player.oil = 3;
  evs = reelFor(w2, 25);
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
  m.tree.stack = 1; m.tree.slots = 1; m.tree.helmet = 1;
  const w = createRun(m, 1);
  assert.equal(w.pack.max, 6);
  assert.equal(w.perks.stack, 8);
  assert.equal(w.perks.helmet, 1);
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
  assert.equal(deserialize({ v: 2 }), null, 'old saves are not loaded');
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
  reelFor(w, 12);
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

// ---------------- v4: gravity, tunnel-rope, oil pockets ----------------

// a stone room with a horizontal tunnel at row y from x0..x1
function room(w, y, x0, x1) {
  fill(w, 1, GROUND, W - 2, GROUND + 60, T.STONE);
  fill(w, x0, y, x1, y, T.AIR);
}

test('no wall-clinging: dig the floor out and you drop', () => {
  const w = fresh();
  room(w, GROUND + 20, 5, 9);
  fill(w, 7, GROUND + 21, 7, GROUND + 23, T.AIR); // a pit
  place(w, 7, GROUND + 20);
  assert.ok(!supported(w, 7, GROUND + 20));
  run(w, null, 1);
  assert.equal(w.player.y, GROUND + 23);
});

test('loose rock creaks for a second, then falls', () => {
  const w = fresh();
  room(w, GROUND + 20, 5, 9);
  w.tiles[idx(8, GROUND + 19)] = T.GRAVEL;   // gravel in the ceiling...
  w.tiles[idx(8, GROUND + 20)] = T.DIRT;     // ...resting on a dirt block in the tunnel
  place(w, 7, GROUND + 20);
  let evs = run(w, 'right', 0.5);             // dig the dirt out from under it
  assert.equal(tileAt(w, 8, GROUND + 20), T.AIR);
  assert.ok(evs.some((e) => e.type === 'creak'), 'warning first');
  assert.equal(tileAt(w, 8, GROUND + 19), T.GRAVEL, 'still up there during the creak');
  evs = run(w, null, CREAK_TIME * 0.6);
  assert.equal(tileAt(w, 8, GROUND + 19), T.GRAVEL);
  evs = run(w, null, 1.2);
  assert.ok(evs.some((e) => e.type === 'rock_land'));
  assert.equal(tileAt(w, 8, GROUND + 19), T.AIR);
  assert.equal(tileAt(w, 8, GROUND + 20), T.GRAVEL, 'it fell into the gap');
  assert.equal(w.player.hearts, 3, 'standing beside it is safe');
});

test('standing under falling rock hurts; a helmet softens it', () => {
  for (const [helmet, expect] of [[0, 2], [1, 3]]) {
    const m = createMeta(); m.tree.helmet = helmet;
    const w = createRun(m, 5);
    room(w, GROUND + 20, 5, 9);
    w.tiles[idx(7, GROUND + 19)] = T.BOULDER;
    w.tiles[idx(7, GROUND + 18)] = T.STONE;
    place(w, 7, GROUND + 20);
    w.checks.push([idx(7, GROUND + 19), false]); // as if its support just vanished
    const evs = run(w, null, 2);
    assert.ok(evs.some((e) => e.type === 'rock_hit'));
    assert.equal(w.player.hearts, expect);
  }
});

test('stacked loose rock comes down together', () => {
  const w = fresh();
  room(w, GROUND + 20, 5, 9);
  fill(w, 8, GROUND + 15, 8, GROUND + 19, T.GRAVEL);
  w.tiles[idx(8, GROUND + 20)] = T.DIRT;
  place(w, 7, GROUND + 20);
  run(w, 'right', 0.5);
  run(w, null, 3);
  // 5 gravel fell 1 tile: the column is shifted down by one and the top is open
  assert.equal(tileAt(w, 8, GROUND + 15), T.AIR);
  for (let y = GROUND + 16; y <= GROUND + 20; y++) assert.equal(tileAt(w, 8, y), T.GRAVEL);
});

test('step up a 1-tile ledge, but not a 2-tile wall', () => {
  const w = fresh();
  room(w, GROUND + 20, 5, 9);
  fill(w, 5, GROUND + 19, 9, GROUND + 19, T.AIR); // 2-high tunnel
  w.tiles[idx(8, GROUND + 20)] = T.STONE;           // a 1-tile step
  place(w, 7, GROUND + 20);
  run(w, 'right', 0.25);
  assert.deepEqual([w.player.x, w.player.y], [8, GROUND + 19], 'hopped onto the step');
  const w2 = fresh();
  room(w2, GROUND + 20, 5, 9);
  place(w2, 7, GROUND + 20);
  const evs = run(w2, 'up', 0.5);
  assert.ok(evs.some((e) => e.type === 'dig_start'), 'up into rock = dig, no climbing');
  assert.equal(w2.player.y, GROUND + 20);
});

test('hold the rope to rise along your tunnel; let go and you hang there', () => {
  const w = fresh();
  tunnel(w, 10, GROUND + 20);
  place(w, 10, GROUND + 20);
  run(w, null, 0.3);
  reelFor(w, 2.5); // 2 tiles/s
  assert.ok(w.player.y <= GROUND + 16 && w.player.y >= GROUND + 14, `y=${w.player.y}`);
  run(w, null, 0.6); // finishes the metre it was on, then stops
  const y = w.player.y;
  run(w, null, 1);
  assert.equal(w.player.y, y, 'hanging, not falling');
  assert.ok(w.player.hang);
  // from the rope you can dig sideways into the wall
  run(w, 'right', 1);
  assert.equal(tileAt(w, 11, y), T.AIR);
  assert.equal(w.player.y, y, 'still hanging after the dig');
});

test('a rockfall can block the rope: the way home costs nothing until you dig it free', () => {
  const w = fresh();
  tunnel(w, 10, GROUND + 20);
  place(w, 10, GROUND + 20);
  run(w, null, 0.3);
  assert.ok(isFinite(w.rope.needed));
  w.tiles[idx(10, GROUND + 12)] = T.GRAVEL; // a plug lands in the shaft
  w.tiles[idx(10, GROUND + 11)] = T.STONE;  // (held up by... nothing: give it a floor)
  w.tiles[idx(10, GROUND + 13)] = T.STONE;
  const evs = run(w, null, 0.4);
  assert.ok(w.rope.blocked);
  assert.ok(evs.some((e) => e.type === 'rope_blocked'));
  reelFor(w, 5);
  assert.equal(w.player.y, GROUND + 14, 'pulled up to the rock face, no further');
  assert.ok(w.player.hang, 'hanging under the plug');
  // dig up through the plug from the rope (the gravel drops on your head!), shimmying up as you go
  for (let i = 0; i < 6 && w.rope.blocked && !w.done; i++) run(w, 'up', 1.5);
  run(w, null, 0.5);
  assert.ok(!w.rope.blocked, 'free again');
});

test('oil pockets and lost lanterns refill the lamp', () => {
  const w = fresh();
  room(w, GROUND + 20, 5, 9);
  w.tiles[idx(9, GROUND + 20)] = T.OIL;
  w.tiles[idx(6, GROUND + 20)] = T.LANTERN;
  place(w, 8, GROUND + 20);
  w.player.oil = 30;
  let evs = run(w, 'right', 1);
  const dug = evs.find((e) => e.type === 'dug' && e.tile === T.OIL);
  assert.ok(dug && dug.oil >= 24);
  const before = w.player.oil;
  evs = run(w, 'left', 0.6);
  assert.ok(evs.some((e) => e.type === 'lantern'));
  assert.ok(w.player.oil > before + 10);
  assert.equal(tileAt(w, 6, GROUND + 20), T.AIR, 'lantern picked up');
});

test('generated mines: loose rock always starts at rest, and there are oil pockets + lanterns', () => {
  for (const seed of [1, 2, 3, 99, 2024]) {
    const w = fresh(seed);
    let oil = 0, lan = 0, loose = 0;
    for (let y = GROUND; y < GROUND + 120; y++) for (let x = 1; x < W - 1; x++) {
      const t = tileAt(w, x, y);
      if (t === T.OIL) oil++;
      if (t === T.LANTERN) lan++;
      if (t === T.GRAVEL || t === T.BOULDER) { loose++; assert.ok(supported(w, x, y), `loose rock floating at ${x},${y}`); }
    }
    assert.ok(oil >= 15, `oil ${oil}`); assert.ok(lan >= 4, `lanterns ${lan}`); assert.ok(loose > 40, `loose ${loose}`);
    const evs = run(w, null, 2);
    assert.ok(!evs.some((e) => e.type === 'creak'), 'nothing creaks before you touch it');
  }
});
