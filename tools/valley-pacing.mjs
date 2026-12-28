// Chapter 3 pacing robot: a sensible town builder. Prints year/minute milestones and when the bell rings.
// node tools/valley-pacing.mjs [seeds]
import {
  createValley, stepValley, build, canBuild, rates, staffing, rateAt, room, storeCap, count, price, canPay, salvage, choose, placeHelper, heatUse, idx, near, seasonOf,
  scareWolf, buildPart, canPart, nextPart,
} from '../js/valley.js';
const ATT = +(process.argv[3] || 0.6);   // how alert the player is to wolves (chance per second to tap one)
const LAWPREF = ['hearth', 'long', 'stonefirst', 'smiths', 'watch', 'big', 'lamps', 'feast'];
import { VW, VH, BUILD, SEASON_LEN } from '../js/valley-data.js';

const seeds = +(process.argv[2] || 3);
const DT = 0.25, THINK = 2.5, MAX = 3 * 3600;

function bestSpot(s, id) {
  let best = null;
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
    const c = canBuild(s, x, y, id);
    if (!c.cost) continue;
    const i = idx(x, y);
    let score;
    if (id === 'house' || id === 'store') score = y;                  // near home
    else if (id === 'lamp') score = -y * 3 - (s.seen[idx(x, Math.max(0, y - 3))] ? 20 : 0); // push north into the frost
    else if (id === 'mill') score = [...Array(9)].reduce((a, _, k) => { const xx = x + (k % 3) - 1, yy = y + ((k / 3) | 0) - 1; return a + (xx >= 0 && yy >= 0 && xx < VW && yy < VH && s.b[idx(xx, yy)] === 'field' ? 1 : 0); }, 0);
    else { s.b[i] = id; s.built.push(i); const on = { ...staffing(s).on, [i]: true }; score = rateAt(s, i, on); s.b[i] = null; s.built.pop(); }
    if (score > -1e9 && (!best || score > best.score)) best = { x, y, score };
  }
  return best;
}
function tryBuild(s, id, minScore = -1e9) {
  const sp = bestSpot(s, id);
  if (!sp || sp.score < minScore) return false;
  return build(s, sp.x, sp.y, id);
}

function play(seed) {
  const s = createValley(seed);
  const log = {};
  let think = 0;
  while (s.t < MAX && !s.done) {
    stepValley(s, DT);
    for (const e of s.events) { if (e.type === 'leave') log.left = (log.left || 0) + 1; if (e.type === 'wolf_steal' || e.type === 'wolf_scare') log.bitten = (log.bitten || 0) + 1; if (e.type === 'gift') log.wishes = (log.wishes || 0) + 1; if (e.type === 'wish_missed') log.missed = (log.missed || 0) + 1; if (e.type === 'part') log['part' + e.n] = Math.round(s.t / 60); }
    for (const w of s.wolves) if (!w.flee && Math.random() < ATT * DT) scareWolf(s, w.x, w.y);
    s.events.length = 0;
    if (s.offer && s.offer.kind === 'gift') choose(s, ['bs', 'bw', 'bf'].includes(s.offer.cards[1]) && !['bs', 'bw', 'bf'].includes(s.offer.cards[0]) ? 1 : 0);
    if (s.offer && s.offer.kind === 'law') choose(s, LAWPREF.indexOf(s.offer.cards[0]) <= LAWPREF.indexOf(s.offer.cards[1]) ? 0 : 1);
    if (s.offer) { choose(s, s.offer.kind === 'trade' ? (canPay(s, s.offer.trade.give) && s[Object.keys(s.offer.trade.give)[0]] > 60 ? 0 : 1) : 0); }
    think += DT; if (think < THINK) continue; think = 0;
    const r = rates(s), winter = seasonOf(s).id === 'winter';
    const untilWinter = ((3 - s.season + 4) % 4) * SEASON_LEN + (SEASON_LEN - s.seasonT);
    // salvage any ruin we can see
    for (let i = 0; i < VW * VH; i++) if (s.ter[i] === 'ruin' && s.seen[i] && !s.offer) { salvage(s, i % VW, (i / VW) | 0); choose(s, 0); }
    // helpers
    const place = (h, id) => { if (!s.helpersOpen[h] || s.helper[h] !== undefined) return; let best = null; for (const i of s.built) if (s.b[i] === id) { const v = id === 'house' || id === 'store' || id === 'lamp' ? i : rateAt(s, i, staffing(s).on); if (!best || v > best.v) best = { i, v }; } if (best) placeHelper(s, h, best.i % VW, (best.i / VW) | 0); };
    place('pip', 'field'); place('brann', 'quarry'); if (s.helper.brann === undefined) place('brann', 'cutter'); place('tobb', 'house'); place('orla', 'lamp'); place('cat', 'store');
    // bell
    if (s.bell === 0) tryBuild(s, 'bell');
    else if (buildPart(s)) { if (s.done) { log.bell = Math.round(s.t / 60); break; } continue; }
    if (s.bell >= 1 && count(s, 'forge') < 2 && r.idle >= 2 && s.wood > 70 && s.stone > 60 && tryBuild(s, 'forge')) continue;
    // work on the current wish
    if (s.wish && s.wish.kind === 'build' && (s.wish.id !== 'store' || s.wood > 40) && tryBuild(s, s.wish.id)) continue;
    const winterFood = s.people * 0.05 * SEASON_LEN, winterWood = heatUse(s) * SEASON_LEN * 1.2;
    if (r.food < 0.15 && !winter || (s.food < winterFood && untilWinter < 60 && r.food < 0.4)) { if (r.idle > 0 && (tryBuild(s, 'field', 0.3) || tryBuild(s, 'fisher', 0.15))) continue; }
    if (r.wood < 0.25 || (s.wood < winterWood && untilWinter < 80)) { if (r.idle > 0 && tryBuild(s, 'cutter', 0.13)) continue; }
    if (s.people >= room(s) - 1 && canPay(s, price(s, 'house'))) { tryBuild(s, 'house'); continue; }
    if (r.idle >= 2 && r.stone < 0.6 && tryBuild(s, 'quarry', 0.11)) continue;
    if (r.idle >= 1 && count(s, 'field') >= 3 && count(s, 'mill') < count(s, 'field') / 4 && tryBuild(s, 'mill')) continue;
    const need = (nextPart(s) || (s.bell === 0 ? { cost: { stone: 300 } } : { cost: {} })).cost;
    if (((s.wood > storeCap(s) * 0.85 || s.stone > storeCap(s) * 0.85) || Object.values(need).some((v) => v > storeCap(s) - 10) && s.wood > 40) && tryBuild(s, 'store')) continue;
    if (!s.seen[idx(6, 1)] && s.stone > 20 && s.wood > 40) { if (tryBuild(s, 'lamp')) continue; }
    if (r.idle > 0 && s.wood > 30) { if (r.food < 0.6 ? tryBuild(s, 'field', 0.3) : tryBuild(s, r.wood < r.stone ? 'cutter' : 'quarry', 0.1)) continue; }
  }
  return { log, s };
}
for (let k = 1; k <= seeds; k++) {
  const { log, s } = play(7);
  console.log(`P${k} parts ${log.part1 ?? '-'}/${log.part2 ?? '-'} bell ${log.bell ?? '-'} min · wishes ${log.wishes || 0} missed ${log.missed || 0} · wolves bit ${log.bitten || 0} · laws ${s.laws} · year ${s.year} · people ${s.people}/${room(s)} · left ${log.left || 0} · F${s.food | 0} W${s.wood | 0} S${s.stone | 0} · built ${BUILD.map((b) => b.id + count(s, b.id)).join(' ')} · seen hill ${s.seen[idx(6, 1)]}`);
}
