// Chapter 2 pacing robot: sails, collects, buys, dodges eels. Prints when each island is lit.
// node tools/sea-pacing.mjs [players] [dodge 0..1]
import {
  createSea, stepSea, islandAction, lightIsland, buyLine, buyDock, carryLight, dockCost, upCost, prod, holdMax, nextLine, linesOpen, sunSeen, val,
  harvestBloom, stoke, haulNets, aimBeam, buildSlot, chooseWreck, bloomBright, pumpBellows, buyBuoy, dropBuoy, buoysLeft, nextBuoyCost,
} from '../js/sea.js';
import { ISLANDS, DOCK, isle, SUN_NEED, PROD, LINE_FRAC, slotCost, SLOTS, OLD } from '../js/sea-data.js';
const TASKS = process.argv[4] !== 'notasks';

const players = +(process.argv[2] || 4), DODGE = +(process.argv[3] || 0.7);
const DT = 1 / 30, MAX_T = 4 * 3600;

function play(seed) {
  let rnd = seed * 9301 + 49297;
  const R = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
  const s = createSea();
  const log = {};
  let goal = null, think = 0, dodge = null, kT = 0, spireAim = false; const why = {}, firstTow = {}; let goal0;
  const pos = (id) => (id === 'dock' ? { x: DOCK.x, y: DOCK.y - 10 } : id === 'wreck' ? (s.wreck || s.boat) : isle(id));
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
      const lv = s.isl[i.id].lv, gain = 0.7 * i.base * (PROD[lv + 1] - PROD[lv]);
      const pay = c / gain;
      if (s.bank >= c && pay < 300 && (!best || pay < best.pay)) best = { to: i.id, act: 'up', pay };
      const lc = nextLine(s, i.id);
      if (linesOpen(s) && lc !== undefined && s.bank >= lc && lc < want * 0.5) return { to: i.id, act: 'line' };
    }
    if (best) return best;
    // build slots: store first, then jetty (trap on the islands near deep water)
    if (TASKS) for (const i of ISLANDS) {
      const st = s.isl[i.id];
      if (i.final || !st.lit || st.slots.length >= SLOTS) continue;
      const c = slotCost(i, st.slots.length);
      if (s.bank >= c && c < want * 0.3) return { to: i.id, act: 'slot', what: st.slots.length === 0 ? 'store' : i.y < 650 ? 'trap' : 'jetty' };
    }
    if (TASKS && s.isl.pier.lit && nextBuoyCost(s) !== undefined && s.bank >= nextBuoyCost(s) && nextBuoyCost(s) < want * 0.2) return { to: 'pier', act: 'buoy' };
    if (TASKS && s.wreck && Math.hypot(s.wreck.x - s.boat.x, s.wreck.y - s.boat.y) < 400) return { to: 'wreck', act: 'wreck' };
    if (TASKS && s.isl.kiln.lit && s.isl.kiln.crackT <= 0 && s.isl.kiln.heat < 0.35) return { to: 'kiln', act: 'stoke' };
    if (TASKS && s.isl.reef.lit && s.isl.reef.netT > 35) return { to: 'reef', act: 'nets' };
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
    const p = pos(goal.to); goal0 = goal; if (s.stats.towed === 4 && ((s.stats.time * 30) | 0) % 60 === 0) console.error('pos', Math.round(s.boat.x), Math.round(s.boat.y), s.at, s.inDark, s.boat.lantern.toFixed(0), JSON.stringify(goal), Math.round(p.x), Math.round(p.y), JSON.stringify(s.storm), s.old.state);
    let tgt = { x: p.x, y: p.y };
    // dodge: steer away from a fresh ripple near us
    for (const e of s.eels) if (e.t < 0.9 && Math.hypot(e.x - s.boat.x, e.y - s.boat.y) < 22) { if (!dodge || dodge.e !== e) dodge = { e, ok: R() < DODGE }; }
    if (dodge && !s.eels.includes(dodge.e)) dodge = null;
    if (dodge && dodge.ok && dodge.e.t < 1.2) { const dx = s.boat.x - dodge.e.x, dy = s.boat.y - dodge.e.y, L = Math.hypot(dx, dy) || 1; tgt = { x: s.boat.x + (dx / L) * 40 - dy / L * 20, y: s.boat.y + (dy / L) * 40 + dx / L * 20 }; }
    if (s.offer) chooseWreck(s, 0);
    if (TASKS && buoysLeft(s) > 0 && s.inDark && s.boat.y < 700 && !s.buoys.some((q) => Math.hypot(q.x - s.boat.x, q.y - s.boat.y) < 120)) dropBuoy(s);
    // the Old One: veer off when it lunges
    if (s.old.state === 'warn' && R() < DODGE * 0.02 * 30) { const dx = s.boat.x - s.old.tx, dy = s.boat.y - s.old.ty, L = Math.hypot(dx, dy) || 1; if (L < OLD.hit + 4) tgt = { x: s.boat.x + (dx / L) * 60, y: s.boat.y + (dy / L) * 60 }; }
    stepSea(s, DT, s.at === goal.to && !(dodge && dodge.ok && dodge.e.t < 1.2) ? null : tgt);
    for (const e of s.events) {
      if (e.type === 'lit') log[e.id] = Math.round(s.stats.time / 60);
      if (e.type === 'towed') { goal = null; why[e.why] = (why[e.why] || 0) + 1; if (s.stats.towed > 3 && s.stats.towed < 7) console.error('tow', JSON.stringify(goal0), Math.round(s.stats.time), s.boat.lantern, JSON.stringify(s.wreck)); if (!firstTow[e.why]) firstTow[e.why] = Math.round(s.stats.time / 60) + 'm@' + Math.round(s.boat.y); }
      if (e.type === 'lit' && e.id === 'spire' && TASKS) spireAim = true;
    }
    s.events.length = 0;
    if (goal && goal.to === 'wreck' && !s.wreck) goal = null;
    if (TASKS && s.at === 'moss' && s.isl.moss.bloomT >= 0 && bloomBright(s) > 0.9) harvestBloom(s);
    if (TASKS && s.at === 'kiln' && s.isl.kiln.heat < 0.7) { kT += DT; if (kT > 0.4) { kT = 0; stoke(s); } }
    if (TASKS && s.at === 'reef' && s.isl.reef.netT > 35) haulNets(s);
    if (TASKS && s.at === 'fog' && s.clearT < 60) pumpBellows(s);
    if (TASKS && s.at === 'spire' && spireAim) { let b = null; for (const i of ISLANDS) if (!i.final && s.isl[i.id].lit && (!b || prod(s, i.id) > prod(s, b))) b = i.id; aimBeam(s, b); spireAim = false; }
    if (goal && s.at === goal.to) {
      think += DT; if (think < 0.8) continue;
      think = 0;
      const g = goal;
      if (g.act === 'light') lightIsland(s, g.to);
      if (g.act === 'up') lightIsland(s, g.to);
      if (g.act === 'line') buyLine(s, g.to);
      if (g.act === 'dock') buyDock(s, g.id);
      if (g.act === 'carry') carryLight(s);
      if (g.act === 'slot') buildSlot(s, g.to, g.what);
      if (g.act === 'buoy') buyBuoy(s);
      if (g.act === 'stoke' && s.isl.kiln.heat < 0.7 && s.isl.kiln.crackT <= 0) continue;
      if (g.act === 'load' && s.isl[g.to].store > 1 && s.boat.hold < holdMax(s) - 1) continue;
      if (g.act === 'bank' && s.boat.hold > 0 && !s.carrying) continue;
      if (g.act === 'wait') { for (let k = 0; k < 150; k++) stepSea(s, DT, null); s.events.length = 0; }
      goal = null;
    }
  }
  log.sun = s.sunLit ? Math.round(s.stats.time / 60) : '-';
  log.why = JSON.stringify(why) + JSON.stringify(firstTow); return { log, s };
}

const rows = [];
for (let k = 0; k < players; k++) {
  const { log, s } = play(k + 1);
  rows.push(log);
  console.log(`P${k + 1}`, ISLANDS.map((i) => `${i.id} ${log[i.id] ?? '-'}`).join(' · '), `| bites ${s.stats.bites} towed ${s.stats.towed} parts ${s.parts} crew ${s.crew} ${log.why} up ${JSON.stringify(s.up)} lv ${ISLANDS.map((i) => s.isl[i.id].lv + '/' + s.isl[i.id].line).join(' ')}`);
}
