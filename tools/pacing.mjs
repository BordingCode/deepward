// Pacing robot: plays the WHOLE game (dives + buying upgrades) with a simple strategy and
// reports when it reaches each layer, how long dives last, how often it faints, what it buys.
// Run: node tools/pacing.mjs [players=3] [maxDives=400] [style=careful|careless]
import { T, TILES, GROUND, TREE, LAYERS, ORE_KEYS } from '../js/data.js';
import { createMeta, nodeState, buyNode, startOptions, smelt, lvl } from '../js/meta.js';
import { createRun, step, toggleRecall, pickBoon, tileAt, isSolid, packCount } from '../js/world.js';

const DT = 1 / 30;
const players = +(process.argv[2] || 3), maxDives = +(process.argv[3] || 400), style = process.argv[4] || 'careful';
const VILLAGE_TIME = 15; // seconds a human spends in the village between dives

// --- village: what to buy ---
const PRIORITY = ['head1', 'head2', 'head3', 'head4', 'way1', 'way2', 'way3', 'way4', 'heartbreaker', 'head5', 'head6', 'way5', 'way6', 'lens'];
function shop(meta) {
  let bought = [];
  for (let guard = 0; guard < 50; guard++) {
    const cands = TREE.map((n) => ({ n, s: nodeState(meta, n.id) })).filter((c) => c.s.state === 'buy');
    if (!cands.length) break;
    const pri = cands.find((c) => PRIORITY.includes(c.n.id));
    const total = (c) => Object.values(c.s.cost).reduce((a, b) => a + b, 0) * (1 + ORE_KEYS.indexOf(Object.keys(c.s.cost)[0]));
    const pick = pri || cands.sort((a, b) => total(a) - total(b))[0];
    buyNode(meta, pick.n.id); bought.push(pick.n.id);
  }
  return bought;
}

// --- one dive ---
function dive(meta) {
  const opts = startOptions(meta);
  const w = createRun(meta, { start: opts[opts.length - 1] });
  let t = 0, recalled = false, stuckT = 0, lastKey = '', side = 1, sideT = 0, target = null, retT = 0;
  const p = w.player;
  const margin = style === 'careless' ? 0 : 4;
  if (style === 'skilled') w.dodge = 0.8;
  const R = style === 'skilled' ? 6 : 4, DY = style === 'skilled' ? 5 : 3;
  while (!w.done && t < 900) {
    if (w.offer) { pickBoon(w, w.offer.cards[0]); continue; }
    const sunN = (w.pack.slots.find((s) => s.ore === 'sun') || { n: 0 }).n;
    const lampRun = w.lampPos && sunN >= 30;
    if (p.underground && !recalled && p.state !== 'fall' && (p.oil - w.home.needed < margin || (!lampRun && packCount(w.pack.slots) >= w.pack.max))) recalled = toggleRecall(w);
    let dir = null;
    if (!recalled && p.state === 'idle') {
      // look for ore nearby (same row or below, within 4 columns)
      const sun = (w.pack.slots.find((s) => s.ore === 'sun') || { n: 0 }).n;
      if (w.lampPos && sun >= 30) target = [w.lampPos.x - 1, w.lampPos.y + 2];
      else if (!target || !TILES[tileAt(w, target[0], target[1])].ore) {
        target = null;
        let best = 99;
        for (let dy = 0; dy <= DY; dy++) for (let dx = -R; dx <= R; dx++) {
          const x = p.x + dx, y = p.y + dy;
          if (TILES[tileAt(w, x, y)].ore) { const dd = Math.abs(dx) + Math.abs(dy) * (dy < 0 ? 3 : 1); if (dd < best) { best = dd; target = [x, y]; } }
        }
      }
      if (target) {
        const [tx, ty] = target;
        if (ty > p.y && tx === p.x) dir = 'down';
        else if (tx !== p.x) dir = tx < p.x ? 'left' : 'right';
        else dir = 'down';
      } else dir = 'down';
      if (dir === 'down' && tileAt(w, p.x, p.y + 1) === T.LAVA) dir = side > 0 ? 'right' : 'left';
      if (tileAt(w, p.x, p.y + 1) === T.LAVA) { dir = side > 0 ? 'right' : 'left'; if (isSolid(w, p.x + side, p.y)) { side = -side; } }
      const key = p.x + ',' + p.y;
      if (key === lastKey) stuckT += DT; else { stuckT = 0; lastKey = key; }
      if (stuckT > 2.5) { target = null; sideT = 1.2; side = -side; stuckT = 0; }
      if (sideT > 0) { sideT -= DT; dir = side > 0 ? 'right' : 'left'; }
    } else if (!recalled && p.state === 'dig') dir = p.dig.dir;
    step(w, DT, recalled ? null : dir);
    w.events.length = 0;
    t += DT;
    if (recalled && p.state !== 'recall' && !w.done) { recalled = false; }
  }
  return { w, t, d: w.done || { kind: 'timeout', count: 0 } };
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
for (let pl = 0; pl < players; pl++) {
  const meta = createMeta();
  let clock = 0;
  const reach = {}, log = [];
  let faints = 0;
  for (let n = 0; n < maxDives; n++) {
    const before = meta.stats.deepest;
    const { t, d } = dive(meta);
    clock += t + VILLAGE_TIME;
    // smelt surplus coal into copper once we have a smelter
    if (lvl(meta, 'smelter')) for (const k of ['coal', 'copper', 'iron']) while ((meta.ore[k] | 0) > 60) smelt(meta, k);
    const bought = shop(meta);
    if (d.kind === 'faint') faints++;
    log.push({ n, t, kind: d.kind, reason: d.reason, count: d.count, full: !!d.full, depth: meta.stats.deepest, bought: bought.length, boons: (d.boons || []).length });
    for (const L of LAYERS.slice(0, 5)) if (!reach[L.id] && meta.stats.deepest >= L.top) reach[L.id] = { min: clock / 60, dive: n + 1 };
    if (d.kind === 'heart' && !reach.end) reach.end = { min: clock / 60, dive: n + 1 };
    for (const [k, dd] of [['hollow', 203], ['dark', 243]]) if (!reach[k] && meta.stats.deepest >= dd) reach[k] = { min: clock / 60, dive: n + 1 };
    if (d.kind === 'lamp') { reach.lamp = { min: clock / 60, dive: n + 1 }; break; }
  }
  const first = log.slice(0, 10);
  console.log(`\n=== player ${pl + 1} (${style}) ===`);
  console.log('first 10 dives:', first.map((l) => `${l.t.toFixed(0)}s ${l.kind[0]}${l.reason ? ':' + l.reason : ''} ore${l.count} buy${l.bought} ${l.depth}m`).join(' | '));
  console.log('reach:', Object.entries(reach).map(([k, v]) => `${k} ${v.min.toFixed(0)}min (dive ${v.dive})`).join(' · '));
  const seg = (a, b) => log.slice(a, b);
  for (const [a, b] of [[0, 20], [20, 60], [60, 120], [120, 200], [200, 400]]) {
    const s = seg(a, b); if (!s.length) continue;
    console.log(`dives ${a + 1}-${a + s.length}: avg ${avg(s.map((l) => l.t)).toFixed(0)} s, ore ${avg(s.map((l) => l.count)).toFixed(1)}, faint ${(100 * s.filter((l) => l.kind === 'faint').length / s.length).toFixed(0)}%, buys/dive ${avg(s.map((l) => l.bought)).toFixed(2)}, deepest ${s[s.length - 1].depth} m, full ${(100 * s.filter((l) => l.full).length / s.length).toFixed(0)}%, boons ${avg(s.map((l) => l.boons)).toFixed(1)}, why ${JSON.stringify(s.filter((l) => l.reason).reduce((o, l) => (o[l.reason] = (o[l.reason] || 0) + 1, o), {}))}`);
  }
  console.log('end state:', meta.stats.deepest, 'm', JSON.stringify({h5: meta.tree.head5, h6: meta.tree.head6, ore: meta.ore}));
  console.log(`total: ${log.length} dives, ${(clock / 60).toFixed(0)} min, faints ${faints}, tree levels ${Object.values(meta.tree).reduce((a, b) => a + b, 0)}`);
}
