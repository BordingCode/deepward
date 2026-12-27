// Mine generation. Same seed => same mine. Pure (no DOM).
import { T, TILES, W, H, GROUND, MINE_DEPTH, SHAFT_X, DIRT_DEPTH, DEEP_DEPTH, VEINS } from './data.js?v=4';
import { RNG, noise2 } from './rng.js?v=4';

export function generate(seed) {
  const tiles = new Uint8Array(W * H);
  const rng = new RNG(seed);
  const at = (x, y) => (x < 0 || x >= W || y < 0 || y >= H ? T.EDGE : tiles[y * W + x]);
  const set = (x, y, t) => { if (x > 0 && x < W - 1 && y >= GROUND && y < GROUND + MINE_DEPTH) tiles[y * W + x] = t; };
  const solid = (x, y) => TILES[at(x, y)].solid;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = y - GROUND; // rows below the grass row
      let t;
      if (y < GROUND) t = T.AIR;
      else if (x === 0 || x === W - 1) t = T.EDGE;
      else if (d >= MINE_DEPTH) t = T.HARD;
      else if (d === 0) t = T.GRASS;
      else if (d < DIRT_DEPTH) {
        t = noise2(x, y, 4, seed + 11) > 0.8 - d * 0.007 ? T.STONE : T.DIRT;
        // gravel beds: loose, they pour into your tunnel
        if (d > 2 && t === T.DIRT && noise2(x, y, 3, seed + 51) > 0.72 - d * 0.002) t = T.GRAVEL;
      } else if (d < DEEP_DEPTH + Math.floor(noise2(x, 0, 6, seed + 5) * 4)) {
        t = noise2(x, y, 5, seed + 23) > 0.86 ? T.DIRT : T.STONE;
        if (t === T.STONE && noise2(x, y, 3, seed + 53) > 0.74) t = T.BOULDER;
      } else {
        t = noise2(x, y, 5, seed + 29) > 0.8 ? T.STONE : T.DEEP;
        if (t === T.STONE && noise2(x, y, 3, seed + 57) > 0.7) t = T.BOULDER;
      }
      // caves: open pockets below the first dozen rows
      if (t !== T.EDGE && t !== T.HARD && d > 12) {
        const n = noise2(x, y, 7, seed + 37) * 0.65 + noise2(x, y, 3, seed + 41) * 0.35;
        if (n > 0.71 - Math.min(0.07, d * 0.0008)) t = T.AIR;
      }
      tiles[y * W + x] = t;
    }
  }

  // ore veins (random walks through solid ground)
  for (const v of VEINS) {
    for (let i = 0; i < v.count; i++) {
      let x = rng.int(1, W - 2), y = GROUND + rng.int(v.from, v.to);
      const len = rng.int(v.len[0], v.len[1]);
      for (let k = 0; k < len; k++) {
        const cur = at(x, y);
        if (cur === T.DIRT || cur === T.STONE || cur === T.DEEP) set(x, y, v.tile);
        if (rng.chance(0.5)) x += rng.chance(0.5) ? 1 : -1; else y += rng.chance(0.5) ? 1 : -1;
        x = Math.max(1, Math.min(W - 2, x));
        y = Math.max(GROUND + v.from, Math.min(GROUND + v.to, y));
      }
    }
  }

  // boulder traps: a juicy ore pocket with loose rock stacked right on top
  for (let i = 0; i < 14; i++) {
    const x = rng.int(3, W - 4), y = GROUND + rng.int(10, MINE_DEPTH - 4);
    const d = y - GROUND;
    const ore = d < 25 ? T.COPPER : d < 55 ? T.IRON : d < 80 ? T.SILVER : T.GOLD;
    const rock = d < DIRT_DEPTH ? T.GRAVEL : T.BOULDER;
    if (!solid(x, y + 1)) continue;
    set(x, y, ore); set(x + 1, y, ore);
    set(x, y - 1, rock); set(x + 1, y - 1, rock); set(x, y - 2, rock);
  }

  // oil pockets: glowing seams you can route toward
  for (let i = 0; i < 46; i++) {
    const x = rng.int(1, W - 2), y = GROUND + rng.int(6, MINE_DEPTH - 2);
    const c = at(x, y);
    if (c === T.DIRT || c === T.STONE || c === T.DEEP) set(x, y, T.OIL);
  }

  // lost lanterns: lying on cave floors, their glow visible from afar
  let lanterns = 0;
  for (let tries = 0; tries < 600 && lanterns < 12; tries++) {
    const x = rng.int(2, W - 3), y = GROUND + rng.int(14, MINE_DEPTH - 2);
    if (at(x, y) === T.AIR && solid(x, y + 1) && !TILES[at(x, y + 1)].loose) { set(x, y, T.LANTERN); lanterns++; }
  }

  // a friendly first seam beside the shaft, so the very first dig pays
  set(SHAFT_X + 1, GROUND + 3, T.COAL);
  set(SHAFT_X + 1, GROUND + 4, T.COAL);
  set(SHAFT_X - 1, GROUND + 6, T.COAL);
  set(SHAFT_X + 1, GROUND + 9, T.COPPER);
  // and a first lesson in gravity, just off the shaft: copper under a little gravel
  set(SHAFT_X - 3, GROUND + 5, T.COPPER);
  set(SHAFT_X - 3, GROUND + 4, T.GRAVEL);
  set(SHAFT_X - 3, GROUND + 3, T.GRAVEL);

  // settle: loose rock must start out resting on something (bottom-up)
  for (let y = H - 2; y >= GROUND; y--) {
    for (let x = 1; x < W - 1; x++) {
      const t = tiles[y * W + x];
      if (TILES[t].loose && !solid(x, y + 1)) tiles[y * W + x] = y - GROUND < DIRT_DEPTH ? T.DIRT : T.STONE;
    }
  }
  return { tiles };
}
