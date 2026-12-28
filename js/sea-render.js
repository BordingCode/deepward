// Deepward Chapter 2 — draws the Black Sea (top-down pixel art) onto the shared screen canvas.
import { SEA_W, SEA_H, DOCK, ISLE_R, ISLANDS, BOTTLES, EEL_WARN, EEL_HIT, LINE_FRAC, BUOY, OLD, isle } from './sea-data.js?v=28';
import { cap, prod, isleR, bloomBright, fogGone, hasSlot } from './sea.js?v=28';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const px = (g, x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

// ---------- sprites ----------
const SPR = {};
function islandSprite(i, lit) {
  const S = (i.land + 10) * 2, c = mk(S, S), g = c.getContext('2d'), o = S / 2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x - o + 0.5, dy = (y - o + 0.5) * 1.15, d = Math.hypot(dx, dy) + (hash(x, y, i.land) - 0.5) * 2.4;
    if (d > i.land + 1) continue;
    let col = d > i.land - 2 ? '#c8b080' : d > i.land - 4 ? '#8a7a5a' : '#4a4a3a';
    if (d <= i.land - 4) {
      const top = { moss: ['#2e5a3a', '#3e7a4a'], kiln: ['#5a4038', '#6e4a3a'], reef: ['#2a4a5a', '#3a6070'], pier: ['#4a4a3a', '#5a5a44'], spire: ['#3a4060', '#4a5478'], fog: ['#4a4a58', '#5a5a6a'], sun: ['#6a5a3a', '#8a7448'] }[i.id];
      col = hash(x, y, 9) < 0.5 ? top[0] : top[1];
    }
    if (!lit) col = shade(col, 0.45);
    px(g, x, y, col);
  }
  // features
  const L = (c1, c2) => (lit ? c1 : c2 || shade(c1, 0.4));
  if (i.id === 'moss') for (let k = 0; k < 9; k++) { const a = k * 2.4, r = (k % 3) * 3 + 2; px(g, Math.round(o + Math.cos(a) * r), Math.round(o + Math.sin(a) * r), L('#9affb0'), 2, 2); }
  if (i.id === 'kiln') { px(g, o - 5, o - 6, L('#8a3a2a'), 10, 10); px(g, o - 2, o - 1, L('#ffb84a', '#3a2020'), 4, 4); px(g, o + 2, o - 12, L('#5a2418'), 3, 7); }
  if (i.id === 'reef') for (let k = 0; k < 7; k++) { const x = o - 9 + k * 3; px(g, x, o - 3 - (k % 3) * 2, L('#ff7a8a'), 1, 4 + (k % 3) * 2); }
  if (i.id === 'pier') { for (let k = 0; k < 12; k++) px(g, o + 4 + k, o - 2, L('#9a6a36'), 1, 4); px(g, o - 6, o - 5, L('#6a4a2e'), 9, 8); px(g, o - 4, o - 3, L('#ffd88a', '#2a2020'), 2, 2); }
  if (i.id === 'spire') for (let k = 0; k < 16; k++) px(g, o - 2 + (k % 2), o + 2 - k, L(k % 3 ? '#a8d8ff' : '#e8f8ff'), 3 - (k > 10 ? 1 : 0), 1);
  if (i.id === 'fog') for (let k = 0; k < 4; k++) px(g, o - 8 + k * 4, o - 4 + (k % 2) * 5, L('#8a8a9a'), 4, 3);
  if (i.id === 'sun') { px(g, o - 3, o - 14, L('#5a4a3a'), 6, 16); px(g, o - 5, o - 18, L('#3a3036'), 10, 4); px(g, o - 3, o - 17, L('#fff0a0', '#4a4030'), 6, 2); }
  // lamp post
  if (!i.final) { px(g, o + i.land - 9, o - i.land + 2, '#2a2026', 1, 7); px(g, o + i.land - 10, o - i.land, lit ? '#fff4c0' : '#5a5048', 3, 3); }
  return c;
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k), gg = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `rgb(${r},${gg},${b})`;
}
function boatSprite() {
  const c = mk(18, 12), g = c.getContext('2d');
  const rows = [
    '....bbbbbbbb......',
    '..bbwwwwwwwwbb....',
    '.bwwhhhhhhhhwwbb..',
    'bwwhhhhhhhhhhhwwb.',
    'bwhhhhhhhhhhhhhwwb',
    'bwhhhhhhhhhhhhhwwb',
    'bwwhhhhhhhhhhhwwb.',
    '.bwwhhhhhhhhwwbb..',
    '..bbwwwwwwwwbb....',
    '....bbbbbbbb......',
  ];
  const col = { b: '#2a1810', w: '#9a6a36', h: '#5a3a1e' };
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (col[ch]) px(g, x, y + 1, col[ch]); }));
  px(g, 6, 5, '#3a2418', 1, 2); px(g, 11, 5, '#3a2418', 1, 2);   // benches
  px(g, 8, 4, '#2a2026', 2, 4); px(g, 8, 4, '#ffd27a', 2, 2);    // the lantern
  return c;
}
function eelSprite() {
  const c = mk(22, 14), g = c.getContext('2d');
  for (let x = 0; x < 20; x++) { const y = Math.round(6 - Math.sin((x / 19) * Math.PI) * 5); px(g, x + 1, y, '#1e3a34', 1, 4); px(g, x + 1, y, '#3a7a6a'); }
  px(g, 17, 2, '#e8ffd0'); px(g, 19, 3, '#ff6a6a', 2, 1);
  return c;
}
function bottleSprite() { const c = mk(6, 4), g = c.getContext('2d'); px(g, 0, 1, '#4a8a6a', 4, 2); px(g, 4, 1, '#c8a070', 2, 2); px(g, 1, 1, '#c8ffe0'); return c; }

function build() {
  for (const i of ISLANDS) { SPR[i.id + '1'] = islandSprite(i, true); SPR[i.id + '0'] = islandSprite(i, false); }
  SPR.boat = boatSprite(); SPR.eel = eelSprite(); SPR.bottle = bottleSprite();
}

export function createSeaView(R) {
  build();
  const buf = mk(16, 16), g = buf.getContext('2d');
  const light = mk(8, 8), lg = light.getContext('2d');
  const V = { cam: { x: 0, y: 0, init: false }, parts: [], floaters: [], shake: 0, flash: 0, time: 0, wakeT: 0 };
  V.toScreen = (wx, wy) => ({ x: ((wx - V.cam.x) * R.scale) / R.dpr, y: ((wy - V.cam.y) * R.scale) / R.dpr });
  V.toWorld = (cx, cy) => ({ x: (cx * R.dpr) / R.scale + V.cam.x, y: (cy * R.dpr) / R.scale + V.cam.y });
  V.burst = (x, y, cols, n = 8, sp = 40) => { for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, v = sp * (0.3 + Math.random()); V.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.4 + Math.random() * 0.5, c: cols[k % cols.length] }); } };
  V.floater = (x, y, text, color = '#fff', big = false) => V.floaters.push({ x, y, text, color, t: 0, big });

  V.draw = (s, dt, opts = {}) => {
    V.time += dt;
    const W = R.gw, H = R.gh;
    if (buf.width !== W || buf.height !== H) { buf.width = W; buf.height = H; light.width = Math.ceil(W / 2); light.height = Math.ceil(H / 2); }
    const b = s.boat;
    V.focus = (V.focus ?? 0.55) + ((opts.sheet ? 0.28 : 0.55) - (V.focus ?? 0.55)) * Math.min(1, dt * 4);
    const tx = b.x - W / 2, ty = b.y - H * V.focus;
    if (!V.cam.init) { V.cam.x = tx; V.cam.y = ty; V.cam.init = true; }
    const k = 1 - Math.pow(0.002, dt);
    V.cam.x += (tx - V.cam.x) * k; V.cam.y += (ty - V.cam.y) * k;
    V.cam.x = Math.max(-16, Math.min(SEA_W + 16 - W, V.cam.x));
    V.cam.y = Math.max(-10, Math.min(SEA_H + 10 - H, V.cam.y));
    if (W > SEA_W + 32) V.cam.x = (SEA_W - W) / 2;
    let cx = Math.round(V.cam.x), cy = Math.round(V.cam.y);
    if (V.shake > 0) { V.shake = Math.max(0, V.shake - dt * 8); cx += Math.round((Math.random() - 0.5) * V.shake * 4); cy += Math.round((Math.random() - 0.5) * V.shake * 4); }
    g.imageSmoothingEnabled = false;
    // water
    g.fillStyle = s.sunLit ? '#1a3a5a' : '#0b1a30'; g.fillRect(0, 0, W, H);
    const t = V.time;
    for (let y = Math.floor(cy / 6) * 6; y < cy + H; y += 6) for (let x = Math.floor(cx / 12) * 12 - 12; x < cx + W; x += 12) {
      const h = hash(x, y, 1);
      if (h < 0.5) continue;
      const ox = Math.round(((t * (4 + h * 6)) + h * 40) % 12);
      g.fillStyle = h > 0.85 ? (s.sunLit ? '#4a8ac0' : '#24507a') : (s.sunLit ? '#2a5a88' : '#163458');
      g.fillRect(x + ox - cx, y - cy + Math.round(Math.sin(t + x) * 0.6), 3 + Math.round(h * 3), 1);
    }
    // cave walls: left, right, top
    for (let y = Math.floor(cy / 4) * 4; y < cy + H; y += 4) {
      const wl = 6 + Math.round(hash(0, y, 3) * 8), wr = 6 + Math.round(hash(1, y, 3) * 8);
      px(g, -cx - 40, y - cy, '#1a1622', 40 + wl - 6, 4); px(g, SEA_W - wr + 6 - cx, y - cy, '#1a1622', 60, 4);
    }
    if (cy < 40) for (let x = Math.floor(cx / 4) * 4; x < cx + W; x += 4) px(g, x - cx, -cy - 60, '#1a1622', 4, 60 + 30 + Math.round(hash(x, 0, 4) * 10));
    // the shore + dock + the First Lamp
    const sy = DOCK.y + 8 - cy;
    if (sy < H + 20) {
      for (let x = Math.floor(cx / 3) * 3; x < cx + W; x += 3) px(g, x - cx, sy + Math.round(hash(x, 1, 5) * 4), '#3a3040', 3, H);
      for (let x = Math.floor(cx / 3) * 3; x < cx + W; x += 3) px(g, x - cx, sy + 10 + Math.round(hash(x, 2, 5) * 4), '#241e2a', 3, H);
      const dx = DOCK.x - cx;
      for (let y = -22; y < 10; y += 3) px(g, dx - 7, sy + y, '#6a4a2e', 14, 2);
      px(g, dx - 8, sy - 22, '#3a2418', 1, 34); px(g, dx + 7, sy - 22, '#3a2418', 1, 34);
      // the First Lamp on the shore
      px(g, dx - 4, sy + 12, '#3a3644', 9, 3); px(g, dx - 2, sy + 2, '#5a5468', 5, 10);
      px(g, dx - 3, sy - 3, '#ffe070', 7, 5); px(g, dx - 1, sy - 2, '#fffbe0', 3, 3);
      // Biscuit on the dock
      px(g, dx + 10, sy + 4, '#e8a050', 4, 3); px(g, dx + 13, sy + 2, '#e8a050', 2, 2); px(g, dx + 10, sy + 2, '#e8a050', 1, 1);
    }
    // light lines to home
    for (const i of ISLANDS) {
      const st = s.isl[i.id];
      if (!st.line) continue;
      const x0 = i.x - cx, y0 = i.y - cy, x1 = DOCK.x - cx, y1 = DOCK.y - cy, L = Math.hypot(x1 - x0, y1 - y0);
      for (let d = 0; d < L; d += 4) { const f = d / L; px(g, Math.round(x0 + (x1 - x0) * f), Math.round(y0 + (y1 - y0) * f), st.line > 1 ? '#c8a84a' : '#7a6a3a'); }
      for (let q = 0; q < 3; q++) { const f = ((t * 0.25 * st.line + q / 3) % 1); px(g, Math.round(x0 + (x1 - x0) * f) - 1, Math.round(y0 + (y1 - y0) * f) - 1, '#fff0a0', 3, 3); }
    }
    // the spire's beam
    if (s.isl.spire.lit && s.isl.spire.aim && !s.sunLit) {
      const a = isle('spire'), z = isle(s.isl.spire.aim), x0 = a.x - cx, y0 = a.y - 10 - cy, x1 = z.x - cx, y1 = z.y - cy, L = Math.hypot(x1 - x0, y1 - y0);
      g.globalAlpha = 0.5 + 0.2 * Math.sin(t * 3);
      for (let d = 0; d < L; d += 2) { const f = d / L; px(g, Math.round(x0 + (x1 - x0) * f), Math.round(y0 + (y1 - y0) * f), (d / 2 + Math.floor(t * 20)) % 6 < 3 ? '#c8d8ff' : '#8aa0e8'); }
      g.globalAlpha = 1;
    }
    // islands
    for (const i of ISLANDS) {
      const img = SPR[i.id + (s.isl[i.id].lit ? 1 : 0)];
      const x = Math.round(i.x - img.width / 2 - cx), y = Math.round(i.y - img.height / 2 - cy);
      if (x > W || y > H || x + img.width < 0 || y + img.height < 0) continue;
      // foam ring
      for (let a = 0; a < 24; a++) { const ang = a / 24 * 6.28 + t * 0.2, r = i.land + 2 + Math.sin(t * 2 + a) * 1; px(g, Math.round(i.x + Math.cos(ang) * r - cx), Math.round(i.y + Math.sin(ang) * r / 1.15 - cy), '#3a5a80'); }
      g.drawImage(img, x, y);
      const st = s.isl[i.id];
      if (st.lit && !i.final) {
        // build slots: little huts on the shore
        st.slots.forEach((q, n) => { const ang = 0.6 + n * 1.9, X = Math.round(i.x + Math.cos(ang) * (i.land - 3) - cx), Y = Math.round(i.y + Math.sin(ang) * (i.land - 3) / 1.15 - cy);
          const c = { tower: '#e8d8a0', store: '#8a6a4a', trap: '#5a5a6a', jetty: '#7a5a3a', pond: '#4ac06a' }[q];
          if (q === 'tower') { px(g, X - 1, Y - 7, '#6a6070', 3, 8); px(g, X - 2, Y - 9, '#fff0a0', 5, 3); }
          else if (q === 'jetty') { px(g, X - 1, Y, c, 9, 2); px(g, X + 6, Y + 2, '#3a2418', 1, 2); }
          else if (q === 'pond') { px(g, X - 3, Y - 1, '#1a4a3a', 6, 3); px(g, X - 1, Y, (t * 3 | 0) % 2 ? '#b8ff9a' : '#6ac07a'); }
          else { px(g, X - 3, Y - 4, c, 6, 5); px(g, X - 4, Y - 5, '#3a2418', 8, 1); }
        });
        if (i.id === 'moss' && st.bloomT >= 0) { const br = bloomBright(s); for (let a = 0; a < 7; a++) { const ang = a * 0.9 + 0.3, r = 5 + (a % 3) * 3; px(g, Math.round(i.x + Math.cos(ang) * r - cx), Math.round(i.y + Math.sin(ang) * r - 2 - cy), br > 0.85 ? '#fffbe0' : br > 0.4 ? '#b8ffc8' : '#4a8a5a', br > 0.6 ? 2 : 1, br > 0.6 ? 2 : 1); } }
        if (i.id === 'kiln' && st.crackT <= 0 && st.heat > 0.05) { const h = Math.min(1, st.heat); px(g, Math.round(i.x - 2 - cx), Math.round(i.y - 6 - cy), h > 0.8 ? '#fff0a0' : h > 0.5 ? '#ffb84a' : '#e8602e', 4, 3); }
        if (i.id === 'kiln' && st.crackT > 0) { px(g, Math.round(i.x - 4 - cx), Math.round(i.y - 8 - cy), '#1a1010', 1, 6); px(g, Math.round(i.x - 3 - cx), Math.round(i.y - 3 - cy), '#1a1010', 3, 1); }
        if (i.id === 'reef' && st.netT >= 0) { const n = Math.min(1, st.netT / 150); for (let k = 0; k < 6; k++) px(g, Math.round(i.x + i.land + 2 + (k % 3) * 3 - cx), Math.round(i.y - 4 + ((k / 3) | 0) * 3 - cy), k / 6 < n ? '#8ad0ff' : '#3a5a70', 2, 1); }
      }
      if (i.id === 'kiln' && s.isl.kiln.lit && Math.random() < 0.2) V.parts.push({ x: i.x + 3, y: i.y - 10, vx: (Math.random() - 0.5) * 4, vy: -12, t: 0, life: 1.2, c: '#8a7a7a' });
    }
    // bottles
    BOTTLES.forEach((bt, n) => { if (!s.bottles[n]) g.drawImage(SPR.bottle, Math.round(bt.x - 3 - cx), Math.round(bt.y - 2 - cy + Math.sin(t * 2 + n) * 1.2)); });
    // lantern buoys
    for (const q of s.buoys) { const X = Math.round(q.x - cx), Y = Math.round(q.y - cy + Math.sin(t * 2 + q.x) * 1); px(g, X - 2, Y, '#c83a2a', 5, 3); px(g, X, Y - 4, '#5a5468', 1, 4); px(g, X - 1, Y - 6, '#ffe070', 3, 2); }
    // a wreck
    if (s.wreck) { const X = Math.round(s.wreck.x - cx), Y = Math.round(s.wreck.y - cy + Math.sin(t * 1.5) * 1); px(g, X - 8, Y - 1, '#4a3220', 16, 3); px(g, X - 6, Y + 2, '#3a2418', 10, 2); px(g, X - 1, Y - 9, '#5a4030', 1, 9); px(g, X, Y - 8, '#8a8070', 4, 4); if ((t * 2 | 0) % 2) px(g, X + 6, Y - 3, '#ffe08a'); }
    // glow fish
    for (const f of s.fish) {
      const X = Math.round(f.x - cx), Y = Math.round(f.y - cy), on = Math.sin(t * 4 + f.ph * 3) > -0.3;
      px(g, X - 1, Y, '#b8ff9a', 3, 1); px(g, X, Y - 1, '#b8ff9a', 1, 3); if (on) px(g, X, Y, '#ffffff');
      px(g, X - 3 + Math.round(Math.sin(t * 6 + f.ph)), Y, '#6ac07a', 2, 1);
    }
    // fog
    if (!fogGone(s) && !s.sunLit) for (const f of s.fog) {
      for (let y = -f.r; y < f.r; y += 3) for (let x = -f.r; x < f.r; x += 3) {
        const d = Math.hypot(x, y) / f.r; if (d > 1 || hash(x + Math.round(f.x / 3), y, 7) < d * 0.9) continue;
        g.fillStyle = `rgba(170,170,190,${0.22 * (1 - d)})`; g.fillRect(Math.round(f.x + x - cx), Math.round(f.y + y - cy), 3, 3);
      }
    }
    // eels: ripple, then strike
    for (const e of s.eels) {
      const ex = Math.round(e.x - cx), ey = Math.round(e.y - cy);
      if (e.t < EEL_WARN) {
        const f = e.t / EEL_WARN, r = 3 + f * (EEL_HIT - 3);
        for (let a = 0; a < 20; a++) { const ang = a / 20 * 6.28; px(g, Math.round(ex + Math.cos(ang) * r), Math.round(ey + Math.sin(ang) * r), f > 0.6 && (V.time * 10 | 0) % 2 ? '#ff8a7a' : '#c8e0ff'); }
        px(g, ex - 1, ey - 1, '#ffffff', 2, 2);
      } else {
        const f = (e.t - EEL_WARN) / 0.7;
        g.save(); g.globalAlpha = 1 - f * 0.6;
        g.drawImage(SPR.eel, ex - 11, ey - 7 - Math.round(Math.sin(f * Math.PI) * 6));
        g.restore();
      }
    }
    // the Old One
    const o = s.old;
    if (o && o.state !== 'gone') {
      const near = Math.hypot(o.x - b.x, o.y - b.y) < 140;
      if (o.state === 'hunt' || o.state === 'lurk' || o.state === 'flee') {
        if (near || o.state === 'hunt') { g.globalAlpha = o.state === 'hunt' ? 0.55 : 0.3; for (let k = 0; k < 9; k++) { const ang = Math.atan2(b.y - o.y, b.x - o.x) + Math.PI, X = Math.round(o.x + Math.cos(ang) * k * 5 + Math.sin(t * 3 + k) * 2 - cx), Y = Math.round(o.y + Math.sin(ang) * k * 5 + Math.cos(t * 3 + k) * 2 - cy); px(g, X - 2, Y - 1, '#0a1a14', 5 - (k >> 2), 3); } g.globalAlpha = 1; }
      } else if (o.state === 'warn') {
        const f = o.t / OLD.warn, r = 4 + f * (OLD.hit - 4), X = Math.round(o.tx - cx), Y = Math.round(o.ty - cy);
        for (let a = 0; a < 32; a++) { const ang = a / 32 * 6.28; px(g, Math.round(X + Math.cos(ang) * r), Math.round(Y + Math.sin(ang) * r), f > 0.6 && (V.time * 10 | 0) % 2 ? '#ff5a4a' : '#e8f0ff', 2, 1); }
        for (let a = 0; a < 16; a++) { const ang = a / 16 * 6.28; px(g, Math.round(X + Math.cos(ang) * r * 0.5), Math.round(Y + Math.sin(ang) * r * 0.5), '#8ab0d8'); }
      } else if (o.state === 'rest' && o.t < 1) {
        const X = Math.round(o.x - cx), Y = Math.round(o.y - cy), up = Math.round(Math.sin(Math.min(1, o.t) * Math.PI) * 14);
        g.globalAlpha = 1 - o.t * 0.5;
        px(g, X - 6, Y - up, '#2a4a40', 12, up + 2); px(g, X - 8, Y - up - 4, '#2a4a40', 16, 5); px(g, X - 5, Y - up - 3, '#ffe070', 2, 2); px(g, X + 3, Y - up - 3, '#ffe070', 2, 2); px(g, X - 4, Y - up + 1, '#e8e0d0', 8, 1);
        g.globalAlpha = 1;
      }
    }
    if (V.harpoon) { const hq = V.harpoon; hq.t += dt; if (hq.t > 0.35) V.harpoon = null; else { const f = Math.min(1, hq.t / 0.12), x1 = hq.x0 + (hq.x1 - hq.x0) * f, y1 = hq.y0 + (hq.y1 - hq.y0) * f, L = Math.hypot(x1 - hq.x0, y1 - hq.y0); for (let d = 0; d < L; d += 1.5) { const k = d / (L || 1); px(g, Math.round(hq.x0 + (x1 - hq.x0) * k - cx), Math.round(hq.y0 + (y1 - hq.y0) * k - cy), '#e8e0d0'); } } }
    // storm streaks
    if (s.storm) { const dir = Math.cos(s.storm.ang) > 0 ? 1 : -1; for (let k = 0; k < 40; k++) { const h = hash(k, 3, 9), X = Math.round(((h * W * 3 + dir * t * 160 * (0.6 + h)) % W + W) % W), Y = Math.round((hash(k, 5, 9) * H + t * 30) % H); px(g, X, Y, 'rgba(200,220,255,0.5)', 6, 1); } }
    // the boat + wake
    const sp = Math.hypot(b.vx, b.vy);
    V.wakeT -= dt;
    if (sp > 8 && V.wakeT <= 0) { V.wakeT = 0.05; V.parts.push({ x: b.x - Math.cos(b.ang) * 8 + (Math.random() - 0.5) * 3, y: b.y - Math.sin(b.ang) * 8 + (Math.random() - 0.5) * 3, vx: 0, vy: 0, t: 0, life: 0.9, c: '#8ab0d8' }); }
    for (let n = V.parts.length - 1; n >= 0; n--) {
      const q = V.parts[n]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96;
      if (q.t > q.life) { V.parts.splice(n, 1); continue; }
      g.globalAlpha = 1 - q.t / q.life; px(g, Math.round(q.x - cx), Math.round(q.y - cy), q.c); g.globalAlpha = 1;
    }
    g.save();
    g.translate(Math.round(b.x - cx), Math.round(b.y - cy + Math.sin(t * 3) * 0.5));
    g.rotate(Math.round(b.ang / (Math.PI / 8)) * (Math.PI / 8));
    g.drawImage(SPR.boat, -9, -6);
    g.restore();
    // darkness
    const lw = light.width, lh = light.height;
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, lw, lh);
    lg.fillStyle = s.sunLit ? 'rgba(10,20,40,0.12)' : 'rgba(2,3,10,0.93)'; lg.fillRect(0, 0, lw, lh);
    lg.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a = 1) => {
      const X = (x - cx) / 2, Y = (y - cy) / 2, Rr = r / 2;
      if (X < -Rr || Y < -Rr || X > lw + Rr || Y > lh + Rr) return;
      const gr = lg.createRadialGradient(X, Y, 0, X, Y, Rr);
      gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.6, `rgba(0,0,0,${a * 0.85})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = gr; lg.fillRect(X - Rr, Y - Rr, Rr * 2, Rr * 2);
    };
    const fl = 0.96 + 0.04 * Math.sin(t * 6);
    hole(DOCK.x, DOCK.y, DOCK.r * 1.15 * fl);
    for (const i of ISLANDS) hole(i.x, i.y, s.isl[i.id].lit ? isleR(s, i.id) * 1.15 * fl : i.land + 12, s.isl[i.id].lit ? 1 : 0.35);
    for (const q of s.buoys) hole(q.x, q.y, BUOY.r * 1.15 * fl);
    if (s.wreck) hole(s.wreck.x, s.wreck.y, 18, 0.6);
    if (s.old && s.old.state === 'warn') hole(s.old.tx, s.old.ty, OLD.hit * 1.4, 0.6);
    const lf = Math.max(0.35, Math.min(1, b.lantern / 6));
    hole(b.x, b.y, 34 * lf * fl);
    BOTTLES.forEach((bt, n) => { if (!s.bottles[n]) hole(bt.x, bt.y, 10, 0.6); });
    for (const e of s.eels) hole(e.x, e.y, 16, 0.5);
    for (const f of s.fish) hole(f.x, f.y, 12, 0.55);
    lg.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = true;
    g.drawImage(light, 0, 0, lw, lh, 0, 0, lw * 2, lh * 2);
    g.imageSmoothingEnabled = false;
    // warm glow on lit things
    g.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, rgb, a) => { const X = x - cx, Y = y - cy; if (X < -r || Y < -r || X > W + r || Y > H + r) return; const gr = g.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(X - r, Y - r, r * 2, r * 2); };
    glow(DOCK.x, DOCK.y, 40, '255,220,120', 0.25);
    for (const i of ISLANDS) if (s.isl[i.id].lit) glow(i.x, i.y, 30, i.final ? '255,230,140' : hexRgb(i.col), 0.16);
    glow(b.x, b.y, 14, '255,200,110', 0.18 * lf);
    for (const q of s.buoys) glow(q.x, q.y - 5, 14, '255,220,120', 0.3);
    for (const f of s.fish) glow(f.x, f.y, 10, '170,255,150', 0.45);
    g.globalCompositeOperation = 'source-over';
    if (V.flash > 0) { g.fillStyle = `rgba(${V.flashCol || '255,80,80'},${V.flash})`; g.fillRect(0, 0, W, H); V.flash = Math.max(0, V.flash - dt * 2); }
    // to the screen
    const sctx = R.screen.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(buf, 0, 0, W, H, 0, 0, W * R.scale, H * R.scale);
    // labels (full-res)
    const S = R.scale, fs = Math.round(15 * R.dpr);
    sctx.textAlign = 'center'; sctx.textBaseline = 'bottom';
    sctx.font = `${fs}px Tiny5, monospace`;
    for (const i of ISLANDS) {
      const st = s.isl[i.id];
      const X = (i.x - cx) * S, Y = (i.y - i.land - 6 - cy) * S;
      if (X < -100 || X > W * S + 100 || Y < -40 || Y > H * S + 80) continue;
      let txt = '', col = '#fff4e2';
      if (!st.lit) { txt = i.name; col = '#9a90a8'; }
      else if (!i.final && LINE_FRAC[st.line] < 1) { const c = cap(s, i.id); txt = `✹${Math.floor(st.store)}${st.store >= c - 0.5 ? ' full' : ''}`; col = st.store >= c - 0.5 ? '#ffd27a' : '#fff4e2'; }
      if (!txt) continue;
      sctx.lineWidth = Math.max(3, S); sctx.strokeStyle = '#000'; sctx.strokeText(txt, X, Y); sctx.fillStyle = col; sctx.fillText(txt, X, Y);
    }
    // floaters
    for (let n = V.floaters.length - 1; n >= 0; n--) {
      const f = V.floaters[n]; f.t += dt;
      if (f.t > 1.3) { V.floaters.splice(n, 1); continue; }
      const X = (f.x - cx) * S, Y = (f.y - cy - f.t * 14) * S;
      sctx.globalAlpha = Math.min(1, 2.2 - f.t * 1.7);
      sctx.font = `${Math.round(fs * (f.big ? 1.4 : 1.1))}px Tiny5, monospace`;
      sctx.lineWidth = Math.max(3, S); sctx.strokeStyle = '#000'; sctx.strokeText(f.text, X, Y); sctx.fillStyle = f.color; sctx.fillText(f.text, X, Y);
      sctx.globalAlpha = 1;
    }
    // arrow to the next island, if it's off screen
    if (opts.goal) {
      const gx = (opts.goal.x - cx) * S, gy = (opts.goal.y - cy) * S, SW = W * S, SH = H * S;
      if (gx < 0 || gy < 0 || gx > SW || gy > SH) {
        const mx = SW / 2, my = SH / 2, a = Math.atan2(gy - my, gx - mx);
        const m = 34 * R.dpr, top = 150 * R.dpr;
        const ax = Math.max(m, Math.min(SW - m, mx + Math.cos(a) * SW)), ay = Math.max(top, Math.min(SH - m - 60 * R.dpr, my + Math.sin(a) * SH));
        sctx.save(); sctx.translate(ax, ay); sctx.rotate(a);
        sctx.globalAlpha = 0.6 + 0.3 * Math.sin(t * 4);
        sctx.fillStyle = '#ffd27a'; sctx.strokeStyle = '#000'; sctx.lineWidth = 2 * R.dpr;
        const z = 9 * R.dpr;
        sctx.beginPath(); sctx.moveTo(z, 0); sctx.lineTo(-z, -z * 0.8); sctx.lineTo(-z * 0.4, 0); sctx.lineTo(-z, z * 0.8); sctx.closePath(); sctx.fill(); sctx.stroke();
        sctx.restore();
      }
    }
  };
  return V;
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; }
