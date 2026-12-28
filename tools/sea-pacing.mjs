// Chapter 2 pacing robot: sails, collects, buys, dodges eels. Prints when each island is lit.
// node tools/sea-pacing.mjs [players] [dodge 0..1]
import {
  createSea, stepSea, islandAction, lightIsland, buyLine, buyDock, carryLight, dockCost, upCost, prod, holdMax, nextLine, linesOpen, sunSeen, val,
} from '../js/sea.js';
import { ISLANDS, DOCK, isle, SUN_NEED, PROD, PRISM_MUL, LINE_FRAC } from '../js/sea-data.js';

const players = +(process.argv[2] || 4), DODGE = +(process.argv[3] || 0.7);
const DT = 1 / 30, MAX_T = 4 * 3600;

function play(seed) {
  let rnd = seed * 9301 + 49297;
  const R = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
  const s = createSea();
  const log = {};
  let goal = null, think = 0, dodge = null;
  const pos = (id) => (id === 'dock' ? { x: DOCK.x, y: DOCK.y - 10 } : isle(id));
  function decide() {
    const next = ISLANDS.find((i) => !s.isl[i.id].lit);
    if (next && next.final) {
      if (holdMax(s) >= SUN_NEED && (s.boat.hold >= SUN_NEED || s.bank >= SUN_NEED - s.boat.hold)) {
        if (s.boat.hold >= SUN_NEED) return { to: 'sun', act: 'light' };
        return { to: 'dock', act: 'carry' };
      }
    } else if (next && s.bank >= next.cost) return { to: next.id, act: 'light' };
    // dock upgrades worth it
    const want = next ? (next.final ? SUN_NEED : next.cost) : 1e9;
    for (const id of ['hold', 'speed', 'lantern', 'hull']) {
      const c = dockCost(s, id);
      if (c === undefined) continue;
      const needHold = id === 'hold' && holdMax(s) < Math.max(cargoNeed(), next && next.final ? SUN_NEED : 0);
      if (s.bank >= c && (c < want * 0.35 || needHold)) return { to: 'dock', act: 'dock', id };
    }
    // best island upgrade by payback
    let best = null;
    for (const i of ISLANDS) {
      if (i.final || !s.isl[i.id].lit) continue;
      const c = upCost(s, i.id);
      if (c === undefined) continue;
      const lv = s.isl[i.id].lv, gain = 0.7 * i.base * (PROD[lv + 1] - PROD[lv]) * (s.isl.spire.lit ? PRISM_MUL : 1);
      const pay = c / gain;
      if (s.bank >= c && pay < 300 && (!best || pay < best.pay)) best = { to: i.id, act: 'up', pay };
      const lc = nextLine(s, i.id);
      if (linesOpen(s) && lc !== undefined && s.bank >= lc && lc < want * 0.5) return { to: i.id, act: 'line' };
    }
    if (best) return best;
    // collect from the fullest store
    let src = null;
    for (const i of ISLANDS) { const st = s.isl[i.id]; if (st.lit && !i.final && st.store > 20 && (!src || st.store > s.isl[src].store)) src = i.id; }
    if (s.boat.hold > holdMax(s) * 0.6 || (!src && s.boat.hold > 0)) return { to: 'dock', act: 'bank' };
    if (src) return { to: src, act: 'load' };
    return { to: 'dock', act: 'wait' };
  }
  function cargoNeed() { return ISLANDS.reduce((a, i) => a + (s.isl[i.id].lit && LINE_FRAC[s.isl[i.id].line] < 1 ? prod(s, i.id) * 75 : 0), 0) * 0.5; }
  while (s.stats.time < MAX_T && !s.sunLit) {
    if (!goal) goal = decide();
    const p = pos(goal.to);
    let tgt = { x: p.x, y: p.y };
    // dodge: steer away from a fresh ripple near us
    for (const e of s.eels) if (e.t < 0.9 && Math.hypot(e.x - s.boat.x, e.y - s.boat.y) < 22) { if (!dodge || dodge.e !== e) dodge = { e, ok: R() < DODGE }; }
    if (dodge && dodge.ok && dodge.e.t < 1.2) { const dx = s.boat.x - dodge.e.x, dy = s.boat.y - dodge.e.y, L = Math.hypot(dx, dy) || 1; tgt = { x: s.boat.x + (dx / L) * 40 - dy / L * 20, y: s.boat.y + (dy / L) * 40 + dx / L * 20 }; }
    stepSea(s, DT, s.at === goal.to && !(dodge && dodge.ok && dodge.e.t < 1.2) ? null : tgt);
    for (const e of s.events) {
      if (e.type === 'lit') log[e.id] = Math.round(s.stats.time / 60);
      if (e.type === 'towed') goal = null;
    }
    s.events.length = 0;
    if (goal && s.at === goal.to) {
      think += DT; if (think < 0.8) continue;
      think = 0;
      const g = goal;
      if (g.act === 'light') lightIsland(s, g.to);
      if (g.act === 'up') lightIsland(s, g.to);
      if (g.act === 'line') buyLine(s, g.to);
      if (g.act === 'dock') buyDock(s, g.id);
      if (g.act === 'carry') carryLight(s);
      if (g.act === 'load' && s.isl[g.to].store > 1 && s.boat.hold < holdMax(s) - 1) continue;
      if (g.act === 'bank' && s.boat.hold > 0 && !s.carrying) continue;
      if (g.act === 'wait') { for (let k = 0; k < 150; k++) stepSea(s, DT, null); s.events.length = 0; }
      goal = null;
    }
  }
  log.sun = s.sunLit ? Math.round(s.stats.time / 60) : '-';
  return { log, s };
}

const rows = [];
for (let k = 0; k < players; k++) {
  const { log, s } = play(k + 1);
  rows.push(log);
  console.log(`P${k + 1}`, ISLANDS.map((i) => `${i.id} ${log[i.id] ?? '-'}`).join(' · '), `| bites ${s.stats.bites} towed ${s.stats.towed} up ${JSON.stringify(s.up)} lv ${ISLANDS.map((i) => s.isl[i.id].lv + '/' + s.isl[i.id].line).join(' ')}`);
}
