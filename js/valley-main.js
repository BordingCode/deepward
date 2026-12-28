// Deepward Chapter 3 — the Valley screen: HUD, tap-a-tile sheet, ruins + trades, helpers, ending.
import { VW, VH, SEASONS, SEASON_LEN, BUILD, bdef, TER, HELPERS, RELICS, VALLEY_LINES, VALLEY_INTRO, BELL_END, BELL_PARTS, GIFTS, LAWS, WISH_LINES } from './valley-data.js?v=30';
import {
  createValley, loadValley, serializeValley, stepValley, rates, room, storeCap, canBuild, build, demolish, placeHelper, salvage, choose,
  staffing, rateAt, helperAt, chop, idx, inside, seasonOf, HOME, HILL, heatUse, count, scareWolf, buildPart, canPart, nextPart, wishHave, newWish,
} from './valley.js?v=30';
import { createValleyView } from './valley-render.js?v=30';
import { personIcon } from './icons.js?v=30';

const KEY = 'deepward_valley_v1';
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GOOD = { food: ['Food', '#e8c84a'], wood: ['Wood', '#a0703a'], stone: ['Stone', '#a8acb8'], bronze: ['Bronze', '#d8884a'] };
const dot = (g) => `<i class="gd" style="background:${GOOD[g][1]}"></i>`;
const costHtml = (s, cost) => Object.entries(cost).map(([g, v]) => `<span class="cst ${s[g] >= v ? 'ok' : 'no'}">${dot(g)}${v}</span>`).join('');
const rate = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0);
const HNAME = Object.fromEntries(HELPERS.map((h) => [h.id, h.name]));

let wolfWarned = -1;
let ctx, V, val = null, mode = null, saveT = 0, sheetKey = '', drag = null, endT = 0;

export const valleySave = () => { if (val) try { localStorage.setItem(KEY, JSON.stringify(serializeValley(val))); } catch (e) { window.__errors.push('valley save: ' + e.message); } };
export const valleyLoad = () => { try { val = loadValley(JSON.parse(localStorage.getItem(KEY))); } catch (e) { val = null; } return val; };
export const valleyReset = () => { localStorage.removeItem(KEY); val = null; };
export const valleyDone = () => !!(val && val.done);

export function initValley(c) {
  ctx = c;
  V = createValleyView(ctx.R);
  const cv = ctx.R.screen;
  cv.addEventListener('pointerdown', (e) => { if (mode !== 'play') return; drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || mode !== 'play') return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
    if (drag.moved) V.pan(dx, dy);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const up = (e) => {
    if (!drag || mode !== 'play') { drag = null; return; }
    if (!drag.moved) tap(e.clientX, e.clientY);
    drag = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { drag = null; });
  $('#val-menu').onclick = () => { valleySave(); ctx.toTitle(); };
  $('#val-mute').onclick = () => ctx.toggleMute();
  $('#val-note-ok').onclick = () => { ctx.sfx.click(); $('#val-note').classList.remove('open'); };
  window.__val = {
    get s() { return val; }, give(f = 100, w = 100, st = 100, p = 0) { val.food += f; val.wood += w; val.stone += st; val.people += p; },
    tap(x, y) { select(x, y); }, revealAll() { val.seen.fill(true); }, ring() { val.seen.fill(true); val.wood = val.stone = 9999; for (let i = 0; i < VW * VH && room(val) < 60; i++) if (val.ter[i] === 'grass' && !val.b[i]) build(val, i % VW, (i / VW) | 0, 'house'); val.wood = 999; val.stone = 999; val.people = 60; select(HILL.x, HILL.y); },
    get V() { return V; }, wolf() { val.season = 3; val.wolfT = 0; }, wish() { val.wish = null; newWish(val); },
    season(n) { val.seasonT = SEASON_LEN - 0.05; for (let k = 1; k < n; k++) { stepValley(val, 0.1); val.seasonT = SEASON_LEN - 0.05; } },
  };
}

export function enterValley() {
  if (!val) valleyLoad();
  if (!val) val = createValley();
  mode = val.done ? 'play' : 'play'; sheetKey = '';
  ctx.setScreen('valley'); ctx.show(null);
  $('#hud').classList.remove('on'); $('#seahud').classList.remove('on');
  $('#valhud').classList.add('on');
  V.cam.init = false; V.sel = null;
  if (!val.introSeen) { val.introSeen = true; note('The Valley', VALLEY_INTRO, 'Tap a tile to build. Drag to look around.'); }
  valleySave();
}
export function leaveValley() { $('#valhud').classList.remove('on'); $('#val-note').classList.remove('open'); $('#val-offer').classList.remove('open'); mode = null; valleySave(); }

function note(title, text, sub = '', who = null) {
  $('#val-note-body').innerHTML = `<h3>${esc(title)}</h3>${who ? say(who, text) : `<p class="tip big">${esc(text)}</p>`}${sub ? `<p class="tip">${esc(sub)}</p>` : ''}`;
  $('#val-note').classList.add('open');
}
const say = (who, line) => `<div class="say"><img src="${personIcon(who)}" alt=""><div><b>${esc(HNAME[who] || who)}</b><p>${esc(line)}</p></div></div>`;

// ---------- frame ----------
export function valleyFrame(dt) {
  if (!mode) return;
  const paused = $('#val-note').classList.contains('open') || !!val.offer;
  if (!paused && !val.done) stepValley(val, dt);
  events();
  if (val.offer && !$('#val-offer').classList.contains('open')) showOffer();
  V.draw(val, dt);
  hud();
  if (val.done) { endT += dt; if (endT > 3.5 && mode === 'play') ending(); }
  saveT += dt; if (saveT > 8) { saveT = 0; valleySave(); }
}

function events() {
  for (const e of val.events) {
    switch (e.type) {
      case 'season': {
        const sn = SEASONS[e.season];
        ctx.sfx[sn.id === 'winter' ? 'low' : 'surface']();
        let msg = `<b>${sn.name}</b>${sn.id === 'spring' ? ` · Year ${val.year}` : ''}`;
        if (val.event) msg += `<br>${esc(val.event.text)}`;
        ctx.toast(msg, 3400, sn.id === 'winter' || (val.event && val.event.id && ['rats', 'wolves', 'cold', 'flood'].includes(val.event.id)));
        // now and then someone says something
        if (!val.event && sn.id !== 'winter' && val.lineN < VALLEY_LINES.length && val.t > 60) {
          const [who, line] = VALLEY_LINES[val.lineN++];
          setTimeout(() => ctx.toast(`<span class="tsay"><img src="${personIcon(who)}" alt="">${esc(line)}</span>`, 4200), 8200);
        }
        break;
      }
      case 'event': break;
      case 'leave': ctx.sfx.nope(); V.floater(HOME.x + 1, HOME.y, e.why === 'cold' ? '−1 (cold)' : '−1 (hungry)', '#ff8a7a'); break;
      case 'arrive': ctx.sfx.tick(1); V.floater(HOME.x + 1, HOME.y, '+1', '#c8ffb0'); break;
      case 'built': ctx.sfx.buy(); V.burst(e.x, e.y, ['#c8b890', '#fff4c0', '#8a6a4a'], 12); if (e.id === 'lamp') ctx.sfx.oil(); break;
      case 'demolish': ctx.sfx.crumble('soft'); V.burst(e.x, e.y, ['#8a6a4a', '#6a5a4a'], 10); break;
      case 'helper': setTimeout(() => note(e.id === 'orla' ? 'Orla joins' : 'Biscuit joins', e.id === 'orla' ? 'A lamp post? Give it here. I know lamps.' : 'Biscuit was asleep in the ruin. Biscuit is now in charge of the stores.', 'Helpers: tap a building to put them there.', e.id), 600); break;
      case 'helper_set': ctx.sfx.boon(); V.burst(e.x, e.y, ['#ffe08a', '#fff'], 10); break;
      case 'chop': ctx.sfx.dig(e.g === 'wood' ? 'wood' : 'hard'); V.floater(e.x, e.y, `+${e.n} ${e.g}`, e.g === 'wood' ? '#d8b07a' : '#c8ccd8'); V.burst(e.x, e.y, e.g === 'wood' ? ['#a0703a', '#d8b07a'] : ['#a8acb8', '#6a6e7a'], 6); break;
      case 'relic': ctx.sfx.mile(); break;
      case 'wish': if (val.wish) setTimeout(() => ctx.toast(`<span class="tsay"><img src="${personIcon(e.who)}" alt="">${esc(WISH_LINES[e.who] || 'A wish')}: ${esc(wishText(val.wish))}</span>`, 3800), 3600); break;
      case 'wish_done': ctx.sfx.mile(); V.burst(HOME.x + 1, HOME.y, ['#ffe08a', '#fff', '#c8ffb0'], 18); break;
      case 'wish_missed': break;
      case 'gift': ctx.sfx.boon(); break;
      case 'law': ctx.sfx.gate(); break;
      case 'wolf': if (wolfWarned !== val.year) { wolfWarned = val.year; ctx.toast('Wolves! Tap them to chase them off.', 3200, true); } ctx.sfx.hiss(); break;
      case 'wolf_chased': ctx.sfx.crit(); V.burst(e.x - 0.5, e.y - 0.5, ['#ffffff', '#c8d4da'], 8); V.floater(e.x - 0.5, e.y - 0.5, 'Shoo!', '#fff4c0'); break;
      case 'wolf_lamp': V.floater(e.x - 0.5, e.y - 0.5, '!', '#ffe08a'); break;
      case 'wolf_steal': ctx.sfx.nope(); V.floater(e.x - 0.5, e.y - 0.5, `−${e.n} food`, '#ff8a7a'); break;
      case 'wolf_scare': ctx.sfx.nope(); V.floater(e.x - 0.5, e.y - 0.5, '−1 person', '#ff8a7a'); break;
      case 'wolf_spook': break;
      case 'part': ctx.sfx.gate(); V.burst(HILL.x, HILL.y, ['#ffd040', '#fff', '#c8b890'], 24); V.floater(HILL.x, HILL.y, e.n < BELL_PARTS.length ? `${BELL_PARTS[e.n - 1].name}!` : '', '#ffe08a'); if (e.n === 1) setTimeout(() => note('The foundation', 'Good. Now we need bronze for the bell. Build a forge. Two, if you\'re clever.', 'Forge: wood + stone → bronze.', 'brann'), 900); break;
      case 'traded': ctx.sfx.coin(); break;
      case 'bell': ctx.sfx.heartBreak(); endT = 0; V.sel = null; $('#val-sheet').classList.remove('open'); V.focus(HILL.x, HILL.y + 3); break;
    }
  }
  val.events.length = 0;
}

// ---------- HUD ----------
function hud() {
  const s = val, r = rates(s), sn = seasonOf(s), cap = storeCap(s);
  const left = Math.ceil(SEASON_LEN - s.seasonT);
  $('#val-season').innerHTML = `<b>${sn.name}</b><span>Year ${s.year}</span><i style="width:${(s.seasonT / SEASON_LEN * 100).toFixed(1)}%"></i>`;
  $('#val-season').className = 'chip season ' + sn.id;
  for (const g of ['food', 'wood', 'stone']) {
    const el = $('#val-' + g);
    const v = Math.floor(s[g]), rr = r[g];
    const full = s[g] >= cap - 0.5;
    el.innerHTML = `${dot(g)}<b>${v}<span class="cap">/${cap}</span></b><small class="${rr < -0.005 ? 'neg' : ''}">${full ? 'full' : rate(rr)}</small>`;
    el.classList.toggle('full', s[g] >= cap - 0.5);
    el.classList.toggle('empty', s[g] < 1 && rr < 0);
  }
  const bz = $('#val-bronze'), showBz = s.bell >= 1 || count(s, 'forge') > 0;
  bz.classList.toggle('on', showBz);
  bz.parentElement.classList.toggle('four', showBz);
  if (showBz) bz.innerHTML = `${dot('bronze')}<b>${Math.floor(s.bronze)}<span class="cap">/${cap}</span></b><small>${rate(r.bronze)}</small>`;
  const wc = $('#val-wish');
  wc.classList.toggle('on', !!s.wish);
  if (s.wish) { const h = `<img src="${personIcon(s.wish.who)}" alt=""><span><b>${esc(HNAME[s.wish.who] || '')}</b> wishes: ${esc(wishText(s.wish))}</span><span class="wp">${Math.min(wishHave(s), s.wish.n)}/${s.wish.n}</span>`; if (wc.dataset.h !== h) { wc.dataset.h = h; wc.innerHTML = h; } }
  $('#val-people').innerHTML = `<span class="ic">People</span><b>${s.people}/${room(s)}</b>${r.idle ? `<small>${r.idle} idle · gathering sticks</small>` : ''}`;
  // winter warning: how long the wood will last
  let warn = '';
  if (sn.id === 'autumn' && left < 25) {
    const need = heatUse(s) * SEASON_LEN, food = s.people * 0.05 * SEASON_LEN;
    warn = `Winter in ${left} s`;
    if (s.wood < need) warn += ` · need ${Math.ceil(need)} wood`;
    else if (s.food < food && r.food < 0.5) warn += ' · stock food';
  }
  if (sn.id === 'winter' && s.wood <= 0 && count(s, 'house')) warn = 'Out of wood! People are leaving.';
  if (s.food <= 0 && r.food < 0) warn = 'Out of food! People are leaving.';
  if (!warn && ['food', 'wood', 'stone'].some((g) => s[g] >= cap - 0.5)) warn = `Stores full (${cap}) · build a Storehouse: +100`;
  const w = $('#val-warn');
  if (w.textContent !== warn) w.textContent = warn;
  w.classList.toggle('show', !!warn);
  w.classList.toggle('info', warn.startsWith('Stores full'));
  // the sheet for the selected tile
  if (V.sel) {
    const key = `${V.sel.x},${V.sel.y}|${Math.floor(s.food)}|${Math.floor(s.wood)}|${Math.floor(s.stone)}|${Math.floor(s.bronze)}|${s.bell}|${s.laws.length}|${s.people}|${s.b[idx(V.sel.x, V.sel.y)]}|${JSON.stringify(s.helper)}|${s.season}|${r.idle}`;
    if (key !== sheetKey) { sheetKey = key; renderSheet(); }
  }
}

// ---------- tapping tiles ----------
function tap(cx, cy) {
  const w = V.toWorld(cx, cy);
  if (scareWolf(val, w.x / 16, w.y / 16)) return;
  const { x, y } = V.tileAt(cx, cy);
  if (!inside(x, y)) { V.sel = null; $('#val-sheet').classList.remove('open'); return; }
  select(x, y);
}
function select(x, y) {
  ctx.sfx.click();
  V.sel = { x, y }; sheetKey = '';
  renderSheet();
}
function renderSheet() {
  const s = val, { x, y } = V.sel, i = idx(x, y), ter = s.ter[i], b = s.b[i];
  const sh = $('#val-sheet');
  let html = '';
  if (!s.seen[i]) html = `<h3>Frozen</h3><p class="tip">Build a lamp post nearby to clear the frost.</p>`;
  else if (ter === 'home') html = `<h3>The village</h3><p class="tip">${s.people} people · room for ${room(s)}. Houses add room.</p>${s.laws.length ? `<div class="lawlist">${s.laws.map((id) => { const q = LAWS.find((l) => l.id === id); return `<div><b>${esc(q.name)}</b> · ${esc(q.desc)}</div>`; }).join('')}</div>` : ''}${s.done ? '<button class="ghost lookup" id="val-again">Build a new valley</button>' : ''}`;
  else if (b) html = buildingHtml(s, x, y, i, b);
  else if (ter === 'ruin') html = `<h3>${TER.ruin.name}</h3><p class="tip">Something glints inside.</p><button class="srow big-act" id="val-salvage"><b>Search it</b></button>`;
  else {
    const opts = BUILD.filter((d) => d.on.includes(ter));
    const rows = opts.map((d) => {
      const c = canBuild(s, x, y, d.id);
      if (!c.show && !c.why) return '';
      const est = estimate(s, x, y, d.id);
      return `<button class="srow vb" data-build="${d.id}" ${c.ok ? '' : 'disabled'}>
        <span class="vbn"><b>${esc(d.name)}</b>${!c.cost || (c.why && c.why !== 'Not enough') ? `<small class="no">${esc(c.why)}</small>` : est ? `<em>${est}</em>` : `<small>${esc(d.desc)}</small>`}</span>
        <span class="vbc">${c.cost ? costHtml(s, c.cost) : ''}${d.work ? `<small>${d.work} worker${d.work > 1 ? 's' : ''}</small>` : ''}</span></button>`;
    }).join('');
    const hand = ter === 'forest' ? '<button class="srow big-act" id="val-chop"><b>Chop wood</b><span class="pr ok">+3 wood</span></button>' : ter === 'rock' ? '<button class="srow big-act" id="val-chop"><b>Pick stone</b><span class="pr ok">+2 stone</span></button>' : '';
    html = `<h3>${esc(TER[ter].name)}</h3>${hand}${rows || (hand ? '' : '<p class="tip">Nothing to build here.</p>')}`;
  }
  sh.innerHTML = html + '<button class="ghost lookup" id="val-close">Close</button>';
  sh.classList.add('open');
  for (const el of sh.querySelectorAll('[data-build]')) el.onclick = () => { if (build(val, x, y, el.dataset.build)) { sheetKey = ''; valleySave(); } else ctx.sfx.nope(); };
  for (const el of sh.querySelectorAll('[data-helper]')) el.onclick = () => { if (placeHelper(val, el.dataset.helper, x, y)) { sheetKey = ''; valleySave(); } };
  const dm = sh.querySelector('#val-demolish'); if (dm) dm.onclick = () => { if (demolish(val, x, y)) { sheetKey = ''; valleySave(); } };
  const ch = sh.querySelector('#val-chop'); if (ch) ch.onclick = () => { if (!chop(val, x, y)) ctx.sfx.nope(); };
  const pt = sh.querySelector('#val-part'); if (pt) pt.onclick = () => { if (buildPart(val)) { sheetKey = ''; valleySave(); } else ctx.sfx.nope(); };
  const ag = sh.querySelector('#val-again'); if (ag) ag.onclick = newValley;
  const sv = sh.querySelector('#val-salvage'); if (sv) sv.onclick = () => { if (salvage(val, x, y)) showOffer(); };
  V.show(y, sh.offsetHeight + 12);
  sh.querySelector('#val-close').onclick = () => { V.sel = null; sh.classList.remove('open'); };
}
// what this building would make here, before you build it
function estimate(s, x, y, id) {
  const d = bdef(id);
  if (!d.make) return id === 'house' ? '+4 room · burns wood in winter' : '';
  const i = idx(x, y);
  s.b[i] = id; s.built.push(i);
  const v = rateAt(s, i, { [i]: true }) * (id === 'field' && seasonOf(s).field === 0 ? 1 : 1);
  s.b[i] = null; s.built.pop();
  if (id === 'field' && seasonOf(s).id === 'winter') return 'spring: ' + (fieldBase(s, x, y)).toFixed(1) + ' food/s';
  return `${v.toFixed(2)} ${d.make}/s`;
}
function fieldBase(s, x, y) { const sv = s.season; s.season = 0; const i = idx(x, y); s.b[i] = 'field'; s.built.push(i); const v = rateAt(s, i, { [i]: true }); s.b[i] = null; s.built.pop(); s.season = sv; return v; }
function bellHtml(s) {
  const parts = `<div class="bellparts">${BELL_PARTS.map((p, k) => `<span class="${k < s.bell ? 'done' : k === s.bell ? 'next' : ''}">${k < s.bell ? '✓ ' : ''}${esc(p.name)}</span>`).join('')}</div>`;
  const p = nextPart(s);
  if (!p) return `<h3>The Sun Bell</h3>${parts}<p class="tip">It rang.</p>`;
  const c = canPart(s);
  return `<h3>The Sun Bell</h3>${parts}<button class="srow vb" id="val-part" ${c.ok ? '' : 'disabled'}><span class="vbn"><b>Build: ${esc(p.name)}</b>${c.why && c.why !== 'Not enough' ? `<small class="no">${esc(c.why)}</small>` : p.needPeople ? `<small>Needs ${p.needPeople} people</small>` : ''}</span><span class="vbc">${costHtml(s, p.cost)}</span></button>${p.cost.bronze && !count(s, 'forge') ? '<p class="tip">Bronze comes from a Forge.</p>' : ''}`;
}
function wishText(w) {
  if (w.kind === 'build') return `${w.n}× ${bdef(w.id).name}`;
  if (w.kind === 'good') return `${w.n} ${w.g}`;
  if (w.kind === 'people') return `${w.n} people`;
  if (w.kind === 'ruin') return 'search a ruin';
  return '';
}
function newValley() {
  if (!confirm('Build a new valley from the start? The mine and the sea stay.')) return;
  val = createValley(); val.introSeen = true; V.sel = null; sheetKey = '';
  $('#val-sheet').classList.remove('open'); valleySave(); V.cam.init = false;
}
function buildingHtml(s, x, y, i, b) {
  if (b === 'bell') return bellHtml(s);
  const d = bdef(b), { on } = staffing(s), h = helperAt(s, i);
  let line = '';
  if (d.make) line = on[i] ? `${rateAt(s, i, on).toFixed(2)} ${d.make}/s${b === 'field' && seasonOf(s).id === 'winter' ? ' (winter)' : ''}` : `<span class="no">No workers. Build a house.</span>`;
  else if (b === 'house') line = `+${4 + (h === 'tobb' ? 4 : 0)} room · ${heatUse(s) / Math.max(1, count(s, 'house')) > 0 ? 'burns wood in winter' : ''}`;
  else if (b === 'mill') line = on[i] ? 'Fields around it ×1.3' : '<span class="no">No workers.</span>';
  else line = esc(d.desc);
  const can = HELPERS.filter((q) => s.helpersOpen[q.id] && q.on.includes(b) && q.id !== h);
  const helperRow = h ? `<p class="tip">${say(h, HELPERS.find((q) => q.id === h).desc)}</p>` : '';
  const placeRows = can.map((q) => `<button class="srow" data-helper="${q.id}"><img class="hface" src="${personIcon(q.id)}" alt=""><b>${s.helper[q.id] !== undefined ? 'Move' : 'Put'} ${esc(q.name)} here</b><span class="sv">${esc(q.desc)}</span></button>`).join('');
  return `<h3>${esc(d.name)}</h3><p class="tip">${line}</p>${helperRow}${placeRows}${b !== 'bell' ? '<button class="ghost lookup" id="val-demolish">Remove (half back)</button>' : ''}`;
}

// ---------- ruins + merchants ----------
function showOffer() {
  const o = val.offer, box = $('#val-offer');
  if (!o) return;
  let html;
  if (o.kind === 'ruin') {
    html = `<h3>In the ruin</h3><p class="tip">Take one.</p>` + o.cards.map((id, k) => { const r = RELICS.find((q) => q.id === id); return `<button class="boon" data-pick="${k}" style="--c:#ffd27a"><b>${esc(r.name)}</b><span class="bd">${esc(r.desc)}</span></button>`; }).join('');
  } else if (o.kind === 'gift') {
    html = `<h3>Wish granted</h3>${say(o.who, 'Thank you! Pick something.')}` + o.cards.map((id, k) => { const g = GIFTS.find((q) => q.id === id); return `<button class="boon" data-pick="${k}" style="--c:#c8ffb0"><b>${esc(g.name)}</b></button>`; }).join('');
  } else if (o.kind === 'law') {
    html = `<h3>Spring council</h3><p class="tip">Pick one law. It stays.</p>` + o.cards.map((id, k) => { const q = LAWS.find((l) => l.id === id); return `<button class="boon" data-pick="${k}" style="--c:#e8c84a"><b>${esc(q.name)}</b><span class="bd">${esc(q.desc)}</span></button>`; }).join('');
  } else {
    const tr = o.trade, give = Object.entries(tr.give)[0], get = Object.entries(tr.get)[0];
    const ok = val[give[0]] >= give[1];
    html = `<h3>A merchant</h3><button class="boon" data-pick="0" style="--c:#8ad0ff" ${ok ? '' : 'disabled'}><b>${give[1]} ${GOOD[give[0]][0]} → ${get[1]} ${GOOD[get[0]][0]}</b><span class="bd">${ok ? 'Trade' : 'Not enough'}</span></button><button class="ghost big" data-pick="1">No thanks</button>`;
  }
  box.querySelector('.card').innerHTML = html;
  box.classList.add('open');
  ctx.sfx.offer();
  for (const el of box.querySelectorAll('[data-pick]')) el.onclick = () => { if (choose(val, +el.dataset.pick)) { box.classList.remove('open'); sheetKey = ''; if (V.sel) { if (val.ter[idx(V.sel.x, V.sel.y)] !== 'ruin') renderSheet(); } valleySave(); } };
}

// ---------- the end ----------
function ending() {
  mode = 'end';
  const st = val.stats;
  $('#valhud').classList.remove('on');
  $('#ending-text').innerHTML = `
    <p class="e1">“${esc(BELL_END[0])}”</p>
    <h1 class="e2">MIDSUMMER</h1>
    <p class="e3">${esc(BELL_END[1])}</p>
    <p class="e3">${val.year} years · ${val.people} people · ${st.built} built</p>
    <p class="e4">The end. Thanks for playing Deepward.</p>
    <button id="val-end-next" class="big">Back to the valley</button>
    <button id="val-end-new" class="big ghost">Build a new valley</button>`;
  $('#ending-text').dataset.stage = 4;
  ctx.show('ending');
  $('#ending').classList.add('over');
  $('#val-end-new').onclick = () => { ctx.sfx.click(); $('#ending').classList.remove('over'); ctx.show(null); mode = 'play'; $('#valhud').classList.add('on'); newValley(); };
  $('#val-end-next').onclick = () => { ctx.sfx.click(); $('#ending').classList.remove('over'); ctx.show(null); mode = 'play'; $('#valhud').classList.add('on'); };
}
export function valleyEndingDraw(dt) { if (mode === 'end') V.draw(val, dt); }
