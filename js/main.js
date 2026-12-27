// Deepward — boot, input, loop, HUD and panels.
import { TS, ORES, GROUND, UPGRADES, LADDER_PRICE, TILES } from './data.js?v=1';
import {
  createWorld, step, wake, faint, serialize, deserialize, sellAll, buyLadders, buyUpgrade,
  upgradeCost, packCount, packValue, depthOf, onSurface,
} from './world.js?v=1';
import { buildArt } from './art.js?v=1';
import { createRenderer } from './render.js?v=1';
import { sfx, unlockAudio, isMuted, setMuted } from './audio.js?v=1';

const SAVE_KEY = 'deepward_save_v1';
const STEP = 1 / 60;
const $ = (s) => document.querySelector(s);

window.__errors = window.__errors || [];
addEventListener('error', (e) => window.__errors.push(String(e.message || e)));
addEventListener('unhandledrejection', (e) => window.__errors.push(String(e.reason)));

let world = null;
let screen = 'title';     // title | play | village | faint
let R = null;
let forcedDir = null;     // debug
let beatT = 0, saveT = 0;
const keys = new Set();

// ---------- save ----------
function save() {
  if (!world) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(serialize(world))); } catch (e) { window.__errors.push('save: ' + e.message); }
}
function loadSave() {
  try { return deserialize(JSON.parse(localStorage.getItem(SAVE_KEY))); } catch (e) { return null; }
}

// ---------- input ----------
const KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
addEventListener('keydown', (e) => { if (KEYMAP[e.key]) { keys.add(KEYMAP[e.key]); e.preventDefault(); unlockAudio(); } });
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
    if (len > 60) { stick.ox = stick.x - (dx / len) * 60; stick.oy = stick.y - (dy / len) * 60; } // floating stick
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
    // held still: dig toward where the finger is, relative to the miner
    if (performance.now() - stick.t0 > 120) {
      const p = world.player, c = R.worldToCss(p.rx * TS + 8, p.ry * TS + 8);
      const dx = stick.x - c.x, dy = stick.y - c.y;
      const dead = (TS * R.scale / R.dpr) * 0.6;
      if (Math.hypot(dx, dy) > dead) return axisDir(dx, dy);
    }
    return null;
  }
  for (const k of ['up', 'down', 'left', 'right']) if (keys.has(k)) return k;
  return null;
}

// ---------- HUD ----------
let toastTimer = 0;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
function hud() {
  const w = world, p = w.player;
  const f = p.oil / p.maxOil;
  $('#oil-fill').style.width = (f * 100).toFixed(1) + '%';
  $('#oil').classList.toggle('low', f < 0.3 && p.underground);
  $('#oil').classList.toggle('critical', f < 0.12 && p.underground);
  $('#hearts').textContent = '♥'.repeat(p.hearts) + '♡'.repeat(Math.max(0, p.maxHearts - p.hearts));
  $('#depth').textContent = depthOf(p.y) + ' m';
  $('#coins').textContent = w.coins;
  $('#ladders').textContent = w.ladders;
  $('#ladders-box').classList.toggle('low', w.ladders <= 3);
  $('#pack').textContent = `${w.pack.slots.length}/${w.pack.max}`;
  $('#pack-box').classList.toggle('full', w.pack.slots.length >= w.pack.max && w.pack.slots.every((s) => s.n >= 5));
  const surf = onSurface(w) && screen === 'play';
  $('#village-btn').classList.toggle('show', surf);
  $('#giveup-btn').classList.toggle('show', screen === 'play' && p.underground && w.ladders === 0);
  $('#hint').classList.toggle('show', surf && w.stats.dives === 0);
}

// ---------- events from the sim ----------
function handleEvents() {
  const w = world;
  for (const e of w.events) {
    switch (e.type) {
      case 'dig_hit': {
        const def = TILES[e.tile];
        sfx.dig(def.mat);
        R.shake = Math.max(R.shake, 0.25);
        const cols = e.tile === 1 || e.tile === 10 ? ['#82573a', '#56351f'] : ['#8a8f9c', '#474a55'];
        R.burst(e.x * TS + 8, e.y * TS + 8, cols, 3, 40);
        break;
      }
      case 'dug': {
        const def = TILES[e.tile];
        sfx.crumble(def.mat);
        const cols = def.mat === 'soft' ? ['#82573a', '#56351f', '#9a7656'] : ['#8a8f9c', '#5b5f6b', '#727786'];
        if (e.ore) cols.push(ORES[e.ore].color, ORES[e.ore].shine);
        R.burst(e.x * TS + 8, e.y * TS + 8, cols, 12, 70);
        if (e.ore && e.kept) { sfx.ore(ORES[e.ore].note); R.floater(e.x * TS + 8, e.y * TS + 4, '+' + ORES[e.ore].name, ORES[e.ore].shine); }
        if (e.ore && !e.kept) R.floater(e.x * TS + 8, e.y * TS + 4, 'crumbled', '#c98a63');
        break;
      }
      case 'ladder':
        sfx.ladder();
        if (e.left <= 3) R.floater(e.x * TS + 8, e.y * TS - 2, e.left ? `${e.left} ladders left` : 'last ladder!', '#ffb36a');
        break;
      case 'land':
        sfx.land(e.dmg);
        if (e.dmg) { R.shake = 2; R.floater(e.x * TS + 8, e.y * TS, '-' + '♥'.repeat(e.dmg), '#ff6a6a'); }
        break;
      case 'no_ladder': sfx.nope(); toast('Out of ladders. Each metre up needs one.'); break;
      case 'too_hard': sfx.nope(); toast('Deeprock. Too hard for this pick.'); break;
      case 'bump': sfx.nope(); break;
      case 'pack_full': toast('Pack full. That ore crumbled. Head up and sell.'); break;
      case 'oil_low': sfx.low(); toast('Lamp at 30%. Think about the way back up.'); break;
      case 'oil_critical': sfx.low(); toast('Your lamp is nearly out!'); break;
      case 'surface':
        sfx.surface(); save();
        if (e.depth > 0) toast(`Back in the daylight from ${e.depth} m.`);
        break;
      case 'pack_recovered':
        sfx.recover();
        R.floater(w.player.x * TS + 8, w.player.y * TS, 'pack found!', '#ffd88a');
        toast(e.left ? `Got ${e.got} ore back. ${e.left} didn't fit, they're still there.` : `You got your pack back! (${e.got} ore)`);
        save();
        break;
      case 'faint':
        sfx.faint(); save();
        setTimeout(() => showFaint(e), 700);
        break;
    }
  }
  w.events.length = 0;
}

// ---------- screens ----------
function show(id) {
  for (const el of document.querySelectorAll('.panel')) el.classList.toggle('open', el.id === id);
}
function startPlay() { screen = 'play'; show(null); $('#hud').classList.add('on'); }

function renderTitle() {
  const has = !!localStorage.getItem(SAVE_KEY);
  $('#title-btns').innerHTML = has
    ? '<button id="b-continue" class="big">Continue</button><button id="b-new" class="ghost">New mine</button>'
    : '<button id="b-new" class="big">Start digging</button>';
  if (has) $('#b-continue').onclick = () => { unlockAudio(); sfx.click(); world = loadSave() || createWorld(); R.cam.init = false; startPlay(); };
  $('#b-new').onclick = () => {
    if (has && !confirm('Start a new mine? Your current mine and village will be lost.')) return;
    unlockAudio(); sfx.click();
    world = createWorld(); R.cam.init = false; save(); startPlay();
  };
  screen = 'title'; show('title'); $('#hud').classList.remove('on');
}

function showFaint(e) {
  screen = 'faint';
  $('#toast').classList.remove('show');
  const why = {
    oil: `Your lamp ran dry ${e.depth} m down.`,
    fall: `You fell ${e.dist} m and blacked out ${e.depth} m down.`,
    stuck: `Out of ladders, you sat down in the dark ${e.depth} m down.`,
  }[e.reason];
  const tip = {
    oil: e.ladders < e.depth ? `The way up was ${e.depth} m and you had ${e.ladders} ladders. Turn back sooner, and carry more ladders.` : 'Turn back while the lamp is still above half. Climbing is slower than falling.',
    fall: 'Falls of 4 m or more hurt. Landing on a ladder is always safe.',
    stuck: 'Every metre up costs one ladder. Keep enough for the trip home.',
  }[e.reason];
  let pack = e.dropped
    ? `<p class="pack">Your pack (<b>${e.dropped} ore</b>, worth <b>${e.droppedValue}</b> coins) is still down there at <b>${e.depth} m</b>. It's marked on your screen.<br><b>You get one chance to fetch it.</b> Faint again first and it's gone.</p>`
    : '<p class="pack dim">Your pack was empty.</p>';
  if (e.oldLost) pack = `<p class="gone">The pack you left at ${e.oldLost.depth} m is gone for good (${e.oldLost.count} ore, ${e.oldLost.value} coins).</p>` + pack;
  $('#faint-body').innerHTML = `<p class="why">${why}</p><p class="tip">${tip}</p>${pack}`;
  show('faint');
}

function renderVillage() {
  const w = world;
  const v = packValue(w.pack.slots);
  const items = w.pack.slots.length
    ? w.pack.slots.map((s) => `<span class="ore" style="--c:${ORES[s.ore].color};--s:${ORES[s.ore].shine}">${ORES[s.ore].name} ×${s.n}</span>`).join('')
    : '<span class="dim">Your pack is empty.</span>';
  const up = (key) => {
    const c = upgradeCost(w, key), u = UPGRADES[key];
    if (c === null) return `<div class="row"><div><b>${u.name}</b><small>Fully upgraded</small></div><button disabled>Done</button></div>`;
    return `<div class="row"><div><b>${u.name}</b><small>${u.desc} · level ${w.upgrades[key]}</small></div><button data-up="${key}" ${w.coins < c ? 'disabled' : ''}>${c} ◉</button></div>`;
  };
  const lost = w.lost ? `<p class="gone">Your dropped pack is waiting at <b>${depthOf(w.lost.y)} m</b> (${packCount(w.lost.slots)} ore). One chance to fetch it.</p>` : '';
  $('#village-body').innerHTML = `
    <div class="coins">◉ <b>${w.coins}</b> coins</div>
    ${lost}
    <h3>Ore buyer</h3>
    <div class="items">${items}</div>
    <button id="b-sell" class="big" ${v ? '' : 'disabled'}>Sell all · +${v} ◉</button>
    <h3>General store</h3>
    <div class="row"><div><b>Ladders ×5</b><small>You have ${w.ladders}. One per metre climbed.</small></div><button data-lad="5" ${w.coins < 5 * LADDER_PRICE ? 'disabled' : ''}>${5 * LADDER_PRICE} ◉</button></div>
    <div class="row"><div><b>Ladders ×20</b><small>For deeper dives.</small></div><button data-lad="20" ${w.coins < 20 * LADDER_PRICE ? 'disabled' : ''}>${20 * LADDER_PRICE} ◉</button></div>
    ${up('pack')}${up('tank')}
    <p class="stats dim">Deepest: ${w.stats.deepest} m · Dives: ${w.stats.dives} · Earned: ${w.stats.earned} ◉</p>`;
  $('#b-sell').onclick = () => { const got = sellAll(w); if (got) { sfx.coin(); toast(`Sold for ${got} coins.`); } save(); renderVillage(); };
  for (const b of document.querySelectorAll('[data-lad]')) b.onclick = () => { if (buyLadders(w, +b.dataset.lad)) { sfx.coin(); save(); renderVillage(); } };
  for (const b of document.querySelectorAll('[data-up]')) b.onclick = () => { if (buyUpgrade(w, b.dataset.up)) { sfx.coin(); save(); renderVillage(); } };
}

function wire() {
  $('#village-btn').onclick = () => { sfx.click(); screen = 'village'; renderVillage(); show('village'); };
  $('#village-close').onclick = () => { sfx.click(); startPlay(); };
  $('#faint-wake').onclick = () => { sfx.click(); wake(world); R.cam.init = false; save(); startPlay(); };
  $('#giveup-btn').onclick = () => { if (confirm('Give up this dive? You will faint and drop your pack here.')) faint(world, 'stuck'); };
  const mute = $('#mute-btn');
  const setIcon = () => { mute.textContent = isMuted() ? '♪̸' : '♪'; mute.classList.toggle('off', isMuted()); };
  mute.onclick = () => { setMuted(!isMuted()); setIcon(); };
  setIcon();
  $('#menu-btn').onclick = () => { save(); renderTitle(); };
}

// ---------- loop ----------
function update(dt) {
  if (screen !== 'play' || !world) return;
  step(world, dt, currentDir());
  handleEvents();
  const p = world.player;
  if (p.underground && p.oil / p.maxOil < 0.12 && p.state !== 'fainted') {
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
  if (world) {
    R.stick = stick;
    R.draw(world, dt);
    if (screen !== 'title') hud();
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
  world = loadSave() || createWorld(); // a world behind the title screen
  renderTitle();
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  requestAnimationFrame(frame);
  window.__dw = {
    get world() { return world; }, get screen() { return screen; },
    tp(x, y) { const p = world.player; p.x = p.rx = x; p.y = p.ry = y; p.state = 'idle'; },
    give(ore, n = 1) { for (let i = 0; i < n; i++) world.pack.slots.length < world.pack.max && (world.pack.slots.find((s) => s.ore === ore && s.n < 5) ? world.pack.slots.find((s) => s.ore === ore && s.n < 5).n++ : world.pack.slots.push({ ore, n: 1 })); },
    oil(v) { world.player.oil = v; }, coins(n) { world.coins = n; }, ladders(n) { world.ladders = n; },
    hold(dir) { forcedDir = dir; },
    state() { const p = world.player; return { screen, x: p.x, y: p.y, depth: depthOf(p.y), state: p.state, oil: +p.oil.toFixed(1), hearts: p.hearts, coins: world.coins, ladders: world.ladders, pack: packCount(world.pack.slots), lost: world.lost }; },
  };
  document.body.classList.add('booted');
}

boot();
