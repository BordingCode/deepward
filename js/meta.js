// Deepward — everything that survives between dives: the ore store, the upgrade web,
// milestones, journal, Heat. Pure (no DOM).
import {
  PAGES, ORE_KEYS, TREE, BOONS, MILESTONES, OIL_BASE, PACK_BASE, HEARTS, GAS_FUSE, SMELT_RATE, LAYERS, HEAT_MAX,
} from './data.js?v=16';

export function createMeta() {
  return {
    ore: Object.fromEntries(ORE_KEYS.map((k) => [k, 0])),   // the village store
    tree: {},                                                // node id -> level
    miles: {},                                               // milestone id -> true
    stats: { runs: 0, deepest: 0, mined: 0, faints: 0, oreLost: 0, streak: 0, bestHaul: 0, got: {}, buys: 0, playTime: 0 },
    pages: {}, heartBroken: false, lampLit: false, heat: 0, heatMax: 0, badges: {}, start: 0, endingSeen: false,
  };
}
export const lvl = (meta, id) => meta.tree[id] | 0;
export const nodeDef = (id) => TREE.find((n) => n.id === id);
export const canAfford = (meta, cost) => Object.entries(cost).every(([k, n]) => (meta.ore[k] | 0) >= n);

export function nodeState(meta, id) {
  const n = nodeDef(id), l = lvl(meta, id);
  const cost = n.costs[l];
  if (cost === undefined) return { state: 'max', level: l, max: n.costs.length };
  const needs = [];
  if (n.after === 'heart' && !meta.heartBroken) return { state: 'locked', level: l, cost, needs: 'Break the Heart', max: n.costs.length };
  if (n.req && lvl(meta, n.req) < (n.reqLv || 1)) needs.push(nodeDef(n.req).name + ((n.reqLv || 1) > 1 ? ` level ${n.reqLv}` : ''));
  if (n.req2 && lvl(meta, n.req2) < 1) needs.push(nodeDef(n.req2).name);
  if (needs.length) return { state: 'locked', level: l, cost, needs: needs.join(' + '), max: n.costs.length };
  return { state: canAfford(meta, cost) ? 'buy' : 'poor', level: l, cost, max: n.costs.length };
}
export function buyNode(meta, id) {
  const s = nodeState(meta, id);
  if (s.state !== 'buy') return false;
  for (const [k, n] of Object.entries(s.cost)) meta.ore[k] -= n;
  meta.tree[id] = s.level + 1;
  meta.stats.buys++;
  return true;
}
export const affordableCount = (meta) => TREE.filter((n) => nodeState(meta, n.id).state === 'buy').length;

// Smelter: SMELT_RATE of an ore -> 1 of the next ore
export function smelt(meta, ore) {
  const i = ORE_KEYS.indexOf(ore);
  if (!lvl(meta, 'smelter') || i < 0 || i >= ORE_KEYS.length - 1 || (meta.ore[ore] | 0) < SMELT_RATE) return false;
  meta.ore[ore] -= SMELT_RATE;
  meta.ore[ORE_KEYS[i + 1]] = (meta.ore[ORE_KEYS[i + 1]] | 0) + 1;
  return true;
}

export function mileBonus(meta) {
  const b = { oil: 0, power: 0, speed: 0, pack: 0 };
  for (const m of MILESTONES) if (meta.miles[m.id]) for (const [k, v] of Object.entries(m.bonus)) b[k] += v;
  return b;
}

// Everything the web + milestones change, in one place.
export function perks(meta) {
  const L = (id) => lvl(meta, id);
  const mb = mileBonus(meta);
  return {
    tier: L('head1') + L('head2') + L('head3') + L('head4') + L('head5') + L('head6'),
    powerMul: (1 + 0.25 * (L('sharp1') + L('sharp2') + L('sharp3') + L('sharp4') + L('sharp5'))) * (1 + mb.power),
    speedMul: (1 + 0.12 * (L('swing1') + L('swing2'))) * (1 + mb.speed),
    crit: 0.06 * L('crit'), critMul: 3 + L('weak'), opening: L('opening'),
    oreSoft: 1 - 0.2 * L('splitter'), heartMul: L('heartbreaker') ? 3 : 1,
    maxOil: OIL_BASE + 8 * L('tank') + 10 * L('deeptank') + mb.oil,
    lampBonus: L('bright'), eye: L('eye') > 0, oilMul: 1 + 0.3 * L('finder'),
    ember: 5 * L('reserve'), drainMul: 1 - 0.06 * L('wick'), gasFuse: GAS_FUSE + L('cage'),
    heatShield: L('shield') > 0, lanterns: L('trail'),
    packMax: PACK_BASE + 4 * L('pockets') + 8 * L('sacks') + 12 * L('bag') + mb.pack,
    double: 0.06 * L('lucky'), seams: L('seams'), magnet: 0.2 * L('magnet'), rig: L('rig'),
    hearts: HEARTS + L('coat') + L('charm'), fallBonus: L('boots') + 2 * L('cloak'), helmet: L('helmet'), lens: L('lens'),
    recallMul: Math.max(0.2, 1 - 0.15 * L('beacon')), hop2: L('spikes') > 0, kit: L('kit') > 0,
    firewalk: L('firewalk') > 0, sense: L('sense') > 0,
    way: L('way6') ? 6 : L('way5') ? 5 : L('way4') ? 4 : L('way3') ? 3 : L('way2') ? 2 : L('way1') ? 1 : 0,
    rerolls: L('reroll'), cards: 3 + L('wide'), blessed: L('blessed') > 0, crates: L('relic'),
    altar: L('altar') > 0, gateBoon: L('gateboon') > 0,
  };
}
// start depths the player may pick (waystones)
export function startOptions(meta) {
  const way = perks(meta).way;
  return [0, ...LAYERS.slice(1, way + 1).map((l) => l.top)];
}
// boons the player can be offered
export function boonPool(meta) {
  return BOONS.filter((b) => !b.pool || (b.pool.startsWith('heat') ? meta.badges[+b.pool.slice(4)] : lvl(meta, b.pool) > 0));
}

// After a dive: tick off milestones. Returns the newly earned ones.
export function checkMilestones(meta, dive) {
  const got = [];
  for (const m of MILESTONES) {
    if (meta.miles[m.id]) continue;
    if (m.check(meta, dive)) { meta.miles[m.id] = true; got.push(m.id); }
  }
  return got;
}

export function setHeat(meta, h) { meta.heat = Math.max(0, Math.min(meta.heatMax, h | 0, HEAT_MAX)); }

// ---------- save / load ----------
export function mergeMeta(saved) {
  const m = createMeta();
  if (!saved) return m;
  Object.assign(m, saved);
  m.ore = Object.assign(createMeta().ore, saved.ore);
  m.stats = Object.assign(createMeta().stats, saved.stats);
  m.stats.got = Object.assign({}, saved.stats && saved.stats.got);
  m.tree = Object.assign({}, saved.tree);
  m.miles = Object.assign({}, saved.miles);
  m.badges = Object.assign({}, saved.badges);
  m.pages = Object.assign({}, saved.pages);
  return m;
}

// the next of Orla's pages still lying in the mine (index), or null
export function nextPage(meta) {
  const i = PAGES.findIndex((_, k) => !meta.pages[k]);
  if (i < 0 || (PAGES[i].after === 'heart' && !meta.heartBroken)) return null;
  return i;
}
