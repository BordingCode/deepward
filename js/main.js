// Deepward — boot, input, loop, HUD and panels.
import { TS, ORES, ORE_KEYS, TILES, BRANCHES, TREE } from './data.js?v=5';
import {
  createMeta, createRun, step, serialize, deserialize, nodeState, buyNode, toggleRecall,
  packCount, depthOf, packFull, addOre,
} from './world.js?v=5';
import { buildArt } from './art.js?v=5';
import { createRenderer } from './render.js?v=5';
import { sfx, unlockAudio, isMuted, setMuted } from './audio.js?v=5';

const SAVE_KEY = 'deepward_save_v4';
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
for (const k of ['deepward_save_v1', 'deepward_save_v2', 'deepward_save_v3']) localStorage.removeItem(k); // older versions can't be continued

// ---------- input ----------
const KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
addEventListener('keydown', (e) => {
  if (KEYMAP[e.key]) { keys.add(KEYMAP[e.key]); e.preventDefault(); unlockAudio(); }
  if ((e.key === 'r' || e.key === 'R' || e.key === ' ') && !e.repeat && screen === 'play') { e.preventDefault(); unlockAudio(); doRecall(); }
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
  const need = Math.min(1, w.home.needed / p.maxOil);
  const showMark = p.underground && p.state !== 'recall';
  const mark = $('#oil-mark');
  mark.style.display = showMark ? 'block' : 'none';
  if (showMark) mark.style.left = (need * 100).toFixed(1) + '%';
  const margin = p.oil - w.home.needed;
  $('#oil').classList.toggle('low', showMark && margin < 20);
  $('#oil').classList.toggle('critical', (showMark && margin < 0) || (p.underground && p.oil <= 0));
  $('#hearts').textContent = '♥'.repeat(p.hearts) + '♡'.repeat(Math.max(0, p.maxHearts - p.hearts));
  $('#depth').textContent = depthOf(p.y) + ' m';
  $('#pack').textContent = `${packCount(w.pack.slots)}/${w.pack.max}`;
  $('#pack-box').classList.toggle('full', packFull(w));
  const haul = w.pack.slots.map((s) => `<span style="color:${ORES[s.ore].shine}">●</span>${s.n}`).join(' ');
  if ($('#haul').innerHTML !== haul) $('#haul').innerHTML = haul || '<span class="dim">empty</span>';
  const canGo = screen === 'play' && p.underground && !w.done;
  const rb = $('#reel-btn');
  rb.classList.toggle('show', canGo);
  const charging = p.state === 'recall';
  rb.classList.toggle('held', charging);
  rb.classList.toggle('urgent', canGo && !charging && margin < 20);
  rb.style.setProperty('--charge', charging ? (p.recall / p.recallDur).toFixed(3) : 0);
  if (canGo) {
    $('#reel-main').textContent = charging ? `Teleporting… ${Math.max(0, p.recallDur - p.recall).toFixed(1)} s` : '⇡ Return home';
    $('#reel-sub').textContent = charging ? 'Tap to cancel' : `Charges for ${w.home.time.toFixed(1)} s · keep still`;
  }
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
        if (e.ore && e.kept) { sfx.ore(ORES[e.ore].note); R.floater(e.x * TS + 8, e.y * TS + 4, `+${e.n} ${ORES[e.ore].name}`, ORES[e.ore].shine); }
        if (e.ore && !e.kept) R.floater(e.x * TS + 8, e.y * TS + 4, 'pack full', '#ff9a7a');
        if (e.oil) { sfx.oil(); R.floater(e.x * TS + 8, e.y * TS + 4, `+${Math.round(e.oil * 1.1)} s light`, '#ffd27a'); }
        break;
      }
      case 'land':
        sfx.land(e.dmg);
        if (e.dmg) { R.shake = 2; R.floater(e.x * TS + 8, e.y * TS, '−' + '♥'.repeat(e.dmg), '#ff6a6a'); }
        break;
      case 'no_climb': sfx.nope(); toast('Too high to climb. Dig steps, or tap Return home.'); break;
      case 'creak': sfx.creak(TILES[e.tile].mat); break;
      case 'rock_drop': sfx.rumble(); R.shake = Math.max(R.shake, 0.6); break;
      case 'rock_land':
        sfx.thud(e.dist); R.shake = Math.max(R.shake, e.dist > 2 ? 1.6 : 0.9);
        R.burst(e.x * TS + 8, e.y * TS + 14, TILES[e.tile].mat === 'soft' ? ['#a08c76', '#5a4a3c'] : ['#7a7f8c', '#4a4d58'], 10, 50);
        break;
      case 'rock_hit':
        sfx.land(e.dmg || 1); R.shake = 2.5;
        R.burst(e.x * TS + 8, e.y * TS + 8, ['#a4a9b6', '#5e6270', '#c4b29a'], 16, 90);
        R.floater(e.x * TS + 8, e.y * TS, e.dmg ? '−' + '♥'.repeat(e.dmg) : 'helmet!', e.dmg ? '#ff6a6a' : '#e9d3a6');
        break;
      case 'recall_start': sfx.reel(); break;
      case 'recall_cancel': sfx.click(); break;
      case 'recall_falling': sfx.nope(); break;
      case 'teleport': sfx.surface(); R.flash = 1; R.cam.init = false; break;
      case 'hop': sfx.step(); break;
      case 'lantern':
        sfx.oil(); R.floater(e.x * TS + 8, e.y * TS, `+${Math.round(e.oil * 1.1)} s light`, '#ffd27a');
        break;
      case 'need_pick': sfx.nope(); toast('Deeprock! You need the Tempered pick from the skill tree.'); break;
      case 'too_deep': sfx.nope(); toast('Something solid blocks the way deeper down… (coming in a later update)'); break;
      case 'bump': sfx.nope(); break;
      case 'pack_full': toast('Your pack is full. Go home to store your ore!'); break;
      case 'go_soon': sfx.low(); toast('Your lamp is getting low. Think about going home.'); break;
      case 'must_go': sfx.low(); toast('Return home NOW, or the lamp dies while the teleport charges!', 3500, true); break;
      case 'ember': sfx.low(); toast('The oil is gone. The wick is glowing on embers…', 3500, true); break;
      case 'home':
        save();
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
    if (!confirm('Start over? All stored ore and skills will be lost.')) return;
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
      <p class="tip">${e.count ? 'The ore goes into the village store. Spend it on upgrades.' : ''}</p>`;
  } else {
    const why = {
      oil: `Your lamp went out ${e.depth} m down.`,
      fall: `You fell ${e.dist} m and blacked out.`,
      rock: `Falling rock knocked you out ${e.depth} m down.`,
    }[e.reason] || 'You fainted.';
    const tip = {
      fall: 'Falls of 3 m or more hurt. Look before you step into a cave.',
      rock: 'Loose rock creaks and drips dust for a second before it falls. When you hear it, step aside.',
      oil: 'Tap Return home before the oil reaches the white marker on the bar. The marker is the oil the teleport burns while it charges, and it grows the deeper you go.',
    }[e.reason] || '';
    html = `<h2>You fainted</h2>
      <p class="why">${why}</p>
      <p class="tip">${tip}</p>
      <p class="gone">${e.count ? `Your pack is lost: <b>${e.count} ore</b>.` : 'Your pack was empty, so nothing was lost.'}</p>`;
  }
  $('#summary-body').innerHTML = html;
  show('summary');
}

const oreChip = (k, n, need) => `<span class="orechip ${need !== undefined && (meta.ore[k] | 0) < need ? 'short' : ''}"><i style="background:${ORES[k].color};border-color:${ORES[k].shine}"></i>${need !== undefined ? need : n}<small>${ORES[k].name}</small></span>`;
const costHtml = (cost) => Object.entries(cost).map(([k, n]) => {
  const have = meta.ore[k] | 0;
  return `<span class="cost ${have < n ? 'short' : ''}"><i style="background:${ORES[k].color};border-color:${ORES[k].shine}"></i>${n} ${ORES[k].name}<em>(${have})</em></span>`;
}).join('');

function doRecall() { if (run && toggleRecall(run)) handleEvents(); }

function renderVillage() {
  screen = 'village';
  const branch = (b) => {
    const nodes = TREE.filter((n) => n.branch === b.id).map((n) => {
      const s = nodeState(meta, n.id);
      const pips = n.costs.map((_, i) => `<i class="${i < s.level ? 'on' : ''}"></i>`).join('');
      let btn;
      if (s.state === 'max') btn = '<button disabled>Max</button>';
      else if (s.state === 'locked') btn = '<button disabled class="lock">Locked</button>';
      else btn = `<button data-buy="${n.id}" ${s.state === 'poor' ? 'disabled' : ''}>${s.level ? 'Upgrade' : 'Build'}</button>`;
      const sub = s.state === 'locked' ? `Needs ${s.needs}${s.needsLevel > 1 ? ' level ' + s.needsLevel : ''}` : n.desc(s.level);
      const price = s.state === 'max' ? '' : `<span class="price">${costHtml(s.cost)}</span>`;
      return `<div class="node ${s.state}"><div class="nt"><b>${n.name}</b><span class="pips">${pips}</span><small>${sub}</small>${price}</div>${btn}</div>`;
    }).join('');
    return `<section class="branch"><h3><span>${b.icon}</span>${b.name}</h3>${nodes}</section>`;
  };
  $('#village-body').innerHTML = `
    <div class="store"><h3>Ore store</h3><div>${ORE_KEYS.map((k) => oreChip(k, meta.ore[k] | 0)).join('')}</div></div>
    <p class="stats">Deepest: <b>${meta.stats.deepest} m</b> · Dives: ${meta.stats.runs} · Fainted: ${meta.stats.faints}</p>
    <div class="tree">${BRANCHES.map(branch).join('')}</div>`;
  for (const b of document.querySelectorAll('[data-buy]')) b.onclick = () => {
    if (buyNode(meta, b.dataset.buy)) { sfx.coin(); save(); renderVillage(); }
  };
  show('village');
}

function wire() {
  const rb = $('#reel-btn');
  rb.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); doRecall(); });
  rb.addEventListener('contextmenu', (e) => e.preventDefault());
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
  if (p.underground && !run.done && (p.oil <= 0 || (p.state !== 'recall' && p.oil < run.home.needed))) {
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
    give(ore, n = 1) { for (let i = 0; i < n; i++) addOre(run, ore); },
    oil(v) { run.player.oil = v; }, store(o) { Object.assign(meta.ore, o); }, recall() { doRecall(); },
    hold(dir) { forcedDir = dir; },
    state() { const p = run.player; return { screen, x: p.x, y: p.y, depth: depthOf(p.y), state: p.state, oil: +p.oil.toFixed(1), needed: +run.home.needed.toFixed(1), recall: +run.home.time.toFixed(1), hearts: p.hearts, store: { ...meta.ore }, pack: packCount(run.pack.slots), done: run.done && run.done.kind }; },
  };
  document.body.classList.add('booted');
}

boot();
