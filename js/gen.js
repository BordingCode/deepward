// Mine generation. Same seed => same mine. Pure (no DOM).
import { T, W, H, GROUND, MINE_DEPTH, SHAFT_X, DIRT_DEPTH, VEINS } from './data.js?v=1';
import { RNG, noise2 } from './rng.js?v=1';

export const FLAG_LADDER = 1;

export function generate(seed) {
  const tiles = new Uint8Array(W * H);
  const flags = new Uint8Array(W * H);
  const rng = new RNG(seed);
  const set = (x, y, t) => { tiles[y * W + x] = t; };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = y - GROUND; // rows below the grass row
      let t;
      if (y < GROUND) t = T.AIR;
      else if (x === 0 || x === W - 1) t = T.EDGE;
      else if (d >= MINE_DEPTH) t = T.HARD;
      else if (d === 0) t = T.GRASS;
      else if (d < DIRT_DEPTH) {
        // soil, with stone boulders that get more common with depth
        t = noise2(x, y, 4, seed + 11) > 0.8 - d * 0.007 ? T.STONE : T.DIRT;
      } else {
        t = noise2(x, y, 5, seed + 23) > 0.86 ? T.DIRT : T.STONE;
      }
      // caves: open pockets below the first dozen rows
      if (t !== T.EDGE && t !== T.HARD && d > 12) {
        const n = noise2(x, y, 7, seed + 37) * 0.65 + noise2(x, y, 3, seed + 41) * 0.35;
        if (n > 0.74 - Math.min(0.06, d * 0.0006)) t = T.AIR;
      }
      set(x, y, t);
    }
  }

  // ore veins (random walks through solid ground)
  for (const v of VEINS) {
    for (let i = 0; i < v.count; i++) {
      let x = rng.int(1, W - 2), y = GROUND + rng.int(v.from, v.to);
      const len = rng.int(v.len[0], v.len[1]);
      for (let k = 0; k < len; k++) {
        const cur = tiles[y * W + x];
        if (cur === T.DIRT || cur === T.STONE) set(x, y, v.tile);
        if (rng.chance(0.5)) x += rng.chance(0.5) ? 1 : -1; else y += rng.chance(0.5) ? 1 : -1;
        x = Math.max(1, Math.min(W - 2, x));
        y = Math.max(GROUND + v.from, Math.min(GROUND + v.to, y));
      }
    }
  }

  // the old shaft: a hole through the grass with 4 ladders, and a friendly coal seam beside it
  for (let y = GROUND; y < GROUND + 4; y++) {
    set(SHAFT_X, y, T.AIR);
    flags[y * W + SHAFT_X] |= FLAG_LADDER;
  }
  set(SHAFT_X, GROUND + 4, T.DIRT);
  set(SHAFT_X + 2, GROUND + 3, T.COAL);
  set(SHAFT_X + 2, GROUND + 4, T.COAL);
  set(SHAFT_X - 2, GROUND + 5, T.COAL);
  set(SHAFT_X + 1, GROUND + 9, T.COPPER);

  return { tiles, flags };
}
