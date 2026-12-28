// Deepward Chapter 3 — draws the valley (top-down pixel tiles, seasons, frost) onto the shared canvas.
import { VW, VH, SEASON_LEN } from './valley-data.js?v=30';
import { HOME, HILL, idx, staffing, helperAt, seasonOf } from './valley.js?v=30';
import { personIcon } from './icons.js?v=30';

const TS = 16;
const px = (g, x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

const PAL = {
  spring: { g: ['#5aa04a', '#4e9442', '#68ae54'], leaf: ['#2e6a34', '#3e7e3a'], crop: '#8ad04a', water: '#3a7ac0' },
  summer: { g: ['#6ab04a', '#5ea444', '#78bc56'], leaf: ['#2a6a2e', '#3a7a34'], crop: '#e8c84a', water: '#3a82c8' },
  autumn: { g: ['#a8a048', '#9a9040', '#b4aa52'], leaf: ['#c86a2a', '#e0942e'], crop: '#d8a03a', water: '#3a6aa8' },
  winter: { g: ['#e4eef4', '#d4e2ea', '#f2f8fb'], leaf: ['#3a5a4a', '#4a6a5a'], crop: '#c8d4da', water: '#a8d0e8' },
};
const FACE = {};
for (const id of ['pip', 'brann', 'tobb', 'orla', 'cat']) { const im = new Image(); im.src = personIcon(id); FACE[id] = im; }

export function createValleyView(R) {
  const buf = mk(16, 16), g = buf.getContext('2d');
  const V = { cam: { x: 0, y: 0, init: false }, parts: [], floaters: [], time: 0, sel: null, ring: 0 };
  V.toWorld = (cx, cy) => ({ x: (cx * R.dpr) / R.scale + V.cam.x, y: (cy * R.dpr) / R.scale + V.cam.y });
  V.tileAt = (cx, cy) => { const w = V.toWorld(cx, cy); return { x: Math.floor(w.x / TS), y: Math.floor(w.y / TS) }; };
  V.pan = (dx, dy) => { V.want = undefined; V.cam.x -= (dx * R.dpr) / R.scale; V.cam.y -= (dy * R.dpr) / R.scale; clamp(); };
  V.show = (ty, sheetCss) => { const sy = ty * TS - V.cam.y, limit = R.gh - (sheetCss * R.dpr) / R.scale - TS - 6; if (sy > limit) V.want = V.cam.y + (sy - limit); else if (sy < 70) V.want = V.cam.y - (70 - sy); };
  V.focus = (tx, ty) => { V.cam.x = tx * TS + 8 - R.gw / 2; V.cam.y = ty * TS + 8 - R.gh * 0.45; clamp(); };
  V.floater = (tx, ty, text, color) => V.floaters.push({ x: tx * TS + 8, y: ty * TS, text, color, t: 0 });
  V.burst = (tx, ty, cols, n = 10) => { for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, v = 20 + Math.random() * 30; V.parts.push({ x: tx * TS + 8, y: ty * TS + 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, t: 0, life: 0.7, c: cols[k % cols.length], g: 40 }); } };
  function clamp() {
    const W = R.gw, H = R.gh, mw = VW * TS, mh = VH * TS;
    V.cam.x = mw < W ? (mw - W) / 2 : Math.max(0, Math.min(mw - W, V.cam.x));
    // room for the HUD on top and the build sheet below
    V.cam.y = Math.max(-72, Math.min(mh - H + 210, V.cam.y));
  }

  V.draw = (s, dt) => {
    V.time += dt;
    const W = R.gw, H = R.gh, t = V.time;
    if (buf.width !== W || buf.height !== H) { buf.width = W; buf.height = H; }
    if (!V.cam.init) { V.cam.init = true; V.cam.y = VH * TS - H + 6; }
    if (V.want !== undefined) { V.cam.y += (V.want - V.cam.y) * Math.min(1, dt * 8); const before = V.cam.y; clamp(); if (Math.abs(V.want - V.cam.y) < 0.5 || (V.cam.y === before && Math.abs(V.want - V.cam.y) > 0 && (V.cam.y <= -72 || V.cam.y >= VH * TS - H + 210))) V.want = undefined; }
    clamp();
    const cx = Math.round(V.cam.x), cy = Math.round(V.cam.y);
    const sea = seasonOf(s).id, P = PAL[sea];
    const { on } = staffing(s);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#1a2a1e'; g.fillRect(0, 0, W, H);
    if (cy < 0) {   // sky above the valley's top edge
      const sky = g.createLinearGradient(0, 0, 0, -cy);
      const top = { spring: '#6aa8e0', summer: '#4a98e8', autumn: '#8a9ab8', winter: '#9ab0c8' }[sea];
      sky.addColorStop(0, top); sky.addColorStop(1, '#e8f0f0');
      g.fillStyle = sky; g.fillRect(0, 0, W, -cy);
      for (let k = 0; k < 3; k++) { const x = ((k * 70 + t * 4) % (W + 40)) - 20, y = 8 + k * 14 - cy - 72; px(g, Math.round(x), Math.max(2, Math.round(y + 40)), '#ffffffcc', 18, 3); px(g, Math.round(x) + 4, Math.max(0, Math.round(y + 38)), '#ffffffcc', 10, 2); }
    }
    const x0 = Math.max(0, Math.floor(cx / TS)), x1 = Math.min(VW - 1, Math.floor((cx + W) / TS));
    const y0 = Math.max(0, Math.floor(cy / TS)), y1 = Math.min(VH - 1, Math.floor((cy + H) / TS));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = idx(x, y), sx = x * TS - cx, sy = y * TS - cy, ter = s.ter[i];
      ground(g, sx, sy, x, y, P);
      if (ter === 'water') water(g, sx, sy, x, y, P, t, sea);
      else if (ter === 'forest') trees(g, sx, sy, x, y, P, sea);
      else if (ter === 'rock') rocks(g, sx, sy, x, y, sea);
      else if (ter === 'ruin') ruin(g, sx, sy);
      else if (ter === 'hill') hill(g, sx, sy, sea);
      const b = s.b[i];
      if (b) building(g, b, sx, sy, x, y, P, t, sea, on[i] !== false, s);
      const h = helperAt(s, i);
      if (h && FACE[h].complete) { px(g, sx + 9, sy - 1, '#000', 8, 8); g.drawImage(FACE[h], sx + 9.5, sy - 0.5, 7, 7); }
      if (b && on[i] === false) { px(g, sx + 1, sy + 1, '#000a', 7, 5); px(g, sx + 2, sy + 2, '#ff8a7a', 1, 3); px(g, sx + 4, sy + 2, '#ff8a7a', 1, 3); px(g, sx + 6, sy + 2, '#ff8a7a', 1, 3); }
    }
    // the village (2×2) at the bottom
    village(g, HOME.x * TS - cx, HOME.y * TS - cy, P, sea, t);
    // frost over what you haven't reached
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (s.seen[idx(x, y)]) continue;
      const sx = x * TS - cx, sy = y * TS - cy;
      g.fillStyle = '#7d8fa6'; g.fillRect(sx, sy, TS, TS);
      for (let k = 0; k < 7; k++) { const h1 = hash(x, y, k); px(g, sx + Math.floor(h1 * 14), sy + Math.floor(hash(y, x, k) * 14), k % 3 ? '#93a5ba' : '#c4d4e4', 2 + (k % 2), 1); }
      const edge = [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < VW && y + dy < VH && s.seen[idx(x + dx, y + dy)]);
      if (edge) { g.fillStyle = `rgba(255,255,255,${0.15 + 0.1 * Math.sin(t * 2 + x + y)})`; g.fillRect(sx, sy, TS, TS); }
      if (x === HILL.x && y === HILL.y) { px(g, sx + 6, sy + 4, '#8aa0b0', 4, 8); px(g, sx + 5, sy + 3, '#8aa0b0', 6, 2); }
    }
    // wolves
    for (const w of s.wolves || []) {
      const X = Math.round(w.x * TS - cx), Y = Math.round(w.y * TS - cy), f = w.flee ? (w.x < HOME.x + 1 ? -1 : 1) : (w.dir || 1), step = (t * (w.flee ? 14 : 8) | 0) % 2;
      px(g, X - 5, Y + 4, '#00000055', 11, 2);
      px(g, X - 4, Y - 1, '#4a4e58', 9, 4); px(g, X - 3, Y + 3, '#3a3e48', 1, 2 + step); px(g, X + 2, Y + 3, '#3a3e48', 1, 3 - step);
      px(g, X + 4 * f - (f < 0 ? 2 : 0), Y - 3, '#5a5e68', 4, 4); px(g, X + (f > 0 ? 6 : -5), Y - 1, '#5a5e68', 2, 2);
      px(g, X + (f > 0 ? 5 : -3), Y - 3, '#3a3e48', 1, 1); px(g, X + (f > 0 ? 6 : -4), Y - 2, w.flee ? '#ffffff' : '#ffe040');
      px(g, X - 5 * f - (f > 0 ? 1 : 0), Y - 2, '#4a4e58', 2, 1);
      if (!w.flee) { const rr = 9 + Math.sin(t * 6) * 1.5, c = (t * 4 | 0) % 2 ? '#ff5a4a' : '#ffd0c0'; for (let k = 0; k < 20; k++) { const an = k / 20 * 6.28; px(g, Math.round(X + Math.cos(an) * rr), Math.round(Y + Math.sin(an) * rr * 0.8), c); } }
    }
    for (const k in s.spook || {}) { const i = +k, X = (i % VW) * TS - cx, Y = ((i / VW) | 0) * TS - cy; px(g, X + 12, Y + 1, '#ff5a4a', 2, 5); px(g, X + 12, Y + 7, '#ff5a4a', 2, 2); }
    // selection
    if (V.sel) {
      const sx = V.sel.x * TS - cx, sy = V.sel.y * TS - cy, c = (t * 4 | 0) % 2 ? '#fff4c0' : '#ffb84a';
      px(g, sx, sy, c, TS, 1); px(g, sx, sy + TS - 1, c, TS, 1); px(g, sx, sy, c, 1, TS); px(g, sx + TS - 1, sy, c, 1, TS);
    }
    // weather
    if (sea === 'winter' && Math.random() < 0.8) V.parts.push({ x: cx + Math.random() * W, y: cy - 4, vx: -4 + Math.random() * 3, vy: 14 + Math.random() * 10, t: 0, life: H / 18, c: '#ffffff', g: 0 });
    if (sea === 'autumn' && Math.random() < 0.15) V.parts.push({ x: cx + Math.random() * W, y: cy - 4, vx: 6, vy: 12, t: 0, life: H / 12, c: Math.random() < 0.5 ? '#e0942e' : '#c86a2a', g: 0, wob: 1 });
    // production puffs
    if (Math.random() < 0.25 && s.built.length) {
      const i = s.built[(Math.random() * s.built.length) | 0], b = s.b[i];
      const col = { field: P.crop, fisher: '#8ad0ff', cutter: '#a0703a', quarry: '#c0c4cc' }[b];
      if (col && on[i]) V.parts.push({ x: (i % VW) * TS + 8, y: ((i / VW) | 0) * TS + 4, vx: 0, vy: -10, t: 0, life: 0.8, c: col, g: 0 });
    }
    // bell ringing
    if (s.done) {
      V.ring += dt;
      if (Math.random() < 0.6) V.parts.push({ x: HILL.x * TS + 8 + (Math.random() - 0.5) * 40, y: HILL.y * TS, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, t: 0, life: 2, c: ['#ffe070', '#fff', '#ff8aa8', '#8ad0ff'][(Math.random() * 4) | 0], g: 10 });
    }
    for (let n = V.parts.length - 1; n >= 0; n--) {
      const q = V.parts[n]; q.t += dt; q.vy += (q.g || 0) * dt; q.x += (q.vx + (q.wob ? Math.sin(q.t * 3) * 8 : 0)) * dt; q.y += q.vy * dt;
      if (q.t > q.life) { V.parts.splice(n, 1); continue; }
      px(g, Math.round(q.x - cx), Math.round(q.y - cy), q.c);
    }
    // season tint
    const k = s.seasonT / SEASON_LEN;
    if (sea === 'winter') { g.fillStyle = 'rgba(30,50,90,0.12)'; g.fillRect(0, 0, W, H); }
    if (sea === 'autumn' && k > 0.7) { g.fillStyle = `rgba(200,220,255,${(k - 0.7) * 0.4})`; g.fillRect(0, 0, W, H); }
    const sctx = R.screen.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(buf, 0, 0, W, H, 0, 0, W * R.scale, H * R.scale);
    // floaters
    const S = R.scale, fs = Math.round(14 * R.dpr);
    sctx.textAlign = 'center'; sctx.textBaseline = 'bottom'; sctx.font = `${fs}px Tiny5, monospace`;
    for (let n = V.floaters.length - 1; n >= 0; n--) {
      const f = V.floaters[n]; f.t += dt;
      if (f.t > 1.4) { V.floaters.splice(n, 1); continue; }
      const X = (f.x - cx) * S, Y = (f.y - cy - f.t * 12) * S;
      sctx.globalAlpha = Math.min(1, 2.4 - f.t * 1.7);
      sctx.lineWidth = Math.max(3, S); sctx.strokeStyle = '#000'; sctx.strokeText(f.text, X, Y); sctx.fillStyle = f.color; sctx.fillText(f.text, X, Y);
      sctx.globalAlpha = 1;
    }
  };
  return V;
}

function ground(g, sx, sy, x, y, P) {
  px(g, sx, sy, P.g[0], TS, TS);
  for (let k = 0; k < 7; k++) { const h = hash(x, y, k + 3); px(g, sx + Math.floor(h * 15), sy + Math.floor(hash(x + 9, y, k) * 15), P.g[1 + (k % 2)], 1 + (k % 2), 1); }
}
function water(g, sx, sy, x, y, P, t, sea) {
  px(g, sx, sy, P.water, TS, TS);
  if (sea === 'winter') { for (let k = 0; k < 4; k++) px(g, sx + Math.floor(hash(x, y, k) * 12), sy + Math.floor(hash(y, x, k) * 14), '#e8f6ff', 4, 1); return; }
  for (let k = 0; k < 4; k++) { const yy = (Math.floor(hash(x, y, k) * 16) + Math.floor(t * 6)) % 16; px(g, sx + Math.floor(hash(y, x, k) * 11), sy + yy, '#8ac0ff', 4, 1); }
}
function trees(g, sx, sy, x, y, P, sea) {
  for (let k = 0; k < 3; k++) {
    const tx = sx + 2 + Math.floor(hash(x, y, k) * 9), ty = sy + 2 + k * 4;
    px(g, tx + 2, ty + 6, '#4a3020', 2, 3);
    for (let r = 0; r < 6; r++) px(g, tx + 3 - (r >> 1), ty + r, P.leaf[(r + k) % 2], 1 + (r >> 1) * 2, 1);
    if (sea === 'winter') px(g, tx + 2, ty, '#ffffff', 2, 2);
  }
}
function rocks(g, sx, sy, x, y, sea) {
  for (let k = 0; k < 3; k++) {
    const rx = sx + 1 + Math.floor(hash(x, y, k + 7) * 9), ry = sy + 2 + Math.floor(hash(y, x, k + 7) * 8), w = 4 + k;
    px(g, rx, ry + 1, '#6a6e7a', w, 4); px(g, rx + 1, ry, '#8a8e9a', w - 2, 2); px(g, rx + 1, ry + 1, '#a8acb8', 2, 1);
    if (sea === 'winter') px(g, rx + 1, ry, '#fff', w - 2, 1);
  }
}
function ruin(g, sx, sy) {
  px(g, sx + 2, sy + 4, '#7a7468', 3, 9); px(g, sx + 2, sy + 4, '#9a9488', 3, 1);
  px(g, sx + 9, sy + 7, '#7a7468', 4, 6); px(g, sx + 5, sy + 11, '#6a6458', 4, 2);
  px(g, sx + 11, sy + 3, '#ffe070'); px(g, sx + 12, sy + 2, '#fff8c0');   // a glint: something's in there
}
function hill(g, sx, sy, sea) {
  for (let r = 0; r < 7; r++) px(g, sx + 1 + r, sy + 14 - r * 2, sea === 'winter' ? '#cfdde6' : '#4e8a40', 14 - r * 2, 2);
  px(g, sx + 5, sy + 4, '#8a8478', 6, 3);
}
function village(g, sx, sy, P, sea, t) {
  px(g, sx, sy, '#7a6a52', 32, 32);
  for (let k = 0; k < 20; k++) px(g, sx + ((k * 7) % 30), sy + ((k * 11) % 30), '#8a7a60', 2, 2);
  const house = (x, y, roof) => { px(g, x, y + 4, '#8a6a4a', 10, 7); for (let r = 0; r < 4; r++) px(g, x - 1 + r, y + r, roof, 12 - 2 * r, 1); px(g, x + 3, y + 7, '#ffe08a', 2, 2); px(g, x + 6, y + 8, '#3a2418', 2, 3); };
  house(sx + 2, sy + 2, '#8e3b2f'); house(sx + 18, sy + 4, '#4a5a7a'); house(sx + 3, sy + 18, '#6a2a2a');
  // the headframe over the old shaft, with the sun-lamp on top
  const hx = sx + 23, hy = sy + 18;
  px(g, hx - 4, hy, '#5a3a1e', 1, 12); px(g, hx + 4, hy, '#5a3a1e', 1, 12); px(g, hx - 4, hy, '#5a3a1e', 9, 1); px(g, hx - 3, hy + 5, '#7a5230', 7, 1);
  px(g, hx - 1, hy - 3, '#ffe070', 3, 3); if ((t * 2 | 0) % 2) px(g, hx, hy - 2, '#fff');
  if (sea === 'winter') { px(g, sx + 1, sy + 2, '#fff', 12, 1); px(g, sx + 17, sy + 4, '#fff', 12, 1); }
}
function building(g, b, sx, sy, x, y, P, t, sea, on, s) {
  const snow = sea === 'winter';
  switch (b) {
    case 'house': { px(g, sx + 3, sy + 7, '#9a7a56', 10, 8); for (let r = 0; r < 5; r++) px(g, sx + 2 + r, sy + 2 + r, ['#8e3b2f', '#4a5a7a', '#5a6a3a'][(x + y) % 3], 12 - 2 * r, 1); if (snow) for (let r = 0; r < 5; r++) px(g, sx + 2 + r, sy + 2 + r, '#fff', 2, 1); px(g, sx + 5, sy + 10, on ? '#ffe08a' : '#3a2a20', 2, 2); px(g, sx + 9, sy + 11, '#3a2418', 2, 4); if (snow && Math.random() < 0.05) { } break; }
    case 'field': { px(g, sx + 1, sy + 1, snow ? '#c8b8a8' : '#7a5a3a', 14, 14); for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) px(g, sx + 2 + c * 2 + (r % 2), sy + 3 + r * 3, snow ? (s.relics.seed ? '#7ab060' : '#d8d0c8') : P.crop, 1, 2); break; }
    case 'fisher': { px(g, sx + 2, sy + 6, '#8a6a4a', 8, 7); for (let r = 0; r < 4; r++) px(g, sx + 1 + r, sy + 2 + r, '#3a6a8a', 10 - 2 * r, 1); px(g, sx + 11, sy + 3, '#5a3a1e', 1, 11); px(g, sx + 12, sy + 3, '#c8c8c8', 3, 1); px(g, sx + 14, sy + 4, '#c8c8c8', 1, 5); break; }
    case 'cutter': { px(g, sx + 2, sy + 4, '#7a5a3a', 8, 7); for (let r = 0; r < 3; r++) px(g, sx + 1 + r, sy + 1 + r, '#5a3a1e', 10 - 2 * r, 1); for (let k = 0; k < 3; k++) { px(g, sx + 4 + k * 3, sy + 12, '#a0703a', 3, 3); px(g, sx + 5 + k * 3, sy + 13, '#d8b07a'); } break; }
    case 'quarry': { px(g, sx + 2, sy + 3, '#4a4a52', 12, 10); px(g, sx + 3, sy + 4, '#5a5a64', 10, 8); px(g, sx + 4, sy + 6, '#a8acb8', 3, 2); px(g, sx + 9, sy + 8, '#a8acb8', 3, 2); px(g, sx + 12, sy + 1, '#7a5230', 1, 6); break; }
    case 'mill': {
      px(g, sx + 5, sy + 6, '#c8b890', 6, 9); px(g, sx + 4, sy + 5, '#8e3b2f', 8, 2);
      const a = on ? t * 2 : 0, cx = sx + 8, cy = sy + 6;
      for (let k = 0; k < 4; k++) { const an = a + k * Math.PI / 2; for (let r = 1; r < 7; r++) px(g, Math.round(cx + Math.cos(an) * r), Math.round(cy + Math.sin(an) * r), '#e8dcc0'); }
      break;
    }
    case 'store': { px(g, sx + 1, sy + 5, '#8a3a2a', 14, 10); for (let r = 0; r < 4; r++) px(g, sx + r, sy + 1 + r, '#5a2418', 16 - 2 * r, 1); px(g, sx + 6, sy + 9, '#3a1810', 4, 6); px(g, sx + 7, sy + 9, '#5a3020', 1, 6); if (snow) px(g, sx + 1, sy + 1, '#fff', 14, 1); break; }
    case 'lamp': { px(g, sx + 7, sy + 4, '#2a2026', 2, 11); px(g, sx + 5, sy + 2, '#2a2026', 6, 3); px(g, sx + 6, sy + 3, '#ffe070', 4, 1); g.fillStyle = `rgba(255,230,120,${0.12 + 0.05 * Math.sin(t * 3 + x)})`; g.fillRect(sx - 4, sy - 4, 24, 24); break; }
    case 'forge': {
      px(g, sx + 2, sy + 6, '#5a4a44', 12, 9); for (let r = 0; r < 3; r++) px(g, sx + 1 + r, sy + 3 + r, '#3a2a26', 14 - 2 * r, 1);
      px(g, sx + 11, sy + 1, '#4a3a36', 3, 5); px(g, sx + 5, sy + 10, on ? ((t * 6 | 0) % 2 ? '#ffb84a' : '#ff7a2a') : '#2a1a14', 4, 3);
      if (on && Math.random() < 0.08) { }
      break;
    }
    case 'bell': {
      const parts = s.bell || 0;
      px(g, sx + 1, sy + 12, '#8a8478', 14, 3); px(g, sx + 2, sy + 11, '#a8a498', 12, 1);
      if (parts < 2) { px(g, sx + 3, sy + 8, '#5a3a1e', 1, 4); px(g, sx + 12, sy + 8, '#5a3a1e', 1, 4); px(g, sx + 3, sy + 8, '#7a5230', 10, 1); break; }
      px(g, sx + 3, sy + 3, '#8a8478', 10, 9); px(g, sx + 5, sy + 5, '#2a2026', 6, 6);
      if (parts < 3) { px(g, sx + 2, sy + 1, '#6a3a2a', 12, 2); break; }
      const sw = s.done ? Math.round(Math.sin(t * 8) * 1.5) : 0;
      px(g, sx + 6 + sw, sy + 6, '#ffd040', 4, 4); px(g, sx + 5 + sw, sy + 9, '#ffd040', 6, 1); px(g, sx + 2, sy + 1, '#6a3a2a', 12, 2);
      break;
    }
  }
}
