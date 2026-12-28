// Deepward — boot, input, loop, HUD and panels.
import {
  TS, ORES, ORE_KEYS, TILES, BRANCHES, TREE, BOONS, TAGS, MILESTONES, JOURNAL, LAYERS, TIER_NAMES,
  SMELT_RATE, HEAT_MAX, HEAT_RULES, EVENTS, GROUND, PEOPLE, PAGES, layerIndex,
} from './data.js?v=24';
import {
  createMeta, nodeState, buyNode, lvl, perks, startOptions, smelt, mergeMeta, affordableCount, boonPool, setHeat, canAfford,
} from './meta.js?v=24';
import {
  createRun, step, toggleRecall, packCount, depthOf, packFull, addOre, pickBoon, rerollOffer, makeOffer,
  serializeRun, deserializeRun, boonDef, declineOffer, SAVE_VERSION,
} from './world.js?v=24';
import { buildArt, buildSurface } from './art.js?v=24';
import { nodeIcon, personIcon } from './icons.js?v=24';
import { createRenderer } from './render.js?v=24';
import { sfx, unlockAudio, isMuted, setMuted } from './audio.js?v=24';
import { initValley, enterValley, leaveValley, valleyFrame, valleyLoad, valleyReset, valleySave } from './valley-main.js?v=24';
import { initSea, enter as enterSea, leave as leaveSea, seaFrame, seaLoad, seaReset, seaSave, seaTown, seaDawn } from './sea-main.js?v=24';

const SAVE_KEY = 'deepward_save_v5';
const STEP = 1 / 60;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

window.__errors = window.__errors || [];
addEventListener('error', (e) => window.__errors.push(String(e.message || e)));
addEventListener('unhandledrejection', (e) => window.__errors.push(String(e.reason)));

let meta = createMeta();
let run = null;
let screen = 'title';     // title | play | summary | village | ending
let R = null;
let forcedDir = null;
let beatT = 0, saveT = 0, endT = 0;
let vtab = 'up', btab = 'pick';
const tsel = {};
const keys = new Set();

// ---------- save ----------
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, meta, run: serializeRun(run) })); } catch (e) { window.__errors.push('save: ' + e.message); }
}
function loadSave() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d || d.v !== SAVE_VERSION) return null;
    const m = mergeMeta(d.meta);
    return { meta: m, run: deserializeRun(m, d.run) };
  } catch (e) { window.__errors.push('load: ' + e.message); return null; }
}
const hadOldSave = ['deepward_save_v1', 'deepward_save_v2', 'deepward_save_v3', 'deepward_save_v4'].some((k) => localStorage.getItem(k));
for (const k of ['deepward_save_v1', 'deepward_save_v2', 'deepward_save_v3', 'deepward_save_v4']) localStorage.removeItem(k);

function refreshSurface() {
  const L = (id) => lvl(meta, id);
  const any = (b) => TREE.some((n) => n.branch === b && L(n.id) > 0);
  R.surface = buildSurface({
    smithy: any('pick'), lamps: any('lamp'), store: any('pack'), workshop: any('gear'), shrine: any('boons'),
    smelter: L('smelter') > 0, rig: L('rig') > 0, waystone: L('way1') > 0, lit: meta.heartBroken,
    flags: Object.keys(meta.badges).filter((k) => meta.badges[k]).length, sun: meta.lampLit, town: seaTown(), dawn: seaDawn(),
  });
}

// ---------- input ----------
const KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
addEventListener('keydown', (e) => {
  if (KEYMAP[e.key]) { keys.add(KEYMAP[e.key]); e.preventDefault(); unlockAudio(); }
  if ((e.key === 'r' || e.key === 'R' || e.key === ' ') && !e.repeat && screen === 'play') { e.preventDefault(); unlockAudio(); doRecall(); }
  if (screen === 'play' && run && run.offer && /^[1-4]$/.test(e.key)) { const id = run.offer.cards[+e.key - 1]; if (id) choose(id); }
});
addEventListener('keyup', (e) => { if (KEYMAP[e.key]) keys.delete(KEYMAP[e.key]); });
addEventListener('blur', () => keys.clear());

const stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, moved: false, t0: 0 };
function bindPointer(canvas) {
  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio(); e.preventDefault();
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
// Chapter 2 steering: the finger is where the boat goes; keys push it
function seaTarget(V) {
  if (stick.active) return V.toWorld(stick.x, stick.y);
  const b = window.__sea && window.__sea.s && window.__sea.s.boat;
  if (!b) return null;
  if (forcedDir || keys.size) {
    const d = forcedDir || [...keys][0], v = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[d];
    return v ? { x: b.x + v[0] * 40, y: b.y + v[1] * 40 } : null;
  }
  return null;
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
  t.innerHTML = msg; t.classList.add('show'); t.classList.toggle('warn', warn);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
const oreDot = (k) => `<i class="dot" style="background:${ORES[k].color};border-color:${ORES[k].shine}"></i>`;
let lastBoonKey = '';
let lastPack = 0;
function hud() {
  const w = run, p = w.player;
  const f = Math.max(0, p.oil / p.maxOil);
  $('#oil-fill').style.width = (f * 100).toFixed(1) + '%';
  $('#oil-num').textContent = p.oil > 0 ? `${Math.ceil(p.oil)} s` : (p.ember > 0 ? `embers ${Math.ceil(p.ember)} s` : '0 s');
  const need = Math.min(1, w.home.needed / p.maxOil);
  const showMark = p.underground && p.state !== 'recall';
  const mark = $('#oil-mark');
  mark.style.display = showMark ? 'block' : 'none';
  if (showMark) mark.style.left = (need * 100).toFixed(1) + '%';
  const margin = p.oil - w.home.needed;
  $('#oil').classList.toggle('low', showMark && margin < 15);
  $('#oil').classList.toggle('critical', (showMark && margin < 0) || (p.underground && p.oil <= 0));
  $('#oil').classList.toggle('hot', w.nearLava && !w.perks.heatShield);
  $('#hearts').textContent = p.maxHearts > 5 ? `♥ ${Math.max(0, p.hearts)}/${p.maxHearts}` : '♥'.repeat(Math.max(0, p.hearts)) + '♡'.repeat(Math.max(0, p.maxHearts - p.hearts));
  const d = depthOf(p.y);
  $('#depth').textContent = d + ' m';
  $('#layer').textContent = p.y < GROUND ? 'Surface' : LAYERS[layerIndex(p.y - GROUND)].name;
  const pc = packCount(w.pack.slots);
  if (pc > lastPack) { const b = $('#pack-box'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  lastPack = pc;
  $('#pack').textContent = `${pc}/${w.pack.max}`;
  $('#pack-box').classList.toggle('full', packFull(w));
  const haul = w.pack.slots.map((s) => `${oreDot(s.ore)}${s.n}`).join(' ');
  if ($('#haul').innerHTML !== haul) $('#haul').innerHTML = haul || '<span class="dim">empty</span>';
  const bk = JSON.stringify(w.boons) + w.hardhat;
  if (bk !== lastBoonKey) {
    lastBoonKey = bk;
    $('#boonbar').innerHTML = Object.entries(w.boons).filter(([, n]) => n).map(([id, n]) => {
      const b = boonDef(id);
      return `<span class="bchip" style="--c:${TAGS[b.tag]}">${esc(b.name)}${n > 1 ? ' ×' + n : ''}</span>`;
    }).join('');
  }
  const canGo = screen === 'play' && p.underground && !w.done && !w.offer && p.state !== 'ending';
  const rb = $('#reel-btn');
  rb.classList.toggle('show', canGo);
  const charging = p.state === 'recall';
  rb.classList.toggle('held', charging);
  rb.classList.toggle('urgent', canGo && !charging && margin < 15);
  rb.style.setProperty('--charge', charging ? (p.recall / p.recallDur).toFixed(3) : 0);
  if (canGo) {
    $('#reel-main').textContent = charging ? `Teleporting… ${Math.max(0, p.recallDur - p.recall).toFixed(1)} s` : '⇡ Return home';
    $('#reel-sub').textContent = charging ? 'Tap to cancel' : `${w.home.time.toFixed(1)} s · keep still`;
  }
  $('#hint').classList.toggle('show', screen === 'play' && !p.underground && meta.stats.runs === 0 && !w.done && !w.offer);
}

// ---------- boon offers ----------
const OFFER_TEXT = {
  depth: ['10 m deeper!', 'Lasts this dive.'],
  crate: ['Relic crate!', 'Lasts this dive.'],
  gate: ['Through the gate!', 'Lasts this dive.'],
  start: ['Blessed start', 'Lasts this dive.'],
  mole: ['The mole trades', 'A boon for 8 ore from your pack.'],
};
function showOffer() {
  const o = run.offer;
  const [title, sub] = OFFER_TEXT[o.kind] || OFFER_TEXT.depth;
  $('#offer-title').textContent = title;
  $('#offer-sub').textContent = sub;
  $('#offer-cards').innerHTML = o.cards.map((id, i) => {
    const b = boonDef(id), held = run.boons[id] | 0;
    return `<button class="boon ${b.curse ? 'curse' : ''}" data-boon="${id}" style="--c:${TAGS[b.tag]}">
      <span class="tag">${b.curse ? '☠ Cursed' : b.tag}</span><b>${esc(b.name)}${held ? ` <small>(you have ${held})</small>` : ''}</b><span class="bd">${esc(b.desc)}</span><kbd>${i + 1}</kbd></button>`;
  }).join('');
  for (const el of document.querySelectorAll('[data-boon]')) el.onclick = () => choose(el.dataset.boon);
  const rr = $('#offer-reroll');
  rr.style.display = run.rerolls > 0 ? 'block' : 'none';
  $('#offer-skip').style.display = o.kind === 'mole' ? 'block' : 'none';
  rr.textContent = `Reroll (${run.rerolls} left)`;
  show('offer', true);
}
function choose(id) {
  unlockAudio();
  if (!run || !run.offer) return;
  if (pickBoon(run, id)) { boonDef(id).curse ? sfx.curse() : sfx.boon(); handleEvents(); }
}

// ---------- events from the sim ----------
const MAT_COLS = { soft: ['#82573a', '#56351f', '#9a7656'], hard: ['#8a8f9c', '#5b5f6b', '#727786'], glass: ['#9ad8f0', '#5a8ac0', '#e8fbff'], wood: ['#9a6a36', '#5a3a1e', '#ffd24a'] };
function handleEvents() {
  const w = run;
  for (const e of w.events) {
    const wx = (e.x ?? 0) * TS + 8, wy = (e.y ?? 0) * TS + 8;
    switch (e.type) {
      case 'dig_hit': {
        const mat = TILES[e.tile].mat || 'hard';
        sfx.dig(mat);
        R.shake = Math.max(R.shake, e.crit ? 0.8 : 0.25);
        R.burst(wx, wy, MAT_COLS[mat], 3, 40);
        if (e.crit) { sfx.crit(); R.floater(wx, wy - 6, 'CRIT!', '#ffe14a'); }
        break;
      }
      case 'dig_start':
        if (e.hits >= 25 && !TILES[e.tile].firstLamp && !w.cool.toohard) { w.cool.toohard = 1; toast('Too hard. Upgrade your pick.', 3000, true); }
        break;
      case 'dug': {
        const def = TILES[e.tile];
        sfx.crumble(def.mat);
        const cols = (MAT_COLS[def.mat] || MAT_COLS.hard).slice();
        if (e.ore) cols.push(ORES[e.ore].color, ORES[e.ore].shine);
        R.burst(wx, wy, cols, e.ore ? 16 : 10, e.ore ? 90 : 70);
        if (e.ore && e.n) { sfx.ore(ORES[e.ore].note); R.floater(wx, wy - 4, `+${e.n} ${ORES[e.ore].name}`, ORES[e.ore].shine, e.n > 1); }
        if (e.ore && e.lost) R.floater(wx, wy + 6, 'pack full!', '#ff9a7a');
        if (e.oil) { sfx.oil(); R.floater(wx, wy - 4, `+${Math.round(e.oil)} s light`, '#ffd27a'); }
        break;
      }
      case 'blast': sfx.blast(); R.shake = 3; R.burst(wx, wy, ['#ffd24a', '#ff8a3a', '#fff4c0', '#aa4a2a'], 30, 140); R.flash = 0.25; R.flashCol = '255,200,120'; break;
      case 'magnet': R.burst(wx, wy, ['#ffd24a', '#fff'], 4, 30); break;
      case 'land':
        sfx.land(e.dmg);
        if (e.dist >= 2) R.burst(wx, wy + 7, ['#8a7866', '#a08c76', '#5a4a3c'], 4 + e.dist, 35);
        if (e.dmg) { R.shake = 2; R.floater(wx, wy - 8, '−' + '♥'.repeat(e.dmg), '#ff6a6a'); }
        break;
      case 'hurt':
        if (e.reason === 'gas' || e.reason === 'lava') { R.floater(wx, wy - 8, '−♥', '#ff6a6a'); R.shake = 2; sfx.land(1); }
        R.flash = 0.3; R.flashCol = '255,60,60';
        break;
      case 'no_climb': sfx.nope(); toast('Too high to climb.'); break;
      case 'creak': sfx.creak(TILES[e.tile].mat); break;
      case 'rock_drop': sfx.rumble(); R.shake = Math.max(R.shake, 0.6); break;
      case 'rock_land':
        sfx.thud(e.dist); R.shake = Math.max(R.shake, e.dist > 2 ? 1.6 : 0.9);
        R.burst(wx, wy + 6, ['#a08c76', '#5a4a3c', '#7a7f8c'], 10, 50);
        break;
      case 'rock_hit':
        sfx.land(e.dmg || 1); R.shake = 2.5;
        R.burst(wx, wy, ['#a4a9b6', '#5e6270', '#c4b29a'], 16, 90);
        R.floater(wx, wy - 8, e.dmg ? '−' + '♥'.repeat(e.dmg) : e.note === 'eater' ? '+6 s light' : e.note === 'hardhat' ? 'hard hat!' : 'helmet!', e.dmg ? '#ff6a6a' : '#e9d3a6');
        break;
      case 'gas_hiss': sfx.hiss(); toast('Gas! Get away!', 2200, true); break;
      case 'gas_boom': if (Math.random() < 0.4) sfx.boom(); R.shake = Math.max(R.shake, 2); R.burst(wx, wy, ['#e8ff8a', '#ffd24a', '#9ae88a'], 8, 80); break;
      case 'lava_warn': sfx.lava(); R.floater(wx, wy - 6, 'lava!', '#ffb02a'); break;
      case 'lava_block': sfx.nope(); toast('Lava burns!'); break;
      case 'tremor_warn': sfx.tremor(); R.shake = 1.5; toast('Tremor! Rocks will fall.', 2200, true); break;
      case 'tremor': R.shake = 4; sfx.rumble(); break;
      case 'recall_start': sfx.reel(); break;
      case 'recall_cancel': sfx.click(); break;
      case 'recall_falling': sfx.nope(); break;
      case 'teleport': sfx.surface(); R.flash = 1; R.flashCol = '220,245,255'; R.cam.init = false; break;
      case 'hop': sfx.step(); break;
      case 'lantern': sfx.oil(); R.floater(wx, wy - 8, `+${Math.round(e.oil)} s light`, '#ffd27a'); break;
      case 'gate': sfx.nope(); toast(`Needs the <b>${e.needName.replace(' pick', ' pick head')}</b>.`, 3000); break;
      case 'gate_through': sfx.gate(); R.shake = 4; R.flash = 0.5; R.flashCol = '255,233,160'; R.burst(w.player.x * TS + 8, w.player.y * TS, ['#ffe9a0', '#fff', '#c4b29a'], 40, 160); R.floater(w.player.x * TS + 8, w.player.y * TS - 16, e.layer.toUpperCase(), '#ffe9a0', true); break;
      case 'bottom': sfx.nope(); toast('Bedrock.'); break;
      case 'bump': sfx.nope(); break;
      case 'pack_full': toast('Pack full!'); break;
      case 'go_soon': sfx.low(); toast('Lamp getting low.'); break;
      case 'must_go': sfx.low(); toast('Go home NOW!', 3000, true); break;
      case 'ember': sfx.low(); toast('Out of oil!', 3000, true); break;
      case 'offer': sfx.offer(); break;
      case 'boon': { const b = boonDef(e.id); R.floater(w.player.x * TS + 8, w.player.y * TS - 10, b.name, TAGS[b.tag]); break; }
      case 'reroll': sfx.click(); break;
      case 'no_boons': R.floater(w.player.x * TS + 8, w.player.y * TS - 10, '+8 s light', '#ffd27a'); break;
      case 'second_wind': sfx.recover(); R.flash = 0.8; R.flashCol = '255,240,180'; toast('Second wind! Go home!', 3000, true); break;
      case 'heart_hit': sfx.heartHit(); R.shake = 2; R.burst(wx, wy, ['#ff6a8a', '#ffc0d4', '#e02a5a'], 10, 80); break;
      case 'page': sfx.mile(); R.floater(wx, wy - 6, "Orla's page!", '#f2e2b8', true); break;
      case 'lamp_feed': sfx.ore(8); R.burst(wx, wy, ['#ffe070', '#fffbe0', '#f0b030'], 8, 60); R.floater(wx, wy - 14, String(e.left), '#ffe070'); break;
      case 'lamp_hungry': sfx.nope(); toast('It needs <b>Sunstone</b>.', 2500); break;
      case 'lamp_lit': sfx.heartBreak(); R.flash = 1; R.flashCol = '255,240,190'; R.shake = 5; R.burst(wx, wy, ['#ffe070', '#fffbe0', '#fff'], 70, 220); break;
      case 'cat': sfx.recover(); R.floater(wx, wy - 10, 'Mrrp.', '#e2ad2e', true); break;
      case 'mole_poor': toast('The mole wants 8 ore.', 2200); break;
      case 'mole_bye': R.floater(w.player.x * TS + 8, w.player.y * TS - 10, 'Suit yourself.', '#c8a878'); break;
      case 'heal': sfx.recover(); R.floater(w.player.x * TS + 8, w.player.y * TS - 10, '+♥', '#ff8a8a'); break;
      case 'heart_wake': sfx.tremor(); R.shake = 3; R.flash = 0.35; R.flashCol = '255,60,110'; break;
      case 'heart_beat': sfx.heartBeat(e.phase); R.shake = 2 + e.phase; R.flash = 0.15 + 0.08 * e.phase; R.flashCol = '255,40,90'; break;
      case 'heart_break': sfx.heartBreak(); R.flash = 1; R.flashCol = '255,230,240'; R.shake = 6; R.burst(wx, wy, ['#ff6a8a', '#ffc0d4', '#fff'], 60, 200); ; break;
      case 'home': save(); setTimeout(() => showSummary(e), 500); break;
      case 'ending': save(); setTimeout(() => startEnding(e), 300); break;
      case 'faint': sfx.faint(); save(); setTimeout(() => showSummary(e), 800); break;
    }
  }
  w.events.length = 0;
}

// ---------- screens ----------
function show(id, keepHud = false) {
  for (const el of document.querySelectorAll('.panel')) el.classList.toggle('open', el.id === id);
  $('#hud').classList.toggle('on', id === null || keepHud);
}
function startPlay() { screen = 'play'; show(null); }
function newDive(start = meta.start) {
  const opts = startOptions(meta);
  if (!opts.includes(start)) start = 0;
  run = createRun(meta, { start });
  R.cam.init = false; lastBoonKey = '';
  save(); startPlay();
  const ev = run.event && EVENTS.find((x) => x.id === run.event);
  if (ev) setTimeout(() => toast(ev.text, 3000), 400);
}

function renderTitle() {
  const midRun = run && !run.done;
  const btns = [];
  if (seaDawn()) btns.push('<button id="b-valley" class="big">The Valley ☀</button>');
  if (meta.lampLit) btns.push(`<button id="b-sea" class="big ${seaDawn() ? 'ghost' : ''}">The Black Sea ⛵</button>`);
  if (midRun) btns.push('<button id="b-continue" class="big">Continue the dive</button>');
  else if (meta.stats.runs > 0) btns.push('<button id="b-village" class="big">To the village</button>');
  else btns.push('<button id="b-start" class="big">Start digging</button>');
  if (meta.stats.runs > 0 || midRun) btns.push('<button id="b-reset" class="ghost big">New game</button>');
  $('#title-btns').innerHTML = btns.join('') + (hadOldSave && meta.stats.runs === 0 ? '<p class="tip">New version: old saves start fresh.</p>' : '');
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = () => { unlockAudio(); sfx.click(); fn(); }; };
  on('#b-continue', () => { R.cam.init = false; startPlay(); });
  on('#b-village', () => renderVillage());
  on('#b-sea', () => enterSea());
  on('#b-valley', () => enterValley());
  on('#b-start', () => newDive(0));
  on('#b-reset', () => {
    if (!confirm('Start a new game? Everything is wiped: the mine, the sea and the valley.')) return;
    meta = createMeta(); run = null; seaReset(); valleyReset(); refreshSurface(); save(); newDive(0);
  });
  leaveSea(); leaveValley();
  screen = 'title'; show('title');
}

const BONUS_TEXT = (b) => Object.entries(b).map(([k, v]) => ({ oil: `+${v} s light`, power: `+${Math.round(v * 100)}% power`, speed: `+${Math.round(v * 100)}% speed`, pack: `+${v} pack` }[k])).join(', ');
function nearestBuy() {
  // the upgrade you're closest to affording
  let best = null;
  for (const n of TREE) {
    const s = nodeState(meta, n.id);
    if (s.state !== 'poor') continue;
    const short = Object.entries(s.cost).reduce((a, [k, v]) => a + Math.max(0, v - (meta.ore[k] | 0)), 0);
    if (!best || short < best.short) best = { n, s, short };
  }
  return best;
}
// how far the story has come: deepest layer reached, 5 after the Heart
export function storyStage(m) { return m.lampLit ? 8 : m.stats.deepest >= 243 ? 7 : m.stats.deepest >= 203 ? 6 : m.heartBroken ? 5 : Math.min(4, layerIndex(m.stats.deepest)); }
function villagerHtml(fainted) {
  const who = PEOPLE[meta.stats.runs % PEOPLE.length];
  const lines = fainted ? who.faint : [who.lines[Math.min(storyStage(meta), who.lines.length - 1)]];
  const line = lines[meta.stats.runs % lines.length];
  return `<div class="say"><img src="${personIcon(who.id)}" alt=""><div><b>${esc(who.name)}</b><p>${esc(line)}</p></div></div>`;
}
function showSummary(e) {
  screen = 'summary';
  $('#toast').classList.remove('show');
  let html;
  if (e.kind !== 'faint') {
    const list = e.haul.length
      ? e.haul.map((s) => `<span class="ore" style="--c:${ORES[s.ore].color};--s:${ORES[s.ore].shine}">${ORES[s.ore].name} ×${s.n}</span>`).join('')
      : '<span class="dim">Empty pack.</span>';
    html = `<h2>Home!</h2>
      <p class="why">${e.depth} m · ${e.count} ore</p>
      <div class="items">${list}</div>
      ${e.rig ? `<p class="tip">Drill rig: +${e.rig.n} ${ORES[e.rig.ore].name}</p>` : ''}`;
  } else {
    const why = { oil: 'Your lamp went out.', fall: `You fell ${e.dist} m.`, rock: 'Hit by falling rock.', gas: 'Burned by gas.', lava: 'Burned by lava.' }[e.reason] || '';
    const tip = { oil: 'Go home before the white mark.', fall: 'Falls of 3 m+ hurt.', rock: 'Creaking rock falls. Step aside.', gas: 'Gas hisses, then burns.', lava: 'Lava bubbles, then flows.' }[e.reason] || '';
    html = `<h2>You fainted</h2>
      <p class="why">${why}</p>
      <p class="tip">${tip}</p>
      <p class="gone">${e.count ? `Lost <b>${e.count} ore</b>.` : 'Nothing lost.'}</p>`;
  }
  const recs = [];
  if (e.rec && e.rec.deepest) recs.push(`New deepest: <b>${meta.stats.deepest} m</b>`);
  if (e.rec && e.rec.haul && e.count > 0) recs.push(`Biggest haul: <b>${e.count} ore</b>`);
  if (recs.length) html += `<div class="recs">${recs.map((r) => `<span>★ ${r}</span>`).join('')}</div>`;
  if (e.miles && e.miles.length) {
    sfx.mile();
    html += e.miles.map((id) => {
      const m = MILESTONES.find((x) => x.id === id), page = MILESTONES.indexOf(m);
      return `<div class="mile"><b>✓ ${esc(m.name)}</b>${BONUS_TEXT(m.bonus) ? `<span>Bonus: ${BONUS_TEXT(m.bonus)}</span>` : ''}<span>New journal page</span></div>`;
    }).join('');
  }
  if (e.page != null) html += `<div class="page"><b>Orla's page ${e.page + 1}/${PAGES.length}</b><p>“${esc(PAGES[e.page].text)}”</p><span>— O.</span></div>`;
  else if (e.pageLost) html += `<p class="gone">Orla's page was lost too.</p>`;
  html += villagerHtml(e.kind === 'faint');
  const n = affordableCount(meta);
  if (n) html += `<p class="afford"><b>${n}</b> upgrade${n > 1 ? 's' : ''} ready</p>`;
  else {
    const nb = nearestBuy();
    if (nb) html += `<p class="tip">Next: <b>${esc(nb.n.name)}</b> needs ${Object.entries(nb.s.cost).filter(([k, v]) => (meta.ore[k] | 0) < v).map(([k, v]) => `${v - (meta.ore[k] | 0)} more ${ORES[k].name}`).join(' and ')}.</p>`;
  }
  $('#summary-body').innerHTML = html;
  show('summary');
}

const costHtml = (cost) => Object.entries(cost).map(([k, n]) => {
  const have = meta.ore[k] | 0;
  return `<span class="cost ${have < n ? 'short' : ''}">${oreDot(k)}${n} ${ORES[k].name}<em>(${have})</em></span>`;
}).join('');
const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : String(n));

function doRecall() { if (run && toggleRecall(run)) handleEvents(); }

function renderStore() {
  const seen = (k) => (meta.ore[k] | 0) > 0 || (meta.stats.got[k] | 0) > 0;
  const unseen = ORE_KEYS.filter((k) => !seen(k)).length;
  $('#store').innerHTML = `<div class="store">${ORE_KEYS.filter(seen).map((k) => `<span class="orechip">${oreDot(k)}${fmt(meta.ore[k] | 0)}<small>${ORES[k].name}</small></span>`).join('')}${unseen ? `<span class="orechip unknown">+${unseen} more ore${unseen > 1 ? 's' : ''} deeper down</span>` : ''}</div>`;
}

function renderUpgrades() {
  const tabs = BRANCHES.map((b) => {
    const n = TREE.filter((x) => x.branch === b.id && nodeState(meta, x.id).state === 'buy').length;
    return `<button data-branch="${b.id}" class="${btab === b.id ? 'on' : ''}"><span>${b.icon}</span>${b.name}${n ? `<i class="badge">${n}</i>` : ''}</button>`;
  }).join('');
  const b = BRANCHES.find((x) => x.id === btab);
  const pk = perks(meta);
  const summary = {
    pick: `${TIER_NAMES[pk.tier]} · power ${(TIER_MUL_LOCAL[pk.tier] * pk.powerMul).toFixed(1)} · ${(4 * pk.speedMul).toFixed(1)} hits/s`,
    lamp: `${pk.maxOil} s of light`,
    pack: `Carries ${pk.packMax} ore`,
    gear: `${pk.hearts} hearts${pk.way ? ` · start as deep as ${startOptions(meta).slice(-1)[0]} m` : ''}`,
    boons: `${boonPool(meta).filter((x) => !x.curse).length} boons in the pool · ${pk.cards} cards per offer`,
  }[btab];
  return `<div class="btabs">${tabs}</div><p class="blurb"><b>${esc(summary)}</b></p>${treeHtml(btab)}`;
}

// ---- the upgrade tree: icon tiles joined by lines, grown downwards like the mine ----
const ROWH = 108, TILE = 54;
function treeLayout(branch) {
  const nodes = TREE.filter((n) => n.branch === branch);
  const ids = new Set(nodes.map((n) => n.id));
  const parent = (n) => (n.req && ids.has(n.req) ? n.req : null);
  const depth = {};
  const dep = (n) => (depth[n.id] ??= parent(n) ? dep(TREE.find((x) => x.id === n.req)) + 1 : 0);
  nodes.forEach(dep);
  const pos = {};
  let row = 0;
  for (let d = 0; d <= Math.max(...Object.values(depth)); d++) {
    const kids = (n) => nodes.some((m) => parent(m) === n.id);
    // when a row wraps, nodes without children go first so no line runs behind a tile
    const all = nodes.filter((n) => depth[n.id] === d).sort((p, q) => kids(p) - kids(q));
    const chunks = Math.ceil(all.length / 6), size = Math.ceil(all.length / chunks);
    for (let c = 0; c < chunks; c++) {
      const part = all.slice(c * size, c * size + size);
      const sp = Math.min(24, 100 / part.length);
      // want: siblings spread around their parent; roots spread evenly
      const want = part.map((n, i) => {
        if (!parent(n)) return (i + 0.5) / part.length * 100;
        const sib = part.filter((m) => parent(m) === parent(n));
        return pos[parent(n)].x + (sib.indexOf(n) - (sib.length - 1) / 2) * sp;
      });
      const key = (n, i) => (parent(n) ? pos[parent(n)].x * 100 : 0) + i;
      const order = part.map((n, i) => i).sort((i, j) => key(part[i], i) - key(part[j], j));
      const xs = order.map((i) => want[i]);
      for (let i = 0; i < xs.length; i++) xs[i] = Math.max(xs[i], i ? xs[i - 1] + sp : sp / 2);
      for (let i = xs.length - 1; i >= 0; i--) xs[i] = Math.min(xs[i], i < xs.length - 1 ? xs[i + 1] - sp : 100 - sp / 2);
      order.forEach((i, k) => { pos[part[i].id] = { x: xs[k], y: row * ROWH + 8 }; });
      row++;
    }
  }
  return { nodes, pos, parent, h: row * ROWH };
}
function treeHtml(branch) {
  const { nodes, pos, parent, h } = treeLayout(branch);
  const lines = nodes.filter(parent).map((n) => {
    const p = pos[n.req], c = pos[n.id];
    const lit = lvl(meta, n.req) >= (n.reqLv || 1);
    // children of different parents in the same row get their own bar height, so lines never merge
    const ps = [...new Set(nodes.filter((m) => parent(m) && pos[m.id].y === c.y).map((m) => m.req))];
    const y1 = p.y + TILE, y2 = c.y, mid = y2 - 8 - ps.indexOf(n.req) * 8;
    return `<path class="${lit ? 'lit' : ''}" d="M${p.x} ${y1}V${mid}H${c.x}V${y2}"/>`;
  }).join('');
  const sel = tsel[branch];
  const tiles = nodes.map((n) => {
    const s = nodeState(meta, n.id);
    const pips = n.costs.length > 1 ? `<span class="lv">${n.costs.map((_, i) => `<i class="${i < s.level ? 'on' : ''}"></i>`).join('')}</span>` : '';
    const cls = [s.state, s.level ? 'owned' : '', sel === n.id ? 'sel' : ''].join(' ');
    // the price sits right under the tile: ore square + number, red when you don't have enough
    const price = s.cost && s.state !== 'locked' ? `<span class="tc">${Object.entries(s.cost).map(([k, c]) =>
      `<span class="${(meta.ore[k] | 0) >= c ? 'ok' : 'no'}">${oreDot(k)}${c}</span>`).join('')}</span>` : '';
    return `<button class="tn ${cls}" data-node="${n.id}" style="left:${pos[n.id].x}%;top:${pos[n.id].y}px" aria-label="${esc(n.name)}"><img src="${nodeIcon(n.id)}" alt="">${pips}${price}</button>`;
  }).join('');
  return `<div class="ttree" style="height:${h}px"><svg viewBox="0 0 100 ${h}" preserveAspectRatio="none">${lines}</svg>${tiles}</div>`;
}
function pickDefault(branch) {
  const ns = TREE.filter((n) => n.branch === branch);
  const st = (n) => nodeState(meta, n.id).state;
  return (ns.find((n) => st(n) === 'buy') || ns.find((n) => st(n) === 'poor') || ns[0]).id;
}
function nodeInfoHtml() {
  if (vtab !== 'up') return '';
  if (!tsel[btab] || !TREE.some((n) => n.id === tsel[btab] && n.branch === btab)) tsel[btab] = pickDefault(btab);
  const n = TREE.find((x) => x.id === tsel[btab]), s = nodeState(meta, n.id);
  const desc = n.desc(Math.max(1, s.level)).replace(/\s*\([^)]*now\)/, '');
  const lv = n.costs.length > 1 ? `<span class="lvl">${s.level}/${n.costs.length}</span>` : (s.level ? '<span class="lvl">✓</span>' : '');
  let foot;
  if (s.state === 'max') foot = '<span class="dim">Done</span>';
  else if (s.state === 'locked') foot = `<span class="dim">Needs ${esc(s.needs)}</span>`;
  else foot = `<span class="price">${costHtml(s.cost)}</span><button data-buy="${n.id}" ${s.state === 'poor' ? 'disabled' : ''}>${s.level ? 'Upgrade' : 'Buy'}</button>`;
  return `<div class="ni"><img src="${nodeIcon(n.id)}" alt=""><div><b>${esc(n.name)}</b>${lv}<small>${esc(desc)}</small></div></div><div class="nib">${foot}</div>`;
}
const TIER_MUL_LOCAL = [1, 3, 9, 27, 81];

function renderTown() {
  const miles = MILESTONES.map((m, i) => `<li class="${meta.miles[m.id] ? 'done' : ''}"><span>${meta.miles[m.id] ? '✓' : '○'}</span><div><b>${esc(m.name)}</b>${BONUS_TEXT(m.bonus) ? `<small>${BONUS_TEXT(m.bonus)}</small>` : ''}</div></li>`).join('');
  const pages = MILESTONES.map((m, i) => (meta.miles[m.id] ? `<details><summary>Page ${i + 1}</summary><p>${esc(JOURNAL[i])}</p></details>` : '')).join('');
  const orla = PAGES.map((pg, i) => (meta.pages[i] ? `<details><summary>Page ${i + 1}</summary><p>“${esc(pg.text)}” — O.</p></details>` : '')).join('');
  let smelter = '';
  if (lvl(meta, 'smelter')) {
    smelter = `<h3>Smelter</h3><div class="smelt">${ORE_KEYS.slice(0, -1).map((k, i) =>
      `<button data-smelt="${k}" ${(meta.ore[k] | 0) < SMELT_RATE ? 'disabled' : ''}>${SMELT_RATE} ${ORES[k].name} → 1 ${ORES[ORE_KEYS[i + 1]].name}</button>`).join('')}</div>`;
  }
  let heat = '';
  if (meta.heatMax > 0) {
    const goal = meta.heartBroken ? 'Light the First Lamp' : 'Break the Heart';
    heat = `<h3>Heat</h3><p class="tip">${goal}. Each Heat adds a rule. Beat it: a new boon + a flag.</p><div class="heat">${Array.from({ length: Math.min(HEAT_MAX, meta.heatMax) + 1 }, (_, h) =>
      `<button data-heat="${h}" class="${meta.heat === h ? 'on' : ''}"><b>${h === 0 ? 'Normal' : 'Heat ' + h}${meta.badges[h] ? ' 🏅' : ''}</b>${h ? `<small>+ ${esc(HEAT_RULES[h - 1].name)}: ${esc(HEAT_RULES[h - 1].desc)}</small>` : ''}</button>`).join('')}</div>`;
  }
  const st = meta.stats;
  return `<h3>Milestones</h3><ul class="miles">${miles}</ul>
    ${pages ? `<h3>Mara's journal</h3><div class="journal">${pages}</div>` : ''}
    ${orla ? `<h3>Orla's pages <small>${Object.keys(meta.pages).length}/${PAGES.length}</small></h3><div class="journal">${orla}</div>` : ''}
    ${smelter}${heat}
    <p class="stats">Deepest: <b>${st.deepest} m</b> · Dives: ${st.runs} · Fainted: ${st.faints} · Best haul: ${st.bestHaul} · Played: ${Math.round(st.playTime / 60)} min</p>`;
}

function renderVillage() {
  screen = 'village';
  renderStore();
  for (const b of document.querySelectorAll('#vtabs button')) b.classList.toggle('on', b.dataset.tab === vtab);
  $('#village-body').innerHTML = vtab === 'up' ? renderUpgrades() : renderTown();
  $('#node-info').innerHTML = nodeInfoHtml();
  for (const b of document.querySelectorAll('[data-branch]')) b.onclick = () => { sfx.click(); btab = b.dataset.branch; renderVillage(); };
  for (const b of document.querySelectorAll('[data-node]')) b.onclick = () => { sfx.click(); tsel[btab] = b.dataset.node; renderVillage(); };
  for (const b of document.querySelectorAll('[data-buy]')) b.onclick = () => {
    if (buyNode(meta, b.dataset.buy)) { sfx.buy(); refreshSurface(); save(); renderVillage(); }
  };
  for (const b of document.querySelectorAll('[data-smelt]')) b.onclick = () => { if (smelt(meta, b.dataset.smelt)) { sfx.coin(); save(); renderVillage(); } };
  for (const b of document.querySelectorAll('[data-heat]')) b.onclick = () => { setHeat(meta, +b.dataset.heat); sfx.click(); save(); renderVillage(); };
  const opts = startOptions(meta);
  if (!opts.includes(meta.start)) meta.start = 0;
  $('#start-pick').innerHTML = opts.length > 1 ? `<span>Start at:</span>${opts.map((d) => `<button data-start="${d}" class="${meta.start === d ? 'on' : ''}">${d === 0 ? 'Surface' : d + ' m'}</button>`).join('')}` : '';
  for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => { meta.start = +b.dataset.start; sfx.click(); save(); renderVillage(); };
  $('#village-go').textContent = `Start a new dive ⇣${meta.heat ? ` (Heat ${meta.heat})` : ''}`;
  $('#village-sea').style.display = meta.lampLit ? 'block' : 'none';
  show('village');
}

// ---------- the ending ----------
function startEnding(e) {
  screen = 'ending'; endT = 0; R.parts.length = 0;
  refreshSurface();
  const st = meta.stats;
  const lamp = e.kind === 'lamp';
  const key = lamp ? 'lampSeen' : 'endingSeen';
  const first = !meta[key];
  meta[key] = true; save();
  R.endGold = lamp;
  const page = JOURNAL[MILESTONES.findIndex((m) => m.id === (lamp ? 'lamp' : 'heart'))];
  $('#ending-text').innerHTML = `
    <p class="e1">“${esc(page)}”</p>
    <h1 class="e2">${lamp ? (first ? 'THE FIRST LAMP' : 'LIT, AGAIN') : first ? 'THE END?' : 'THE HEART, AGAIN'}</h1>
    ${lamp && first ? `<p class="e3">Orla's lamp came home.</p>` : ''}
    <p class="e3">${e.heat ? `Heat ${e.heat} beaten! 🏅 New boon: <b>${esc((BOONS.find((b) => b.pool === 'heat' + e.heat) || {}).name || '')}</b><br>` : ''}${st.runs} dives · ${st.faints} faints · ${Math.max(1, Math.round(st.playTime / 60))} minute${Math.round(st.playTime / 60) > 1 ? 's' : ''}</p>
    <p class="e4">${!lamp && !meta.lampLit ? 'The Heart was a lid. Dig deeper.' : `${meta.heatMax > (e.heat || 0) ? `<b>Heat ${Math.min(HEAT_MAX, (e.heat || 0) + 1)}</b> unlocked.` : 'Every Heat beaten!'} Thanks for playing.`}</p>
    ${lamp ? '<p class="e4">Under the lamp, a door opened.</p><button id="ending-sea" class="big">Through the door ⛵</button>' : ''}
    <button id="ending-next" class="big ${lamp ? 'ghost' : ''}">Back to the village</button>`;
  $('#ending-next').onclick = () => { sfx.click(); showSummary(e); };
  if ($('#ending-sea')) $('#ending-sea').onclick = () => { sfx.click(); enterSea(); };
  show('ending');
}

function wire() {
  const rb = $('#reel-btn');
  rb.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); doRecall(); });
  rb.addEventListener('contextmenu', (e) => e.preventDefault());
  $('#summary-next').onclick = () => { sfx.click(); renderVillage(); };
  $('#village-go').onclick = () => { unlockAudio(); sfx.click(); newDive(); };
  $('#village-sea').onclick = () => { unlockAudio(); sfx.click(); enterSea(); };
  $('#offer-skip').onclick = () => { if (run && declineOffer(run)) { sfx.click(); handleEvents(); } };
  $('#offer-reroll').onclick = () => { if (run && rerollOffer(run)) { handleEvents(); showOffer(); } };
  for (const b of document.querySelectorAll('#vtabs button')) b.onclick = () => { sfx.click(); vtab = b.dataset.tab; renderVillage(); };
  const mute = $('#mute-btn');
  const setIcon = () => { mute.textContent = isMuted() ? '🔇' : '🔊'; mute.classList.toggle('off', isMuted()); };
  mute.onclick = () => { setMuted(!isMuted()); setIcon(); };
  setIcon();
  const smute = $('#sea-mute');
  const setSIcon = () => { smute.textContent = isMuted() ? '🔇' : '🔊'; smute.classList.toggle('off', isMuted()); };
  setSIcon();
  initSea({
    R, sfx, toast, show,
    setScreen: (v) => { screen = v; },
    toTitle: () => renderTitle(),
    toggleMute: () => { setMuted(!isMuted()); setIcon(); setSIcon(); },
    refreshSurface,
    target: (V) => seaTarget(V),
    enterValley: () => enterValley(),
  });
  initValley({ R, sfx, toast, show, setScreen: (v) => { screen = v; }, toTitle: () => renderTitle(), toggleMute: () => { setMuted(!isMuted()); setIcon(); setSIcon(); setVIcon(); } });
  const vmute = $('#val-mute');
  const setVIcon = () => { vmute.textContent = isMuted() ? '🔇' : '🔊'; vmute.classList.toggle('off', isMuted()); };
  setVIcon();
  $('#menu-btn').onclick = () => { save(); renderTitle(); };
}

// ---------- loop ----------
let offerShown = null;
function update(dt) {
  if (screen === 'ending') { endT += dt; return; }
  if (screen !== 'play' || !run) return;
  if (run.offer) {
    if (offerShown !== run.offer) { offerShown = run.offer; showOffer(); }
    return;
  }
  if (offerShown) { offerShown = null; show(null); }
  meta.stats.playTime += dt;
  step(run, dt, currentDir());
  handleEvents();
  const p = run.player;
  if (p.underground && !run.done && (p.oil <= 0 || (p.state !== 'recall' && p.oil < run.home.needed))) {
    beatT -= dt; if (beatT <= 0) { beatT = 1.1; sfx.beat(); }
  }
  // the mine breathes: a drip now and then, a low hum deep down
  if (p.underground) { dripT -= dt; if (dripT <= 0) { dripT = 3 + Math.random() * 5; sfx.drip(p.y - GROUND > 120); } }
  saveT += dt; if (saveT > 12) { saveT = 0; save(); }
}
let dripT = 4;

let last = performance.now(), acc = 0;
function frame(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 8) { update(STEP); acc -= STEP; n++; }
  if (n >= 8) acc = 0;
  if (screen === 'valley') {
    valleyFrame(dt);
  } else if (screen === 'sea') {
    seaFrame(dt);
  } else if (screen === 'ending') {
    R.drawEnding(endT);
    const el = $('#ending-text');
    el.dataset.stage = endT > 9 ? 4 : endT > 7 ? 3 : endT > 5 ? 2 : endT > 2.5 ? 1 : 0;
  } else if (run) {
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
  seaLoad(); valleyLoad();
  const loaded = loadSave();
  if (loaded) { meta = loaded.meta; run = loaded.run; }
  refreshSurface();
  if (!run) { run = createRun(meta, { start: 0 }); run.done = { kind: 'backdrop' }; }
  renderTitle();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); seaSave(); valleySave(); } });
  requestAnimationFrame(frame);
  window.__dw = {
    get run() { return run; }, get meta() { return meta; }, get screen() { return screen; },
    tp(x, y) { const p = run.player; p.x = p.rx = x; p.y = p.ry = y; p.state = 'idle'; p.underground = y >= GROUND; R.cam.init = false; },
    give(ore, n = 1) { addOre(run, ore, n); },
    oil(v) { run.player.oil = v; }, store(o) { for (const [k, v] of Object.entries(o)) meta.ore[k] = (meta.ore[k] | 0) + v; save(); if (screen === 'village') renderVillage(); },
    recall() { doRecall(); }, hold(dir) { forcedDir = dir; },
    unlock(all = true) { for (const n of TREE) meta.tree[n.id] = all ? n.costs.length : 0; refreshSurface(); save(); },
    offer(kind = 'depth') { makeOffer(run, kind); },
    heart() { const h = run.heartPos; this.tp(h.x - 3, h.y + 2); },
    village() { renderVillage(); },
    state() { const p = run.player; return { screen, x: p.x, y: p.y, depth: depthOf(p.y), state: p.state, oil: +p.oil.toFixed(1), needed: +run.home.needed.toFixed(1), hearts: p.hearts, store: { ...meta.ore }, pack: packCount(run.pack.slots), boons: { ...run.boons }, offer: run.offer && run.offer.cards, done: run.done && run.done.kind, power: +run.s.power.toFixed(2) }; },
  };
  document.body.classList.add('booted');
}

boot();
