// Deepward pixel art, all generated in code at boot. 16×16 tiles, crisp scaling.
import { T, TS, ORES, W, GROUND, SHAFT_X } from './data.js?v=4';
import { RNG } from './rng.js?v=4';

const VARIANTS = 4;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const px = (g, x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

// ---- palettes ----
const DIRT = { base: '#6b4428', dark: '#56351f', light: '#82573a', peb: '#9a7656' };
const STONE = { base: '#5b5f6b', dark: '#474a55', light: '#727786', peb: '#8a8f9c' };
const EDGE = { base: '#2a2733', dark: '#1d1b24', light: '#3a3646', peb: '#4c4560' };
const DEEP = { base: '#3b3550', dark: '#2a2540', light: '#4d4666', peb: '#6a5f8a' };

function speckle(g, pal, rng, ox, oy) {
  px(g, ox, oy, pal.base, TS, TS);
  for (let i = 0; i < 26; i++) px(g, ox + rng.int(0, 15), oy + rng.int(0, 15), rng.chance(0.5) ? pal.dark : pal.light);
  for (let i = 0; i < 3; i++) {
    const x = ox + rng.int(1, 13), y = oy + rng.int(1, 13);
    px(g, x, y, pal.peb, 2, 1); px(g, x, y + 1, pal.dark, 2, 1);
  }
}
function cracks(g, pal, rng, ox, oy) {
  for (let i = 0; i < 2; i++) {
    let x = rng.int(2, 13), y = rng.int(2, 13);
    for (let k = 0; k < 4; k++) { px(g, ox + x, oy + y, pal.dark); x += rng.int(-1, 1); y += 1; if (y > 15) break; }
  }
}
function nuggets(g, ore, rng, ox, oy) {
  const o = ORES[ore];
  const spots = [[3, 3], [9, 2], [5, 9], [11, 8], [2, 12], [10, 12]];
  for (const [sx, sy] of spots) {
    if (rng.chance(0.15)) continue;
    const x = ox + sx + rng.int(-1, 1), y = oy + sy + rng.int(-1, 1);
    px(g, x, y, o.color, 3, 2); px(g, x + 1, y - 1, o.color, 1, 1); px(g, x, y + 2, '#00000055', 3, 1);
    px(g, x, y, o.shine);
  }
}

// Atlas: key -> [canvas, sx, sy]
export const art = { tiles: {}, wall: {}, sprites: {}, ready: false };

function tileSheet() {
  const keys = [];
  const add = (key, draw) => keys.push([key, draw]);
  for (let v = 0; v < VARIANTS; v++) {
    add(`dirt${v}`, (g, r, x, y) => speckle(g, DIRT, r, x, y));
    add(`stone${v}`, (g, r, x, y) => { speckle(g, STONE, r, x, y); cracks(g, STONE, r, x, y); });
    add(`edge${v}`, (g, r, x, y) => { speckle(g, EDGE, r, x, y); cracks(g, EDGE, r, x, y); });
    add(`hard${v}`, (g, r, x, y) => {
      speckle(g, EDGE, r, x, y);
      for (let i = 0; i < 4; i++) px(g, x + r.int(1, 14), y + r.int(1, 14), '#6a3f7a');
    });
    add(`grass${v}`, (g, r, x, y) => {
      speckle(g, DIRT, r, x, y);
      px(g, x, y, '#4f8a2f', TS, 4); px(g, x, y + 4, '#3d6e24', TS, 1);
      for (let i = 0; i < TS; i++) if (r.chance(0.45)) px(g, x + i, y + 4, '#4f8a2f', 1, r.int(1, 2));
      for (let i = 0; i < 6; i++) px(g, x + r.int(0, 15), y, '#76b845');
      for (let i = 0; i < 4; i++) px(g, x + r.int(0, 15), y - 0, '#9bd65e');
    });
    add(`deep${v}`, (g, r, x, y) => {
      speckle(g, DEEP, r, x, y); cracks(g, DEEP, r, x, y);
      for (let i = 0; i < 3; i++) px(g, x + r.int(1, 14), y + r.int(1, 14), '#8a7ab8');
    });
    for (const ore of Object.keys(ORES)) {
      add(`${ore}_dirt${v}`, (g, r, x, y) => { speckle(g, DIRT, r, x, y); nuggets(g, ore, r, x, y); });
      add(`${ore}_stone${v}`, (g, r, x, y) => { speckle(g, STONE, r, x, y); nuggets(g, ore, r, x, y); });
      add(`${ore}_deep${v}`, (g, r, x, y) => { speckle(g, DEEP, r, x, y); nuggets(g, ore, r, x, y); });
    }
    add(`gravel${v}`, (g, r, x, y) => {
      px(g, x, y, '#2a1c14', TS, TS);
      for (let i = 0; i < 22; i++) {
        const gx = x + r.int(0, 13), gy = y + r.int(0, 13), sz = r.int(2, 3);
        px(g, gx, gy, r.chance(0.5) ? '#8a7866' : '#a08c76', sz, sz);
        px(g, gx, gy + sz - 1, '#5a4a3c', sz, 1);
        px(g, gx, gy, '#c4b29a');
      }
    });
    add(`boulder${v}`, (g, r, x, y) => {
      px(g, x, y, '#1c1720', TS, TS);
      const cx = x + 8, cy = y + 8;
      for (let yy = 0; yy < TS; yy++) for (let xx = 0; xx < TS; xx++) {
        const d = Math.hypot(xx - 7.5, yy - 8) + (r.next() * 0.6);
        if (d < 7.4) px(g, x + xx, y + yy, d < 5 ? '#7a7f8c' : '#5e6270');
      }
      px(g, cx - 4, cy - 4, '#a4a9b6', 3, 2); px(g, cx - 3, cy - 5, '#c0c4ce', 2, 1);
      px(g, cx - 1, cy + 2, '#4a4d58', 4, 1); px(g, cx + 2, cy, '#4a4d58', 1, 3);
    });
    for (const b of ['dirt', 'stone', 'deep']) add(`oil_${b}${v}`, (g, r, x, y) => {
      speckle(g, b === 'dirt' ? DIRT : b === 'stone' ? STONE : DEEP, r, x, y);
      for (let yy = 3; yy < 13; yy++) for (let xx = 3; xx < 13; xx++) {
        const d = Math.hypot(xx - 7.5, yy - 8) + r.next() * 0.8;
        if (d < 4.8) px(g, x + xx, y + yy, d < 2.5 ? '#ffcf5a' : d < 3.8 ? '#e8932e' : '#8a4a14');
      }
      px(g, x + 6, y + 5, '#fff2c0', 2, 1);
    });
    add(`walldirt${v}`, (g, r, x, y) => { speckle(g, DIRT, r, x, y); });
    add(`wallstone${v}`, (g, r, x, y) => { speckle(g, STONE, r, x, y); cracks(g, STONE, r, x, y); });
    add(`walldeep${v}`, (g, r, x, y) => { speckle(g, DEEP, r, x, y); cracks(g, DEEP, r, x, y); });
  }
  const cols = 16, rows = Math.ceil(keys.length / cols);
  const c = mk(cols * TS, rows * TS), g = c.getContext('2d');
  const rng = new RNG(1234);
  keys.forEach(([key, draw], i) => {
    const x = (i % cols) * TS, y = Math.floor(i / cols) * TS;
    draw(g, rng, x, y);
    art.tiles[key] = [c, x, y];
  });
  // walls: darken those cells
  for (const k of Object.keys(art.tiles)) if (k.startsWith('wall')) {
    const [, x, y] = art.tiles[k];
    g.fillStyle = 'rgba(12,8,16,0.62)'; g.fillRect(x, y, TS, TS);
  }
}

export function tileKey(t, base, v) {
  switch (t) {
    case T.DIRT: return `dirt${v}`;
    case T.STONE: return `stone${v}`;
    case T.EDGE: return `edge${v}`;
    case T.HARD: return `hard${v}`;
    case T.GRASS: return `grass${v}`;
    case T.DEEP: return `deep${v}`;
    case T.GRAVEL: return `gravel${v}`;
    case T.BOULDER: return `boulder${v}`;
    case T.OIL: return `oil_${base}${v}`;
    case T.COAL: return `coal_${base}${v}`;
    case T.COPPER: return `copper_${base}${v}`;
    case T.IRON: return `iron_${base}${v}`;
    case T.SILVER: return `silver_${base}${v}`;
    case T.GOLD: return `gold_${base}${v}`;
  }
  return null;
}

// ---- sprites from pixel strings ----
const PAL = {
  Y: '#f2c230', y: '#c4921c', L: '#fffbe0', S: '#f0b48a', s: '#c98a63', E: '#2a1a14',
  B: '#3a6fb0', b: '#27507f', R: '#b0413a', K: '#3a2a20', P: '#8a5a2b', M: '#aab3bd', m: '#6f7882',
  G: '#4f8a2f', W: '#8a5a2b', w: '#b07a3c', O: '#7a5230', o: '#5a3a1e', X: '#e2ad2e',
};
function sprite(rows) {
  const c = mk(16, 16), g = c.getContext('2d');
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const k = row[x]; if (k !== '.') px(g, x, y, PAL[k]); } });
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
  // ladder (transparent background)
  const lad = mk(16, 16), lg = lad.getContext('2d');
  px(lg, 3, 0, '#7a4f26', 2, 16); px(lg, 11, 0, '#7a4f26', 2, 16);
  px(lg, 4, 0, '#9a6a36', 1, 16); px(lg, 12, 0, '#9a6a36', 1, 16);
  for (let y = 2; y < 16; y += 5) { px(lg, 5, y, '#b07a3c', 6, 1); px(lg, 5, y + 1, '#6a4220', 6, 1); }
  s.ladder = lad;
  s.lantern = sprite([
    '................', '................', '................', '.......oo.......',
    '......o..o......', '.....oooooo.....', '.....oLLLLo.....', '.....oLXXLo.....',
    '.....oLXXLo.....', '.....oLLLLo.....', '.....oooooo.....', '......oooo......',
    '................', '................', '................', '................',
  ]);
  // backpack sack (dropped pack marker)
  s.pack = sprite([
    '................', '................', '................', '................',
    '.......oo.......', '......o..o......', '.....OOOOOO.....', '....OwwwwwwO....',
    '...OwwOOOOwwO...', '...OwwOXXOwwO...', '...OwwOOOOwwO...', '...OwwwwwwwwO...',
    '...OwwwwwwwwO...', '....OOOOOOOO....', '................', '................',
  ]);
  s.coin = sprite([
    '................', '................', '................', '................',
    '......XXXX......', '.....XyyyyX.....', '....XyXXXXyX....', '....XyXyyXyX....',
    '....XyXyyXyX....', '....XyXXXXyX....', '.....XyyyyX.....', '......XXXX......',
  ]);
  for (const ore of Object.keys(ORES)) {
    const c = mk(8, 8), g = c.getContext('2d'), o = ORES[ore];
    px(g, 2, 2, o.color, 4, 4); px(g, 1, 3, o.color, 6, 2); px(g, 3, 1, o.color, 2, 6);
    px(g, 2, 2, o.shine, 2, 1); px(g, 2, 6, '#00000066', 4, 1);
    s['ore_' + ore] = c;
  }
  s.surface = buildSurface();
  art.ready = true;
}

// The village above the mine, pre-rendered once: sky band is drawn separately (it's huge).
function buildSurface() {
  const c = mk(W * TS, GROUND * TS), g = c.getContext('2d');
  const r = new RNG(77);
  const groundY = GROUND * TS;
  // far hills
  g.fillStyle = '#2c3350';
  for (let x = 0; x < c.width; x++) {
    const h = 26 + Math.round(10 * Math.sin(x / 37) + 6 * Math.sin(x / 13 + 1));
    g.fillRect(x, groundY - h, 1, h);
  }
  g.fillStyle = '#3b3f5e';
  for (let x = 0; x < c.width; x++) {
    const h = 14 + Math.round(6 * Math.sin(x / 23 + 2) + 3 * Math.sin(x / 7));
    g.fillRect(x, groundY - h, 1, h);
  }
  // pine silhouettes
  for (let i = 0; i < 26; i++) {
    const x = r.int(0, c.width), h = r.int(10, 20);
    g.fillStyle = '#243a2e';
    for (let k = 0; k < h; k++) { const wd = Math.max(1, Math.round((k / h) * 7)); g.fillRect(x - (wd >> 1), groundY - h + k, wd, 1); }
  }
  // houses: [x in tiles, width tiles, height px, wall, roof, label]
  const houses = [
    [3, 4, 34, '#7a5a44', '#8e3b2f'],
    [9, 5, 40, '#8a6a48', '#4a5a7a'],   // the shop
    [15, 4, 30, '#6e5640', '#8e3b2f'],
    [30, 5, 38, '#7f6046', '#5a4a6e'],  // workshop
    [37, 4, 32, '#735a42', '#8e3b2f'],
    [42, 4, 28, '#6a5240', '#4a5a7a'],
  ];
  for (const [tx, tw, hh, wall, roof] of houses) {
    const x = tx * TS, wd = tw * TS, y = groundY - hh;
    px(g, x, y, wall, wd, hh);
    for (let yy = y + 3; yy < groundY; yy += 4) px(g, x, yy, '#00000022', wd, 1); // planks
    // roof
    for (let k = 0; k < 12; k++) px(g, x - 3 + k, y - 12 + k, roof, wd + 6 - 2 * k, 1);
    for (let k = 0; k < 12; k++) px(g, x - 3 + k, y - 12 + k, '#00000033', 1, 1);
    // windows: warm lit
    const n = Math.max(1, Math.floor(wd / 22));
    for (let i = 0; i < n; i++) {
      const wx = x + 6 + i * Math.floor((wd - 12) / n), wy = y + 8;
      px(g, wx, wy, '#3a2a20', 8, 8); px(g, wx + 1, wy + 1, '#ffcf6a', 6, 6); px(g, wx + 4, wy + 1, '#3a2a20', 1, 6); px(g, wx + 1, wy + 4, '#3a2a20', 6, 1);
    }
    // door
    px(g, x + wd - 14, groundY - 14, '#3a2418', 8, 14); px(g, x + wd - 8, groundY - 7, '#e2ad2e');
  }
  // shop sign
  px(g, 9 * TS + 22, groundY - 40 - 2, '#3a2418', 34, 9); px(g, 9 * TS + 23, groundY - 41, '#d8b26a', 32, 7);
  for (let i = 0; i < 5; i++) px(g, 9 * TS + 27 + i * 5, groundY - 39, '#3a2418', 3, 3);
  // headframe over the shaft (the mine's wooden A-frame with a wheel)
  const hx = SHAFT_X * TS + 8;
  for (let k = 0; k < 58; k++) {
    px(g, hx - 18 + Math.floor(k * 0.28), groundY - k, '#5a3a1e', 3, 1);
    px(g, hx + 16 - Math.floor(k * 0.28), groundY - k, '#5a3a1e', 3, 1);
  }
  for (let y = groundY - 50; y < groundY; y += 12) px(g, hx - 15 + Math.floor((groundY - y) * 0.28) - 1, y, '#7a5230', 30 - Math.floor((groundY - y) * 0.56) + 2, 2);
  // wheel
  const wy = groundY - 60;
  for (let a = 0; a < 40; a++) { const t = (a / 40) * Math.PI * 2; px(g, Math.round(hx + Math.cos(t) * 8), Math.round(wy + Math.sin(t) * 8), '#3a2a20', 2, 2); }
  px(g, hx - 1, wy - 1, '#aab3bd', 3, 3);
  px(g, hx, wy, '#6f7882', 1, 1);
  // lamp posts
  for (const lx of [7, 20, 28, 35]) {
    px(g, lx * TS + 7, groundY - 26, '#2a2026', 2, 26);
    px(g, lx * TS + 4, groundY - 30, '#2a2026', 8, 5); px(g, lx * TS + 5, groundY - 29, '#ffd88a', 6, 3);
  }
  // fences
  for (let x = 0; x < c.width; x += 6) if (x < 2 * TS || x > 46 * TS) px(g, x, groundY - 8, '#5a3a1e', 2, 8);
  return c;
}
