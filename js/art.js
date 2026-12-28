// Deepward pixel art, all generated in code at boot. 16×16 tiles, crisp scaling.
import { T, TS, ORES, W, GROUND, SHAFT_X, TILES } from './data.js?v=30';
import { RNG } from './rng.js?v=30';

const VARIANTS = 4;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const px = (g, x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

// ---- palettes, one per layer ----
export const BASES = ['soil', 'stone', 'crystal', 'magma', 'heart', 'hollow', 'dark'];
const PAL = {
  soil:    { base: '#6b4428', dark: '#56351f', light: '#82573a', peb: '#9a7656' },
  stone:   { base: '#5b5f6b', dark: '#474a55', light: '#727786', peb: '#8a8f9c' },
  crystal: { base: '#34466a', dark: '#263452', light: '#465c86', peb: '#7ac8e8' },
  magma:   { base: '#3a2a2c', dark: '#281c1e', light: '#4e3836', peb: '#a8542a' },
  heart:   { base: '#4a2a40', dark: '#341c2e', light: '#603654', peb: '#c85a8a' },
  hollow:  { base: '#2e3a2e', dark: '#202a22', light: '#3c4a3a', peb: '#8ac89a' },
  dark:    { base: '#18161e', dark: '#0e0c12', light: '#23202a', peb: '#4a4458' },
};
const HARD = {
  soil:    { base: '#8a6a4a', dark: '#6a4e34', light: '#a4825e', peb: '#c4a27a' },   // packed clay
  stone:   { base: '#7a6f74', dark: '#5a5056', light: '#94888e', peb: '#d4c4cc' },   // granite
  crystal: { base: '#6a8ab0', dark: '#4c6a92', light: '#8ab0d4', peb: '#e8f8ff' },   // quartz
  magma:   { base: '#1e1a26', dark: '#120e18', light: '#2e2840', peb: '#6a5a9a' },   // obsidian
  heart:   { base: '#6a2a3a', dark: '#4e1a2a', light: '#86384c', peb: '#ff8aa8' },   // vein rock
  hollow:  { base: '#b8ae94', dark: '#8a826c', light: '#d4ccb0', peb: '#f0ead4' },   // old bone
  dark:    { base: '#22222c', dark: '#141420', light: '#34344a', peb: '#8a8ab8' },   // black shale
};
const EDGE = { base: '#2a2733', dark: '#1d1b24', light: '#3a3646', peb: '#4c4560' };

function speckle(g, pal, rng, ox, oy) {
  px(g, ox, oy, pal.base, TS, TS);
  for (let i = 0; i < 26; i++) px(g, ox + rng.int(0, 15), oy + rng.int(0, 15), rng.chance(0.5) ? pal.dark : pal.light);
  for (let i = 0; i < 3; i++) {
    const x = ox + rng.int(1, 13), y = oy + rng.int(1, 13);
    px(g, x, y, pal.peb, 2, 1); px(g, x, y + 1, pal.dark, 2, 1);
  }
}
function cracks(g, pal, rng, ox, oy, n = 2) {
  for (let i = 0; i < n; i++) {
    let x = rng.int(2, 13), y = rng.int(2, 13);
    for (let k = 0; k < 4; k++) { px(g, ox + x, oy + y, pal.dark); x += rng.int(-1, 1); y += 1; if (y > 15) break; }
  }
}
function rockTile(g, base, rng, x, y) {
  const pal = PAL[base];
  speckle(g, pal, rng, x, y);
  if (base !== 'soil') cracks(g, pal, rng, x, y);
  if (base === 'crystal') for (let i = 0; i < 2; i++) { const a = x + rng.int(2, 12), b = y + rng.int(2, 12); px(g, a, b, '#9ae0ff', 1, 2); px(g, a, b, '#e8fbff'); }
  if (base === 'magma') for (let i = 0; i < 3; i++) px(g, x + rng.int(1, 14), y + rng.int(1, 14), '#6a2a22');
  if (base === 'heart') for (let i = 0; i < 3; i++) px(g, x + rng.int(1, 14), y + rng.int(1, 14), '#ff9ac0');
  if (base === 'hollow') { // pale root threads
    let a = x + rng.int(1, 14), b = y;
    for (let k = 0; k < 16; k++) { px(g, a, b + k, k % 5 === 2 ? '#a8f0c0' : '#5a7a5a'); if (rng.chance(0.35)) a = Math.max(x, Math.min(x + 15, a + rng.int(-1, 1))); }
  }
}
function hardTile(g, base, rng, x, y) {
  const pal = HARD[base];
  speckle(g, pal, rng, x, y);
  cracks(g, pal, rng, x, y, 3);
  px(g, x, y, pal.light, TS, 1); px(g, x, y + TS - 1, pal.dark, TS, 1);
  px(g, x, y, pal.light, 1, TS); px(g, x + TS - 1, y, pal.dark, 1, TS);
}
function nuggets(g, ore, rng, ox, oy) {
  const o = ORES[ore];
  const spots = [[3, 3], [9, 2], [5, 9], [11, 8], [2, 12], [10, 12]];
  for (const [sx, sy] of spots) {
    if (rng.chance(0.15)) continue;
    const x = ox + sx + rng.int(-1, 1), y = oy + sy + rng.int(-1, 1);
    if (ore === 'crystal' || ore === 'heart') { // crystals: pointed shards
      px(g, x + 1, y - 2, o.color, 1, 5); px(g, x, y, o.color, 3, 2); px(g, x + 1, y - 2, o.shine, 1, 2); px(g, x, y + 2, '#00000055', 3, 1);
    } else {
      px(g, x, y, o.color, 3, 2); px(g, x + 1, y - 1, o.color, 1, 1); px(g, x, y + 2, '#00000055', 3, 1); px(g, x, y, o.shine);
    }
  }
}

// Atlas: key -> [canvas, sx, sy]
export const art = { tiles: {}, sprites: {}, ready: false };

function tileSheet() {
  const keys = [];
  const add = (key, draw) => keys.push([key, draw]);
  for (let v = 0; v < VARIANTS; v++) {
    for (const b of BASES) {
      add(`rock_${b}${v}`, (g, r, x, y) => rockTile(g, b, r, x, y));
      add(`wall_${b}${v}`, (g, r, x, y) => rockTile(g, b, r, x, y));
      add(`hard_${b}${v}`, (g, r, x, y) => hardTile(g, b, r, x, y));
      add(`oil_${b}${v}`, (g, r, x, y) => {
        rockTile(g, b, r, x, y);
        for (let yy = 3; yy < 13; yy++) for (let xx = 3; xx < 13; xx++) {
          const d = Math.hypot(xx - 7.5, yy - 8) + r.next() * 0.8;
          if (d < 4.8) px(g, x + xx, y + yy, d < 2.5 ? '#ffcf5a' : d < 3.8 ? '#e8932e' : '#8a4a14');
        }
        px(g, x + 6, y + 5, '#fff2c0', 2, 1);
      });
      add(`crate_${b}${v}`, (g, r, x, y) => {
        rockTile(g, b, r, x, y);
        px(g, x + 2, y + 3, '#5a3a1e', 12, 11); px(g, x + 3, y + 4, '#9a6a36', 10, 9);
        px(g, x + 3, y + 8, '#5a3a1e', 10, 1); px(g, x + 7, y + 4, '#5a3a1e', 2, 9);
        px(g, x + 7, y + 7, '#ffd24a', 2, 3); px(g, x + 3, y + 4, '#c08a4a', 10, 1);
      });
      add(`page_${b}${v}`, (g, r, x, y) => {
        rockTile(g, b, r, x, y);
        // a rolled page tied with red string
        px(g, x + 3, y + 5, '#3a2a20', 11, 7); px(g, x + 4, y + 5, '#f2e2b8', 9, 6);
        px(g, x + 3, y + 6, '#d8c08a', 1, 4); px(g, x + 13, y + 6, '#d8c08a', 1, 4);
        px(g, x + 5, y + 7, '#a08a60', 6, 1); px(g, x + 5, y + 9, '#a08a60', 5, 1);
        px(g, x + 8, y + 5, '#c0403a', 1, 6); px(g, x + 4, y + 5, '#fffbe0', 9, 1);
      });
      add(`gate_${b}${v}`, (g, r, x, y) => {
        speckle(g, EDGE, r, x, y);
        for (let k = 0; k < 16; k += 4) px(g, x, y + k + (v % 2) * 2, '#4a4060', TS, 1);
        for (let i = 0; i < 5; i++) px(g, x + r.int(1, 14), y + r.int(1, 14), PAL[b].peb);
        px(g, x, y, '#5a4e74', TS, 1);
      });
      for (const ore of Object.keys(ORES)) add(`${ore}_${b}${v}`, (g, r, x, y) => { rockTile(g, b, r, x, y); nuggets(g, ore, r, x, y); });
    }
    add(`edge${v}`, (g, r, x, y) => { speckle(g, EDGE, r, x, y); cracks(g, EDGE, r, x, y); });
    add(`grass${v}`, (g, r, x, y) => {
      speckle(g, PAL.soil, r, x, y);
      px(g, x, y, '#4f8a2f', TS, 4); px(g, x, y + 4, '#3d6e24', TS, 1);
      for (let i = 0; i < TS; i++) if (r.chance(0.45)) px(g, x + i, y + 4, '#4f8a2f', 1, r.int(1, 2));
      for (let i = 0; i < 6; i++) px(g, x + r.int(0, 15), y, '#76b845');
      for (let i = 0; i < 4; i++) px(g, x + r.int(0, 15), y, '#9bd65e');
    });
    add(`gravel${v}`, (g, r, x, y) => {
      px(g, x, y, '#2a1c14', TS, TS);
      for (let i = 0; i < 22; i++) {
        const gx = x + r.int(0, 13), gy = y + r.int(0, 13), sz = r.int(2, 3);
        px(g, gx, gy, r.chance(0.5) ? '#8a7866' : '#a08c76', sz, sz); px(g, gx, gy + sz - 1, '#5a4a3c', sz, 1); px(g, gx, gy, '#c4b29a');
      }
    });
    add(`cinder${v}`, (g, r, x, y) => {
      px(g, x, y, '#1a1010', TS, TS);
      for (let i = 0; i < 22; i++) {
        const gx = x + r.int(0, 13), gy = y + r.int(0, 13), sz = r.int(2, 3);
        px(g, gx, gy, r.chance(0.5) ? '#4a3434' : '#5e4040', sz, sz); px(g, gx, gy, r.chance(0.3) ? '#ff7a3a' : '#7a5050');
      }
    });
    add(`rotten${v}`, (g, r, x, y) => {
      px(g, x, y, '#1c1a12', TS, TS);
      for (let i = 0; i < 9; i++) {
        const gx = x + r.int(0, 12), gy = y + r.int(0, 14), l = r.int(3, 6);
        px(g, gx, gy, '#6a5a3a', l, 2); px(g, gx, gy, '#8a7a4a', l, 1);
      }
      for (let i = 0; i < 4; i++) px(g, x + r.int(1, 14), y + r.int(1, 14), '#8ae0a0');
    });
    add(`dust${v}`, (g, r, x, y) => {
      px(g, x, y, '#0c0b10', TS, TS);
      for (let i = 0; i < 30; i++) { const gx = x + r.int(0, 14), gy = y + r.int(0, 14); px(g, gx, gy, r.chance(0.5) ? '#2e2c38' : '#3a3846', 2, 2); }
    });
    add(`shards${v}`, (g, r, x, y) => {
      px(g, x, y, '#141a2e', TS, TS);
      for (let i = 0; i < 12; i++) {
        const gx = x + r.int(0, 13), gy = y + r.int(2, 13);
        px(g, gx, gy - 2, '#5a8ac0', 2, 4); px(g, gx, gy - 2, '#bfeaff', 1, 2);
      }
    });
    add(`boulder${v}`, (g, r, x, y) => {
      px(g, x, y, '#1c1720', TS, TS);
      for (let yy = 0; yy < TS; yy++) for (let xx = 0; xx < TS; xx++) {
        const d = Math.hypot(xx - 7.5, yy - 8) + (r.next() * 0.6);
        if (d < 7.4) px(g, x + xx, y + yy, d < 5 ? '#7a7f8c' : '#5e6270');
      }
      const cx = x + 8, cy = y + 8;
      px(g, cx - 4, cy - 4, '#a4a9b6', 3, 2); px(g, cx - 3, cy - 5, '#c0c4ce', 2, 1);
      px(g, cx - 1, cy + 2, '#4a4d58', 4, 1); px(g, cx + 2, cy, '#4a4d58', 1, 3);
    });
    add(`lava${v}`, (g, r, x, y) => {
      px(g, x, y, '#c8300e', TS, TS);
      for (let i = 0; i < 30; i++) px(g, x + r.int(0, 15), y + r.int(0, 15), r.chance(0.5) ? '#ff7a1e' : '#9a1e0a', r.int(1, 3), 1);
      for (let i = 0; i < 5; i++) px(g, x + r.int(1, 13), y + r.int(1, 13), '#ffd24a', 2, 1);
    });
  }
  const cols = 16, rows = Math.ceil(keys.length / cols);
  const c = mk(cols * TS, rows * TS), g = c.getContext('2d');
  const rng = new RNG(1234);
  keys.forEach(([key, draw], i) => {
    const x = (i % cols) * TS, y = Math.floor(i / cols) * TS;
    draw(g, rng, x, y);
    art.tiles[key] = [c, x, y];
  });
  // background walls: darken those cells
  for (const k of Object.keys(art.tiles)) if (k.startsWith('wall_')) {
    const [, x, y] = art.tiles[k];
    g.fillStyle = 'rgba(12,8,16,0.62)'; g.fillRect(x, y, TS, TS);
  }
}

const HARD_TILES = new Set([T.CLAY, T.GRANITE, T.QUARTZ, T.OBSID, T.VEIN, T.BONE, T.SHALE]);
const ROCK_TILES = new Set([T.DIRT, T.STONE, T.CRYS, T.BASALT, T.HROCK, T.ROOTROCK, T.DARK]);
export function tileKey(t, base, v) {
  if (ROCK_TILES.has(t)) return `rock_${base}${v}`;
  if (HARD_TILES.has(t)) return `hard_${base}${v}`;
  switch (t) {
    case T.EDGE: case T.BEDROCK: return `edge${v}`;
    case T.GRASS: return `grass${v}`;
    case T.GATE: return `gate_${base}${v}`;
    case T.GRAVEL: return `gravel${v}`;
    case T.BOULDER: return `boulder${v}`;
    case T.SHARDS: return `shards${v}`;
    case T.CINDER: return `cinder${v}`;
    case T.ROTTEN: return `rotten${v}`;
    case T.DUST: return `dust${v}`;
    case T.OIL: return `oil_${base}${v}`;
    case T.CRATE: return `crate_${base}${v}`;
    case T.PAGE: return `page_${base}${v}`;
    case T.LAVA: return `lava${v}`;
  }
  const ore = TILES[t] && TILES[t].ore;
  if (ore) return `${ore}_${base}${v}`;
  return null;
}

// ---- sprites from pixel strings ----
const SPAL = {
  Y: '#f2c230', y: '#c4921c', L: '#fffbe0', S: '#f0b48a', s: '#c98a63', E: '#2a1a14',
  B: '#3a6fb0', b: '#27507f', R: '#b0413a', K: '#3a2a20', P: '#8a5a2b', M: '#aab3bd', m: '#6f7882',
  G: '#4f8a2f', W: '#8a5a2b', w: '#b07a3c', O: '#7a5230', o: '#5a3a1e', X: '#e2ad2e',
};
function sprite(rows) {
  const c = mk(16, 16), g = c.getContext('2d');
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const k = row[x]; if (k !== '.') px(g, x, y, SPAL[k]); } });
  return c;
}
const HEAD = [
  '................',
  '.....YYYYY......',
  '....YYYYYYYL....',
  '....yyyyyyyy....',
  '.....SSSSSS.....',
  '.....SSSSES.....',
  '.....sSSSSs.....',
];
const BODY_IDLE = [
  '....RBBBBBBR....',
  '...SRBBBBBBRS...',
  '...S.BBBBBB.S...',
  '.....BBBBBB.....',
  '.....bb..bb.....',
  '.....BB..BB.....',
  '.....BB..BB.....',
  '....KKK..KKK....',
  '................',
];
const BODY_WALK1 = [
  '....RBBBBBBR....',
  '...SRBBBBBBRS...',
  '...S.BBBBBB.S...',
  '.....BBBBBB.....',
  '.....bb..bb.....',
  '....BB....BB....',
  '...BB......BB...',
  '..KKK......KKK..',
  '................',
];
const BODY_WALK2 = [
  '....RBBBBBBR....',
  '...SRBBBBBBRS...',
  '...S.BBBBBB.S...',
  '.....BBBBBB.....',
  '.....bbbbbb.....',
  '......BBBB......',
  '......BBBB......',
  '.....KKKKKK.....',
  '................',
];
const BODY_CLIMB1 = [
  '..S.RBBBBBBR....',
  '..SSRBBBBBBR....',
  '.....BBBBBB.S...',
  '.....BBBBBB.S...',
  '.....bb..bb.....',
  '.....BB..BB.....',
  '.....BB...KK....',
  '....KKK.........',
  '................',
];
const BODY_CLIMB2 = [
  '....RBBBBBBR.S..',
  '....RBBBBBBRSS..',
  '...S.BBBBBB.....',
  '...S.BBBBBB.....',
  '.....bb..bb.....',
  '.....BB..BB.....',
  '....KK...BB.....',
  '.........KKK....',
  '................',
];
const BODY_FALL = [
  '..SSRBBBBBBRSS..',
  '..S..BBBBBB..S..',
  '.....BBBBBB.....',
  '.....BBBBBB.....',
  '.....bb..bb.....',
  '....BB....BB....',
  '....KK....KK....',
  '................',
  '................',
];
const PICK_UP = [
  '...........MMM..',
  '..........M..m..',
  '...........P....',
  '..........P.....',
  '.........P......',
  '................',
];
const PICK_DOWN = [
  '..........PPPPM.',
  '..............M.',
  '..............m.',
];

export function buildArt() {
  tileSheet();
  const s = art.sprites;
  s.idle = sprite([...HEAD, ...BODY_IDLE]);
  s.walk1 = sprite([...HEAD, ...BODY_WALK1]);
  s.walk2 = sprite([...HEAD, ...BODY_WALK2]);
  s.climb1 = sprite([...HEAD, ...BODY_CLIMB1]);
  s.climb2 = sprite([...HEAD, ...BODY_CLIMB2]);
  s.fall = sprite([...HEAD, ...BODY_FALL]);
  s.pickUp = sprite(PICK_UP);
  s.pickDown = sprite(['', '', '', '', '', '', '', ...PICK_DOWN]);
  s.lantern = sprite([
    '................', '................', '................', '.......oo.......',
    '......o..o......', '.....oooooo.....', '.....oLLLLo.....', '.....oLXXLo.....',
    '.....oLXXLo.....', '.....oLLLLo.....', '.....oooooo.....', '......oooo......',
    '................', '................', '................', '................',
  ]);
  s.heart = buildHeart();
  s.lampCold = buildFirstLamp(false);
  s.lampLit = buildFirstLamp(true);
  s.mole = sprite([
    '................', '................', '................', '................', '................',
    '.....oooooo.....', '....oooooooo....', '...oKKooooKKo...', '...oKLooooLKo...', '..ooooooooooooR.',
    '..oooooooooooRR.', '..oooooooooooo..', '...oooooooooo...', '...ww.oooo.ww...', '................', '................',
  ]);
  s.tobb = sprite(['................', '................', '................', '................', '......LLLL......', '.....LSSSSL.....', '.....SESSES.....', '.....SSSSSS.....', '.....LLLLLL.....', '......LLLL......', '.....mmmmmm.....', '....mmmmmmmm....', '....mmmmmmmm....', '.....mm..mm.....', '.....mm..mm.....', '.....KK..KK.....']);
  s.pip = sprite(['................', '................', '................', '................', '................', '................', '......XXXX......', '.....XSSSSX.....', '.....SESSES.....', '.....SSSSSS.....', '......GGGG......', '.....GGGGGG.....', '.....GGGGGG.....', '......B..B......', '......B..B......', '......K..K......']);
  s.brann = sprite(['................', '................', '................', '.....RRRRRR.....', '.....SSSSSS.....', '.....SESSES.....', '.....SSSSSS.....', '.....EEEEEE.....', '......EEEE......', '....SooooooS....', '....SooooooS....', '.....oooooo.....', '.....oooooo.....', '.....BB..BB.....', '.....BB..BB.....', '.....KK..KK.....']);
  s.cat = sprite([
    '................', '................', '................', '................', '................', '................',
    '...X.....X......', '...XX...XX......', '...XXXXXXX......', '...XEXXXEX......', '...XXXXXXX...X..',
    '....XXXXX....X..', '...XXXXXXXXXX...', '...XXXXXXXXXX...', '...XX.XX.XX.....', '................',
  ]);
  art.ready = true;
}

// The Heart: a 48×48 glowing stone drawn once, cut into its 3×3 tiles at render time.
function buildHeart() {
  const c = mk(48, 48), g = c.getContext('2d');
  const r = new RNG(9);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const dx = (x - 23.5) / 22, dy = (y - 25) / 22;
    // a rough heart-ish gem: two lobes and a point
    const lobe = Math.min(Math.hypot(dx + 0.38, dy + 0.25), Math.hypot(dx - 0.38, dy + 0.25));
    const inside = lobe < 0.55 || (dy > -0.25 && Math.abs(dx) < 0.95 - (dy + 0.25) * 0.95);
    if (!inside) { px(g, x, y, '#2a1420'); continue; }
    const shade = 0.5 + 0.5 * Math.sin(x * 0.4 + y * 0.3) * 0.3 + r.next() * 0.15 - dy * 0.3;
    px(g, x, y, shade > 0.75 ? '#ff6a8a' : shade > 0.5 ? '#e02a5a' : '#a01a40');
  }
  for (let i = 0; i < 30; i++) px(g, r.int(8, 40), r.int(8, 40), '#ffc0d4');
  px(g, 12, 10, '#ffe8f0', 5, 2); px(g, 11, 12, '#ffe8f0', 2, 3);
  return c;
}

// The First Lamp: a huge old iron lamp, 48×48, cold until it is fed sunstone.
function buildFirstLamp(lit) {
  const c = mk(48, 48), g = c.getContext('2d');
  const r = new RNG(21);
  const iron = '#3a3644', ironL = '#5a5468', ironD = '#24202c';
  px(g, 0, 0, '#0c0b10', 48, 48);
  // ring + cap
  px(g, 20, 0, ironL, 8, 2); px(g, 21, 2, iron, 6, 3);
  px(g, 10, 5, iron, 28, 4); px(g, 10, 5, ironL, 28, 1); px(g, 10, 8, ironD, 28, 1);
  // glass globe
  for (let y = 9; y < 37; y++) for (let x = 8; x < 40; x++) {
    const dx = (x - 23.5) / 16, dy = (y - 23) / 14;
    const d = Math.hypot(dx, dy);
    if (d > 1) continue;
    let col;
    if (lit) col = d < 0.35 ? '#fffbe0' : d < 0.6 ? '#ffe070' : d < 0.85 ? '#f0b030' : '#c07a20';
    else col = d < 0.5 ? '#2a2a3a' : '#1e1e2a';
    px(g, x, y, col);
  }
  if (!lit) for (let i = 0; i < 6; i++) px(g, r.int(18, 29), r.int(26, 32), '#6a3a22'); // a few cold embers
  px(g, 13, 13, lit ? '#ffffff' : '#4a4a60', 3, 2); px(g, 12, 15, lit ? '#ffffff' : '#4a4a60', 2, 4);
  // iron bars over the glass
  for (const x of [15, 23, 31]) px(g, x, 9, iron, 2, 28);
  // base
  px(g, 8, 37, iron, 32, 4); px(g, 8, 37, ironL, 32, 1); px(g, 12, 41, iron, 24, 4); px(g, 6, 45, ironD, 36, 3);
  return c;
}

// The village above the mine. It grows as you upgrade: each branch adds a building.
// built = { smithy, lamps, store, workshop, shrine, smelter, rig, waystone, lit }
export function buildSurface(built = {}) {
  const c = mk(W * TS, GROUND * TS), g = c.getContext('2d');
  const r = new RNG(77);
  const groundY = GROUND * TS;
  g.fillStyle = '#2c3350';
  for (let x = 0; x < c.width; x++) { const h = 26 + Math.round(10 * Math.sin(x / 37) + 6 * Math.sin(x / 13 + 1)); g.fillRect(x, groundY - h, 1, h); }
  g.fillStyle = '#3b3f5e';
  for (let x = 0; x < c.width; x++) { const h = 14 + Math.round(6 * Math.sin(x / 23 + 2) + 3 * Math.sin(x / 7)); g.fillRect(x, groundY - h, 1, h); }
  for (let i = 0; i < 22; i++) {
    const x = r.int(0, c.width), h = r.int(10, 20);
    g.fillStyle = '#243a2e';
    for (let k = 0; k < h; k++) { const wd = Math.max(1, Math.round((k / h) * 7)); g.fillRect(x - (wd >> 1), groundY - h + k, wd, 1); }
  }
  const lit = built.lit;
  // Chapter 2: new homes climb the hill, one per island lit below
  const HILL = [[17, 14], [26, 18], [14, 22], [29, 12], [19, 26], [24, 30]];
  for (let k = 0; k < Math.min(built.town || 0, HILL.length); k++) {
    const [tx, up] = HILL[k], x = tx * TS + 4, wd = 18 + (k % 2) * 6, hh = 14, y = groundY - up - hh;
    px(g, x, y, ['#5a4a5a', '#4a4a62', '#5a4a44'][k % 3], wd, hh + up);
    for (let q = 0; q < 7; q++) px(g, x - 2 + q, y - 7 + q, ['#6a3a3a', '#3a4a6a', '#5a5a3a'][k % 3], wd + 4 - 2 * q, 1);
    px(g, x + 4, y + 4, '#ffe08a', 4, 4); if (wd > 20) px(g, x + 14, y + 4, '#ffe08a', 4, 4);
  }
  const house = (tx, tw, hh, wall, roof, lights = true) => {
    const x = tx * TS, wd = tw * TS, y = groundY - hh;
    px(g, x, y, wall, wd, hh);
    for (let yy = y + 3; yy < groundY; yy += 4) px(g, x, yy, '#00000022', wd, 1);
    for (let k = 0; k < 12; k++) px(g, x - 3 + k, y - 12 + k, roof, wd + 6 - 2 * k, 1);
    for (let k = 0; k < 12; k++) px(g, x - 3 + k, y - 12 + k, '#00000033', 1, 1);
    const n = Math.max(1, Math.floor(wd / 22));
    for (let i = 0; i < n; i++) {
      const wx = x + 6 + i * Math.floor((wd - 12) / n), wy = y + 8;
      px(g, wx, wy, '#3a2a20', 8, 8); px(g, wx + 1, wy + 1, lights || lit ? (lit ? '#fff0a0' : '#ffcf6a') : '#2a2430', 6, 6);
      px(g, wx + 4, wy + 1, '#3a2a20', 1, 6); px(g, wx + 1, wy + 4, '#3a2a20', 6, 1);
    }
    px(g, x + wd - 14, groundY - 14, '#3a2418', 8, 14); px(g, x + wd - 8, groundY - 7, '#e2ad2e');
    return { x, y, wd };
  };
  const sign = (x, y, col) => { px(g, x, y, '#3a2418', 14, 9); px(g, x + 1, y + 1, col, 12, 7); };
  // the old homes are always there
  house(2, 3, 30, '#7a5a44', '#8e3b2f', !!lit);
  house(35, 3, 28, '#6a5240', '#4a5a7a', !!lit);
  // the smithy (Pick): chimney and anvil sign
  if (built.smithy) { const h = house(6, 4, 36, '#6e5640', '#5a3a2e'); px(g, h.x + 8, h.y - 22, '#3a2a2a', 6, 14); sign(h.x + 22, h.y + 6, '#aab3bd'); }
  // the lamp shop (Lamp): a big hanging lamp
  if (built.lamps) { const h = house(11, 4, 32, '#8a6a48', '#8e6a2f'); px(g, h.x + h.wd / 2 - 3, h.y + 4, '#2a2026', 6, 2); px(g, h.x + h.wd / 2 - 4, h.y + 6, '#ffd88a', 8, 6); }
  // the storehouse (Pack): wide barn
  if (built.store) { const h = house(26, 5, 34, '#7f6046', '#6a2a2a'); px(g, h.x + 10, groundY - 20, '#3a2418', 20, 20); px(g, h.x + 19, groundY - 20, '#6a4a2e', 2, 20); }
  // the workshop (Gear)
  if (built.workshop) { const h = house(31, 4, 30, '#735a42', '#4a5a7a'); sign(h.x + 4, h.y + 18, '#d8b26a'); }
  // the shrine (Boons): a small glowing stone hut
  if (built.shrine) {
    const x = 16 * TS + 4, y = groundY - 26;
    px(g, x, y, '#6a6a7a', 20, 26); for (let k = 0; k < 8; k++) px(g, x - 2 + k, y - 8 + k, '#4a4a5a', 24 - 2 * k, 1);
    px(g, x + 7, y + 8, '#c8a0ff', 6, 8); px(g, x + 8, y + 9, '#f0e0ff', 4, 3);
  }
  // the smelter: brick furnace with fire
  if (built.smelter) { const x = 14 * TS + 2, y = groundY - 22; px(g, x, y, '#8a3a2a', 24, 22); for (let yy = y + 3; yy < groundY; yy += 4) px(g, x, yy, '#5a2418', 24, 1); px(g, x + 8, groundY - 9, '#ffb84a', 8, 9); px(g, x + 16, y - 14, '#5a2418', 6, 14); }
  // the drill rig: lattice tower
  if (built.rig) {
    const x = 37 * TS + 8;
    for (let k = 0; k < 64; k++) { px(g, x - 10 + Math.floor(k * 0.12), groundY - k, '#6a6a7a', 2, 1); px(g, x + 10 - Math.floor(k * 0.12), groundY - k, '#6a6a7a', 2, 1); }
    for (let yy = groundY - 60; yy < groundY; yy += 10) px(g, x - 8, yy, '#8a8a9a', 18, 1);
    px(g, x - 3, groundY - 68, '#ff5a3a', 6, 4);
  }
  // waystone: a standing stone with a rune
  if (built.waystone) { const x = 23 * TS + 4, y = groundY - 24; px(g, x, y, '#5a5e6e', 8, 24); px(g, x + 1, y - 2, '#5a5e6e', 6, 2); px(g, x + 3, y + 6, '#9ae0ff', 2, 8); }
  // headframe over the shaft
  const hx = SHAFT_X * TS + 8;
  for (let k = 0; k < 58; k++) {
    px(g, hx - 18 + Math.floor(k * 0.28), groundY - k, '#5a3a1e', 3, 1);
    px(g, hx + 16 - Math.floor(k * 0.28), groundY - k, '#5a3a1e', 3, 1);
  }
  for (let y = groundY - 50; y < groundY; y += 12) px(g, hx - 15 + Math.floor((groundY - y) * 0.28) - 1, y, '#7a5230', 30 - Math.floor((groundY - y) * 0.56) + 2, 2);
  const wy = groundY - 60;
  for (let a = 0; a < 40; a++) { const t = (a / 40) * Math.PI * 2; px(g, Math.round(hx + Math.cos(t) * 8), Math.round(wy + Math.sin(t) * 8), '#3a2a20', 2, 2); }
  px(g, hx - 1, wy - 1, lit ? '#fff0a0' : '#aab3bd', 3, 3);
  // lamp posts: dim until the Heart is broken
  for (const lx of [5, 18, 29, 34]) {
    px(g, lx * TS + 7, groundY - 26, '#2a2026', 2, 26);
    px(g, lx * TS + 4, groundY - 30, '#2a2026', 8, 5); px(g, lx * TS + 5, groundY - 29, lit ? '#fff4c0' : '#a8884a', 6, 3);
  }
  for (let x = 0; x < c.width; x += 6) if (x < TS || x > 39 * TS) px(g, x, groundY - 8, '#5a3a1e', 2, 8);
  // Heat flags: one pennant per Heat beaten, on a string between the lamp posts
  const flagCols = ['#e04848', '#ffd23a', '#6ac04a', '#3ab8e0', '#b08ae8'];
  if (built.flags) {
    const x0 = 18 * TS + 8, x1 = 29 * TS + 8, y0 = groundY - 30;
    for (let x = x0; x <= x1; x++) { const t = (x - x0) / (x1 - x0); px(g, x, Math.round(y0 + Math.sin(t * Math.PI) * 10), '#3a2a20'); }
    for (let i = 0; i < built.flags; i++) {
      const t = (i + 1) / (built.flags + 1), fx = Math.round(x0 + t * (x1 - x0)), fy = Math.round(y0 + Math.sin(t * Math.PI) * 10);
      for (let k = 0; k < 7; k++) px(g, fx - 3 + Math.floor(k / 2), fy + 1 + k, flagCols[i], 7 - k, 1);
    }
  }
  // after the First Lamp: a small sun-lamp on top of the headframe
  if (built.sun) { px(g, hx - 3, wy - 14, '#3a3644', 7, 2); px(g, hx - 2, wy - 12, '#ffe070', 5, 5); px(g, hx - 1, wy - 11, '#fffbe0', 3, 3); }
  return c;
}
