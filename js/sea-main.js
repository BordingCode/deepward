// Deepward Chapter 2 — the Black Sea screen: HUD, dock/island panels, story cards, town view, sunrise.
import { PROD, DOCK, ISLANDS, isle, DOCK_UP, SUN_NEED, LINE_FRAC, BOTTLES, SEA_INTRO, TOWN_LINES, GIFT_TEXT, ORLA_END, MAX_LV } from './sea-data.js?v=25';
import {
  createSea, loadSea, serializeSea, stepSea, applyOffline, val, holdMax, dockCost, prod, cap, totalProd, litCount, linesOpen, sunSeen,
  islandAction, lightIsland, buyLine, buyDock, carryLight, nextLine,
} from './sea.js?v=25';
import { createSeaView } from './sea-render.js?v=25';
import { personIcon } from './icons.js?v=25';
import { PEOPLE } from './data.js?v=25';

const SEA_KEY = 'deepward_sea_v1';
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => { n = Math.floor(n); return n >= 100000 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n); };
const PERSON = Object.fromEntries(PEOPLE.map((p) => [p.id, p.name]));

let ctx, V, sea = null, saveT = 0, sheetKey = '', mode = null, modeT = 0, townLine = null, fullWarned = false;

export function seaSave() { if (sea) try { localStorage.setItem(SEA_KEY, JSON.stringify(serializeSea(sea))); } catch (e) { window.__errors.push('sea save: ' + e.message); } }
export function seaLoad() {
  try { sea = loadSea(JSON.parse(localStorage.getItem(SEA_KEY))); } catch (e) { sea = null; }
  return sea;
}
export function seaReset() { localStorage.removeItem(SEA_KEY); sea = null; }
export const seaTown = () => (sea ? litCount(sea) : 0);
export const seaDawn = () => !!(sea && sea.sunLit);
export const seaState = () => sea;

export function initSea(c) {
  ctx = c;
  V = createSeaView(ctx.R);
  $('#sea-menu').onclick = () => { seaSave(); ctx.toTitle(); };
  $('#sea-mute').onclick = () => ctx.toggleMute();
  $('#town-back').onclick = () => { ctx.sfx.click(); enter(); };
  $('#seanote-ok').onclick = () => { ctx.sfx.click(); $('#seanote').classList.remove('open'); };
  window.__sea = {
    get s() { return sea; }, give(n) { sea.bank += n; }, tp(x, y) { sea.boat.x = x; sea.boat.y = y; V.cam.init = false; },
    lightAll(n = 6) { ISLANDS.slice(0, n).forEach((i) => { sea.isl[i.id].lit = true; sea.isl[i.id].lv = Math.max(1, sea.isl[i.id].lv); }); ctx.refreshSurface(); },
    town() { showTown(null); }, sunrise() { startSunrise(); },
  };
}

// open the sea (first time: make it, show Orla's note)
export function enter() {
  if (!sea) seaLoad();
  let away = 0, secs = 0;
  if (!sea) sea = createSea();
  else { secs = (Date.now() - (sea.savedAt || Date.now())) / 1000; away = applyOffline(sea, secs); }
  sea.savedAt = Date.now();
  mode = 'sail'; sheetKey = '';
  ctx.setScreen('sea');
  ctx.show(null);
  $('#hud').classList.remove('on');
  $('#seahud').classList.add('on');
  $('#town').classList.remove('open');
  V.cam.init = false;
  if (!sea.introSeen) { sea.introSeen = true; note('Orla\'s boat', SEA_INTRO, 'Steer: hold a finger where to go.'); }
  else if (away >= 1 && secs > 60) ctx.toast(`While you were away: <b>+${fmt(away)} ✹</b>`, 3500);
  seaSave();
}
export function leave() { $('#seahud').classList.remove('on'); $('#seanote').classList.remove('open'); mode = null; seaSave(); }

function note(title, text, sub = '') {
  $('#seanote-body').innerHTML = `<h3>${esc(title)}</h3><p class="page">“${esc(text)}”</p>${sub ? `<p class="tip">${esc(sub)}</p>` : ''}`;
  $('#seanote').classList.add('open');
}

// ---------- every frame ----------
export function seaFrame(dt) {
  if (mode === 'town') { modeT += dt; ctx.R.drawTown(modeT, 0); return; }
  if (mode === 'sunrise') { modeT += dt; ctx.R.drawTown(modeT, Math.min(1, modeT / 7)); $('#ending-text').dataset.stage = modeT > 10 ? 4 : modeT > 8 ? 3 : modeT > 6 ? 2 : modeT > 3 ? 1 : 0; return; }
  if (mode !== 'sail') return;
  const paused = $('#seanote').classList.contains('open');
  if (!paused) {
    stepSea(sea, dt, ctx.target(V));
    events();
  }
  const pl = plan();
  V.draw(sea, dt, { goal: pl && pl.to });
  const gl = $('#sea-goal'), txt = pl && litCount(sea) < 3 ? pl.say : '';
  if (gl.textContent !== txt) gl.textContent = txt;
  gl.classList.toggle('show', !!txt);
  hud();
  saveT += dt; if (saveT > 10) { saveT = 0; seaSave(); }
}
// where to go next + one short line saying why (guides the first islands)
function plan() {
  const s = sea, b = s.boat, next = ISLANDS.find((i) => !s.isl[i.id].lit);
  const full = holdMax(s) - b.hold < 1;
  if (next && next.final) {
    if (!sunSeen(s)) return null;
    if (b.hold >= SUN_NEED) return { to: next, say: 'Sail north to the Sun Isle' };
    return s.bank + b.hold >= SUN_NEED ? { to: DOCK, say: 'Load light at the dock' } : null;
  }
  if (next && s.bank >= next.cost) return { to: next, say: `Light ${next.name} · ✹ ${fmt(next.cost)}` };
  if (b.hold >= 1 && (full || !s.at || s.at === 'dock')) return { to: DOCK, say: 'Bring the light home to the dock' };
  let src = null;
  for (const i of ISLANDS) { const st = s.isl[i.id]; if (st.lit && !i.final && LINE_FRAC[st.line] < 1 && st.store >= 1 && (!src || st.store > s.isl[src.id].store)) src = i; }
  if (src && s.at !== src.id) return { to: src, say: s.stats.fish ? `Collect ✹ at ${src.name}` : 'Collect ✹ · scoop glow fish too' };
  if (src) return { to: null, say: 'Loading…' };
  return next ? { to: null, say: s.stats.fish ? `Next: ${next.name} · ✹ ${fmt(next.cost)}` : 'Scoop up glow fish for more ✹' } : null;
}

function events() {
  const s = sea, b = s.boat;
  for (const e of s.events) {
    switch (e.type) {
      case 'load': { const i = isle(e.id); V.parts.push({ x: i.x, y: i.y, vx: (b.x - i.x) * 2, vy: (b.y - i.y) * 2, t: 0, life: 0.45, c: '#ffe08a' }); ctx.sfx.tick(); break; }
      case 'full': if (!fullWarned) { fullWarned = true; ctx.toast('Hold full. Go home.'); } break;
      case 'bank': ctx.sfx.tick(1); V.parts.push({ x: b.x, y: b.y, vx: (DOCK.x - b.x) * 2, vy: (DOCK.y - b.y) * 2, t: 0, life: 0.45, c: '#ffe08a' }); break;
      case 'banked': ctx.sfx.surface(); V.floater(DOCK.x, DOCK.y - 26, 'Home', '#ffd27a'); fullWarned = false; break;
      case 'repair': break;
      case 'ripple': ctx.sfx.ripple(); break;
      case 'strike': ctx.sfx.splash(); V.burst(e.x, e.y, ['#8ab0d8', '#c8e0ff', '#ffffff'], 10, 40); break;
      case 'bite': ctx.sfx.land(1); V.shake = 2.5; V.flash = 0.35; V.flashCol = '255,60,60'; V.floater(e.x, e.y - 8, e.lost ? `−♥ −${fmt(e.lost)}✹` : '−♥', '#ff7a6a', true); break;
      case 'towed': ctx.sfx.faint(); V.cam.init = false; fullWarned = false; ctx.toast(e.why === 'dark' ? 'Lantern out. Towed home.<br>Cargo lost.' : 'Sunk! Towed home.<br>Cargo lost.', 3500, true); break;
      case 'lit': {
        const i = isle(e.id);
        ctx.sfx.gate(); V.flash = 0.5; V.flashCol = '255,230,150'; V.shake = 1.5;
        V.burst(i.x, i.y, ['#fff0a0', '#ffd27a', i.col], 30, 70);
        V.floater(i.x, i.y - 24, i.name + '!', '#fff0a0', true);
        ctx.refreshSurface();
        setTimeout(() => { if (mode === 'sail') showTown(e.id); }, 1600);
        break;
      }
      case 'up': { const i = isle(e.id); ctx.sfx.buy(); V.burst(i.x, i.y, ['#ffe08a', i.col], 14, 50); V.floater(i.x, i.y - 20, `Lv ${e.lv}`, '#ffe08a'); break; }
      case 'line': { const i = isle(e.id); ctx.sfx.buy(); V.floater(i.x, i.y - 20, 'Line!', '#ffe08a'); break; }
      case 'dockup': ctx.sfx.buy(); V.burst(b.x, b.y, ['#ffe08a', '#fff'], 12, 40); break;
      case 'fish': ctx.sfx.ore(4 + Math.floor(Math.random() * 4)); V.burst(e.x, e.y, ['#b8ff9a', '#ffffff', '#ffe08a'], 8, 30); V.floater(e.x, e.y - 6, `+${fmt(e.n)}✹`, '#c8ffb0'); break;
      case 'bottle': ctx.sfx.mile(); note('A bottle', BOTTLES[e.k].page, '—O.'); break;
      case 'sunrise': ctx.sfx.heartBreak(); V.flash = 1; V.flashCol = '255,250,220'; setTimeout(startSunrise, 2200); break;
    }
  }
  s.events.length = 0;
}

// ---------- HUD + panels ----------
function hud() {
  const s = sea, b = s.boat;
  $('#sea-bank').textContent = fmt(s.bank);
  const tp = totalProd(s);
  $('#sea-rate').textContent = tp ? `+${tp < 10 ? tp.toFixed(1) : Math.round(tp)}/s` : '';
  $("#sea-hold").textContent = `${fmt(Math.round(b.hold))}/${fmt(holdMax(s))}`;
  $('#sea-holdbox').classList.toggle('full', holdMax(s) - b.hold < 1);
  const hm = val(s, 'hull');
  $('#sea-hull').textContent = '♥'.repeat(Math.max(0, b.hull)) + '♡'.repeat(Math.max(0, hm - b.hull));
  const lm = val(s, 'lantern'), f = Math.max(0, b.lantern / lm);
  const lan = $('#sea-lantern');
  lan.classList.toggle('show', s.inDark || b.lantern < lm - 0.5);
  lan.classList.toggle('low', s.inDark && b.lantern < 4);
  $('#sea-lan-fill').style.width = (f * 100).toFixed(1) + '%';
  $('#sea-lan-num').textContent = `${Math.ceil(b.lantern)} s${s.inFog ? ' · fog' : ''}`;
  // the docked panel
  const sp = Math.hypot(b.vx, b.vy);
  const at = sp < 14 || $('#sea-sheet').classList.contains('open') ? s.at : null;
  const key = at ? `${at}|${Math.floor(s.bank)}|${JSON.stringify(s.up)}|${at !== 'dock' ? JSON.stringify(s.isl[at]) : ''}|${Math.floor(b.hold)}|${s.sunLit}` : '';
  if (key === sheetKey) return;
  sheetKey = key;
  const sh = $('#sea-sheet');
  if (!at) { sh.classList.remove('open'); return; }
  sh.innerHTML = at === 'dock' ? dockHtml() : islandHtml(at);
  sh.classList.add('open');
  for (const el of sh.querySelectorAll('[data-dock]')) el.onclick = () => { if (buyDock(sea, el.dataset.dock)) { sheetKey = ''; seaSave(); } else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-isle]')) el.onclick = () => { if (lightIsland(sea, el.dataset.isle)) { sheetKey = ''; seaSave(); } else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-line]')) el.onclick = () => { if (buyLine(sea, el.dataset.line)) { sheetKey = ''; seaSave(); } else ctx.sfx.nope(); };
  const lu = sh.querySelector('#sea-lookup'); if (lu) lu.onclick = () => { ctx.sfx.click(); showTown(null); };
  const cy = sh.querySelector('#sea-carry'); if (cy) cy.onclick = () => { const n = carryLight(sea); if (n) { ctx.sfx.buy(); V.floater(b.x, b.y - 10, `+${fmt(n)}✹ aboard`, '#ffe08a'); sheetKey = ''; } else ctx.sfx.nope(); };
}
const rate = (p) => (p < 10 ? p.toFixed(1) : String(Math.round(p)));
const price = (c, ok) => `<span class="pr ${ok ? 'ok' : 'no'}">✹ ${fmt(c)}</span>`;
function dockHtml() {
  const s = sea;
  if (!s.isl.moss.lit) return `<h3>The dock</h3><p class="tip">Light Moss Isle first. Upgrades come after.</p>`;
  const rows = DOCK_UP.map((u) => {
    const c = dockCost(s, u.id), lv = s.up[u.id], cur = u.vals[lv], nxt = u.vals[lv + 1];
    const show = (v) => (u.id === 'hull' ? v + '♥' : u.id === 'speed' ? v : fmt(v) + (u.unit || ''));
    return `<button class="srow" data-dock="${u.id}" ${c === undefined ? 'disabled' : ''}>
      <b>${u.name}</b><span class="sv">${show(cur)}${nxt !== undefined ? ` → ${show(nxt)}` : ' · max'}</span>${c !== undefined ? price(c, s.bank >= c) : ''}</button>`;
  }).join('');
  const next = ISLANDS.find((i) => !s.isl[i.id].lit);
  const carry = sunSeen(s) && !s.sunLit
    ? `<button class="srow sun" id="sea-carry"><b>Load light</b><span class="sv">Sun Isle needs ✹ ${fmt(SUN_NEED)}</span><span class="pr ${s.boat.hold >= SUN_NEED ? 'ok' : ''}">${fmt(s.boat.hold)} aboard</span></button>` : '';
  return `<h3>The dock</h3>${rows}${carry}
    <button class="ghost lookup" id="sea-lookup">Look up the shaft ⇡</button>
    ${next && !next.final && s.bank < next.cost ? `<p class="tip">Next: ${esc(next.name)} · ✹ ${fmt(next.cost)}</p>` : ''}`;
}
function islandHtml(id) {
  const s = sea, i = isle(id), st = s.isl[id], a = islandAction(s, id);
  if (i.final) {
    if (s.sunLit) return `<h3>${esc(i.name)}</h3><p class="tip">Lit.</p>`;
    return `<h3>${esc(i.name)}</h3><p class="tip">A tower with a cold lamp. Bring ✹ ${fmt(SUN_NEED)} in one trip.</p>
      <button class="srow big-act" data-isle="${id}" ${a.ok ? '' : 'disabled'}><b>Light the tower</b><span class="pr ${a.ok ? 'ok' : 'no'}">${fmt(s.boat.hold)} / ${fmt(SUN_NEED)}</span></button>`;
  }
  if (!st.lit) {
    return `<h3>${esc(i.name)}</h3><p class="tip">Dark.${i.gift ? ' ' + esc(GIFT_TEXT[i.gift]) + ' when lit.' : ''}</p>
      <button class="srow big-act" data-isle="${id}"><b>Light it</b>${price(i.cost, s.bank >= i.cost)}</button>`;
  }
  const p = prod(s, id);
  const up = a ? `<button class="srow" data-isle="${id}"><b>${esc(i.machine)} Lv ${st.lv + 1}</b><span class="sv">${rate(p)} → ${rate(p * PROD[st.lv + 1] / PROD[st.lv])} ✹/s</span>${price(a.cost, a.ok)}</button>` : `<p class="tip">${esc(i.machine)} at max.</p>`;
  const lc = nextLine(s, id);
  const line = linesOpen(s) && lc !== undefined
    ? `<button class="srow" data-line="${id}"><b>Light line</b><span class="sv">${Math.round(LINE_FRAC[st.line + 1] * 100)}% sent home</span>${price(lc, s.bank >= lc)}</button>` : '';
  return `<h3>${esc(i.name)} <small>${esc(i.machine)} Lv ${st.lv} · ${p < 10 ? p.toFixed(1) : Math.round(p)} ✹/s</small></h3>${up}${line}
    ${LINE_FRAC[st.line] < 1 ? `<p class="tip">Stores ✹ ${fmt(cap(s, id))}. ${st.line ? 'Rest goes home.' : 'Sail it home.'}</p>` : '<p class="tip">All light goes home.</p>'}`;
}

// ---------- look up: the village grows ----------
function showTown(id) {
  mode = 'town'; modeT = 0;
  $('#sea-sheet').classList.remove('open'); sheetKey = '';
  $('#seahud').classList.remove('on');
  ctx.refreshSurface();
  let html;
  if (id && TOWN_LINES[id]) {
    const [who, line] = TOWN_LINES[id];
    const i = isle(id);
    html = `<p class="tip">${esc(i.name)} lit${i.gift ? ' · <b>' + esc(GIFT_TEXT[i.gift]) + '</b>' : ''}</p>
      <div class="say"><img src="${personIcon(who)}" alt=""><div><b>${esc(PERSON[who] || '')}</b><p>${esc(line)}</p></div></div>`;
  } else html = `<p class="tip">${litCount(sea)} of 6 islands lit.</p>`;
  $('#town-body').innerHTML = html;
  $('#town').classList.add('open');
}

// ---------- the end: sunrise ----------
function startSunrise() {
  mode = 'sunrise'; modeT = 0;
  sea.endingSeen = true; seaSave();
  ctx.refreshSurface();
  $('#seahud').classList.remove('on'); $('#sea-sheet').classList.remove('open');
  const st = sea.stats;
  $('#ending-text').innerHTML = `
    <p class="e1">“${esc(ORLA_END[0])}”<br><small>— Orla, on the Sun Isle</small></p>
    <h1 class="e2">SUNRISE</h1>
    <p class="e3">“Thirty years. Not one letter.” —Tobb<br>“${esc(ORLA_END[1])}” —Orla</p>
    <p class="e3">${Math.max(1, Math.round(st.time / 60))} min at sea · ${st.bites} eel bites</p>
    
    <p class="e4">Up top, the frost is melting.</p>
    <button id="sunrise-valley" class="big">Into the valley ☀</button>
    <button id="sunrise-next" class="big ghost">Back to the sea</button>`;
  $('#sunrise-next').onclick = () => { ctx.sfx.click(); enter(); };
  $('#sunrise-valley').onclick = () => { ctx.sfx.click(); leave(); ctx.enterValley(); };
  ctx.show('ending');
}
