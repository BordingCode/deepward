// Mine generation. Same seed + options => same mine. Pure (no DOM).
// opts: { heat, seams, lanterns, crates, start, page, camp, deep }  deep = the Heart is broken: the mine goes on below it. — start = depth (m) the dive begins at.
import { T, TILES, W, H, GROUND, MINE_DEPTH, BASE_DEPTH, SHAFT_X, LAYERS, GATES, VEINS, HEART_DEPTH, LAMP_DEPTH, layerIndex, heatMods } from './data.js?v=22';
import { RNG, noise2 } from './rng.js?v=22';

const ORE_TILE = { coal: T.COAL, copper: T.COPPER, iron: T.IRON, silver: T.SILVER, crystal: T.CRYSTAL, ember: T.EMBER, heart: T.HEARTSTONE, root: T.GLOWROOT, sun: T.SUNSTONE };

export function generate(seed, opts = {}) {
  const heat = opts.heat | 0, hm = heatMods(heat);
  const deep = !!opts.deep, bottom = deep ? MINE_DEPTH : BASE_DEPTH;
  const hz = hm.hazards * (opts.calm ? 0.5 : 1);
  const tiles = new Uint8Array(W * H);
  const rng = new RNG(seed);
  const at = (x, y) => (x < 0 || x >= W || y < 0 || y >= H ? T.EDGE : tiles[y * W + x]);
  const inMine = (x, y) => x > 0 && x < W - 1 && y > GROUND && y < GROUND + bottom;
  const set = (x, y, t) => { if (inMine(x, y)) tiles[y * W + x] = t; };
  const solid = (x, y) => TILES[at(x, y)].solid;
  const isGateRow = (d) => GATES.some((g) => g < bottom - 2 && (d === g || d === g + 1));
  const baseRock = new Set(LAYERS.map((l) => l.rock).concat(LAYERS.map((l) => l.hard)));
  const caveCut = [0.71, 0.69, 0.645, 0.67, 0.68, 0.6, 0.67]; // the Hollow has huge caves

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = y - GROUND;
      let t;
      if (y < GROUND) t = T.AIR;
      else if (x === 0 || x === W - 1) t = T.EDGE;
      else if (d >= bottom) t = T.BEDROCK;
      else if (d === 0) t = T.GRASS;
      else if (isGateRow(d)) t = T.GATE;
      else {
        const L = LAYERS[layerIndex(d)];
        t = L.rock;
        if (noise2(x, y, 4, seed + 11) > 0.79 - (d % 40) * 0.002) t = L.hard;
        else {
          const looseCut = (L.loose === T.BOULDER ? 0.77 : 0.73) - 0.03 * (hz - 1);
          if (d > 2 && noise2(x, y, 3, seed + 51) > looseCut) t = L.loose;
        }
        // caves: open pockets (not in the first dozen metres, never right at a gate)
        const nearGate = GATES.some((g) => d >= g - 1 && d <= g + 2);
        if (d > 12 && !nearGate) {
          const n = noise2(x, y, 7, seed + 37) * 0.65 + noise2(x, y, 3, seed + 41) * 0.35;
          if (n > caveCut[layerIndex(d)]) t = T.AIR;
        }
      }
      tiles[y * W + x] = t;
    }
  }

  // ore veins: random walks through plain rock
  const oreMul = (1 + 0.15 * (opts.seams | 0)) * hm.ore * (opts.oreBoost || 1);
  for (const v of VEINS) {
    if (v.from >= bottom) continue;
    const count = Math.round(v.count * oreMul);
    for (let i = 0; i < count; i++) {
      let x = rng.int(1, W - 2), y = GROUND + rng.int(v.from, v.to);
      const len = rng.int(v.len[0], v.len[1]);
      for (let k = 0; k < len; k++) {
        if (baseRock.has(at(x, y))) set(x, y, v.ore);
        if (rng.chance(0.5)) x += rng.chance(0.5) ? 1 : -1; else y += rng.chance(0.5) ? 1 : -1;
        x = Math.max(1, Math.min(W - 2, x));
        y = Math.max(GROUND + v.from, Math.min(GROUND + v.to, y));
      }
    }
  }

  // jackpot pockets: a rich clump of ore with loose rock stacked on top (a gravity puzzle)
  for (let i = 0; i < 16; i++) {
    const x = rng.int(3, W - 5), d = rng.int(10, bottom - 12), y = GROUND + d;
    if (Math.abs(d - HEART_DEPTH) < 7) continue;
    if ([-2, -1, 0, 1].some((k) => isGateRow(d + k))) continue;
    const L = LAYERS[layerIndex(d)];
    const ore = ORE_TILE[L.ores[L.ores.length - 1]];
    if (!solid(x, y + 1)) continue;
    set(x, y, ore); set(x + 1, y, ore); set(x + 2, y, ore);
    set(x, y - 1, L.loose); set(x + 1, y - 1, L.loose); set(x + 2, y - 1, L.loose); set(x + 1, y - 2, L.loose);
  }

  // crystal caves: gas fills parts of some caves, plus sealed pockets in the rock
  for (let y = GROUND + 82; y <= GROUND + 119; y++) for (let x = 1; x < W - 1; x++) {
    if (at(x, y) === T.AIR && noise2(x, y, 5, seed + 71) > 0.62 - 0.03 * (hz - 1) + (opts.calm ? 0.06 : 0)) set(x, y, T.GAS);
  }
  for (let i = 0; i < Math.round(12 * hm.hazards); i++) {
    const x = rng.int(2, W - 3), y = GROUND + rng.int(84, 117);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) if (baseRock.has(at(x + dx, y + dy))) set(x + dx, y + dy, T.GAS);
  }

  // magma: lava pools on cave floors, plus sealed pockets that spill when you open them
  for (let y = GROUND + 159; y >= GROUND + 122; y--) for (let x = 1; x < W - 1; x++) {
    if (at(x, y) === T.AIR && solid(x, y + 1) && noise2(x, y, 6, seed + 83) > 0.55 - 0.03 * (hz - 1) + (opts.calm ? 0.06 : 0)) set(x, y, T.LAVA);
  }
  for (let i = 0; i < Math.round(12 * hm.hazards); i++) {
    const x = rng.int(2, W - 5), y = GROUND + rng.int(124, 156);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) if (baseRock.has(at(x + dx, y + dy))) set(x + dx, y + dy, T.LAVA);
  }

  // oil pockets: glowing seams to route toward (about 10 per layer)
  for (let i = 0; i < (deep ? 70 : 52); i++) {
    const x = rng.int(1, W - 2), y = GROUND + rng.int(5, bottom - 2);
    if (baseRock.has(at(x, y))) set(x, y, T.OIL);
  }

  // lost lanterns on cave floors
  const nLant = hm.lanterns ? (deep ? 18 : 14) + 3 * (opts.lanterns | 0) : 0;
  for (let tries = 0, n = 0; tries < 3000 && n < nLant; tries++) {
    const x = rng.int(2, W - 3), y = GROUND + rng.int(14, bottom - 3);
    if (at(x, y) === T.AIR && solid(x, y + 1) && !TILES[at(x, y + 1)].loose) { set(x, y, T.LANTERN); n++; }
  }

  // relic crates (each holds a boon)
  const nCrate = 2 + 3 * (opts.crates | 0);
  for (let tries = 0, n = 0; tries < 3000 && n < nCrate; tries++) {
    const x = rng.int(2, W - 3), d = rng.int(15, bottom - 8), y = GROUND + d;
    if (baseRock.has(at(x, y)) && !isGateRow(d)) { set(x, y, T.CRATE); n++; }
  }

  // one of Orla's pages, near its depth
  if (opts.page != null && !opts.camp) {
    for (let tries = 0; tries < 400; tries++) {
      const pd = opts.page + rng.int(-3, 3), x = rng.int(2, W - 3), y = GROUND + pd;
      if (isGateRow(pd) || pd < 3 || pd > 194) continue;
      if (baseRock.has(at(x, y))) { set(x, y, T.PAGE); break; }
    }
  }

  // one rare room: a vault, a camp or the mole
  if (opts.room) {
    for (let tries = 0; tries < 300; tries++) {
      const d = rng.int(Math.max(14, (opts.start | 0) + 8), bottom - 12), x = rng.int(3, W - 10), y = GROUND + d;
      if ([-3, -2, -1, 0, 1, 2, 3].some((k) => isGateRow(d + k))) continue;
      if (Math.abs(d - HEART_DEPTH) < 9 || (deep && d > LAMP_DEPTH - 9)) continue;
      const L = LAYERS[layerIndex(d)];
      const best = ORE_TILE[L.ores[L.ores.length - 1]];
      // a 7×5 box: walls + a 5×3 inside
      for (let yy = -2; yy <= 2; yy++) for (let xx = 0; xx < 7; xx++) {
        const wall = yy === -2 || yy === 2 || xx === 0 || xx === 6;
        if (opts.room === 'vault') set(x + xx, y + yy, wall ? L.hard : best);
        else set(x + xx, y + yy, wall ? L.rock : T.AIR);
      }
      if (opts.room === 'vault') set(x + 3, y, T.CRATE);
      if (opts.room === 'camp') { set(x + 1, y + 1, T.LANTERN); set(x + 5, y + 1, T.CRATE); set(x, y, T.OIL); set(x + 6, y, T.OIL); }
      if (opts.room === 'mole') set(x + 3, y + 1, T.MOLE);
      break;
    }
  }

  // the Heart: a 3×3 glowing stone in a chamber at the very bottom
  const hx = rng.int(8, W - 9), hy = GROUND + HEART_DEPTH;
  for (let y = hy - 4; y <= hy + 2; y++) for (let x = hx - 5; x <= hx + 5; x++) set(x, y, T.AIR);
  for (let x = hx - 6; x <= hx + 6; x++) for (let y = hy + 3; y <= hy + (deep ? 3 : 4); y++) set(x, y, T.VEIN); // floor
  if (!deep) {
    for (let dy = 0; dy < 3; dy++) for (let dx = -1; dx <= 1; dx++) set(hx + dx, hy + dy, T.HEART);
    set(hx - 4, hy + 2, T.LANTERN); // someone else's lamp, left long ago
  }

  // the First Lamp: a cold 3×3 lamp in a chamber at the very bottom, with Orla's camp beside it
  let lamp = null;
  if (deep) {
    const lx = rng.int(8, W - 9), ly = GROUND + LAMP_DEPTH;
    for (let y = ly - 4; y <= ly + 2; y++) for (let x = lx - 6; x <= lx + 6; x++) set(x, y, T.AIR);
    for (let x = lx - 7; x <= lx + 7; x++) for (let y = ly + 3; y <= ly + 4; y++) set(x, y, T.SHALE);
    for (let dy = 0; dy < 3; dy++) for (let dx = -1; dx <= 1; dx++) set(lx + dx, ly + dy, T.FIRSTLAMP);
    set(lx - 5, ly + 2, T.LANTERN);                 // Orla's lamp
    if (opts.camp) set(lx + 5, ly + 2, T.PAGE);     // her last page
    lamp = { x: lx, y: ly };
  }

  // a friendly first seam beside the shaft, so the first dig pays
  set(SHAFT_X + 1, GROUND + 3, T.COAL);
  set(SHAFT_X + 1, GROUND + 4, T.COAL);
  set(SHAFT_X - 1, GROUND + 6, T.COAL);
  set(SHAFT_X + 1, GROUND + 9, T.COPPER);
  set(SHAFT_X - 3, GROUND + 5, T.COPPER);
  set(SHAFT_X - 3, GROUND + 4, T.GRAVEL);
  set(SHAFT_X - 3, GROUND + 3, T.GRAVEL);

  // waystone start: a small safe chamber at the top of the chosen layer
  const start = opts.start | 0;
  if (start > 0) {
    const L = LAYERS[layerIndex(start)];
    const sy = GROUND + start;
    for (let y = sy - 1; y <= sy + 4; y++) for (let x = SHAFT_X - 4; x <= SHAFT_X + 4; x++) {
      const c = at(x, y);
      if (c === T.GAS || c === T.LAVA || TILES[c].loose || c === T.AIR || c === T.MOLE) set(x, y, L.rock);
    }
    for (let x = SHAFT_X - 1; x <= SHAFT_X + 1; x++) { set(x, sy, T.AIR); set(x, sy + 1, T.AIR); }
  }

  // settle: loose rock rests on something; lava rests on rock or lava (bottom-up)
  for (let y = H - 2; y >= GROUND; y--) {
    for (let x = 1; x < W - 1; x++) {
      const t = tiles[y * W + x];
      const d = y - GROUND;
      if (TILES[t].loose && !solid(x, y + 1)) tiles[y * W + x] = LAYERS[layerIndex(d)].rock;
      if (t === T.LAVA && !solid(x, y + 1) && at(x, y + 1) !== T.LAVA) tiles[y * W + x] = T.AIR;
    }
  }
  return { tiles, heart: { x: hx, y: hy }, lamp };
}
