// Deepward renderer: world -> low-res game canvas -> crisp upscale to the screen.
import { T, TS, TILES, W, H, GROUND, DIRT_DEPTH, ORES } from './data.js?v=1';
import { art, tileKey } from './art.js?v=1';
import { hash2 } from './rng.js?v=1';
import { tileAt, hasLadder, depthOf } from './world.js?v=1';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function createRenderer(screen) {
  const sctx = screen.getContext('2d');
  const game = mk(16, 16), g = game.getContext('2d');
  const light = mk(8, 8), lg = light.getContext('2d');
  const R = {
    screen, game, scale: 1, gw: 0, gh: 0, cam: { x: 0, y: 0, init: false }, shake: 0,
    parts: [], floaters: [], flicker: 1, flickT: 0, stick: null, time: 0,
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

  // world-pixel -> css-pixel (for DOM overlays / input)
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
    const k = 1 - Math.pow(0.0005, dt);
    R.cam.x += (tx - R.cam.x) * k; R.cam.y += (ty - R.cam.y) * k;
    const maxX = W * TS - R.gw;
    if (maxX < 0) R.cam.x = maxX / 2; else R.cam.x = Math.max(0, Math.min(maxX, R.cam.x));
    R.cam.y = Math.min(R.cam.y, H * TS - R.gh);
    let cx = Math.round(R.cam.x), cy = Math.round(R.cam.y);
    if (R.shake > 0) { R.shake = Math.max(0, R.shake - dt * 10); cx += Math.round((Math.random() - 0.5) * R.shake * 3); cy += Math.round((Math.random() - 0.5) * R.shake * 3); }

    g.imageSmoothingEnabled = false;
    // sky
    const groundScreenY = GROUND * TS - cy;
    if (groundScreenY > 0) {
      const grd = g.createLinearGradient(0, groundScreenY - 220, 0, groundScreenY);
      grd.addColorStop(0, '#141a3a'); grd.addColorStop(0.55, '#3a3566'); grd.addColorStop(1, '#c0705a');
      g.fillStyle = grd; g.fillRect(0, 0, R.gw, groundScreenY);
      // stars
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
    for (let y = y0; y <= y1; y++) {
      const base = y - GROUND < DIRT_DEPTH ? 'dirt' : 'stone';
      for (let x = x0; x <= x1; x++) {
        const t = w.tiles[y * W + x];
        const sx = x * TS - cx, sy = y * TS - cy;
        const v = Math.floor(hash2(x, y, 3) * 4);
        if (t === T.AIR) {
          const [img, ax, ay] = art.tiles[`wall${base}${v}`];
          g.drawImage(img, ax, ay, TS, TS, sx, sy, TS, TS);
          // soft shadow under the ceiling / beside walls
          if (TILES[tileAt(w, x, y - 1)].solid) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(sx, sy, TS, 3); }
          if (TILES[tileAt(w, x - 1, y)].solid) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(sx, sy, 2, TS); }
          if (TILES[tileAt(w, x + 1, y)].solid) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(sx + TS - 2, sy, 2, TS); }
        } else {
          const key = tileKey(t, base, v);
          const [img, ax, ay] = art.tiles[key];
          g.drawImage(img, ax, ay, TS, TS, sx, sy, TS, TS);
          // rim light on faces that touch open air
          if (y > GROUND && tileAt(w, x, y - 1) === T.AIR) { g.fillStyle = 'rgba(255,230,200,0.16)'; g.fillRect(sx, sy, TS, 1); }
          if (tileAt(w, x, y + 1) === T.AIR) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(sx, sy + TS - 2, TS, 2); }
        }
        if (w.flags[y * W + x] & 1) g.drawImage(art.sprites.ladder, sx, sy);
      }
    }

    // dig cracks
    if (p.state === 'dig' && p.dig) {
      const d = p.dig, sx = d.x * TS - cx, sy = d.y * TS - cy;
      const stage = Math.min(3, Math.floor(d.prog * 4));
      g.fillStyle = 'rgba(10,6,4,0.8)';
      const C = [[[7, 6], [8, 7], [8, 8], [7, 9]], [[5, 4], [6, 5], [10, 9], [11, 10], [4, 11], [5, 10]], [[2, 2], [3, 3], [12, 3], [13, 2], [3, 13], [12, 12], [13, 13], [8, 2], [8, 13]]];
      for (let s = 0; s < stage; s++) for (const [a, b] of C[s]) g.fillRect(sx + a, sy + b, 1, 1);
      // tiny shake of the tile being hit
    }

    // dropped pack
    if (w.lost) {
      const lx = w.lost.x * TS - cx, ly = w.lost.y * TS - cy + Math.round(Math.sin(R.time * 3) * 1.5);
      g.drawImage(art.sprites.pack, lx, ly);
    }

    // player
    drawPlayer(g, w, cx, cy, R.time);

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
    // daylight reaches a few rows down
    const sky = (GROUND * TS - cy) / 2;
    if (sky > -60) {
      const grd = lg.createLinearGradient(0, sky, 0, sky + 50);
      grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = grd; lg.fillRect(0, 0, lw, sky + 50);
    }
    const oilF = p.oil / p.maxOil;
    const lampR = (2.1 + 3.2 * Math.min(1, oilF / 0.5)) * TS * R.flicker;
    const plx = (pcx - cx) / 2, ply = (pcy - cy - 3) / 2;
    banded(lg, plx, ply, lampR / 2);
    if (w.lost) banded(lg, (w.lost.x * TS + 8 - cx) / 2, (w.lost.y * TS + 8 - cy) / 2, (1.4 + Math.sin(R.time * 3) * 0.2) * TS / 2, 3, 0.35);
    // village windows & lamps glow at night
    g.imageSmoothingEnabled = false;
    g.drawImage(light, 0, 0, lw, lh, 0, 0, lw * 2, lh * 2);
    // warm tint near the lamp
    g.globalCompositeOperation = 'lighter';
    const warm = g.createRadialGradient(pcx - cx, pcy - cy - 3, 0, pcx - cx, pcy - cy - 3, lampR);
    warm.addColorStop(0, 'rgba(255,170,80,0.16)'); warm.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = warm; g.fillRect(0, 0, R.gw, R.gh);
    g.globalCompositeOperation = 'source-over';

    // floating text (above the darkness)
    g.font = '8px Tiny5, monospace';
    g.textAlign = 'center';
    for (let i = R.floaters.length - 1; i >= 0; i--) {
      const f = R.floaters[i];
      f.t += dt;
      if (f.t > 1.1) { R.floaters.splice(i, 1); continue; }
      const fx = Math.round(f.x - cx), fy = Math.round(f.y - cy - f.t * 18);
      g.fillStyle = '#000'; g.fillText(f.text, fx + 1, fy + 1);
      g.fillStyle = f.color; g.fillText(f.text, fx, fy);
    }

    // off-screen arrow to the dropped pack
    if (w.lost) {
      const lx = w.lost.x * TS + 8 - cx, ly = w.lost.y * TS + 8 - cy;
      if (lx < 0 || lx > R.gw || ly < 0 || ly > R.gh) {
        const ax = Math.max(8, Math.min(R.gw - 8, lx)), ay = Math.max(14, Math.min(R.gh - 10, ly));
        const dm = Math.abs(depthOf(w.lost.y) - depthOf(p.y));
        g.drawImage(art.sprites.pack, Math.round(ax - 8), Math.round(ay - 10));
        g.fillStyle = '#000'; g.fillText(`${dm}m`, ax + 1, ay + 10);
        g.fillStyle = '#ffd88a'; g.fillText(`${dm}m`, ax, ay + 9);
      }
    }

    // to the screen
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(game, 0, 0, R.gw, R.gh, 0, 0, R.gw * R.scale, R.gh * R.scale);

    // joystick ring (screen space, css px * dpr)
    if (R.stick && R.stick.active && R.stick.moved) {
      const s = R.stick, d = R.dpr;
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

// concentric cut-outs: crisp pixel "bands" of light
function banded(lg, x, y, r, bands = 4, strength = 0.42) {
  for (let i = bands; i >= 1; i--) {
    lg.fillStyle = `rgba(0,0,0,${strength})`;
    lg.beginPath(); lg.arc(Math.round(x), Math.round(y), Math.max(1, (r * i) / bands), 0, Math.PI * 2); lg.fill();
  }
  lg.fillStyle = 'rgba(0,0,0,1)';
  lg.beginPath(); lg.arc(Math.round(x), Math.round(y), r * 0.3, 0, Math.PI * 2); lg.fill();
}

function drawPlayer(g, w, cx, cy, time) {
  const p = w.player, S = art.sprites;
  const sx = Math.round(p.rx * TS - cx), sy = Math.round(p.ry * TS - cy);
  let img = S.idle, pick = null;
  if (p.state === 'move') {
    const climbing = p.fx === p.x;
    const ph = Math.floor((p.t / p.dur) * 2) % 2;
    img = climbing ? (ph ? S.climb1 : S.climb2) : (ph ? S.walk1 : S.walk2);
  } else if (p.state === 'fall') img = S.fall;
  else if (p.state === 'dig' && p.dig) {
    const ph = p.dig.hitT > 0.08;
    pick = ph ? S.pickUp : S.pickDown;
  } else if (hasLadder(w, p.x, p.y) && !TILES[tileAt(w, p.x, p.y + 1)].solid) img = S.climb1;
  const flip = p.facing < 0;
  g.save();
  if (flip) { g.translate(sx + 16, sy); g.scale(-1, 1); } else g.translate(sx, sy);
  g.drawImage(img, 0, 0);
  if (pick) {
    const d = p.dig.dir;
    if (d === 'down') { g.save(); g.translate(8, 16); g.rotate(Math.PI / 2); g.drawImage(pick, -8, -16); g.restore(); }
    else if (d === 'up') { g.save(); g.translate(8, 0); g.rotate(-Math.PI / 2); g.drawImage(pick, -8, -8); g.restore(); }
    else g.drawImage(pick, 0, 0);
  }
  g.restore();
}

export { ORES };
