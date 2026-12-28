// Deepward renderer: world -> low-res game canvas -> crisp upscale to the screen.
import { T, TS, TILES, W, H, GROUND, SHAFT_X, TOO_HARD, LAMP_NEED, layerIndex } from './data.js?v=24';
import { art, tileKey, BASES } from './art.js?v=24';
import { hash2 } from './rng.js?v=24';
import { tileAt, digInfo, lampRadiusCut } from './world.js?v=24';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const UI_FONT = '700 {s}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const DARK = ['rgba(4,2,9,0.97)', 'rgba(4,3,8,0.97)', 'rgba(2,4,12,0.96)', 'rgba(10,2,2,0.96)', 'rgba(9,2,6,0.96)', 'rgba(2,8,4,0.96)', 'rgba(0,0,2,0.99)'];
const WARM = ['255,170,80', '255,175,95', '150,210,255', '255,120,60', '255,110,150', '160,255,190', '255,220,120'];

export function createRenderer(screen) {
  const sctx = screen.getContext('2d');
  const game = mk(16, 16), g = game.getContext('2d');
  const light = mk(8, 8), lg = light.getContext('2d');
  const R = {
    screen, game, scale: 1, gw: 0, gh: 0, cam: { x: 0, y: 0, init: false }, shake: 0, flash: 0, flashCol: '220,245,255',
    parts: [], floaters: [], flicker: 1, flickT: 0, stick: null, time: 0, dpr: 1, surface: null,
  };

  R.resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cw = Math.round(screen.clientWidth * dpr), ch = Math.round(screen.clientHeight * dpr);
    screen.width = cw; screen.height = ch;
    R.scale = Math.max(1, Math.round(Math.min(cw / 176, ch / 250)));
    R.gw = Math.ceil(cw / R.scale); R.gh = Math.ceil(ch / R.scale);
    game.width = R.gw; game.height = R.gh;
    light.width = Math.ceil(R.gw / 2); light.height = Math.ceil(R.gh / 2);
    R.dpr = dpr;
  };
  R.worldToCss = (wx, wy) => ({ x: ((wx - R.cam.x) * R.scale) / R.dpr, y: ((wy - R.cam.y) * R.scale) / R.dpr });
  R.burst = (x, y, colors, n = 8, speed = 60, grav = 260) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      R.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.5 + Math.random() * 0.4, t: 0, c: colors[i % colors.length], s: Math.random() < 0.3 ? 2 : 1, g: grav });
    }
  };
  R.floater = (x, y, text, color = '#fff', big = false) => R.floaters.push({ x, y, text, color, t: 0, big });

  R.draw = (w, dt) => {
    R.time += dt;
    const p = w.player;
    const pcx = p.rx * TS + 8, pcy = p.ry * TS + 8;
    const tx = pcx - R.gw / 2, ty = pcy - R.gh * 0.42;
    if (!R.cam.init) { R.cam.x = tx; R.cam.y = ty; R.cam.init = true; }
    const k = 1 - Math.pow(0.0005, dt);
    R.cam.x += (tx - R.cam.x) * k; R.cam.y += (ty - R.cam.y) * k;
    const maxX = W * TS - R.gw;
    if (maxX < 0) R.cam.x = maxX / 2; else R.cam.x = Math.max(0, Math.min(maxX, R.cam.x));
    R.cam.y = Math.min(R.cam.y, H * TS - R.gh);
    let cx = Math.round(R.cam.x), cy = Math.round(R.cam.y);
    if (R.shake > 0) { R.shake = Math.max(0, R.shake - dt * 10); cx += Math.round((Math.random() - 0.5) * R.shake * 3); cy += Math.round((Math.random() - 0.5) * R.shake * 3); }
    const flick = (x, y, sp = 7) => 0.85 + 0.15 * Math.sin(R.time * sp + x * 3 + y);

    g.imageSmoothingEnabled = false;
    const groundScreenY = GROUND * TS - cy;
    if (groundScreenY > 0) drawSky(g, R, cx, groundScreenY, w.meta.heartBroken);
    if (groundScreenY < R.gh) { g.fillStyle = '#0c0910'; g.fillRect(0, Math.max(0, groundScreenY), R.gw, R.gh); }

    const x0 = Math.max(0, Math.floor(cx / TS)), x1 = Math.min(W - 1, Math.floor((cx + R.gw) / TS));
    const y0 = Math.max(GROUND, Math.floor(cy / TS)), y1 = Math.min(H - 1, Math.floor((cy + R.gh) / TS));
    const glints = [], lights = [];
    const prospect = w.s.prospect, eye = w.s.glint;
    for (let y = y0; y <= y1; y++) {
      const base = BASES[layerIndex(y - GROUND)];
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        const t = w.tiles[i];
        const sx = x * TS - cx, sy = y * TS - cy;
        const v = Math.floor(hash2(x, y, 3) * 4);
        const def = TILES[t];
        if (!def.solid) {
          const [img, ax, ay] = art.tiles[`wall_${base}${v}`];
          g.drawImage(img, ax, ay, TS, TS, sx, sy, TS, TS);
          if (TILES[tileAt(w, x, y - 1)].solid) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(sx, sy, TS, 3); }
          if (TILES[tileAt(w, x - 1, y)].solid) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(sx, sy, 2, TS); }
          if (TILES[tileAt(w, x + 1, y)].solid) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(sx + TS - 2, sy, 2, TS); }
          if (t === T.LANTERN) { g.drawImage(art.sprites.lantern, sx, sy + 4); lights.push([sx + 8, sy + 11, 3.2 * flick(x, y)]); }
          else if (t === T.MOLE) { g.drawImage(art.sprites.mole, sx, sy + (Math.sin(R.time * 2) > 0.9 ? 1 : 0)); lights.push([sx + 8, sy + 8, 1.6]); }
          else if (t === T.GAS) {
            const fuse = w.gas.get(i);
            const a = fuse !== undefined ? (Math.floor(R.time * 12) % 2 ? 0.75 : 0.35) : 0.22 + 0.08 * Math.sin(R.time * 2 + x + y * 0.7);
            g.fillStyle = fuse !== undefined ? `rgba(220,255,120,${a})` : `rgba(120,220,110,${a})`;
            g.fillRect(sx, sy, TS, TS);
            if (Math.random() < 0.02) R.parts.push({ x: x * TS + Math.random() * 16, y: y * TS + 12, vx: 0, vy: -8, life: 1, t: 0, c: '#9ae88a', s: 1, g: -10 });
            lights.push([sx + 8, sy + 8, fuse !== undefined ? 2.2 : 0.9]);
          } else if (t === T.LAVA) {
            const [img2, bx, by] = art.tiles[`lava${(v + Math.floor(R.time * 3)) % 4}`];
            const top = tileAt(w, x, y - 1) !== T.LAVA;
            g.drawImage(img2, bx, by, TS, TS, sx, sy + (top ? 3 : 0), TS, TS - (top ? 3 : 0));
            if (top) { g.fillStyle = '#ffb02a'; g.fillRect(sx, sy + 3, TS, 1); }
            const waiting = w.lavaWait.has(i);
            if ((waiting && Math.random() < 0.5) || Math.random() < 0.01) R.parts.push({ x: x * TS + Math.random() * 16, y: y * TS + 4, vx: (Math.random() - 0.5) * 20, vy: -40, life: 0.5, t: 0, c: Math.random() < 0.5 ? '#ffd24a' : '#ff6a1e', s: 1 });
            lights.push([sx + 8, sy + 8, (waiting ? 3 : 2.2) * flick(x, y, 3)]);
          }
        } else if (t === T.FIRSTLAMP) {
          const lp = w.lampPos;
          const dx = x - (lp.x - 1), dy = y - lp.y;
          const fedF = w.fed / LAMP_NEED;
          g.drawImage(w.player.state === 'ending' && w.fed >= LAMP_NEED ? art.sprites.lampLit : art.sprites.lampCold, dx * TS, dy * TS, TS, TS, sx, sy, TS, TS);
          if (dx === 1 && dy === 1) {
            if (fedF > 0) { g.globalAlpha = Math.min(1, fedF); g.drawImage(art.sprites.lampLit, 16, 16, 16, 16, sx, sy, TS, TS); g.globalAlpha = 1; }
            lights.push([sx + 8, sy + 8, 1.5 + fedF * 5 + (w.fed >= LAMP_NEED ? 12 : 0)]);
          }
        } else if (t === T.HEART) {
          const hp = w.heartPos;
          const dx = x - (hp.x - 1), dy = y - hp.y;
          const pulse = 0.5 + 0.5 * Math.sin(R.time * 2.2);
          g.drawImage(art.sprites.heart, dx * TS, dy * TS, TS, TS, sx, sy, TS, TS);
          if (dx === 1 && dy === 1) lights.push([sx + 8, sy + 8, 5 + pulse * 1.5]);
        } else {
          const key = tileKey(t, base, v);
          if (!key) continue;
          const [img, ax, ay] = art.tiles[key];
          let ox = 0, oy = 0;
          if (w.creaks.has(i)) {
            ox = Math.round((Math.random() - 0.5) * 2.4); oy = Math.random() < 0.3 ? 1 : 0;
            if (Math.random() < 0.35) R.parts.push({ x: x * TS + 2 + Math.random() * 12, y: y * TS + TS, vx: 0, vy: 20, life: 0.5, t: 0, c: Math.random() < 0.5 ? '#c4b29a' : '#8a7866', s: 1 });
          }
          g.drawImage(img, ax, ay, TS, TS, sx + ox, sy + oy, TS, TS);
          if (t === T.OIL) lights.push([sx + 8, sy + 8, 1.6]);
          if (t === T.CRATE) lights.push([sx + 8, sy + 8, 1.2 * flick(x, y, 4)]);
          if (t === T.PAGE) lights.push([sx + 8, sy + 8, 1.5 * flick(x, y, 5)]);
          if (t === T.CRYSTAL || t === T.HEARTSTONE || t === T.EMBER || t === T.GLOWROOT) lights.push([sx + 8, sy + 8, 0.8]);
          if (t === T.SUNSTONE) lights.push([sx + 8, sy + 8, 1.3 * flick(x, y, 6)]);
          if (y > GROUND && tileAt(w, x, y - 1) === T.AIR) { g.fillStyle = 'rgba(255,230,200,0.16)'; g.fillRect(sx, sy, TS, 1); }
          if (!TILES[tileAt(w, x, y + 1)].solid) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(sx, sy + TS - 2, TS, 2); }
          if (def.ore && (eye || (prospect && Math.abs(x - p.x) <= 8 && Math.abs(y - p.y) <= 8))) glints.push([sx + 8, sy + 8, x, y]);
          // cracks on a damaged block
          const left = w.dmg.get(i);
          if (left !== undefined) drawCracks(g, sx, sy, 1 - left / digMax(w, x, y));
        }
      }
    }

    // the block being dug: cracks + "3 hits" label
    let label = null;
    if (p.state === 'dig' && p.dig) {
      const info = digInfo(w, p.dig.x, p.dig.y);
      if (info.ok) {
        const frac = 1 - info.hp / info.max;
        drawCracks(g, p.dig.x * TS - cx, p.dig.y * TS - cy, frac);
        if (info.hits >= TOO_HARD) label = { text: `Too hard: ${info.hits} hits`, col: '#ff8a7a' };
        else if (Math.ceil(info.max / Math.max(1e-9, w.s.power)) >= 3 || TILES[info.tile].gate || TILES[info.tile].heart) label = { text: `${info.hits} hit${info.hits > 1 ? 's' : ''}`, col: '#fff4e2' };
        if (TILES[info.tile].heart) label = { text: `The Heart: ${info.hits} hits`, col: '#ffc0d4' };
        if (TILES[info.tile].firstLamp) label = { text: `Feed it ${info.hits} Sunstone`, col: '#ffe070' };
        if (label) { label.x = p.dig.x * TS + 8; label.y = p.dig.y * TS - 2; }
      }
    }

    // falling rocks
    for (const r of w.rocks) {
      const base = BASES[layerIndex(r.y - GROUND)];
      const key = tileKey(r.tile, base, 0);
      if (!key) continue;
      const [img, ax, ay] = art.tiles[key];
      g.drawImage(img, ax, ay, TS, TS, Math.round(r.x * TS - cx), Math.round(r.fy * TS - cy), TS, TS);
    }

    // teleport charging sparks
    if (p.state === 'recall') {
      const c = p.recall / p.recallDur;
      if (Math.random() < 0.3 + c * 0.7) R.parts.push({ x: pcx - 7 + Math.random() * 14, y: pcy + 6, vx: 0, vy: -(25 + c * 60), life: 0.6, t: 0, c: Math.random() < 0.5 ? '#9fe8ff' : '#ffffff', s: 1 });
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(120,200,255,${0.1 + c * 0.35})`;
      g.fillRect(Math.round(pcx - cx - 6), Math.round(pcy - cy - 8 - c * 4), 12, 16 + c * 4);
      g.globalCompositeOperation = 'source-over';
    }
    if (p.state !== 'home' || p.y >= 0) drawPlayer(g, w, cx, cy);

    for (let i = R.parts.length - 1; i >= 0; i--) {
      const q = R.parts[i];
      q.t += dt; q.vy += (q.g ?? 260) * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.t > q.life) { R.parts.splice(i, 1); continue; }
      g.fillStyle = q.c; g.fillRect(Math.round(q.x - cx), Math.round(q.y - cy), q.s, q.s);
    }

    // Biscuit the cat, waiting by the First Lamp (nobody knows how)
    if (w.lampPos) {
      const kx = (w.lampPos.x + 3) * TS - cx, ky = (w.lampPos.y + 2) * TS - cy;
      if (kx > -TS && kx < R.gw && ky > -TS && ky < R.gh) g.drawImage(art.sprites.cat, kx, ky + (Math.sin(R.time * 1.5) > 0.95 ? 1 : 0));
    }
    // ---- lighting ----
    const layer = layerIndex(p.y - GROUND);
    R.flickT -= dt;
    if (R.flickT <= 0) { R.flickT = 0.08 + Math.random() * 0.12; R.flicker = 0.94 + Math.random() * 0.1; }
    const lw = light.width, lh = light.height;
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, lw, lh);
    lg.fillStyle = DARK[layer];
    lg.fillRect(0, 0, lw, lh);
    lg.globalCompositeOperation = 'destination-out';
    const sky = (GROUND * TS - cy) / 2;
    if (sky > -60) {
      const grd = lg.createLinearGradient(0, sky, 0, sky + 50);
      grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = grd; lg.fillRect(0, 0, lw, sky + 50);
    }
    const oilF = p.oil / Math.max(1, p.maxOil);
    let lampR = (2.1 + w.s.lamp * 0.9 + 3.2 * Math.min(1, oilF / 0.4)) * TS * R.flicker;
    if (p.state === 'recall') lampR += (p.recall / p.recallDur) * 1.5 * TS;
    if (p.oil <= 0) lampR = (1 + Math.random() * 0.3) * TS;
    lampR = Math.min(lampR, (lampRadiusCut(w) + 0.5) * TS * R.flicker);
    const plx = (pcx - cx) / 2, ply = (pcy - cy - 3) / 2;
    banded(lg, plx, ply, lampR / 2);
    for (const [lx, ly, rad] of lights) banded(lg, lx / 2, ly / 2, (rad * TS) / 2, 3, 0.45);
    for (const [gx, gy, tx2, ty2] of glints) {
      const tw = 0.5 + 0.5 * Math.sin(R.time * 2.5 + hash2(tx2, ty2, 5) * 6.28);
      banded(lg, gx / 2, gy / 2, (2 + tw * 2), 2, 0.5);
    }
    g.drawImage(light, 0, 0, lw, lh, 0, 0, lw * 2, lh * 2);
    g.globalCompositeOperation = 'lighter';
    const warm = g.createRadialGradient(pcx - cx, pcy - cy - 3, 0, pcx - cx, pcy - cy - 3, lampR);
    warm.addColorStop(0, `rgba(${WARM[layer]},0.16)`); warm.addColorStop(1, `rgba(${WARM[layer]},0)`);
    g.fillStyle = warm; g.fillRect(0, 0, R.gw, R.gh);
    for (const [lx, ly, rad] of lights) if (rad >= 2) {
      const gr = g.createRadialGradient(lx, ly, 0, lx, ly, rad * TS);
      gr.addColorStop(0, 'rgba(255,120,40,0.10)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = gr; g.fillRect(lx - rad * TS, ly - rad * TS, rad * TS * 2, rad * TS * 2);
    }
    g.globalCompositeOperation = 'source-over';

    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(game, 0, 0, R.gw, R.gh, 0, 0, R.gw * R.scale, R.gh * R.scale);

    if (R.flash > 0) {
      sctx.fillStyle = `rgba(${R.flashCol},${R.flash})`; sctx.fillRect(0, 0, R.gw * R.scale, R.gh * R.scale);
      R.flash = Math.max(0, R.flash - dt * 2.5);
    }

    // text: drawn at full screen resolution so it's sharp
    const d = R.dpr, S = R.scale;
    sctx.textAlign = 'center';
    sctx.lineJoin = 'round';
    const text = (str, x, y, col, size) => {
      sctx.font = UI_FONT.replace('{s}', Math.round(size * d));
      sctx.lineWidth = 4 * d; sctx.strokeStyle = '#000'; sctx.strokeText(str, x, y);
      sctx.fillStyle = col; sctx.fillText(str, x, y);
    };
    for (let i = R.floaters.length - 1; i >= 0; i--) {
      const f = R.floaters[i];
      f.t += dt;
      const life = f.big ? 2 : 1.2;
      if (f.t > life) { R.floaters.splice(i, 1); continue; }
      sctx.globalAlpha = Math.min(1, (life - f.t) * 3);
      text(f.text, (f.x - cx) * S, (f.y - cy) * S - f.t * 40 * d, f.color, f.big ? 20 : 15);
    }
    sctx.globalAlpha = 1;
    if (label) text(label.text, (label.x - cx) * S, (label.y - cy) * S, label.col, 15);

    if (R.stick && R.stick.active && R.stick.moved) {
      const s = R.stick;
      sctx.strokeStyle = 'rgba(255,230,180,0.35)'; sctx.lineWidth = 2 * d;
      sctx.beginPath(); sctx.arc(s.ox * d, s.oy * d, 34 * d, 0, Math.PI * 2); sctx.stroke();
      sctx.fillStyle = 'rgba(255,230,180,0.45)';
      const dx = s.x - s.ox, dy = s.y - s.oy, len = Math.hypot(dx, dy) || 1, m = Math.min(len, 34);
      sctx.beginPath(); sctx.arc((s.ox + (dx / len) * m) * d, (s.oy + (dy / len) * m) * d, 13 * d, 0, Math.PI * 2); sctx.fill();
    }
  };

  // The ending: the village at night, light rising from the shaft, windows waking one by one.
  // Chapter 2: look up the shaft at the village (dawn 0..1 = the sunrise)
  R.drawTown = (t, dawn = 0) => {
    const cw = R.gw, ch = R.gh;
    g.imageSmoothingEnabled = false;
    const gy = Math.round(ch * 0.62);
    const cx = Math.max(0, Math.min(W * TS - cw, SHAFT_X * TS + 8 - cw / 2));
    drawSky(g, R, cx, gy, true, dawn);
    g.fillStyle = '#1a1210'; g.fillRect(0, gy, cw, ch - gy);
    for (let x = 0; x < cw; x += 3) { g.fillStyle = (x / 3) % 2 ? '#241a14' : '#1e1612'; g.fillRect(x, gy + 6 + ((x * 7) % 11), 2, 2); }
    const sx = SHAFT_X * TS + 8 - cx;
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) { const wdt = (6 + k * 6) * (0.8 + 0.2 * Math.sin(R.time * 3 + k)); g.fillStyle = `rgba(255,${220 + k * 8},${140 + k * 25},${0.16 - k * 0.04})`; g.fillRect(Math.round(sx - wdt / 2), 0, Math.round(wdt), gy); }
    g.globalCompositeOperation = 'source-over';
    R.time += 1 / 60;
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(game, 0, 0, cw, ch, 0, 0, cw * R.scale, ch * R.scale);
  };
  R.drawEnding = (t) => {
    const cw = R.gw, ch = R.gh;
    g.imageSmoothingEnabled = false;
    const gy = Math.round(ch * 0.62);
    const cx = Math.max(0, Math.min(W * TS - cw, SHAFT_X * TS + 8 - cw / 2));
    drawSky(g, R, cx, gy, t > 4);
    if (R.surface) g.drawImage(R.surface, -cx, gy - GROUND * TS);
    g.fillStyle = '#1a1210'; g.fillRect(0, gy, cw, ch - gy);
    for (let x = 0; x < cw; x += 3) { g.fillStyle = (x / 3) % 2 ? '#241a14' : '#1e1612'; g.fillRect(x, gy + 6 + ((x * 7) % 11), 2, 2); }
    // the beam
    const sx = SHAFT_X * TS + 8 - cx;
    const rise = Math.min(1, t / 3);
    const top = gy - rise * (gy + 40);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
      const wdt = (10 + k * 8) * (0.8 + 0.2 * Math.sin(R.time * 3 + k));
      g.fillStyle = R.endGold ? `rgba(255,${220 + k * 8},${140 + k * 25},${0.26 - k * 0.04})` : `rgba(255,${180 + k * 15},${120 + k * 20},${0.22 - k * 0.04})`;
      g.fillRect(Math.round(sx - wdt / 2), Math.round(top), Math.round(wdt), Math.round(ch - top));
    }
    if (t > 3) {
      const glow = Math.min(1, (t - 3) / 2);
      const gr = g.createRadialGradient(sx, gy - 30, 0, sx, gy - 30, cw * 0.8);
      gr.addColorStop(0, `rgba(255,210,140,${0.35 * glow})`); gr.addColorStop(1, 'rgba(255,160,80,0)');
      g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
    }
    g.globalCompositeOperation = 'source-over';
    if (Math.random() < 0.6) R.parts.push({ x: sx + (Math.random() - 0.5) * 20, y: gy, vx: (Math.random() - 0.5) * 20, vy: -60 - Math.random() * 60, life: 2, t: 0, c: Math.random() < 0.5 ? '#ffe9a0' : R.endGold ? '#fffbe0' : '#ffc0d4', s: Math.random() < 0.3 ? 2 : 1, g: -5 });
    for (let i = R.parts.length - 1; i >= 0; i--) {
      const q = R.parts[i];
      q.t += 1 / 60; q.vy += (q.g ?? 0) / 60; q.x += q.vx / 60; q.y += q.vy / 60;
      if (q.t > q.life) { R.parts.splice(i, 1); continue; }
      g.fillStyle = q.c; g.fillRect(Math.round(q.x), Math.round(q.y), q.s, q.s);
    }
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(game, 0, 0, cw, ch, 0, 0, cw * R.scale, ch * R.scale);
  };

  R.resize();
  return R;
}

function drawSky(g, R, cx, groundScreenY, lit, dawn = 0) {
  const grd = g.createLinearGradient(0, groundScreenY - 220, 0, groundScreenY);
  if (dawn > 0) {
    const mix = (a, b) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); return `rgb(${[16, 8, 0].map((s) => Math.round(((A >> s) & 255) * (1 - dawn) + ((B >> s) & 255) * dawn)).join(',')})`; };
    grd.addColorStop(0, mix('#1a2050', '#6aa8e8')); grd.addColorStop(0.55, mix('#5a4a7a', '#f8c890')); grd.addColorStop(1, mix('#f0a070', '#fff0c0'));
    g.fillStyle = grd; g.fillRect(0, 0, R.gw, groundScreenY);
    // the sun comes up behind the hills
    const sx = R.gw * 0.7, sy = groundScreenY - 10 - dawn * 90;
    const sg = g.createRadialGradient(sx, sy, 0, sx, sy, 60);
    sg.addColorStop(0, `rgba(255,250,210,${dawn})`); sg.addColorStop(0.25, `rgba(255,230,150,${dawn * 0.8})`); sg.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = sg; g.fillRect(0, 0, R.gw, groundScreenY);
    g.fillStyle = '#fff8d8'; g.beginPath(); g.arc(sx, sy, 9, 0, Math.PI * 2); g.fill();
    if (R.surface) g.drawImage(R.surface, -cx, groundScreenY - GROUND * TS);
    walkers(g, R, cx, groundScreenY);
    return;
  }
  if (lit) { grd.addColorStop(0, '#1a2050'); grd.addColorStop(0.55, '#5a4a7a'); grd.addColorStop(1, '#f0a070'); }
  else { grd.addColorStop(0, '#141a3a'); grd.addColorStop(0.55, '#3a3566'); grd.addColorStop(1, '#c0705a'); }
  g.fillStyle = grd; g.fillRect(0, 0, R.gw, groundScreenY);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 40; i++) {
    const sx = Math.floor(hash2(i, 1, 9) * W * TS) - Math.round(cx * 0.3), sy = Math.floor(hash2(i, 2, 9) * 140) + groundScreenY - 230;
    if (sy < groundScreenY - 70 && ((R.time * 2 + i) % 7) > 0.4) g.fillRect(((sx % R.gw) + R.gw) % R.gw, sy, 1, 1);
  }
  if (R.surface) g.drawImage(R.surface, -cx, groundScreenY - GROUND * TS);
  walkers(g, R, cx, groundScreenY);
}
function walkers(g, R, cx, groundScreenY) {
  // village life: people stroll up and down
  for (const v of WALKERS) {
    const ph = R.time * v.sp + v.off;
    const x = v.x * TS + Math.sin(ph) * v.range * TS - cx, y = groundScreenY - 16;
    if (x < -16 || x > R.gw + 16) continue;
    const moving = Math.abs(Math.cos(ph)) > 0.15;
    const bob = moving && Math.sin(R.time * 10 + v.off) > 0 ? -1 : 0;
    const img = art.sprites[v.id];
    if (!img) continue;
    g.save();
    if (Math.cos(ph) < 0) { g.translate(Math.round(x) + 16, 0); g.scale(-1, 1); g.drawImage(img, 0, y + bob); }
    else g.drawImage(img, Math.round(x), y + bob);
    g.restore();
  }
}
const WALKERS = [
  { id: 'tobb', x: 9, range: 1.5, sp: 0.25, off: 0 },
  { id: 'brann', x: 7, range: 1, sp: 0.4, off: 2 },
  { id: 'pip', x: 25, range: 4, sp: 0.7, off: 1 },
  { id: 'cat', x: 22.5, range: 1.2, sp: 0.18, off: 4 },
];

function digMax(w, x, y) { const i = digInfo(w, x, y); return i.ok ? i.max : 1; }
const CRACKS = [[[7, 6], [8, 7], [8, 8], [7, 9]], [[5, 4], [6, 5], [10, 9], [11, 10], [4, 11], [5, 10]], [[2, 2], [3, 3], [12, 3], [13, 2], [3, 13], [12, 12], [13, 13], [8, 2], [8, 13]]];
function drawCracks(g, sx, sy, frac) {
  const stage = Math.min(3, Math.floor(frac * 4));
  if (stage <= 0) return;
  g.fillStyle = 'rgba(10,6,4,0.85)';
  for (let s = 0; s < stage; s++) for (const [a, b] of CRACKS[s]) g.fillRect(sx + a, sy + b, 1, 1);
}

function banded(lg, x, y, r, bands = 4, strength = 0.42) {
  for (let i = bands; i >= 1; i--) {
    lg.fillStyle = `rgba(0,0,0,${strength})`;
    lg.beginPath(); lg.arc(Math.round(x), Math.round(y), Math.max(1, (r * i) / bands), 0, Math.PI * 2); lg.fill();
  }
  lg.fillStyle = 'rgba(0,0,0,1)';
  lg.beginPath(); lg.arc(Math.round(x), Math.round(y), r * 0.3, 0, Math.PI * 2); lg.fill();
}

function drawPlayer(g, w, cx, cy) {
  const p = w.player, S = art.sprites;
  const sx = Math.round(p.rx * TS - cx), sy = Math.round(p.ry * TS - cy);
  let img = S.idle, pick = null;
  if (p.state === 'move') {
    const vertical = p.fx === p.x || p.moveKind === 'hop';
    const ph = Math.floor((p.t / p.dur) * 2) % 2;
    img = vertical ? (ph ? S.climb1 : S.climb2) : (ph ? S.walk1 : S.walk2);
  } else if (p.state === 'fall') img = S.fall;
  else if (p.state === 'dig' && p.dig) pick = p.dig.hitT > 0.5 / Math.max(1, w.s.speed) ? S.pickUp : S.pickDown;
  const flip = p.facing < 0;
  g.save();
  if (flip) { g.translate(sx + 16, sy); g.scale(-1, 1); } else g.translate(sx, sy);
  g.drawImage(img, 0, 0);
  if (pick) {
    const dd = p.dig.dir;
    if (dd === 'down') { g.save(); g.translate(8, 16); g.rotate(Math.PI / 2); g.drawImage(pick, -8, -16); g.restore(); }
    else if (dd === 'up') { g.save(); g.translate(8, 0); g.rotate(-Math.PI / 2); g.drawImage(pick, -8, -8); g.restore(); }
    else g.drawImage(pick, 0, 0);
  }
  g.restore();
}
