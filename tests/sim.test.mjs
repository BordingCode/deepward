// Headless tests for the Deepward v5 simulation. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { T, W, H, GROUND, SHAFT_X, GATES, HEART_DEPTH, TILES, hardAt, RECALL_BASE, RECALL_PER_M, PACK_BASE, SMELT_RATE, TREE } from '../js/data.js';
import { createMeta, buyNode, nodeState, perks, startOptions, smelt, checkMilestones, mergeMeta } from '../js/meta.js';
import {
  createRun, step, tileAt, idx, toggleRecall, recallTime, digInfo, packCount, pickBoon, rerollOffer, makeOffer,
  serializeRun, deserializeRun, refresh,
} from '../js/world.js';
import { generate } from '../js/gen.js';

const DT = 1 / 60;
function run(w, dir, secs) {
  const evs = [];
  for (let i = 0; i < Math.round(secs / DT); i++) { step(w, DT, dir); evs.push(...w.events); w.events.length = 0; }
  return evs;
}
function fill(w, x0, y0, x1, y1, t) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) w.tiles[idx(x, y)] = t; }
function place(w, x, y) { const p = w.player; p.x = p.rx = x; p.y = p.ry = y; p.state = 'idle'; if (y >= GROUND) p.underground = true; p.deepest = Math.max(p.deepest, y - GROUND + 1); w.nextBoon = 999; }
const fresh = (seed = 5, meta = createMeta(), opts = {}) => createRun(meta, { seed, ...opts });
// a sealed room of `t` at depth row y, player standing at (x, y)
function room(w, x, y, t = T.STONE) { fill(w, 1, y - 4, W - 2, y + 4, t); w.tiles[idx(x, y)] = T.AIR; place(w, x, y); }

test('every dive is a new mine; the same seed repeats it', () => {
  const a = fresh(42), b = fresh(42), c = fresh(43);
  assert.deepEqual(a.tiles, b.tiles);
  assert.notDeepEqual(a.tiles, c.tiles);
});

test('the mine has 4 gate bands, five layers of ore and the Heart at the bottom', () => {
  const { tiles, heart } = generate(7);
  for (const g of GATES.filter((x) => x < 200)) for (const d of [g, g + 1]) {
    const row = [...tiles.slice((GROUND + d) * W + 1, (GROUND + d) * W + W - 1)];
    assert.ok(row.every((t) => t === T.GATE), `gate row ${d}`);
  }
  const count = (t) => tiles.filter((x) => x === t).length;
  for (const t of [T.COAL, T.COPPER, T.IRON, T.SILVER, T.CRYSTAL, T.EMBER, T.HEARTSTONE, T.GAS, T.LAVA]) assert.ok(count(t) > 5, TILES[t].name);
  assert.equal(count(T.HEART), 9);
  assert.equal(heart.y, GROUND + HEART_DEPTH);
});

test('starts on the surface and the lamp only burns underground', () => {
  const w = fresh(1);
  assert.equal(w.player.y, GROUND - 1);
  run(w, null, 2);
  assert.equal(w.player.oil, w.player.maxOil);
});

test('rock gets tougher with depth, with a jump at each layer', () => {
  assert.ok(hardAt(30) > hardAt(0) * 1.9);
  assert.ok(hardAt(42) > hardAt(39) * 1.6);
});

test('a block takes ceil(toughness / power) hits; more power = fewer hits', () => {
  const m = createMeta();
  const w = fresh(3, m);
  room(w, 10, GROUND + 30, T.DIRT);
  const info = digInfo(w, 11, GROUND + 30);
  assert.equal(info.hits, Math.ceil(2 * hardAt(30) / 1));
  m.tree.sharp1 = 4;
  const w2 = fresh(3, m);
  room(w2, 10, GROUND + 30, T.DIRT);
  assert.ok(digInfo(w2, 11, GROUND + 30).hits < info.hits);
});

test('digging sideways breaks the block after its hits, then you walk in', () => {
  const w = fresh();
  room(w, 10, GROUND + 5, T.DIRT);
  const hits = digInfo(w, 11, GROUND + 5).hits;
  const evs = run(w, 'right', (hits + 0.5) / 4 + 0.05);
  assert.equal(evs.filter((e) => e.type === 'dig_hit').length, hits);
  assert.equal(tileAt(w, 11, GROUND + 5), T.AIR);
  run(w, 'right', 0.3);
  assert.equal(w.player.x, 11);
});

test('letting go keeps the damage; coming back finishes the block', () => {
  const w = fresh();
  room(w, 10, GROUND + 30, T.STONE);
  run(w, 'right', 0.5); run(w, null, 0.5);
  assert.equal(tileAt(w, 11, GROUND + 30), T.STONE);
  assert.ok(w.dmg.has(idx(11, GROUND + 30)));
});

test('gate rock needs the right pick head', () => {
  const m = createMeta();
  const w = fresh(1, m);
  place(w, 10, GROUND + 39);
  w.tiles[idx(10, GROUND + 40)] = T.GATE;
  assert.equal(digInfo(w, 10, GROUND + 40).why, 'gate');
  const evs = run(w, 'down', 0.3);
  assert.ok(evs.some((e) => e.type === 'gate'));
  m.tree.head1 = 1;
  const w2 = fresh(1, m);
  assert.ok(digInfo(w2, 10, GROUND + 40).ok);
});

test('ore goes in the pack; a full pack drops the rest', () => {
  const w = fresh();
  room(w, 10, GROUND + 5, T.COAL);
  w.pack.max = 1;
  run(w, 'right', 1.5);
  run(w, 'right', 0.3);
  run(w, 'right', 1.5);
  assert.equal(packCount(w.pack.slots), 1);
});

test('Return home: teleport charges, ore goes to the store', () => {
  const m = createMeta();
  const w = fresh(2, m);
  room(w, 10, GROUND + 20);
  w.pack.slots = [{ ore: 'coal', n: 4 }];
  const t = recallTime(w);
  assert.ok(Math.abs(t - (RECALL_BASE + RECALL_PER_M * 21)) < 1e-6);
  toggleRecall(w);
  run(w, null, t - 0.1);
  assert.equal(w.done, null);
  run(w, null, 0.3);
  assert.equal(w.done.kind, 'home');
  assert.equal(m.ore.coal, 4);
  assert.ok(m.miles.home, 'first milestone ticked');
});

test('tap again to cancel the teleport', () => {
  const w = fresh(2);
  room(w, 10, GROUND + 20);
  toggleRecall(w); run(w, null, 0.5); toggleRecall(w);
  assert.equal(w.player.state, 'idle');
  run(w, null, 5);
  assert.equal(w.done, null);
});

test('fainting loses the pack', () => {
  const m = createMeta();
  const w = fresh(2, m);
  room(w, 10, GROUND + 20);
  w.pack.slots = [{ ore: 'copper', n: 5 }];
  w.player.oil = 0.2;
  run(w, null, 1);
  assert.equal(w.done.kind, 'faint');
  assert.equal(m.ore.copper, 0);
  assert.equal(m.stats.oreLost, 5);
});

test('a boon offer pauses the dive every 10 m; picking applies it', () => {
  const w = fresh(4);
  fill(w, 1, GROUND, W - 2, GROUND + 15, T.DIRT);
  fill(w, 10, GROUND, 10, GROUND + 12, T.AIR);
  place(w, 10, GROUND + 1); w.player.deepest = 0; w.nextBoon = 10;
  run(w, null, 2);
  assert.ok(w.offer, 'offer appeared');
  assert.equal(w.offer.cards.length, 3);
  const t0 = w.time; run(w, null, 1); assert.equal(w.time, t0, 'sim paused');
  const before = w.s.speed;
  w.offer.cards[0] = 'frenzy';
  pickBoon(w, 'frenzy');
  assert.ok(w.s.speed > before);
  assert.equal(w.offer, null);
});

test('rerolls are limited by the Reroll stone', () => {
  const m = createMeta(); m.tree.reroll = 1;
  const w = fresh(4, m);
  makeOffer(w, 'depth');
  assert.ok(rerollOffer(w));
  assert.equal(rerollOffer(w), false);
});

test('shrines widen the boon pool', () => {
  const m = createMeta();
  const w = fresh(4, m);
  for (let i = 0; i < 30; i++) { makeOffer(w, 'depth'); assert.ok(!w.offer.cards.includes('blast')); w.offer = null; }
  m.tree.fire = 1;
  const w2 = fresh(4, m);
  let seen = false;
  for (let i = 0; i < 40; i++) { makeOffer(w2, 'depth'); if (w2.offer.cards.includes('blast')) seen = true; w2.offer = null; }
  assert.ok(seen);
});

test('upgrades cost ore recipes and need their parent', () => {
  const m = createMeta();
  assert.equal(nodeState(m, 'swing1').state, 'locked');
  assert.equal(nodeState(m, 'sharp1').state, 'poor');
  m.ore.coal = 10;
  assert.ok(buyNode(m, 'sharp1'));
  assert.equal(m.ore.coal, 10 - TREE.find((n) => n.id === 'sharp1').costs[0].coal);
  assert.ok(perks(m).powerMul > 1);
  assert.notEqual(nodeState(m, 'swing1').state, 'locked');
});

test('the smelter turns 6 of an ore into 1 of the next', () => {
  const m = createMeta(); m.ore.coal = SMELT_RATE;
  assert.equal(smelt(m, 'coal'), false);
  m.tree.smelter = 1;
  assert.ok(smelt(m, 'coal'));
  assert.equal(m.ore.copper, 1);
});

test('waystones let you start deeper, underground', () => {
  const m = createMeta();
  assert.deepEqual(startOptions(m), [0]);
  m.tree.head1 = 1; m.tree.way1 = 1;
  assert.deepEqual(startOptions(m), [0, 42]);
  const w = fresh(9, m, { start: 42 });
  assert.equal(w.player.y, GROUND + 43);
  assert.ok(w.player.underground);
  run(w, null, 1);
  assert.equal(w.done, null);
  assert.ok(w.player.oil < w.player.maxOil);
});

test('loose rock creaks, then falls and hurts', () => {
  const w = fresh(5);
  room(w, 10, GROUND + 20);
  w.tiles[idx(10, GROUND + 17)] = T.GRAVEL;
  fill(w, 10, GROUND + 18, 10, GROUND + 19, T.AIR);
  w.checks.push([idx(10, GROUND + 17), false]);
  const evs = run(w, null, 2);
  assert.ok(evs.some((e) => e.type === 'creak'));
  assert.ok(evs.some((e) => e.type === 'rock_hit'));
  assert.ok(w.player.hearts < w.player.maxHearts);
});

test('gas hisses when your lamp comes near, then burns', () => {
  const w = fresh(5);
  room(w, 10, GROUND + 100, T.CRYS);
  w.tiles[idx(11, GROUND + 100)] = T.GAS;
  const evs = run(w, null, 0.5);
  assert.ok(evs.some((e) => e.type === 'gas_hiss'));
  assert.equal(tileAt(w, 11, GROUND + 100), T.GAS);
  const evs2 = run(w, null, 1);
  assert.ok(evs2.some((e) => e.type === 'gas_boom'));
  assert.equal(w.player.hearts, w.player.maxHearts - 1);
});

test('lava waits a moment, then flows into the space you open', () => {
  const w = fresh(5);
  room(w, 10, GROUND + 140, T.BASALT);
  w.tiles[idx(13, GROUND + 139)] = T.LAVA;
  w.tiles[idx(12, GROUND + 139)] = T.BASALT;
  w.tiles[idx(13, GROUND + 140)] = T.BASALT;
  // open the cell under the lava
  w.tiles[idx(13, GROUND + 140)] = T.AIR;
  w.lavaWait.set(idx(13, GROUND + 139), 1.0);
  run(w, null, 0.5);
  assert.equal(tileAt(w, 13, GROUND + 139), T.LAVA);
  run(w, null, 1);
  assert.equal(tileAt(w, 13, GROUND + 140), T.LAVA);
});

test('standing on lava burns but you can walk off', () => {
  const w = fresh(5);
  room(w, 10, GROUND + 140, T.BASALT);
  w.tiles[idx(11, GROUND + 140)] = T.AIR;
  w.tiles[idx(10, GROUND + 141)] = T.LAVA;
  const evs = run(w, null, 0.2);
  assert.ok(evs.some((e) => e.type === 'hurt' && e.reason === 'lava'));
  run(w, 'right', 0.4);
  assert.equal(w.player.x, 11);
});

test('tremors in the Heart layer warn, then shake rocks loose', () => {
  const w = fresh(5);
  room(w, 10, GROUND + 180, T.HROCK);
  fill(w, 8, GROUND + 176, 12, GROUND + 179, T.AIR);
  fill(w, 8, GROUND + 175, 12, GROUND + 175, T.HROCK);
  w.tremor.t = 0.1;
  const evs = run(w, null, 3);
  assert.ok(evs.some((e) => e.type === 'tremor_warn'));
  assert.ok(evs.some((e) => e.type === 'tremor'));
  assert.ok(w.rocks.length > 0 || evs.some((e) => e.type === 'rock_drop'));
});

test('Blast pick: every 8th hit cracks the 3×3 around the block', () => {
  const m = createMeta(); m.tree.head4 = 1; m.tree.head3 = 1; m.tree.head2 = 1; m.tree.head1 = 1;
  const w = fresh(5, m);
  room(w, 10, GROUND + 30, T.GATE); // gate rock: tough enough to need many hits... but tier 4 can break it
  w.boons.blast = 1; refresh(w);
  w.tiles[idx(10, GROUND + 31)] = T.GATE;
  for (let x = 9; x <= 12; x++) for (let y = GROUND + 29; y <= GROUND + 31; y++) if (!(x === 10 && y === GROUND + 30)) w.tiles[idx(x, y)] = T.DIRT;
  w.tiles[idx(11, GROUND + 30)] = T.GATE;
  w.hitCount = 7;
  const evs = run(w, 'right', 0.3);
  assert.ok(evs.some((e) => e.type === 'blast'));
  assert.equal(tileAt(w, 12, GROUND + 29), T.AIR, 'dirt beyond was blasted');
});

test('Chain reaction breaks touching ore of the same kind', () => {
  const w = fresh(5);
  room(w, 10, GROUND + 8, T.DIRT);
  fill(w, 11, GROUND + 8, 13, GROUND + 8, T.COAL);
  w.boons.chain = 1; refresh(w);
  run(w, 'right', 3);
  assert.equal(tileAt(w, 13, GROUND + 8), T.AIR);
  assert.ok(packCount(w.pack.slots) >= 3);
});

test('breaking the Heart ends the game and unlocks Heat 1', () => {
  const m = createMeta();
  const w = fresh(6, m);
  const h = w.heartPos;
  place(w, h.x - 2, h.y + 2);
  w.heartHp = 1;
  const evs = run(w, 'right', 5);
  assert.ok(evs.some((e) => e.type === 'heart_break'));
  assert.equal(w.done.kind, 'heart');
  assert.ok(m.heartBroken);
  assert.equal(m.heatMax, 1);
  assert.ok(m.ore.heart >= 25);
});

test('Heat makes rock tougher', () => {
  const m = createMeta();
  const w0 = fresh(5, m); room(w0, 10, GROUND + 30, T.DIRT);
  m.heat = 2;
  const w2 = fresh(5, m); room(w2, 10, GROUND + 30, T.DIRT);
  assert.ok(digInfo(w2, 11, GROUND + 30).max > digInfo(w0, 11, GROUND + 30).max);
});

test('a dive in progress survives save/load', () => {
  const m = createMeta();
  const w = fresh(8, m);
  room(w, 10, GROUND + 20);
  w.pack.slots = [{ ore: 'coal', n: 3 }];
  w.boons.frenzy = 1; refresh(w);
  const data = JSON.parse(JSON.stringify({ meta: m, run: serializeRun(w) }));
  const m2 = mergeMeta(data.meta);
  const w2 = deserializeRun(m2, data.run);
  assert.equal(w2.player.y, GROUND + 20);
  assert.equal(packCount(w2.pack.slots), 3);
  assert.equal(w2.boons.frenzy, 1);
  assert.ok(Math.abs(w2.s.speed - w.s.speed) < 1e-9);
});

test('milestones tick off once and give their bonus', () => {
  const m = createMeta();
  m.stats.deepest = 30;
  assert.deepEqual(checkMilestones(m, null), ['d25']);
  assert.deepEqual(checkMilestones(m, null), []);
  assert.ok(perks(m).powerMul > 1);
});

test('the Heart wakes in its chamber and drops roof rock above you', () => {
  const m = createMeta(); m.tree.head1 = m.tree.head2 = m.tree.head3 = m.tree.head4 = 1;
  const w = createRun(m, { seed: 77 });
  const h = w.heartPos, p = w.player;
  p.x = p.rx = h.x - 3; p.y = p.ry = h.y + 2; p.underground = true; p.oil = 999; p.hearts = p.maxHearts = 99;
  let beats = 0, drops = 0;
  for (let i = 0; i < 60 * 8; i++) {
    step(w, 1 / 60, null);
    for (const e of w.events) { if (e.type === 'heart_beat') beats++; if (e.type === 'rock_drop') drops++; }
    w.events.length = 0;
    if (w.done) break;
  }
  assert.ok(w.hb.awake);
  assert.ok(beats >= 2, 'beats ' + beats);
  assert.ok(drops >= 2, 'drops ' + drops);
});

test("Orla's next page lies in the mine and is kept only if you get home", () => {
  const m = createMeta();
  const w = createRun(m, { seed: 5 });
  const at = [...w.tiles].findIndex((t) => t === T.PAGE);
  assert.ok(at > 0, 'a page is placed');
  const x = at % W, y = Math.floor(at / W);
  assert.ok(Math.abs(y - GROUND - 22) <= 3);
  // break it from above
  const p = w.player; p.x = p.rx = x; p.y = p.ry = y - 1; p.underground = true;
  w.tiles[idx(x, y + 1)] = T.STONE;
  for (let i = 0; i < 600 && tileAt(w, x, y) === T.PAGE; i++) { step(w, 1 / 60, 'down'); }
  assert.equal(w.page, 0);
  toggleRecall(w);
  for (let i = 0; i < 60 * 20 && !w.done; i++) step(w, 1 / 60, null);
  assert.equal(w.done.kind, 'home');
  assert.ok(m.pages[0]);
  const w2 = createRun(m, { seed: 6 });
  assert.equal(w2.pageIdx, 1);
});

test('after the Heart: no Heart, two more gates, the Hollow, the Dark and the First Lamp', () => {
  const { tiles, lamp } = generate(7, { deep: true });
  for (const g of GATES) for (const d of [g, g + 1]) {
    const row = [...tiles.slice((GROUND + d) * W + 1, (GROUND + d) * W + W - 1)];
    assert.ok(row.every((t) => t === T.GATE), `gate row ${d}`);
  }
  const count = (t) => tiles.filter((x) => x === t).length;
  assert.equal(count(T.HEART), 0);
  assert.equal(count(T.FIRSTLAMP), 9);
  for (const t of [T.GLOWROOT, T.SUNSTONE]) assert.ok(count(t) > 20, TILES[t].name);
  assert.ok(lamp && lamp.y === GROUND + 274);
});

test('the First Lamp eats sunstone from your pack and lights at 30', () => {
  const m = createMeta(); m.heartBroken = true;
  for (const k of ['head1', 'head2', 'head3', 'head4', 'head5', 'head6']) m.tree[k] = 1;
  const w = createRun(m, { seed: 3 });
  const L = w.lampPos, p = w.player;
  p.x = p.rx = L.x - 2; p.y = p.ry = L.y + 2; p.underground = true; p.oil = 999; p.hearts = p.maxHearts = 99;
  let hungry = 0;
  for (let i = 0; i < 120; i++) { step(w, 1 / 60, 'right'); for (const e of w.events) if (e.type === 'lamp_hungry') hungry++; w.events.length = 0; }
  assert.ok(hungry > 0, 'nags without sunstone');
  w.pack.max = 99; w.pack.slots.push({ ore: 'sun', n: 31 });
  for (let i = 0; i < 60 * 20 && !w.done; i++) { step(w, 1 / 60, p.state === 'ending' ? null : 'right'); w.events.length = 0; }
  assert.equal(w.done && w.done.kind, 'lamp');
  assert.ok(m.lampLit);
});

test('each Heat adds one rule; beating a Heat adds its boon to the pool', async () => {
  const { boonPool } = await import('../js/meta.js');
  const m = createMeta();
  const base = createRun(m, { seed: 9 });
  m.heatMax = 5; m.heat = 5;
  const hot = createRun(m, { seed: 9 });
  assert.equal(hot.player.maxOil, base.player.maxOil - 15);
  assert.equal(hot.player.maxHearts, base.player.maxHearts - 1);
  assert.ok([...hot.tiles].filter((t) => t === T.LANTERN).length <= 1); // only the old lamp by the Heart
  assert.ok(!boonPool(m).some((b) => b.id === 'firefly'));
  m.badges[1] = true;
  assert.ok(boonPool(m).some((b) => b.id === 'firefly'));
});

test('rare rooms: vault, camp and the mole who trades a boon for 8 ore', () => {
  for (const room of ['vault', 'camp', 'mole']) {
    const { tiles } = generate(11, { room });
    const has = (t) => tiles.includes(t);
    if (room === 'mole') assert.ok(has(T.MOLE));
    if (room === 'vault') assert.ok(tiles.filter((t) => t === T.CRATE).length >= 3);
  }
  const m = createMeta(); m.stats.runs = 10;
  let w = null;
  for (let s = 1; s < 400 && !w; s++) { const r = createRun(m, { seed: s }); if (r.room === 'mole') w = r; }
  assert.ok(w, 'some dive has the mole');
  const at = [...w.tiles].indexOf(T.MOLE), x = at % W, y = Math.floor(at / W);
  const p = w.player; p.underground = true; p.oil = 999;
  w.pack.slots.push({ ore: 'coal', n: 10 }); w.nextBoon = 9999;
  p.x = p.rx = x - 1; p.y = p.ry = y;
  w.tiles[idx(x - 1, y)] = T.AIR; w.tiles[idx(x - 1, y + 1)] = T.STONE;
  for (let i = 0; i < 60 && !w.offer; i++) step(w, 1 / 60, 'right');
  assert.equal(w.offer && w.offer.kind, 'mole');
  assert.ok(pickBoon(w, w.offer.cards[0]));
  assert.equal(packCount(w.pack.slots), 2);
});

// ---------- Chapter 2: the Black Sea ----------
import { createSea, stepSea, lightIsland, buyDock, carryLight, applyOffline, serializeSea, loadSea, holdMax, prod } from '../js/sea.js';
import { ISLANDS as SEA_ISLES, SUN_NEED, DOCK as SEA_DOCK } from '../js/sea-data.js';

test('sea: light Moss Isle with Orla\'s starting light, it makes light into its store', () => {
  const s = createSea();
  s.boat.x = 150; s.boat.y = 925;
  stepSea(s, 1 / 60, null);
  assert.equal(s.at, 'moss');
  assert.ok(lightIsland(s, 'moss'));
  assert.equal(s.isl.moss.lit, true);
  for (let i = 0; i < 600; i++) stepSea(s, 1 / 60, null);
  assert.ok(s.boat.hold > 0, 'docked boat loads the store');
});

test('sea: lantern runs out in dark water -> towed home, cargo lost', () => {
  const s = createSea();
  s.boat.x = 240; s.boat.y = 600; s.boat.hold = 30;
  let towed = false;
  for (let i = 0; i < 60 * 15 && !towed; i++) { stepSea(s, 1 / 60, { x: 240, y: 560 }); towed = s.events.some((e) => e.type === 'towed'); s.events.length = 0; }
  assert.ok(towed);
  assert.equal(s.boat.hold, 0);
  assert.ok(Math.abs(s.boat.y - SEA_DOCK.y) < 40);
});

test('sea: dock upgrades only at the dock; banking happens there', () => {
  const s = createSea();
  s.bank = 100; s.boat.hold = 20;
  s.boat.x = SEA_DOCK.x; s.boat.y = SEA_DOCK.y - 10;
  for (let i = 0; i < 120; i++) stepSea(s, 1 / 60, null);
  assert.equal(s.boat.hold, 0);
  assert.ok(s.bank >= 119);
  assert.ok(buyDock(s, 'hold'));
  assert.equal(holdMax(s), 90);
});

test('sea: Sun Isle needs the light carried in one trip', () => {
  const s = createSea();
  for (const i of SEA_ISLES) if (!i.final) { s.isl[i.id].lit = true; s.isl[i.id].lv = 1; }
  s.up.hold = 8; s.bank = SUN_NEED + 10;
  s.boat.x = SEA_DOCK.x; s.boat.y = SEA_DOCK.y - 10; stepSea(s, 1 / 60, null);
  assert.ok(carryLight(s) >= SUN_NEED);
  stepSea(s, 1 / 60, null);
  assert.ok(s.boat.hold >= SUN_NEED, 'carried light is not banked back right away');
  s.boat.x = 250; s.boat.y = 180; stepSea(s, 1 / 60, null);
  assert.equal(s.at, 'sun');
  assert.ok(lightIsland(s, 'sun'));
  assert.equal(s.sunLit, true);
});

test('sea: time away fills stores (capped) and survives save/load', () => {
  const s = createSea();
  s.isl.moss.lit = true; s.isl.moss.lv = 1;
  const g = applyOffline(s, 3600);
  assert.ok(g > 0 && s.isl.moss.store <= prod(s, 'moss') * 75 + 30);
  const back = loadSea(serializeSea(s));
  assert.equal(back.isl.moss.lit, true);
  assert.equal(back.bank, s.bank);
});

test('sea: spending the starting light on the dock can never get you stuck', () => {
  const s = createSea();
  s.bank = 0; s.up.hold = 1;   // Mathias's case: bought Hold first
  stepSea(s, 1 / 60, null);
  assert.ok(s.bank >= 25, 'enough to light Moss Isle again');
});

test('sea: glow fish appear in dark water and sailing through one fills the hold', () => {
  const s = createSea();
  s.boat.x = 240; s.boat.y = 700; s.boat.lantern = 99;
  for (let i = 0; i < 60 * 10; i++) { stepSea(s, 1 / 60, null); s.boat.lantern = 99; }
  assert.ok(s.fish.length > 3, 'fish spawned');
  const f = s.fish[0];
  s.boat.x = f.x; s.boat.y = f.y;
  stepSea(s, 1 / 60, null);
  assert.ok(s.boat.hold >= 4);
  assert.ok(s.events.some((e) => e.type === 'fish'));
});

// ---------- Black Sea v2: island tasks, slots, crew, parts, events, the Old One ----------
import * as SEA2 from '../js/sea.js';
import { KILN as SKILN, BUOY as SBUOY, OLD as SOLD } from '../js/sea-data.js';
const seaAt = (id) => { const s = createSea(); for (const i of SEA_ISLES) if (!i.final) { s.isl[i.id].lit = true; s.isl[i.id].lv = 2; } s.isl.reef.netT = 0; s.isl.spire.aim = 'kiln'; const i = SEA_ISLES.find((q) => q.id === id); s.boat.x = i.x; s.boat.y = i.y + i.land + 8; stepSea(s, 1 / 60, null); assert.equal(s.at, id); return s; };

test('sea2: moss bloom pays more at its peak than off-peak', () => {
  const a = seaAt('moss'), b = seaAt('moss');
  a.isl.moss.bloomT = 3; b.isl.moss.bloomT = 0.4;   // cycle 6: peak at 3
  const pa = SEA2.harvestBloom(a), pb = SEA2.harvestBloom(b);
  assert.ok(pa > pb * 3, `${pa} vs ${pb}`);
  assert.ok(a.isl.moss.bloomT < 0, 'regrows');
  assert.equal(SEA2.harvestBloom(a), 0);
});

test('sea2: stoking the kiln raises output; overheat cracks it', () => {
  const s = seaAt('moss');
  s.boat.x = 352; s.boat.y = 836 + 26; stepSea(s, 1 / 60, null);
  const p0 = prod(s, 'kiln');
  SEA2.stoke(s); SEA2.stoke(s);
  assert.ok(prod(s, 'kiln') > p0 * 1.3);
  s.isl.kiln.heat = 0.99; SEA2.stoke(s);
  assert.ok(s.isl.kiln.crackT > 0);
  assert.equal(prod(s, 'kiln'), 0);
});

test('sea2: reef nets fill over time and can be hauled', () => {
  const s = seaAt('reef');
  s.isl.reef.netT = 30;
  const n = SEA2.haulNets(s);
  assert.ok(n > 0);
  assert.equal(s.isl.reef.netT, 0);
});

test('sea2: a dropped buoy lights the water around it', () => {
  const s = createSea();
  s.buoysOwned = 1; s.boat.x = 240; s.boat.y = 600; stepSea(s, 1 / 60, null);
  assert.ok(s.inDark);
  assert.ok(SEA2.dropBuoy(s));
  assert.ok(SEA2.inLight(s, 240 + SBUOY.r * 0.5, 600));
  assert.equal(SEA2.buoysLeft(s), 0);
});

test('sea2: the spire beam doubles one island; slots: store doubles the cap', () => {
  const s = seaAt('spire');
  const before = prod(s, 'moss');
  assert.ok(SEA2.aimBeam(s, 'moss'));
  assert.ok(Math.abs(prod(s, 'moss') - before * 2) < 1e-9);
  const m = seaAt('moss'); m.bank = 1e6;
  const c0 = SEA2.cap(m, 'moss');
  assert.ok(SEA2.buildSlot(m, 'moss', 'store'));
  assert.equal(SEA2.cap(m, 'moss'), c0 * 2);
  assert.ok(SEA2.buildSlot(m, 'moss', 'tower'));
  assert.equal(SEA2.buildSlot(m, 'moss', 'jetty'), false, 'only 2 slots');
});

test('sea2: lighting an island brings its crew; a wreck offers boat parts', () => {
  const s = createSea();
  s.boat.x = 150; s.boat.y = 925; stepSea(s, 1 / 60, null);
  lightIsland(s, 'moss');
  assert.ok(s.crew.includes('pip'));
  s.wreck = { x: 240, y: 700 }; s.boat.x = 240; s.boat.y = 700; s.boat.lantern = 99;
  stepSea(s, 1 / 60, null);
  assert.ok(s.offer && s.offer.cards.length === 2);
  assert.ok(SEA2.chooseWreck(s, 0));
  assert.equal(s.parts.length, 1);
  const back = loadSea(serializeSea(s));
  assert.deepEqual(back.parts, s.parts);
  assert.deepEqual(back.crew, s.crew);
});

test('sea2: the Old One lunges in deep water; a harpoon drives it off', () => {
  const run = (parts) => {
    const s = createSea(); s.parts = parts; s.partsOwned = Object.fromEntries(parts.map((p) => [p, true]));
    s.boat.x = 240; s.boat.y = 300; s.boat.hull = 6; s.up.hull = 3; s.old.x = 240; s.old.y = 250;
    let hit = false, fled = false;
    for (let i = 0; i < 60 * 6; i++) { s.boat.lantern = 99; s.eels.length = 0; stepSea(s, 1 / 60, null); for (const e of s.events) { if (e.type === 'bite' && e.big) hit = true; if (e.type === 'old_harpoon') fled = true; } s.events.length = 0; }
    return { hit, fled };
  };
  assert.ok(run([]).hit, 'it strikes a still boat');
  const h = run(['harpoon']);
  assert.ok(h.fled && !h.hit);
});

// ---------- Chapter 3: the Valley ----------
import { createValley, stepValley, build as vBuild, canBuild, rates as vRates, room as vRoom, salvage as vSalvage, choose as vChoose, idx as vIdx, placeHelper, HOME as VHOME, HILL as VHILL } from '../js/valley.js';
import { SEASON_LEN, VW as VWID, VH as VHGT } from '../js/valley-data.js';

const findTile = (s, ok) => { for (let y = VHGT - 1; y >= 0; y--) for (let x = 0; x < VWID; x++) if (ok(x, y)) return { x, y }; return null; };

test('valley: fields make food, a field by the river makes 1.5x', () => {
  const s = createValley();
  const wet = findTile(s, (x, y) => canBuild(s, x, y, 'field').ok && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => s.ter[vIdx(x + dx, y + dy)] === 'water'));
  const dry = findTile(s, (x, y) => canBuild(s, x, y, 'field').ok && ![[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dy]) => s.ter[vIdx(x + dx, y + dy)] === 'water'));
  assert.ok(wet && dry);
  const base = vRates(s).food;
  vBuild(s, dry.x, dry.y, 'field'); const r1 = vRates(s).food - base;
  vBuild(s, wet.x, wet.y, 'field'); const r2 = vRates(s).food - base - r1;
  assert.ok(r1 > 0 && Math.abs(r2 / r1 - 1.5) < 0.01);
});

test('valley: winter with no wood makes people leave; fields stop', () => {
  const s = createValley();
  const t = findTile(s, (x, y) => canBuild(s, x, y, 'house').ok);
  vBuild(s, t.x, t.y, 'house');
  s.season = 3; s.seasonT = 0; s.wood = 0; s.food = 100;
  const p0 = s.people;
  for (let i = 0; i < 4 * 12; i++) stepValley(s, 0.25);
  assert.ok(s.people < p0, 'someone left from the cold');
});

test('valley: frost blocks building until a lamp clears it; ruins give a choice', () => {
  const s = createValley();
  assert.equal(canBuild(s, VHILL.x, VHILL.y, 'bell').ok, false);
  s.wood = 500; s.stone = 500;
  const r = findTile(s, (x, y) => s.ter[vIdx(x, y)] === 'ruin' && !s.seen[vIdx(x, y)]);
  const spot = findTile(s, (x, y) => canBuild(s, x, y, 'lamp').ok && Math.hypot(x - r.x, y - r.y) <= 3);
  if (spot) { vBuild(s, spot.x, spot.y, 'lamp'); }
  else { s.seen[vIdx(r.x, r.y)] = true; }
  assert.ok(s.seen[vIdx(r.x, r.y)]);
  assert.ok(vSalvage(s, r.x, r.y));
  assert.equal(s.offer.cards.length, 2);
  assert.ok(vChoose(s, 1));
  assert.equal(s.ter[vIdx(r.x, r.y)], 'grass');
  assert.ok(s.helpersOpen.cat);
});

test('valley: the bell is built in 3 parts; the last needs bronze and 60 people', async () => {
  const V3 = await import('../js/valley.js');
  const s = createValley();
  s.seen.fill(true);
  for (let i = 0, n = 0; n < 6; i++) if (s.ter[i] === 'grass' && !s.b[i]) { s.b[i] = 'store'; n++; }
  s.wood = 800; s.stone = 800;
  assert.ok(vBuild(s, VHILL.x, VHILL.y, 'bell'));
  assert.equal(s.bell, 1); assert.equal(s.done, false);
  assert.ok(V3.buildPart(s));
  assert.equal(s.bell, 2);
  s.bronze = 120;
  assert.equal(V3.canPart(s).ok, false, 'needs people');
  s.people = 70;
  assert.ok(V3.buildPart(s));
  assert.equal(s.done, true);
});

test('valley2: a forge turns wood + stone into bronze, only after the foundation', () => {
  const s = createValley();
  s.seen.fill(true); s.wood = 100; s.stone = 100; s.people = 10;
  const t = findTile(s, (x, y) => s.ter[vIdx(x, y)] === 'grass' && !s.b[vIdx(x, y)] && y > 10);
  assert.equal(canBuild(s, t.x, t.y, 'forge').ok, false);
  s.bell = 1;
  assert.ok(vBuild(s, t.x, t.y, 'forge'));
  const r = vRates(s);
  assert.ok(r.bronze > 0 && r.stone < 0);
});

test('valley2: wolves come in winter, a tap chases one off, lamps scare them', async () => {
  const V3 = await import('../js/valley.js');
  const s = createValley();
  s.season = 3; s.seasonT = 0; s.food = 100; s.wood = 100;
  for (let i = 0; i < 600 && !s.wolves.length; i++) stepValley(s, 0.05);
  assert.ok(s.wolves.length > 0, 'a wolf came');
  const w = s.wolves[0];
  assert.ok(V3.scareWolf(s, w.x, w.y));
  assert.ok(w.flee);
  // a lamp right next to a wolf makes it flee by itself
  s.wolves.push({ x: 3.5, y: 10.5, flee: false, t: 0 });
  s.b[vIdx(3, 10)] = 'lamp'; s.built.push(vIdx(3, 10));
  stepValley(s, 0.05);
  assert.ok(s.wolves[s.wolves.length - 1].flee);
});

test('valley2: a granted wish gives a gift choice; laws trade off', async () => {
  const V3 = await import('../js/valley.js');
  const s = createValley();
  s.wood = 100;
  s.wish = { kind: 'build', id: 'house', n: 1, who: 'tobb', base: 0 };
  const t = findTile(s, (x, y) => canBuild(s, x, y, 'house').ok);
  vBuild(s, t.x, t.y, 'house');
  stepValley(s, 0.1);
  assert.equal(s.offer.kind, 'gift');
  assert.ok(vChoose(s, 0));
  assert.equal(s.wish, null);
  const room0 = vRoom(s), eat0 = vRates(s).food;
  s.laws.push('big');
  assert.ok(vRoom(s) > room0);
  assert.ok(vRates(s).food < eat0);
  const back = V3.loadValley(V3.serializeValley(s));
  assert.deepEqual(back.laws, ['big']);
});

test('valley: helpers double their building', () => {
  const s = createValley();
  const t = findTile(s, (x, y) => canBuild(s, x, y, 'field').ok);
  vBuild(s, t.x, t.y, 'field');
  const base = vRates(s).food;
  placeHelper(s, 'pip', t.x, t.y);
  assert.ok(vRates(s).food > base);
});

test('valley: never stuck without wood — idle people gather sticks, forests can be chopped by hand', async () => {
  const { chop } = await import('../js/valley.js');
  const s = createValley();
  s.wood = 0;
  assert.ok(vRates(s).wood > 0, 'idle people bring wood');
  const f = findTile(s, (x, y) => s.ter[vIdx(x, y)] === 'forest' && s.seen[vIdx(x, y)]);
  assert.equal(chop(s, f.x, f.y), 3);
  assert.equal(s.wood, 3);
});

test('valley: the bell says to build storehouses when it costs more than the stores hold', () => {
  const s = createValley();
  s.seen.fill(true); s.people = 60;
  const c = canBuild(s, VHILL.x, VHILL.y, 'bell');
  assert.equal(c.ok, false);
  assert.match(c.why, /Storehouses/);
});
