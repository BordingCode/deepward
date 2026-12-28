// Deepward Chapter 2 — the Black Sea screen: HUD, dock/island panels, story cards, town view, sunrise.
import { PROD, DOCK, ISLANDS, isle, DOCK_UP, SUN_NEED, LINE_FRAC, BOTTLES, SEA_INTRO, TOWN_LINES, GIFT_TEXT, ORLA_END, MAX_LV, SLOTS, SLOT_BUILDS, slotCost, CREW, PARTS, SEATS, PART_SLOTS, KILN, NETS, BELLOWS, CREW_LINES, OLD } from './sea-data.js?v=28';
import {
  createSea, loadSea, serializeSea, stepSea, applyOffline, val, holdMax, dockCost, prod, cap, totalProd, litCount, linesOpen, sunSeen,
  islandAction, lightIsland, buyLine, buyDock, carryLight, nextLine, hullMax, lanternMax, bloomBright, netCatch, kilnMul, harvestBloom, stoke, haulNets,
  pumpBellows, aimBeam, buyBuoy, dropBuoy, buoysLeft, nextBuoyCost, buildSlot, setCrew, setPart, chooseWreck, aboard, fitted,
} from './sea.js?v=28';
import { createSeaView } from './sea-render.js?v=28';
import { personIcon } from './icons.js?v=28';
import { PEOPLE } from './data.js?v=28';

const SEA_KEY = 'deepward_sea_v1';
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => { n = Math.floor(n); return n >= 100000 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n); };
const PERSON = Object.fromEntries(PEOPLE.map((p) => [p.id, p.name]));

let oldSeen = false;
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
  $('#sea-buoy').onclick = () => { if (sea && dropBuoy(sea)) seaSave(); else ctx.sfx.nope(); };
  window.__sea = {
    get s() { return sea; }, give(n) { sea.bank += n; }, tp(x, y) { sea.boat.x = x; sea.boat.y = y; V.cam.init = false; },
    lightAll(n = 6) { ISLANDS.slice(0, n).forEach((i) => { sea.isl[i.id].lit = true; sea.isl[i.id].lv = Math.max(1, sea.isl[i.id].lv); }); ctx.refreshSurface(); },
    town() { showTown(null); }, sunrise() { startSunrise(); }, event() { sea.evT = 0; }, wreck() { sea.partsOwned = {}; sea.evT = 0; },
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
  const paused = $('#seanote').classList.contains('open') || $('#sea-offer').classList.contains('open');
  if (sea.offer && !$('#sea-offer').classList.contains('open')) showWreck();
  if (!paused) {
    stepSea(sea, dt, ctx.target(V));
    events();
  }
  const pl = plan();
  V.draw(sea, dt, { goal: pl && pl.to, sheet: $('#sea-sheet').classList.contains('open') });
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
      case 'bite': ctx.sfx.land(1); V.shake = e.big ? 4 : 2.5; V.flash = 0.35; V.flashCol = '255,60,60'; V.floater(e.x, e.y - 8, e.lost ? `−♥ −${fmt(e.lost)}✹` : '−♥', '#ff7a6a', true); break;
      case 'towed': ctx.sfx.faint(); V.cam.init = false; fullWarned = false; ctx.toast(e.why === 'dark' ? 'Lantern out. Towed home.<br>Cargo lost.' : e.why === 'old' ? 'The Old One sank you.<br>Towed home. Cargo lost.' : 'Sunk! Towed home.<br>Cargo lost.', 3500, true); break;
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
      case 'crew': setTimeout(() => crewNote(e.id), 3800); break;
      case 'bloom': ctx.sfx[e.br > 0.8 ? 'mile' : 'ore'](5); V.burst(isle('moss').x, isle('moss').y, ['#9affb0', '#ffffff', '#ffe08a'], Math.round(6 + e.br * 20), 50); V.floater(b.x, b.y - 10, e.br > 0.85 ? `Perfect! +${fmt(e.n)}✹` : `+${fmt(e.n)}✹`, e.br > 0.85 ? '#fff0a0' : '#c8ffb0', e.br > 0.85); sheetKey = ''; break;
      case 'stoke': ctx.sfx.dig('wood'); V.burst(isle('kiln').x, isle('kiln').y - 4, ['#ffb84a', '#ff6a2a', '#fff0a0'], 6, 30); break;
      case 'crack': ctx.sfx.blast(); V.shake = 2; V.burst(isle('kiln').x, isle('kiln').y, ['#5a2418', '#8a3a2a', '#ffb84a'], 20, 60); ctx.toast(`The kiln cracked! Fixed in ${KILN.crackS} s.`, 2800, true); sheetKey = ''; break;
      case 'kiln_fixed': ctx.toast('Kiln Rock is mended.'); sheetKey = ''; break;
      case 'nets': ctx.sfx.coin(); V.floater(b.x, b.y - 10, e.n ? `+${fmt(e.n)}✹` : 'Nets set', '#8ad0ff'); sheetKey = ''; break;
      case 'net_torn': ctx.toast('The reef nets tore. Catch lost.', 2600, true); sheetKey = ''; break;
      case 'pump': ctx.sfx.reel(); V.burst(b.x, b.y, ['#c8c0d8', '#ffffff'], 6, 40); break;
      case 'aim': ctx.sfx.boon(); sheetKey = ''; break;
      case 'buoy_buy': ctx.sfx.buy(); sheetKey = ''; break;
      case 'buoy': ctx.sfx.oil(); V.burst(e.x, e.y, ['#ffe08a', '#fff'], 10, 30); break;
      case 'slot': ctx.sfx.buy(); { const i = isle(e.id); V.burst(i.x, i.y, ['#ffe08a', i.col, '#fff'], 16, 50); } sheetKey = ''; break;
      case 'patch': ctx.sfx.tick(1); V.floater(e.x, e.y - 8, '+♥ Brann', '#ff9a8a'); break;
      case 'harpoon': ctx.sfx.crit(); V.harpoon = { x0: e.bx, y0: e.by, x1: e.x, y1: e.y, t: 0 }; V.burst(e.x, e.y, ['#c8e0ff', '#ff8a7a', '#fff'], 10, 40); V.floater(e.x, e.y - 6, `Speared! +${fmt(e.n)}✹`, '#c8e0ff'); break;
      case 'wreck': ctx.sfx.offer(); ctx.toast('A wreck drifts in the dark. ⚓', 3000); break;
      case 'wreck_found': ctx.sfx.coin(); break;
      case 'salvage': ctx.sfx.coin(); V.floater(e.x, e.y - 8, `+${fmt(e.n)}✹`, '#ffe08a'); break;
      case 'part': ctx.sfx.boon(); sheetKey = ''; break;
      case 'storm': ctx.sfx.rumble(); ctx.toast('Storm! The wind pushes you.', 2800, true); break;
      case 'storm_end': ctx.toast('The storm passes.'); break;
      case 'swarm': ctx.sfx.offer(); ctx.toast('A swarm of glow fish!', 2600); V.swarm = { x: e.x, y: e.y, t: 0 }; break;
      case 'old_warn': ctx.sfx.tremor(); V.shake = 1.5; if (!oldSeen) { oldSeen = true; ctx.toast('Something huge moves below…', 3000, true); } break;
      case 'old_strike': ctx.sfx.blast(); V.shake = 3; V.burst(e.x, e.y, ['#8ab0d8', '#c8e0ff', '#ffffff', '#2a4a40'], 26, 70); break;
      case 'old_harpoon': ctx.sfx.crit(); V.harpoon = { x0: e.bx, y0: e.by, x1: e.x, y1: e.y, t: 0 }; ctx.toast('Harpooned! The Old One flees.', 2600); break;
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
  const hm = hullMax(s);
  $('#sea-hull').textContent = '♥'.repeat(Math.max(0, b.hull)) + '♡'.repeat(Math.max(0, hm - b.hull));
  const lm = lanternMax(s), f = Math.max(0, b.lantern / lm);
  const lan = $('#sea-lantern');
  lan.classList.toggle('show', s.inDark || b.lantern < lm - 0.5);
  lan.classList.toggle('low', s.inDark && b.lantern < 4);
  $('#sea-lan-fill').style.width = (f * 100).toFixed(1) + '%';
  $('#sea-lan-num').textContent = `${Math.ceil(b.lantern)} s${s.inFog ? ' · fog' : ''}`;
  const bb = $('#sea-buoy'), showB = buoysLeft(s) > 0 && s.inDark && !s.at;
  bb.classList.toggle('show', showB);
  if (showB) bb.textContent = `Drop buoy (${buoysLeft(s)})`;
  liveMeters();
  // the docked panel
  const sp = Math.hypot(b.vx, b.vy);
  const at = sp < 14 || $('#sea-sheet').classList.contains('open') ? s.at : null;
  const st = at && at !== 'dock' ? s.isl[at] : null;
  const key = at ? `${at}|${Math.floor(s.bank)}|${JSON.stringify(s.up)}|${st ? [st.lit, st.lv, st.line, st.slots.join(), st.crackT > 0, st.netT < 0, st.bloomT < 0, st.aim, Math.floor(st.store)].join() : ''}|${Math.floor(b.hold)}|${s.sunLit}|${s.crew.join()}|${s.parts.join()}|${s.buoysOwned}` : '';
  if (key === sheetKey) return;
  sheetKey = key;
  const sh = $('#sea-sheet');
  if (!at) { sh.classList.remove('open'); return; }
  sh.innerHTML = at === 'dock' ? dockHtml() : islandHtml(at);
  sh.classList.add('open');
  for (const el of sh.querySelectorAll('[data-dock]')) el.onclick = () => { if (buyDock(sea, el.dataset.dock)) { sheetKey = ''; seaSave(); } else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-isle]')) el.onclick = () => { if (lightIsland(sea, el.dataset.isle)) { sheetKey = ''; seaSave(); } else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-line]')) el.onclick = () => { if (buyLine(sea, el.dataset.line)) { sheetKey = ''; seaSave(); } else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-slot]')) el.onclick = () => { if (buildSlot(sea, at, el.dataset.slot)) seaSave(); else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-crew]')) el.onclick = () => { if (setCrew(sea, el.dataset.crew)) { ctx.sfx.click(); sheetKey = ''; seaSave(); } else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-part]')) el.onclick = () => { if (setPart(sea, el.dataset.part)) { ctx.sfx.click(); sheetKey = ''; seaSave(); } else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-aim]')) el.onclick = () => { if (aimBeam(sea, el.dataset.aim)) seaSave(); };
  const tk = sh.querySelector('#sea-task'); if (tk) tk.onclick = () => { const f = { moss: harvestBloom, kiln: stoke, reef: haulNets, fog: pumpBellows }[at]; if (f) f(sea); };
  const bu = sh.querySelector('#sea-buybuoy'); if (bu) bu.onclick = () => { if (buyBuoy(sea)) seaSave(); else ctx.sfx.nope(); };
  const ag = sh.querySelector('#sea-again'); if (ag) ag.onclick = () => { if (!confirm('Sail the Black Sea again from the start? Your mine and valley stay.')) return; sea = createSea(); sea.introSeen = true; sheetKey = ''; seaSave(); ctx.refreshSurface(); enter(); };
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
  const crew = CREW.filter((c) => s.crewOpen[c.id]);
  const crewRow = crew.length ? `<p class="sub2">Crew · ${s.crew.length}/${SEATS} seats</p><div class="chips">${crew.map((c) => `<button class="chipb ${aboard(s, c.id) ? 'on' : ''}" data-crew="${c.id}"><img src="${personIcon(c.id)}" alt=""><span><b>${esc(c.name)}</b><small>${esc(c.desc)}</small></span></button>`).join('')}</div>` : '';
  const parts = PARTS.filter((p) => s.partsOwned[p.id]);
  const partRow = parts.length ? `<p class="sub2">Boat parts · ${s.parts.length}/${PART_SLOTS} fitted</p><div class="chips">${parts.map((p) => `<button class="chipb ${fitted(s, p.id) ? 'on' : ''}" data-part="${p.id}"><span><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></span></button>`).join('')}</div>` : '';
  const again = s.sunLit ? '<button class="ghost lookup" id="sea-again">Sail again from the start</button>' : '';
  return `<h3>The dock</h3>${crewRow}${partRow}${rows}${carry}
    <button class="ghost lookup" id="sea-lookup">Look up the shaft ⇡</button>${again}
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
  return `<h3>${esc(i.name)} <small>${esc(i.machine)} Lv ${st.lv} · ${p < 10 ? p.toFixed(1) : Math.round(p)} ✹/s</small></h3>${taskHtml(id)}${up}${line}${slotHtml(id)}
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

// ---------- island tasks: each island works differently ----------
function taskHtml(id) {
  const s = sea, st = s.isl[id];
  if (id === 'moss') return st.bloomT < 0
    ? `<div class="task"><b>Moss bloom</b><span class="sv">Regrowing… ${Math.ceil(-st.bloomT)} s</span></div>`
    : `<button class="task act" id="sea-task"><b>Harvest the bloom</b><span class="meter"><i id="m-bloom"></i></span><small>Tap at its brightest</small></button>`;
  if (id === 'kiln') return st.crackT > 0
    ? `<div class="task"><b>Kiln cracked</b><span class="sv">Mended in ${Math.ceil(st.crackT)} s</span></div>`
    : `<button class="task act" id="sea-task"><b>Stoke the fire</b><span class="meter heat"><i id="m-heat"></i><u></u></span><small id="m-heat-t">×${kilnMul(s).toFixed(1)} · don't pass the line</small></button>`;
  if (id === 'reef') return `<button class="task act" id="sea-task"><b>${st.netT < 0 ? 'Set new nets' : 'Haul the nets'}</b><span class="sv" id="m-net">${st.netT < 0 ? 'Torn' : '✹ ' + fmt(netCatch(s))}</span><small>${st.netT < 0 ? 'Nets catch light while you\'re away' : 'The longer they sit, the more they catch… and the likelier they tear'}</small></button>`;
  if (id === 'fog') return `<button class="task act" id="sea-task"><b>Pump the bellows</b><span class="meter fogm"><i id="m-fog"></i></span><small>Blows the fog away for a while</small></button>`;
  if (id === 'spire') {
    const lit = ISLANDS.filter((q) => !q.final && s.isl[q.id].lit);
    return `<p class="sub2">Aim the beam · ×2</p><div class="chips">${lit.map((q) => `<button class="chipb sm ${st.aim === q.id ? 'on' : ''}" data-aim="${q.id}"><b>${esc(q.name)}</b></button>`).join('')}</div>`;
  }
  if (id === 'pier') {
    const c = nextBuoyCost(s);
    return `<div class="task"><b>Lantern buoys</b><span class="sv">${buoysLeft(s)} left · drop one in dark water for a safe light</span></div>${c !== undefined ? `<button class="srow" id="sea-buybuoy"><b>Buoy</b><span class="sv">${s.buoysOwned} owned</span>${price(c, s.bank >= c)}</button>` : ''}`;
  }
  return '';
}
function slotHtml(id) {
  const s = sea, i = isle(id), st = s.isl[id];
  const built = st.slots.map((q) => SLOT_BUILDS.find((b) => b.id === q)).map((b) => `<span class="slotb">${esc(b.name)}</span>`).join('');
  const free = SLOTS - st.slots.length;
  if (!free) return `<p class="sub2">Built · ${built}</p>`;
  const c = slotCost(i, st.slots.length);
  return `<p class="sub2">Build · ${st.slots.length}/${SLOTS} ${built}</p><div class="chips">${SLOT_BUILDS.filter((b) => !st.slots.includes(b.id)).map((b) => `<button class="chipb sm" data-slot="${b.id}" ${s.bank >= c ? '' : 'disabled'}><span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></span></button>`).join('')}</div><p class="tip">Each costs ${price(c, s.bank >= c)} · pick ${free} more</p>`;
}
function liveMeters() {
  const s = sea;
  const mb = $('#m-bloom'); if (mb) { const br = bloomBright(s); mb.style.width = (br * 100).toFixed(0) + '%'; mb.classList.toggle('peak', br > 0.85); }
  const mh = $('#m-heat'); if (mh) { mh.style.width = (Math.min(1, s.isl.kiln.heat) * 100).toFixed(0) + '%'; const t = $('#m-heat-t'); if (t) t.textContent = `×${kilnMul(s).toFixed(1)} · don't pass the line`; }
  const mn = $('#m-net'); if (mn && s.isl.reef.netT >= 0) mn.textContent = '✹ ' + fmt(netCatch(s));
  const mf = $('#m-fog'); if (mf) mf.style.width = (s.clearT / BELLOWS.max * 100).toFixed(0) + '%';
}
function crewNote(id) {
  const c = CREW.find((q) => q.id === id);
  if (!c || mode !== 'sail') return;
  $('#seanote-body').innerHTML = `<h3>${esc(c.name)} joins the crew</h3><div class="say"><img src="${personIcon(id)}" alt=""><div><b>${esc(c.name)}</b><p>${esc(CREW_LINES[id])}</p></div></div><p class="tip">${esc(c.desc)} · swap crew at the dock (${SEATS} seats)</p>`;
  $('#seanote').classList.add('open');
}
function showWreck() {
  const o = sea.offer, box = $('#sea-offer');
  box.querySelector('.card').innerHTML = `<h3>In the wreck</h3><p class="tip">Take one part. ${PART_SLOTS} fit at a time.</p>` + o.cards.map((id, k) => { const p = PARTS.find((q) => q.id === id); return `<button class="boon" data-pick="${k}" style="--c:#8ad0ff"><b>${esc(p.name)}</b><span class="bd">${esc(p.desc)}</span></button>`; }).join('');
  box.classList.add('open');
  ctx.sfx.offer();
  for (const el of box.querySelectorAll('[data-pick]')) el.onclick = () => { if (chooseWreck(sea, +el.dataset.pick)) { box.classList.remove('open'); seaSave(); } };
}
