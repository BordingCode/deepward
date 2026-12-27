// Deepward renderer: world -> low-res game canvas -> crisp upscale to the screen.
import { T, TS, TILES, W, H, GROUND, DIRT_DEPTH, DEEP_DEPTH, SHAFT_X } from './data.js?v=4';
import { art, tileKey } from './art.js?v=4';
import { hash2 } from './rng.js?v=4';
import { tileAt } from './world.js?v=4';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const UI_FONT = '700 {s}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export function createRenderer(screen) {
  const sctx = screen.getContext('2d');
  const game = mk(16, 16), g = game.getContext('2d');
  const light = mk(8, 8), lg = light.getContext('2d');
  const R = {
    screen, game, scale: 1, gw: 0, gh: 0, cam: { x: 0, y: 0, init: false }, shake: 0,
    parts: [], floaters: [], flicker: 1, flickT: 0, stick: null, time: 0, dpr: 1,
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

  // world-pixel -> css-pixel (for input)
  R.worldToCss = (wx, wy) => ({
    x: ((wx - R.cam.x) * R.scale) / R.dpr,
    y: ((wy - R.cam.y) * R.scale) / R.dpr,
  });

  R.burst = (x, y, colors, n = 8, speed = 60) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      R.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.5 + Math.random() * 0.4, t: 0, c: colors[i % colors.length], s: Math.random() < 0.3 ? 2 : 1 });
    }
  };
  R.floater = (x, y, text, color = '#fff') => R.floaters.push({ x, y, text, color, t: 0 });

  R.draw = (w, dt) => {
    R.time += dt;
    const p = w.player;
    const pcx = p.rx * TS + 8, pcy = p.ry * TS + 8;
    // camera: player at ~42% height, smooth follow, clamped sideways
    const tx = pcx - R.gw / 2, ty = pcy - R.gh * 0.42;
    if (!R.cam.init) { R.cam.x = tx; R.cam.y = ty; R.cam.init = true; }
    const k = 1 - Math.pow(p.state === 'reel' ? 0.00001 : 0.0005, dt);
    R.cam.x += (tx - R.cam.x) * k; R.cam.y += (ty - R.cam.y) * k;
    const maxX = W * TS - R.gw;
    if (maxX < 0) R.cam.x = maxX / 2; else R.cam.x = Math.max(0, Math.min(maxX, R.cam.x));
    R.cam.y = Math.min(R.cam.y, H * TS - R.gh);
    let cx = Math.round(R.cam.x), cy = Math.round(R.cam.y);
    if (R.shake > 0) { R.shake = Math.max(0, R.shake - dt * 10); cx += Math.round((Math.random() - 0.5) * R.shake * 3); cy += Math.round((Math.random() - 0.5) * R.shake * 3); }

    g.imageSmoothingEnabled = false;
    // sky + village
    const groundScreenY = GROUND * TS - cy;
    if (groundScreenY > 0) {
      const grd = g.createLinearGradient(0, groundScreenY - 220, 0, groundScreenY);
      grd.addColorStop(0, '#141a3a'); grd.addColorStop(0.55, '#3a3566'); grd.addColorStop(1, '#c0705a');
      g.fillStyle = grd; g.fillRect(0, 0, R.gw, groundScreenY);
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 40; i++) {
        const sx = Math.floor(hash2(i, 1, 9) * W * TS) - Math.round(cx * 0.3), sy = Math.floor(hash2(i, 2, 9) * 140) + groundScreenY - 230;
        if (sy < groundScreenY - 70 && ((R.time * 2 + i) % 7) > 0.4) g.fillRect(((sx % R.gw) + R.gw) % R.gw, sy, 1, 1);
      }
      g.drawImage(art.sprites.surface, -cx, -cy);
    }
    if (groundScreenY < R.gh) { g.fillStyle = '#0c0910'; g.fillRect(0, Math.max(0, groundScreenY), R.gw, R.gh); }

    // tiles
    const x0 = Math.max(0, Math.floor(cx / TS)), x1 = Math.min(W - 1, Math.floor((cx + R.gw) / TS));
    const y0 = Math.max(GROUND, Math.floor(cy / TS)), y1 = Math.min(H - 1, Math.floor((cy + R.gh) / TS));
    const glints = [];
    const lights = [];
    for (let y = y0; y <= y1; y++) {
      const d = y - GROUND;
      const base = d < DIRT_DEPTH ? 'dirt' : d < DEEP_DEPTH ? 'stone' : 'deep';
      for (let x = x0; x <= x1; x++) {
        const t = w.tiles[y * W + x];
        const sx = x * TS - cx, sy = y * TS - cy;
        const v = Math.floor(hash2(x, y, 3) * 4);
        if (t === T.AIR || t === T.LANTERN) {
          const [img, ax, ay] = art.tiles[`wall${base}${v}`];
          g.drawImage(img, ax, ay, TS, TS, sx, sy, TS, TS);
          if (TILES[tileAt(w, x, y - 1)].solid) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(sx, sy, TS, 3); }
          if (TILES[tileAt(w, x - 1, y)].solid) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(sx, sy, 2, TS); }
          if (TILES[tileAt(w, x + 1, y)].solid) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(sx + TS - 2, sy, 2, TS); }
          if (t === T.LANTERN) { g.drawImage(art.sprites.lantern, sx, sy + 4); lights.push([sx + 8, sy + 11, 3.2, x, y]); }
        } else {
          const [img, ax, ay] = art.tiles[tileKey(t, base, v)];
          let ox = 0, oy = 0;
          const cr = w.creaks.get(y * W + x);
          if (cr !== undefined) { // creaking: shake and trickle dust — the warning
            ox = Math.round((Math.random() - 0.5) * 2.4); oy = Math.random() < 0.3 ? 1 : 0;
            if (Math.random() < 0.35) R.parts.push({ x: x * TS + 2 + Math.random() * 12, y: y * TS + TS, vx: 0, vy: 20, life: 0.5, t: 0, c: Math.random() < 0.5 ? '#c4b29a' : '#8a7866', s: 1 });
          }
          g.drawImage(img, ax, ay, TS, TS, sx + ox, sy + oy, TS, TS);
          if (t === T.OIL) lights.push([sx + 8, sy + 8, 1.6, x, y]);
          if (y > GROUND && tileAt(w, x, y - 1) === T.AIR) { g.fillStyle = 'rgba(255,230,200,0.16)'; g.fillRect(sx, sy, TS, 1); }
          if (tileAt(w, x, y + 1) === T.AIR) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(sx, sy + TS - 2, TS, 2); }
          if (w.perks.eye && TILES[t].ore) glints.push([sx + 8, sy + 8, x, y]);
        }
      }
    }

    // dig cracks
    if (p.state === 'dig' && p.dig) {
      const dg = p.dig, sx = dg.x * TS - cx, sy = dg.y * TS - cy;
      const stage = Math.min(3, Math.floor(dg.prog * 4));
      g.fillStyle = 'rgba(10,6,4,0.8)';
      const C = [[[7, 6], [8, 7], [8, 8], [7, 9]], [[5, 4], [6, 5], [10, 9], [11, 10], [4, 11], [5, 10]], [[2, 2], [3, 3], [12, 3], [13, 2], [3, 13], [12, 12], [13, 13], [8, 2], [8, 13]]];
      for (let s = 0; s < stage; s++) for (const [a, b] of C[s]) g.fillRect(sx + a, sy + b, 1, 1);
    }

    // falling rocks
    for (const r of w.rocks) {
      const base = r.y - GROUND < DIRT_DEPTH ? 'dirt' : r.y - GROUND < DEEP_DEPTH ? 'stone' : 'deep';
      const [img, ax, ay] = art.tiles[tileKey(r.tile, base, 0)];
      g.drawImage(img, ax, ay, TS, TS, Math.round(r.x * TS - cx), Math.round(r.fy * TS - cy), TS, TS);
    }

    // the rope: from the winch wheel, down the shaft, along the way home, to the miner
    drawRope(g, w, cx, cy);

    drawPlayer(g, w, cx, cy);

    // particles
    for (let i = R.parts.length - 1; i >= 0; i--) {
      const q = R.parts[i];
      q.t += dt; q.vy += 260 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.t > q.life) { R.parts.splice(i, 1); continue; }
      g.fillStyle = q.c; g.fillRect(Math.round(q.x - cx), Math.round(q.y - cy), q.s, q.s);
    }

    // ---- lighting ----
    R.flickT -= dt;
    if (R.flickT <= 0) { R.flickT = 0.08 + Math.random() * 0.12; R.flicker = 0.94 + Math.random() * 0.1; }
    const lw = light.width, lh = light.height;
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, lw, lh);
    lg.fillStyle = 'rgba(4,2,9,0.97)';
    lg.fillRect(0, 0, lw, lh);
    lg.globalCompositeOperation = 'destination-out';
    const sky = (GROUND * TS - cy) / 2;
    if (sky > -60) {
      const grd = lg.createLinearGradient(0, sky, 0, sky + 50);
      grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = grd; lg.fillRect(0, 0, lw, sky + 50);
    }
    const oilF = p.oil / p.maxOil;
    let lampR = (2.1 + w.perks.lampBonus * 0.9 + 3.2 * Math.min(1, oilF / 0.5)) * TS * R.flicker;
    if (p.oil <= 0) lampR = (1 + Math.random() * 0.3) * TS; // ember glow
    const plx = (pcx - cx) / 2, ply = (pcy - cy - 3) / 2;
    banded(lg, plx, ply, lampR / 2);
    for (const [lx, ly, rad, tx2, ty2] of lights) {
      const fl = 0.9 + 0.1 * Math.sin(R.time * 7 + tx2 * 3 + ty2);
      banded(lg, lx / 2, ly / 2, (rad * TS * fl) / 2, 3, 0.45);
    }
    for (const [gx, gy, tx2, ty2] of glints) {
      const tw = 0.5 + 0.5 * Math.sin(R.time * 2.5 + hash2(tx2, ty2, 5) * 6.28);
      banded(lg, gx / 2, gy / 2, (2 + tw * 2), 2, 0.5);
    }
    g.drawImage(light, 0, 0, lw, lh, 0, 0, lw * 2, lh * 2);
    g.globalCompositeOperation = 'lighter';
    const warm = g.createRadialGradient(pcx - cx, pcy - cy - 3, 0, pcx - cx, pcy - cy - 3, lampR);
    warm.addColorStop(0, 'rgba(255,170,80,0.16)'); warm.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = warm; g.fillRect(0, 0, R.gw, R.gh);
    g.globalCompositeOperation = 'source-over';

    // to the screen
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(game, 0, 0, R.gw, R.gh, 0, 0, R.gw * R.scale, R.gh * R.scale);

    // floating text: drawn at full screen resolution so it's sharp and readable
    const d = R.dpr, S = R.scale;
    sctx.textAlign = 'center';
    sctx.font = UI_FONT.replace('{s}', Math.round(15 * d));
    sctx.lineJoin = 'round';
    for (let i = R.floaters.length - 1; i >= 0; i--) {
      const f = R.floaters[i];
      f.t += dt;
      if (f.t > 1.2) { R.floaters.splice(i, 1); continue; }
      const fx = (f.x - cx) * S, fy = (f.y - cy) * S - f.t * 40 * d;
      sctx.globalAlpha = Math.min(1, (1.2 - f.t) * 3);
      sctx.lineWidth = 4 * d; sctx.strokeStyle = '#000';
      sctx.strokeText(f.text, fx, fy);
      sctx.fillStyle = f.color; sctx.fillText(f.text, fx, fy);
    }
    sctx.globalAlpha = 1;

    // joystick ring
    if (R.stick && R.stick.active && R.stick.moved) {
      const s = R.stick;
      sctx.strokeStyle = 'rgba(255,230,180,0.35)'; sctx.lineWidth = 2 * d;
      sctx.beginPath(); sctx.arc(s.ox * d, s.oy * d, 34 * d, 0, Math.PI * 2); sctx.stroke();
      sctx.fillStyle = 'rgba(255,230,180,0.45)';
      const dx = s.x - s.ox, dy = s.y - s.oy, len = Math.hypot(dx, dy) || 1, m = Math.min(len, 34);
      sctx.beginPath(); sctx.arc((s.ox + (dx / len) * m) * d, (s.oy + (dy / len) * m) * d, 13 * d, 0, Math.PI * 2); sctx.fill();
    }
  };

  R.resize();
  return R;
}

function drawRope(g, w, cx, cy) {
  const p = w.player;
  if (!p.underground && p.state !== 'reel') return;
  if (w.rope.blocked && p.state !== 'reel') return drawSnappedRope(g, w, cx, cy);
  let pts;
  if (p.state === 'reel' && p.reel) {
    const i = Math.floor(p.reel.pos);
    pts = [[p.rx, p.ry], ...p.reel.path.slice(i + 1)];
  } else {
    pts = w.rope.path.length ? [[p.rx, p.ry], ...w.rope.path.slice(1)] : [];
  }
  if (!pts.length) return;
  // from the last open-sky tile, up to the headframe wheel
  const last = pts[pts.length - 1];
  const wheel = [SHAFT_X, GROUND - 3.75];
  pts.push([last[0], GROUND - 1], wheel);
  g.strokeStyle = '#c8a46a'; g.lineWidth = 1;
  g.beginPath();
  pts.forEach(([x, y], i) => {
    const sx = Math.round(x * TS + 8 - cx) + 0.5, sy = Math.round(y * TS + (i === 0 ? 2 : 8) - cy) + 0.5;
    if (i === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
  });
  g.stroke();
}

// blocked: the rope hangs from the miner and goes nowhere (drawn red-brown, short)
function drawSnappedRope(g, w, cx, cy) {
  const p = w.player;
  const x = Math.round(p.rx * TS + 8 - cx) + 0.5, y = Math.round(p.ry * TS + 2 - cy) + 0.5;
  g.strokeStyle = '#b0563a'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y - 6); g.lineTo(x + 1, y - 11); g.stroke();
}

// concentric cut-outs: crisp pixel "bands" of light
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
  const clinging = !TILES[tileAt(w, p.x, p.y + 1)].solid;
  if (p.state === 'move') {
    const vertical = p.fx === p.x || p.moveKind === 'hop';
    const ph = Math.floor((p.t / p.dur) * 2) % 2;
    img = vertical ? (ph ? S.climb1 : S.climb2) : (ph ? S.walk1 : S.walk2);
  } else if (p.state === 'fall') img = S.fall;
  else if (p.state === 'reel') img = Math.floor(w.time * 4) % 2 ? S.climb1 : S.climb2;
  else if (p.state === 'dig' && p.dig) pick = p.dig.hitT > 0.08 ? S.pickUp : S.pickDown;
  else if (p.hang) img = Math.floor(w.time * 2) % 2 ? S.climb1 : S.climb2;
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
