// Deepward — boot, input, loop, HUD and panels.
import { TS, ORES, TILES, BRANCHES, TREE } from './data.js?v=2';
import {
  createMeta, createRun, step, faint, reelUp, serialize, deserialize, nodeState, buyNode,
  packCount, packValue, depthOf, packFull,
} from './world.js?v=2';
import { buildArt } from './art.js?v=2';
import { createRenderer } from './render.js?v=2';
import { sfx, unlockAudio, isMuted, setMuted } from './audio.js?v=2';

const SAVE_KEY = 'deepward_save_v2';
const STEP = 1 / 60;
const $ = (s) => document.querySelector(s);

window.__errors = window.__errors || [];
addEventListener('error', (e) => window.__errors.push(String(e.message || e)));
addEventListener('unhandledrejection', (e) => window.__errors.push(String(e.reason)));

let meta = createMeta();
let run = null;           // the current dive (or the last finished one, drawn behind menus)
let screen = 'title';     // title | play | summary | village
let R = null;
let forcedDir = null;     // debug
let beatT = 0, saveT = 0;
const keys = new Set();

// ---------- save ----------
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(serialize(meta, run))); } catch (e) { window.__errors.push('save: ' + e.message); }
}
function loadSave() {
  try { return deserialize(JSON.parse(localStorage.getItem(SAVE_KEY))); } catch (e) { return null; }
}
localStorage.removeItem('deepward_save_v1'); // the old ladder version can't be continued

// ---------- input ----------
const KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
addEventListener('keydown', (e) => {
  if (KEYMAP[e.key]) { keys.add(KEYMAP[e.key]); e.preventDefault(); unlockAudio(); }
  if ((e.key === 'r' || e.key === 'R' || e.key === ' ') && screen === 'play') { e.preventDefault(); doReel(); }
});
addEventListener('keyup', (e) => { if (KEYMAP[e.key]) keys.delete(KEYMAP[e.key]); });
addEventListener('blur', () => keys.clear());

const stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, moved: false, t0: 0 };
function bindPointer(canvas) {
  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio();
    e.preventDefault();
    Object.assign(stick, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, moved: false, t0: performance.now() });
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!stick.active || e.pointerId !== stick.id) return;
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.ox, dy = stick.y - stick.oy, len = Math.hypot(dx, dy);
    if (len > 12) stick.moved = true;
    if (len > 60) { stick.ox = stick.x - (dx / len) * 60; stick.oy = stick.y - (dy / len) * 60; }
  });
  const end = (e) => { if (e.pointerId === stick.id) { stick.active = false; stick.id = null; } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
function axisDir(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'); }
function currentDir() {
  if (forcedDir) return forcedDir;
  if (stick.active) {
    if (stick.moved) {
      const dx = stick.x - stick.ox, dy = stick.y - stick.oy;
      return Math.hypot(dx, dy) < 12 ? null : axisDir(dx, dy);
    }
    if (performance.now() - stick.t0 > 120) {
      const p = run.player, c = R.worldToCss(p.rx * TS + 8, p.ry * TS + 8);
      const dx = stick.x - c.x, dy = stick.y - c.y;
      if (Math.hypot(dx, dy) > (TS * R.scale / R.dpr) * 0.6) return axisDir(dx, dy);
    }
    return null;
  }
  for (const k of ['up', 'down', 'left', 'right']) if (keys.has(k)) return k;
  return null;
}

// ---------- HUD ----------
let toastTimer = 0;
function toast(msg, ms = 2800, warn = false) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show'); t.classList.toggle('warn', warn);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
function hud() {
  const w = run, p = w.player;
  const f = p.oil / p.maxOil;
  $('#oil-fill').style.width = (f * 100).toFixed(1) + '%';
  const need = Math.min(1, w.rope.needed / p.maxOil);
  const showMark = p.underground && p.state !== 'reel' && isFinite(need);
  const mark = $('#oil-mark');
  mark.style.display = showMark ? 'block' : 'none';
  if (showMark) mark.style.left = (need * 100).toFixed(1) + '%';
  const margin = p.oil - w.rope.needed;
  $('#oil').classList.toggle('low', showMark && margin < 20);
  $('#oil').classList.toggle('critical', (showMark && margin < 0) || (p.underground && p.oil <= 0));
  $('#hearts').textContent = '♥'.repeat(p.hearts) + '♡'.repeat(Math.max(0, p.maxHearts - p.hearts));
  $('#depth').textContent = depthOf(p.y) + ' m';
  $('#pack').textContent = `${w.pack.slots.length}/${w.pack.max}`;
  $('#pack-box').classList.toggle('full', packFull(w));
  $('#haul').textContent = packValue(w.pack.slots);
  const canReel = screen === 'play' && p.underground && !w.done && p.state !== 'reel';
  const rb = $('#reel-btn');
  rb.classList.toggle('show', canReel);
  rb.classList.toggle('urgent', canReel && margin < 20);
  if (canReel) $('#reel-sub').textContent = isFinite(w.rope.dist) ? `${w.rope.dist} m of rope · ${Math.ceil(w.rope.dist / w.perks.reel)} s` : '';
  $('#hint').classList.toggle('show', screen === 'play' && !p.underground && meta.stats.runs === 0 && !w.done);
}

// ---------- events from the sim ----------
function handleEvents() {
  const w = run;
  for (const e of w.events) {
    switch (e.type) {
      case 'dig_hit': {
        sfx.dig(TILES[e.tile].mat);
        R.shake = Math.max(R.shake, 0.25);
        const soft = TILES[e.tile].mat === 'soft';
        R.burst(e.x * TS + 8, e.y * TS + 8, soft ? ['#82573a', '#56351f'] : ['#8a8f9c', '#474a55'], 3, 40);
        break;
      }
      case 'dug': {
        const def = TILES[e.tile];
        sfx.crumble(def.mat);
        const cols = def.mat === 'soft' ? ['#82573a', '#56351f', '#9a7656'] : ['#8a8f9c', '#5b5f6b', '#727786'];
        if (e.ore) cols.push(ORES[e.ore].color, ORES[e.ore].shine);
        R.burst(e.x * TS + 8, e.y * TS + 8, cols, 12, 70);
        if (e.ore && e.kept) { sfx.ore(ORES[e.ore].note); R.floater(e.x * TS + 8, e.y * TS + 4, (e.n > 1 ? '2× ' : '+') + ORES[e.ore].name, ORES[e.ore].shine); }
        if (e.ore && !e.kept) R.floater(e.x * TS + 8, e.y * TS + 4, 'pack full', '#ff9a7a');
        break;
      }
      case 'land':
        sfx.land(e.dmg);
        if (e.dmg) { R.shake = 2; R.floater(e.x * TS + 8, e.y * TS, '−' + '♥'.repeat(e.dmg), '#ff6a6a'); }
        break;
      case 'no_grip': sfx.nope(); toast('Nothing to hold on to up there. Dig a tunnel to climb.'); break;
      case 'need_pick': sfx.nope(); toast('Deeprock! You need the Tempered pick from the skill tree.'); break;
      case 'too_deep': sfx.nope(); toast('Something solid blocks the way deeper down… (coming in a later update)'); break;
      case 'bump': sfx.nope(); break;
      case 'pack_full': toast('Your pack is full. Reel up and sell!'); break;
      case 'go_soon': sfx.low(); toast('Your lamp is getting low. Think about the trip home.'); break;
      case 'must_go': sfx.low(); toast('Reel up NOW, or the lamp dies on the way!', 3500, true); break;
      case 'ember': sfx.low(); toast('The oil is gone. The wick is glowing on embers…', 3500, true); break;
      case 'reel': sfx.reel(); break;
      case 'home':
        sfx.surface(); save();
        setTimeout(() => showSummary(e), 500);
        break;
      case 'faint':
        sfx.faint(); save();
        setTimeout(() => showSummary(e), 800);
        break;
    }
  }
  w.events.length = 0;
}
function doReel() {
  if (run && reelUp(run)) { handleEvents(); sfx.click(); }
}

// ---------- screens ----------
function show(id) {
  for (const el of document.querySelectorAll('.panel')) el.classList.toggle('open', el.id === id);
  $('#hud').classList.toggle('on', id === null);
}
function startPlay() { screen = 'play'; show(null); }
function newDive() {
  run = createRun(meta); R.cam.init = false; save(); startPlay();
}

function renderTitle() {
  const midRun = run && !run.done;
  const btns = [];
  if (midRun) btns.push('<button id="b-continue" class="big">Continue the dive</button>');
  else if (meta.stats.runs > 0) btns.push('<button id="b-village" class="big">To the village</button>');
  else btns.push('<button id="b-start" class="big">Start digging</button>');
  if (meta.stats.runs > 0 || midRun) btns.push('<button id="b-reset" class="ghost big">Start over</button>');
  $('#title-btns').innerHTML = btns.join('');
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = () => { unlockAudio(); sfx.click(); fn(); }; };
  on('#b-continue', () => { R.cam.init = false; startPlay(); });
  on('#b-village', () => renderVillage());
  on('#b-start', () => newDive());
  on('#b-reset', () => {
    if (!confirm('Start over? All coins and skills will be lost.')) return;
    meta = createMeta(); run = null; save(); newDive();
  });
  screen = 'title'; show('title');
}

function showSummary(e) {
  screen = 'summary';
  $('#toast').classList.remove('show');
  let html;
  if (e.kind === 'home') {
    const list = e.haul.length
      ? e.haul.map((s) => `<span class="ore" style="--c:${ORES[s.ore].color};--s:${ORES[s.ore].shine}">${ORES[s.ore].name} ×${s.n}</span>`).join('')
      : '<span class="dim">Empty pack.</span>';
    html = `<h2>Back in the daylight</h2>
      <p class="why">You went ${e.depth} m deep and came home safe.</p>
      <div class="items">${list}</div>
      <p class="big-num">+${e.value} <span>coins</span></p>`;
  } else {
    const why = {
      oil: `Your lamp went out ${e.depth} m down.`,
      fall: `You fell ${e.dist} m and blacked out.`,
    }[e.reason] || 'You fainted.';
    const tip = e.reason === 'fall'
      ? 'Falls of 4 m or more hurt. Open caves have nothing to hold on to. Look before you step.'
      : 'Reel up when the oil reaches the white marker on the bar. That marker is what the trip home costs.';
    html = `<h2>You fainted</h2>
      <p class="why">${why}</p>
      <p class="tip">${tip}</p>
      <p class="gone">${e.count ? `Your pack is lost: <b>${e.count} ore</b> worth <b>${e.value}</b> coins.` : 'Your pack was empty, so nothing was lost.'}</p>`;
  }
  $('#summary-body').innerHTML = html;
  show('summary');
}

function renderVillage() {
  screen = 'village';
  const branch = (b) => {
    const nodes = TREE.filter((n) => n.branch === b.id).map((n) => {
      const s = nodeState(meta, n.id);
      const pips = n.costs.map((_, i) => `<i class="${i < s.level ? 'on' : ''}"></i>`).join('');
      let btn;
      if (s.state === 'max') btn = '<button disabled>Max</button>';
      else if (s.state === 'locked') btn = '<button disabled class="lock">Locked</button>';
      else btn = `<button data-buy="${n.id}" ${s.state === 'poor' ? 'disabled' : ''}>${s.cost} ◉</button>`;
      const sub = s.state === 'locked' ? `Needs ${s.needs}${s.needsLevel > 1 ? ' level ' + s.needsLevel : ''}` : n.desc(s.level);
      return `<div class="node ${s.state}"><div class="nt"><b>${n.name}</b><span class="pips">${pips}</span><small>${sub}</small></div>${btn}</div>`;
    }).join('');
    return `<section class="branch"><h3><span>${b.icon}</span>${b.name}</h3>${nodes}</section>`;
  };
  $('#village-body').innerHTML = `
    <div class="coins">◉ <b>${meta.coins}</b> coins</div>
    <p class="stats">Deepest: <b>${meta.stats.deepest} m</b> · Dives: ${meta.stats.runs} · Fainted: ${meta.stats.faints}</p>
    <div class="tree">${BRANCHES.map(branch).join('')}</div>`;
  for (const b of document.querySelectorAll('[data-buy]')) b.onclick = () => {
    if (buyNode(meta, b.dataset.buy)) { sfx.coin(); save(); renderVillage(); }
  };
  show('village');
}

function wire() {
  $('#reel-btn').onclick = () => doReel();
  $('#summary-next').onclick = () => { sfx.click(); renderVillage(); };
  $('#village-go').onclick = () => { unlockAudio(); sfx.click(); newDive(); };
  const mute = $('#mute-btn');
  const setIcon = () => { mute.textContent = isMuted() ? '🔇' : '🔊'; mute.classList.toggle('off', isMuted()); };
  mute.onclick = () => { setMuted(!isMuted()); setIcon(); };
  setIcon();
  $('#menu-btn').onclick = () => { save(); renderTitle(); };
}

// ---------- loop ----------
function update(dt) {
  if (screen !== 'play' || !run) return;
  step(run, dt, currentDir());
  handleEvents();
  const p = run.player;
  if (p.underground && !run.done && (p.oil <= 0 || (p.state !== 'reel' && p.oil < run.rope.needed))) {
    beatT -= dt; if (beatT <= 0) { beatT = 1.1; sfx.beat(); }
  }
  saveT += dt; if (saveT > 12) { saveT = 0; save(); }
}

let last = performance.now(), acc = 0;
function frame(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 8) { update(STEP); acc -= STEP; n++; }
  if (n >= 8) acc = 0;
  if (run) {
    R.stick = stick;
    R.draw(run, dt);
    if (screen === 'play') hud();
  }
  requestAnimationFrame(frame);
}

function boot() {
  buildArt();
  const canvas = $('#game');
  R = createRenderer(canvas);
  addEventListener('resize', () => R.resize());
  bindPointer(canvas);
  wire();
  const loaded = loadSave();
  if (loaded) { meta = loaded.meta; run = loaded.run; }
  if (!run) { run = createRun(meta); run.done = { kind: 'backdrop' }; } // scenery behind the menus
  renderTitle();
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  requestAnimationFrame(frame);
  window.__dw = {
    get run() { return run; }, get meta() { return meta; }, get screen() { return screen; },
    tp(x, y) { const p = run.player; p.x = p.rx = x; p.y = p.ry = y; p.state = 'idle'; },
    give(ore, n = 1) { for (let i = 0; i < n; i++) { const s = run.pack.slots.find((q) => q.ore === ore && q.n < run.perks.stack); if (s) s.n++; else if (run.pack.slots.length < run.pack.max) run.pack.slots.push({ ore, n: 1 }); } },
    oil(v) { run.player.oil = v; }, coins(n) { meta.coins = n; }, reel() { doReel(); },
    hold(dir) { forcedDir = dir; },
    state() { const p = run.player; return { screen, x: p.x, y: p.y, depth: depthOf(p.y), state: p.state, oil: +p.oil.toFixed(1), needed: +run.rope.needed.toFixed(1), rope: run.rope.dist, hearts: p.hearts, coins: meta.coins, pack: packCount(run.pack.slots), done: run.done && run.done.kind }; },
  };
  document.body.classList.add('booted');
}

boot();
