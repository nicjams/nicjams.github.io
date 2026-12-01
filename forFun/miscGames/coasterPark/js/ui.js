// HUD: top bar, build dock and trays, info windows, notifications, toasts, money pop-ups.

import { FLAT_RIDES, SHOPS, SCENERY, ADDITIONS, STAFF, COASTERS, COASTER_COLORS, OBJECTIVE, PRICES, START, MONTHS, YEAR_MONTHS } from './config.js';
import { DESIGNS } from './designs.js';
import { money, LEDGER } from './game.js';
import { ratingWord, TILE_M } from './track.js';
import { ICONS } from './icons.js';
import { thumb } from './thumbs.js';
import { buildTable } from './track.js';
import { sfx, isMuted, setMuted } from './audio.js';
import { STATION_LEN } from './coaster.js';

export const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};

const $ = id => document.getElementById(id);
const pct = v => Math.round(v) + '%';
const kmh = v => Math.round(v * TILE_M * 3.6) + ' km/h';
const meters = v => Math.round(v) + ' m';

const TRAYS = {
  paths: { title: 'Paths', items: () => [
    { label: 'Footpath', cost: PRICES.path, icon: ICONS.path, tool: { type: 'path' }, note: 'Guests walk on these' },
    { label: 'Queue line', cost: PRICES.queue, icon: ICONS.queue, tool: { type: 'queue' }, note: 'Drag from a ride entrance to a path' },
    ...Object.entries(ADDITIONS).map(([k, v]) => ({ label: v.name, cost: v.cost, img: () => thumb(k), tool: { type: 'addition', kind: k },
      note: { bench: 'Tired guests rest here', bin: 'Less litter nearby', lamp: 'Looks nice' }[k] })),
  ] },
  rides: { title: 'Rides', items: () => Object.entries(FLAT_RIDES).map(([k, v]) => ({ label: v.name, cost: v.cost, img: () => thumb(k, { color: v.color }),
    tool: { type: 'ride', kind: k }, note: `Excitement ${v.E.toFixed(1)} · Intensity ${v.I.toFixed(1)}` })) },
  coasters: { title: 'Roller coasters', items: () => [
    ...DESIGNS.map(d => ({ label: d.name, cost: null, svg: () => profileSVG(d.pieces, COASTERS[d.kind].carColor), tool: { type: 'design', design: d },
      note: d.blurb, tag: 'Ready-made' })),
    ...Object.entries(COASTERS).map(([k, v]) => ({ label: v.name, cost: v.station, svg: () => profileSVG(coasterSample(k), v.carColor), tool: { type: 'station', kind: k },
      note: 'Build your own: ' + v.blurb, tag: 'Custom' })),
  ] },
  shops: { title: 'Shops & stalls', items: () => Object.entries(SHOPS).map(([k, v]) => ({ label: v.name, cost: v.cost, img: () => thumb(k, { color: v.color }),
    tool: { type: 'shop', kind: k }, note: { burger: 'Food for hungry guests', drinks: 'Drinks for thirsty guests', icecream: 'Food and drink', balloons: 'Makes guests happy', toilets: 'Guests really need these' }[k] })) },
  scenery: { title: 'Scenery', items: () => Object.entries(SCENERY).map(([k, v]) => ({ label: v.name, cost: v.cost, img: () => thumb(k, { seed: 13 }),
    tool: { type: 'scenery', kind: k }, note: v.beauty >= 8 ? 'Guests love it' : 'Makes the park prettier' })) },
  staff: { title: 'Hire staff', items: () => Object.entries(STAFF).map(([k, v]) => ({ label: v.name, cost: null, wage: v.wage, icon: ICONS.staff, color: v.shirt, hire: k, note: v.does })) },
};

// side view of a track: height along the ride (loops drawn as loops), for the menu cards
const profCache = new Map();
function profileSVG(pieces, color) {
  const key = JSON.stringify(pieces) + color;
  if (profCache.has(key)) return profCache.get(key);
  const tab = buildTable({ x: 0, z: 0.5, y: 0, h: 0, p: 0 }, pieces, false);
  const pts = [];
  let along = 0, maxY = 0.5;
  for (let i = 0; i < tab.count; i += 2) {
    const ty = tab.T[i * 3 + 1];
    const tx = Math.sqrt(Math.max(0, 1 - ty * ty)) * Math.sign(tab.U[i * 3 + 1] || 1);
    along += tx * tab.step * 2;
    const y = tab.P[i * 3 + 1];
    maxY = Math.max(maxY, y);
    pts.push([along, y]);
  }
  const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
  const sx = 52 / Math.max(1, maxX - minX), sy = Math.min(sx * 5, 30 / maxY);
  const d = pts.map((p, n) => `${n ? 'L' : 'M'}${(3 + (p[0] - minX) * sx).toFixed(1)},${(50 - p[1] * sy).toFixed(1)}`).join('');
  const c = '#' + color.toString(16).padStart(6, '0');
  const svg = `<svg viewBox="0 0 58 58" width="58" height="58"><path d="M0 51.5H58" stroke="currentColor" stroke-opacity=".18" stroke-width="1.5"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  profCache.set(key, svg);
  return svg;
}

function coasterSample(kind) {
  const S = (type, o = {}) => ({ type, ...o });
  const pieces = [S('station'), S('station'), S('slope', { p0: 0, p1: 1, chain: true }), S('slope', { p0: 1, p1: 0 }), S('slope', { p0: 0, p1: -1 }), S('slope', { p0: -1, p1: 0 }),
    S('turn', { dir: 1, size: 'M', p0: 0, banked: true })];
  if (kind === 'steel') pieces.splice(6, 0, S('loop', { dir: 1 }));
  return pieces;
}

const DOCK = [
  { id: 'paths', label: 'Paths', icon: ICONS.path },
  { id: 'rides', label: 'Rides', icon: ICONS.ride },
  { id: 'coasters', label: 'Coasters', icon: ICONS.coaster },
  { id: 'shops', label: 'Shops', icon: ICONS.shop },
  { id: 'scenery', label: 'Scenery', icon: ICONS.tree },
  { id: 'staff', label: 'Staff', icon: ICONS.staff },
  { id: 'bulldoze', label: 'Demolish', icon: ICONS.bulldoze },
];

const STEPS = [
  ['ride', 'Build a ride from the Rides menu'],
  ['connect', 'Connect its entrance and exit to a footpath'],
  ['shop', 'Build a food or drinks stall facing a path'],
  ['toilets', 'Build some toilets'],
  ['coaster', 'Open a roller coaster — try a ready-made one'],
  ['staff', 'Hire a handyman to keep the paths clean'],
];

export class UI {
  constructor(app) {
    this.app = app;
    this.game = app.game;
    this.windows = [];
    this.tray = null;
    this.pops = [];
    this.lastPop = new Map();
    this.done = new Set();
    try { const s = JSON.parse(localStorage.getItem('coasterPark.steps') || '[]'); s.forEach(x => this.done.add(x)); } catch { /* ignore */ }
    this.stepsHidden = (() => { try { return localStorage.getItem('coasterPark.stepsHidden') === '1'; } catch { return false; } })();
    this.buildTop();
    this.buildDock();
    this.buildSteps();
    this.game.on((type, data) => this.onGame(type, data));
    this.tick = 0;
    this.applyTheme();
    // don't rebuild a window under a pressed button
    const wins = $('windows');
    wins.addEventListener('pointerdown', () => { this.holding = true; });
    window.addEventListener('pointerup', () => { setTimeout(() => { this.holding = false; }, 0); });
  }

  // ---------- theme ----------

  applyTheme() {
    let t = null;
    try { t = localStorage.getItem('coasterPark.theme'); } catch { /* ignore */ }
    if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  }
  toggleTheme() {
    const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    const t = dark ? 'light' : 'dark';
    try { localStorage.setItem('coasterPark.theme', t); } catch { /* ignore */ }
    this.applyTheme();
    this.renderTop();
  }

  // ---------- top bar ----------

  buildTop() {
    const top = $('topbar');
    top.innerHTML = '';
    this.el = {};
    const speedBtn = (s, icon, title) => h('button', { class: 'seg', 'data-speed': s, title, html: icon, onclick: () => { sfx.click(); this.app.setSpeed(s); } });
    top.append(
      h('div', { class: 'chip park-chip' },
        h('div', { class: 'park-name' }, 'Coaster Park'),
        this.el.date = h('div', { class: 'date' }, ''),
        h('div', { class: 'segs speed' }, speedBtn(0, ICONS.pause, 'Pause (Space)'), speedBtn(1, ICONS.play, 'Normal speed (1)'), speedBtn(2, ICONS.fast, 'Fast (2)'), speedBtn(4, ICONS.faster, 'Fastest (3)'))),
      h('div', { class: 'stats' },
        this.el.cash = h('button', { class: 'chip stat', title: 'Finances', onclick: () => this.openFinances() }, ''),
        this.el.guests = h('button', { class: 'chip stat', title: 'Guests', onclick: () => this.openGuests() }, ''),
        this.el.rating = h('button', { class: 'chip stat', title: 'Park rating', onclick: () => this.openPark() }, ''),
        this.el.goal = h('button', { class: 'chip stat goal', title: 'Objective', onclick: () => this.openPark() }, '')),
      h('div', { class: 'chip tools-chip' },
        h('button', { class: 'icon-btn', title: 'Rotate view (Q)', html: ICONS.rotL, onclick: () => this.app.view.rotate(-1) }),
        h('button', { class: 'icon-btn', title: 'Rotate view (E)', html: ICONS.rotR, onclick: () => this.app.view.rotate(1) }),
        this.el.sound = h('button', { class: 'icon-btn', title: 'Sound', onclick: () => { setMuted(!isMuted()); this.renderTop(); } }),
        this.el.theme = h('button', { class: 'icon-btn', title: 'Light / dark', onclick: () => this.toggleTheme() }),
        h('button', { class: 'icon-btn', title: 'Menu', html: ICONS.menu, onclick: () => this.app.showMenu() })),
    );
    this.renderTop();
  }

  renderTop() {
    const g = this.game, e = this.el;
    e.date.textContent = `${g.monthName} ${g.dayOfMonth}, Year ${g.year}`;
    e.cash.innerHTML = '';
    e.cash.append(h('span', { class: 'ico', html: ICONS.money }), h('span', { class: 'num' + (g.cash < 0 ? ' neg' : '') }, g.mode === 'sandbox' ? 'Sandbox' : money(g.cash)));
    e.guests.innerHTML = '';
    e.guests.append(h('span', { class: 'ico', html: ICONS.guests }), h('span', { class: 'num' }, `${g.people.inPark}`), h('span', { class: 'unit' }, ' guests'));
    e.rating.innerHTML = '';
    const r = Math.round(g.rating);
    e.rating.append(h('span', { class: 'ico', html: ICONS.flag }), h('span', { class: 'num' }, r),
      h('span', { class: 'meter' }, h('span', { style: { width: (r / 10) + '%', background: r >= 600 ? 'var(--good)' : r >= 400 ? 'var(--warn)' : 'var(--bad)' } })));
    if (g.mode === 'scenario' && !g.finished) {
      const months = OBJECTIVE.year * YEAR_MONTHS - g.monthIndex;
      e.goal.hidden = false;
      e.goal.innerHTML = '';
      e.goal.append(h('span', { class: 'ico', html: ICONS.sparkle }), h('span', { class: 'goal-txt' }, `${OBJECTIVE.guests} guests · rating ${OBJECTIVE.rating}`), h('span', { class: 'unit' }, ` · ${months} mo left`));
    } else if (g.finished) { e.goal.hidden = false; e.goal.textContent = g.finished === 'won' ? 'Objective complete!' : 'Objective failed'; }
    else e.goal.hidden = true;
    e.sound.innerHTML = isMuted() ? ICONS.mute : ICONS.sound;
    const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    e.theme.innerHTML = dark ? ICONS.sun : ICONS.moon;
    for (const b of document.querySelectorAll('.speed .seg')) b.classList.toggle('on', +b.dataset.speed === this.app.speed);
  }

  // ---------- dock & trays ----------

  buildDock() {
    const dock = $('dock');
    dock.innerHTML = '';
    this.dockBtns = {};
    for (const d of DOCK) {
      const b = h('button', { class: 'dock-btn', title: d.label, onclick: () => { sfx.click(); this.dockClick(d.id); } },
        h('span', { class: 'ico', html: d.icon }), h('span', { class: 'lbl' }, d.label));
      this.dockBtns[d.id] = b;
      dock.append(b);
    }
  }

  dockClick(id) {
    const app = this.app;
    if (app.builder.active) app.builder.close();
    if (id === 'bulldoze') {
      this.closeTray();
      if (app.tools.tool.type === 'bulldoze') app.tools.set({ type: 'select' }); else app.tools.set({ type: 'bulldoze' });
      return;
    }
    if (this.tray === id) { this.closeTray(); app.tools.set({ type: 'select' }); return; }
    this.openTray(id);
  }

  openTray(id) {
    const t = TRAYS[id];
    const el = $('tray');
    el.innerHTML = '';
    el.hidden = false;
    this.tray = id;
    el.append(h('div', { class: 'tray-head' }, h('div', { class: 'tray-title' }, t.title),
      h('button', { class: 'icon-btn', html: ICONS.close, title: 'Close', onclick: () => { this.closeTray(); this.app.tools.set({ type: 'select' }); } })));
    const grid = h('div', { class: 'tray-grid' });
    for (const it of t.items()) {
      const card = h('button', { class: 'card', onclick: () => {
        sfx.click();
        if (it.hire) { this.app.game.hire(it.hire); this.toast(`Hired a ${STAFF[it.hire].name.toLowerCase()}`); if (it.hire === 'handyman') this.progress('staff'); this.openStaffList(); return; }
        for (const c of grid.children) c.classList.remove('on');
        card.classList.add('on');
        this.app.tools.set(it.tool);
      } });
      const pic = h('div', { class: 'pic' });
      if (it.svg) pic.innerHTML = it.svg();
      else if (it.img) { const src = it.img(); if (src) pic.append(h('img', { src, alt: '' })); else pic.innerHTML = ICONS.ride; }
      else { pic.innerHTML = it.icon; pic.classList.add('icon'); if (it.color) pic.style.color = '#' + it.color.toString(16).padStart(6, '0'); }
      card.append(pic, h('div', { class: 'card-txt' },
        h('div', { class: 'card-name' }, it.label, it.tag ? h('span', { class: 'tag' }, it.tag) : null),
        h('div', { class: 'card-cost' }, it.cost != null ? money(it.cost) : it.wage != null ? `${money(it.wage)} / month` : ''),
        it.note ? h('div', { class: 'card-note' }, it.note) : null));
      if (it.tool && this.app.tools.tool.type === it.tool.type && this.app.tools.tool.kind === it.tool.kind && it.tool.kind) card.classList.add('on');
      grid.append(card);
    }
    el.append(grid);
    for (const [k, b] of Object.entries(this.dockBtns)) b.classList.toggle('on', k === id);
  }

  closeTray() {
    $('tray').hidden = true;
    this.tray = null;
    for (const [k, b] of Object.entries(this.dockBtns)) b.classList.toggle('on', k === 'bulldoze' && this.app.tools.tool.type === 'bulldoze');
  }

  toolChanged(tool) {
    this.dockBtns.bulldoze.classList.toggle('on', tool.type === 'bulldoze');
    document.body.classList.toggle('tool-active', tool.type !== 'select');
    if (tool.type === 'select') { this.hint(null); if (this.tray) for (const c of $('tray').querySelectorAll('.card')) c.classList.remove('on'); }
  }

  hint(res) {
    const el = $('hint');
    if (!res) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '';
    el.className = 'hint hud' + (res.ok ? '' : ' bad');
    el.append(h('b', {}, res.title), res.cost != null ? h('span', { class: 'cost' }, money(res.cost)) : null,
      res.reason && !res.ok ? h('span', { class: 'reason' }, res.reason) : res.help ? h('span', { class: 'help' }, res.help) : null,
      h('span', { class: 'esc' }, 'Esc to stop'));
  }

  toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.hidden = false;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => { el.hidden = true; }, 2600);
  }

  // ---------- getting started ----------

  buildSteps() {
    const el = $('steps');
    el.innerHTML = '';
    if (this.stepsHidden || this.done.size >= STEPS.length) { el.hidden = true; return; }
    el.hidden = false;
    el.append(h('div', { class: 'steps-head' }, h('b', {}, 'Getting started'),
      h('button', { class: 'icon-btn small', html: ICONS.close, title: 'Hide', onclick: () => { this.stepsHidden = true; try { localStorage.setItem('coasterPark.stepsHidden', '1'); } catch { /* ignore */ } el.hidden = true; } })));
    const ol = h('ol', {});
    let next = true;
    for (const [id, txt] of STEPS) {
      const done = this.done.has(id);
      const cls = done ? 'done' : next ? 'next' : '';
      if (!done) next = false;
      ol.append(h('li', { class: cls }, h('span', { class: 'tick', html: done ? ICONS.check : '' }), txt));
    }
    el.append(ol);
  }

  resetSteps() {
    this.done.clear();
    try { localStorage.removeItem('coasterPark.steps'); } catch { /* ignore */ }
    this.buildSteps();
  }

  progress(id) {
    if (this.done.has(id)) return;
    this.done.add(id);
    try { localStorage.setItem('coasterPark.steps', JSON.stringify([...this.done])); } catch { /* ignore */ }
    this.buildSteps();
  }

  checkSteps() {
    const g = this.game;
    for (const o of g.objects.values()) {
      if (o.cat === 'ride') { this.progress('ride'); if (o.access.join >= 0 && o.access.exitJoin >= 0) this.progress('connect'); }
      if (o.cat === 'shop') this.progress(o.kind === 'toilets' ? 'toilets' : 'shop');
      if (o.cat === 'coaster' && o.status === 'open') { this.progress('coaster'); if (o.access.join >= 0 && o.access.exitJoin >= 0) this.progress('connect'); }
    }
    if (g.people.staff.some(s => s.kind === 'handyman')) this.progress('staff');
  }

  // ---------- windows ----------

  openWindow(key, title, build, opts = {}) {
    let w = this.windows.find(x => x.key === key);
    if (!w) {
      const el = h('section', { class: 'window' + (opts.wide ? ' wide' : '') });
      w = { key, el, build, title, target: opts.target || null };
      this.windows.unshift(w);
      $('windows').prepend(el);
      // keep at most three
      while (this.windows.length > 3) this.closeWindow(this.windows[this.windows.length - 1]);
    } else {
      w.build = build; w.title = title;
      $('windows').prepend(w.el);
      this.windows.splice(this.windows.indexOf(w), 1); this.windows.unshift(w);
    }
    this.renderWindow(w);
    return w;
  }

  renderWindow(w) {
    const el = w.el;
    const scroll = el.querySelector('.w-body')?.scrollTop || 0;
    el.innerHTML = '';
    const title = typeof w.title === 'function' ? w.title() : w.title;
    el.append(h('header', { class: 'w-head' }, h('div', { class: 'w-title' }, title),
      h('button', { class: 'icon-btn small', html: ICONS.close, title: 'Close', onclick: () => this.closeWindow(w) })));
    const body = h('div', { class: 'w-body' });
    w.build(body, w);
    el.append(body);
    body.scrollTop = scroll;
  }

  closeWindow(w) {
    const i = this.windows.indexOf(w);
    if (i >= 0) this.windows.splice(i, 1);
    w.el.remove();
  }
  closeTop() { if (this.windows.length) this.closeWindow(this.windows[0]); else this.closeTray(); }
  closeFor(obj) { for (const w of [...this.windows]) if (w.target === obj) this.closeWindow(w); }

  refreshWindows() {
    if (this.holding) return;
    for (const w of this.windows) {
      if (w.target && w.target.removed) { this.closeWindow(w); continue; }
      if (w.target && w.target.state === 'gone') { this.closeWindow(w); continue; }
      if (w.el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') continue;
      this.renderWindow(w);
    }
  }

  openObject(o) {
    if (o.cat === 'ride' || o.cat === 'coaster') return this.openRide(o);
    if (o.cat === 'shop') return this.openShop(o);
    if (o.cat === 'scenery') return this.openScenery(o);
  }

  nameField(o) {
    return h('input', { class: 'name-input', value: o.name, 'aria-label': 'Name', onchange: e => { o.name = e.target.value.trim() || o.name; } });
  }

  stepper(value, onDec, onInc, fmt = money) {
    return h('div', { class: 'stepper' },
      h('button', { class: 'icon-btn small', html: ICONS.minus, onclick: () => { sfx.click(); onDec(); } }),
      h('span', { class: 'num' }, fmt(value)),
      h('button', { class: 'icon-btn small', html: ICONS.plus, onclick: () => { sfx.click(); onInc(); } }));
  }

  row(label, value, cls = '') { return h('div', { class: 'kv ' + cls }, h('span', {}, label), h('b', {}, value)); }

  bar(label, v, color, invert = false) {
    const good = invert ? 100 - v : v;
    const c = color || (good > 60 ? 'var(--good)' : good > 35 ? 'var(--warn)' : 'var(--bad)');
    return h('div', { class: 'bar-row' }, h('span', {}, label), h('span', { class: 'bar' }, h('span', { style: { width: Math.max(2, Math.min(100, v)) + '%', background: c } })));
  }

  ratingsBlock(r) {
    const box = h('div', { class: 'ratings' });
    if (!r.excitement && r.cat === 'coaster' && !r.ratings) { box.append(h('p', { class: 'muted' }, 'Not rated yet — finish and test the track.')); return box; }
    const tone = (v, kind) => kind === 'E' ? (v >= 5 ? 'var(--good)' : v >= 3 ? 'var(--accent)' : 'var(--muted)') : (v >= 8 ? 'var(--bad)' : v >= 6 ? 'var(--warn)' : 'var(--accent-2)');
    for (const [k, label, v] of [['E', 'Excitement', r.excitement], ['I', 'Intensity', r.intensity], ['N', 'Nausea', r.nausea]]) {
      box.append(h('div', { class: 'rating' }, h('span', { class: 'r-label' }, label),
        h('span', { class: 'bar' }, h('span', { style: { width: Math.min(100, v * 10) + '%', background: tone(v, k) } })),
        h('b', {}, v.toFixed(2)), h('span', { class: 'r-word' }, ratingWord(v))));
    }
    if (r.cat === 'coaster' && r.stats) {
      const s = r.stats;
      box.append(h('div', { class: 'stat-grid' },
        this.row('Top speed', kmh(s.maxSpeed)), this.row('Ride time', Math.round(s.time) + ' s'),
        this.row('Length', meters(s.length * TILE_M)), this.row('Highest drop', meters(s.highestDrop)),
        this.row('Drops', s.drops), this.row('Inversions', s.inversions),
        this.row('Max G', s.maxPosG.toFixed(2) + ' g'), this.row('Min G', s.maxNegG.toFixed(2) + ' g'),
        this.row('Lateral G', s.maxLatG.toFixed(2) + ' g'), this.row('Airtime', s.airtime.toFixed(1) + ' s')));
      if (r.trace) box.append(this.gChart(r.trace));
      if (r.intensity > 8) box.append(h('p', { class: 'bad small' }, 'Most guests will find this too intense. Try gentler turns, smaller drops or brakes before tight curves.'));
    }
    return box;
  }

  gChart(trace) {
    const c = h('canvas', { class: 'gchart', width: 560, height: 150 });
    requestAnimationFrame(() => {
      const x = c.getContext('2d');
      const W = c.width, H = c.height;
      const cs = getComputedStyle(document.documentElement);
      x.clearRect(0, 0, W, H);
      const T = trace[trace.length - 1].t || 1;
      const gy = g => H - 14 - (g + 2) / 8 * (H - 28);
      x.strokeStyle = cs.getPropertyValue('--border'); x.lineWidth = 1;
      x.font = '18px Inter, sans-serif'; x.fillStyle = cs.getPropertyValue('--muted');
      for (const g of [0, 2, 4]) { x.beginPath(); x.moveTo(30, gy(g)); x.lineTo(W, gy(g)); x.stroke(); x.fillText(g + 'g', 0, gy(g) + 6); }
      const line = (key, col) => {
        x.strokeStyle = col; x.lineWidth = 2.5; x.beginPath();
        trace.forEach((p, n) => { const px = 30 + p.t / T * (W - 32), py = gy(key === 'gl' ? Math.abs(p.gl) : p.gv); n ? x.lineTo(px, py) : x.moveTo(px, py); });
        x.stroke();
      };
      line('gl', cs.getPropertyValue('--accent-2'));
      line('gv', cs.getPropertyValue('--accent'));
    });
    return h('div', { class: 'gwrap' }, h('div', { class: 'legend' }, h('span', { class: 'sw a' }), 'vertical G', h('span', { class: 'sw b' }), 'lateral G'), c);
  }

  openRide(r) {
    const app = this.app;
    this.openWindow('obj' + r.id, () => r.name, (body) => {
      const status = r.broken ? 'Broken down' : r.status === 'building' ? 'Under construction' : r.status === 'testing' ? 'Testing' : r.status === 'open' ? 'Open' : 'Closed';
      const cls = r.broken ? 'bad' : r.status === 'open' ? 'good' : 'muted';
      body.append(h('div', { class: 'w-row' }, this.nameField(r), h('span', { class: 'pill ' + cls }, status)));
      // problems
      const probs = [];
      if (r.access.join < 0) probs.push('The entrance isn\'t connected to a footpath (or its queue line doesn\'t reach one).');
      if (r.access.exitJoin < 0) probs.push('The exit isn\'t connected to a footpath.');
      if (r.cat === 'coaster' && r.status === 'building') probs.push(r.isComplete() ? 'The track is complete — run a test.' : 'The track isn\'t finished yet.');
      for (const p of probs) body.append(h('div', { class: 'warn-box' }, p));
      // actions
      const acts = h('div', { class: 'w-actions' });
      if (r.cat === 'coaster') {
        if (r.status === 'building') acts.append(h('button', { class: 'btn primary', onclick: () => app.builder.open(r) }, h('span', { class: 'ico', html: ICONS.edit }), 'Build track'));
        else {
          acts.append(r.status === 'open'
            ? h('button', { class: 'btn', onclick: () => { r.close(); this.refreshWindows(); } }, 'Close ride')
            : h('button', { class: 'btn primary', disabled: r.status === 'testing' || null, onclick: () => { const x = r.open(); if (x.ok) { sfx.open(); this.progress('coaster'); } else this.toast(x.reason); this.refreshWindows(); } }, 'Open ride'));
          acts.append(h('button', { class: 'btn', disabled: !r.sim || null, title: 'Ride in the front seat (first person)', onclick: () => app.enterRideCam(r) }, h('span', { class: 'ico', html: ICONS.eye }), 'Ride it'));
          acts.append(h('button', { class: 'btn ghost', disabled: r.status === 'open' || null, title: r.status === 'open' ? 'Close the ride to edit its track' : 'Edit the track', onclick: () => app.builder.open(r) }, h('span', { class: 'ico', html: ICONS.edit }), 'Edit'));
        }
      } else {
        acts.append(r.status === 'open'
          ? h('button', { class: 'btn', onclick: () => { r.status = 'closed'; r.dropQueue(); this.refreshWindows(); } }, 'Close ride')
          : h('button', { class: 'btn primary', onclick: () => { r.status = 'open'; sfx.open(); this.refreshWindows(); } }, 'Open ride'));
      }
      acts.append(h('button', { class: 'icon-btn', title: 'Locate', html: ICONS.locate, onclick: () => app.focus(r.cx, r.cz) }));
      acts.append(h('button', { class: 'icon-btn danger', title: 'Demolish', html: ICONS.trash, onclick: () => this.confirmDemolish(r) }));
      body.append(acts);
      body.append(this.ratingsBlock(r));
      // price
      body.append(h('div', { class: 'w-row' }, h('span', {}, 'Ticket price'),
        this.stepper(r.price, () => { r.price = Math.max(0, +(r.price - 0.5).toFixed(2)); r.priceSet = true; this.refreshWindows(); }, () => { r.price = Math.min(20, +(r.price + 0.5).toFixed(2)); r.priceSet = true; this.refreshWindows(); })));
      if (r.excitement) body.append(h('div', { class: 'muted small right' }, `Guests think about ${money(Math.round(r.value() * 2) / 2)} is fair`));
      body.append(h('div', { class: 'stat-grid' },
        this.row('In the queue', `${r.queue.length} / ${r.queueCap}`), this.row('Riding now', r.cat === 'coaster' ? r.seats.filter(Boolean).length : r.riders.length),
        this.row('Riders this month', r.monthRiders), this.row('Total riders', r.totalRiders),
        this.row('Income this month', money(r.income)), this.row('Total income', money(r.totalIncome)),
        this.row('Reliability', pct(r.reliability * 100)), this.row('Running cost', money(r.cat === 'coaster' ? r.cfg.upkeep + Math.round(r.pieces.length * 0.6) : r.cfg.upkeep) + '/mo')));
      if (r.broken) body.append(h('div', { class: 'warn-box bad' }, r.mechanic ? 'A mechanic is on the way.' : 'Hire a mechanic to fix broken rides.'));
      // colours
      if (r.cat === 'coaster') {
        body.append(h('div', { class: 'w-sub' }, 'Train'));
        body.append(h('div', { class: 'w-row' }, h('span', {}, 'Cars'), this.stepper(r.cars, () => { r.setCars(r.cars - 1); this.refreshWindows(); }, () => { r.setCars(r.cars + 1); this.refreshWindows(); }, v => `${v} (${v * 4} seats)`)));
        if (r.status !== 'open') body.append(h('div', { class: 'muted small' }, 'Changing the train needs a new test.'));
        for (const [key, label] of [['rail', 'Track'], ['car', 'Cars'], ['support', 'Supports']]) {
          if (key === 'rail' && r.kind === 'wooden') continue;
          body.append(h('div', { class: 'w-row' }, h('span', {}, label), this.swatches(r.colors[key], c => { r.colors = { ...r.colors, [key]: c }; if (key === 'car') { r.trainVersion++; } this.game.objectVersion++; this.refreshWindows(); })));
        }
      } else {
        body.append(h('div', { class: 'w-row' }, h('span', {}, 'Colour'), this.swatches(r.color, c => { r.color = c; this.game.objectVersion++; this.refreshWindows(); })));
      }
    }, { target: r });
  }

  swatches(cur, on) {
    const box = h('div', { class: 'swatches' });
    for (const c of COASTER_COLORS) box.append(h('button', { class: 'swatch' + (c === cur ? ' on' : ''), style: { background: '#' + c.toString(16).padStart(6, '0') }, title: 'Colour', onclick: () => { sfx.click(); on(c); } }));
    return box;
  }

  confirmDemolish(o) {
    this.openWindow('confirm', 'Demolish?', body => {
      body.append(h('p', {}, `Demolish ${o.name}? You'll get some of the building cost back.`));
      body.append(h('div', { class: 'w-actions' },
        h('button', { class: 'btn', onclick: () => this.closeWindow(this.windows.find(w => w.key === 'confirm')) }, 'Keep it'),
        h('button', { class: 'btn danger', onclick: () => {
          const refund = this.game.demolish(o);
          sfx.demolish();
          this.closeFor(o);
          this.closeWindow(this.windows.find(w => w.key === 'confirm'));
          this.toast(`Demolished ${o.name} · refund ${money(refund)}`);
        } }, 'Demolish')));
    }, { target: o });
  }

  openShop(s) {
    this.openWindow('obj' + s.id, () => s.name, body => {
      body.append(h('div', { class: 'w-row' }, this.nameField(s), h('span', { class: 'pill ' + (this.game.world.path[s.frontTile] ? 'good' : 'bad') }, this.game.world.path[s.frontTile] ? 'Open' : 'No path')));
      if (s.kind !== 'toilets' || true) body.append(h('div', { class: 'w-row' }, h('span', {}, s.kind === 'toilets' ? 'Charge' : 'Price'),
        this.stepper(s.price, () => { s.price = Math.max(0, +(s.price - (s.kind === 'toilets' ? 0.1 : 0.25)).toFixed(2)); this.refreshWindows(); },
          () => { s.price = Math.min(12, +(s.price + (s.kind === 'toilets' ? 0.1 : 0.25)).toFixed(2)); this.refreshWindows(); })));
      body.append(h('div', { class: 'muted small right' }, `Guests think about ${money(s.fairPrice())} is fair`));
      body.append(h('div', { class: 'stat-grid' },
        this.row('Sold this month', s.monthSales), this.row('Sold in total', s.sales),
        this.row('Income this month', money(s.income)), this.row('Total income', money(s.totalIncome)),
        this.row('Stock cost', money(s.cfg.good) + ' each'), this.row('Running cost', money(s.cfg.upkeep) + '/mo')));
      body.append(h('div', { class: 'w-row' }, h('span', {}, 'Colour'), this.swatches(s.color, c => { s.color = c; this.game.objectVersion++; this.refreshWindows(); })));
      body.append(h('div', { class: 'w-actions' },
        h('button', { class: 'icon-btn', title: 'Locate', html: ICONS.locate, onclick: () => this.app.focus(s.cx, s.cz) }),
        h('button', { class: 'icon-btn danger', title: 'Demolish', html: ICONS.trash, onclick: () => this.confirmDemolish(s) })));
    }, { target: s });
  }

  openScenery(o) {
    this.openWindow('obj' + o.id, o.name, body => {
      body.append(h('p', { class: 'muted' }, `Scenery makes guests happier as they walk past, and makes nearby rides more exciting.`));
      body.append(h('div', { class: 'w-actions' }, h('button', { class: 'btn danger', onclick: () => { const r = this.game.demolish(o); this.closeFor(o); sfx.demolish(); this.toast(`Removed ${o.name} · +${money(r)}`); } }, h('span', { class: 'ico', html: ICONS.trash }), 'Remove')));
    }, { target: o });
  }

  openPerson(p) {
    const game = this.game;
    if (p.kind) return this.openStaff(p);
    this.openWindow('guest' + p.id, p.name, body => {
      const mood = p.happy > 70 ? 'Very happy' : p.happy > 50 ? 'Happy' : p.happy > 30 ? 'Okay' : 'Unhappy';
      body.append(h('div', { class: 'w-row' }, h('span', { class: 'big' }, mood), h('span', { class: 'muted' }, `${money(p.cash)} left · spent ${money(p.spent)}`)));
      body.append(h('div', { class: 'doing' }, this.doing(p)));
      body.append(this.bar('Happiness', p.happy), this.bar('Energy', p.energy), this.bar('Hunger', p.hunger, null, true),
        this.bar('Thirst', p.thirst, null, true), this.bar('Toilet', p.toilet, null, true), this.bar('Nausea', p.nausea, null, true));
      body.append(h('div', { class: 'muted small' }, `Likes rides with intensity ${p.iMin.toFixed(1)}–${p.iMax.toFixed(1)}, nausea up to ${p.nTol.toFixed(1)}. Been on ${[...p.rides.values()].reduce((a, b) => a + b, 0)} rides.`));
      if (p.thoughts.length) {
        body.append(h('div', { class: 'w-sub' }, 'Thoughts'));
        body.append(h('ul', { class: 'thoughts' }, p.thoughts.map(t => h('li', { class: t.kind }, t.text))));
      }
      body.append(h('div', { class: 'w-actions' }, h('button', { class: 'btn ghost', onclick: () => this.app.focus(p.x, p.z) }, h('span', { class: 'ico', html: ICONS.locate }), 'Locate')));
      void game;
    }, { target: p });
  }

  doing(p) {
    const g = this.game;
    switch (p.state) {
      case 'enter': return 'Arriving at the park';
      case 'leaving': return 'Leaving the park';
      case 'queue': return `Queuing for ${p.ride?.name}`;
      case 'ride': return `Riding ${p.ride?.name}`;
      case 'shop': return 'Buying something';
      case 'sit': return 'Sitting on a bench';
      case 'sick': return 'Being sick';
    }
    const t = p.target;
    if (!t) return 'Wandering around';
    if (t.type === 'ride') return `Heading for ${g.attraction(t.id)?.name || 'a ride'}`;
    if (t.type === 'shop') return t.cat === 'toilets' ? 'Looking for the toilets' : t.cat === 'drinks' ? 'Looking for a drink' : t.cat === 'balloons' ? 'Going to buy a balloon' : 'Looking for food';
    if (t.type === 'bench') return 'Looking for a bench';
    if (t.type === 'exit') return 'Heading for the exit';
    return '';
  }

  openStaff(s) {
    this.openWindow('staff' + s.id, s.name, body => {
      body.append(h('p', { class: 'muted' }, s.cfg.does + '.'));
      body.append(h('div', { class: 'stat-grid' },
        this.row('Wage', money(s.cfg.wage) + '/mo'),
        s.kind === 'handyman' ? this.row('Mess cleaned', s.swept) : s.kind === 'mechanic' ? this.row('Rides fixed', s.fixed) : this.row('Guests cheered', Math.round(s.cheered / 10))));
      body.append(h('div', { class: 'w-actions' },
        h('button', { class: 'btn ghost', onclick: () => this.app.focus(s.x, s.z) }, h('span', { class: 'ico', html: ICONS.locate }), 'Locate'),
        h('button', { class: 'btn danger', onclick: () => { this.game.people.fire(s); this.closeWindow(this.windows.find(w => w.key === 'staff' + s.id)); this.toast(`${s.name} has left`); } }, 'Fire')));
    }, { target: s });
  }

  openStaffList() {
    this.openWindow('stafflist', 'Staff', body => {
      const ppl = this.game.people;
      if (!ppl.staff.length) body.append(h('p', { class: 'muted' }, 'No staff yet. Handymen sweep litter, mechanics fix rides, entertainers cheer people up.'));
      const counts = {};
      for (const s of ppl.staff) counts[s.kind] = (counts[s.kind] || 0) + 1;
      body.append(h('div', { class: 'stat-grid' }, Object.entries(STAFF).map(([k, v]) => this.row(v.name + 's', counts[k] || 0))));
      let wages = 0; for (const s of ppl.staff) wages += s.cfg.wage;
      body.append(this.row('Wages', money(wages) + ' / month'));
      const list = h('ul', { class: 'list' });
      for (const s of ppl.staff) list.append(h('li', {}, h('button', { class: 'link', onclick: () => this.openStaff(s) }, s.name)));
      body.append(list);
    });
  }

  openPark() {
    const g = this.game;
    this.openWindow('park', 'Park', body => {
      const r = Math.round(g.rating);
      body.append(h('div', { class: 'w-row' }, h('span', { class: 'big' }, `Rating ${r}`), h('span', { class: 'meter wide' }, h('span', { style: { width: r / 10 + '%' } }))));
      const tips = [];
      if (g.litterTotal > 15) tips.push('Litter and sick on the paths are dragging the rating down — hire handymen and add bins.');
      if (g.attractionCount() < 6) tips.push('More rides raise the rating and bring more guests.');
      if (g.happiness < 50 && g.people.count > 10) tips.push('Guests are unhappy — check what they are thinking below.');
      if (g.attractions().some(a => a.broken)) tips.push('Broken rides hurt the rating. Mechanics fix them.');
      for (const t of tips) body.append(h('div', { class: 'tip' }, t));
      body.append(h('div', { class: 'w-row' }, h('span', {}, 'Park entry fee'),
        this.stepper(g.entryFee, () => { g.entryFee = Math.max(0, g.entryFee - 1); this.refreshWindows(); }, () => { g.entryFee = Math.min(60, g.entryFee + 1); this.refreshWindows(); })));
      body.append(h('div', { class: 'muted small right' }, 'Free entry brings more guests; they pay for rides instead.'));
      body.append(h('div', { class: 'w-row' }, h('span', {}, 'Park gates'),
        h('button', { class: 'btn ' + (g.parkOpen ? '' : 'primary'), onclick: () => { g.parkOpen = !g.parkOpen; this.refreshWindows(); } }, g.parkOpen ? 'Close park' : 'Open park')));
      if (g.mode === 'scenario') {
        body.append(h('div', { class: 'w-sub' }, 'Objective'));
        body.append(h('p', {}, OBJECTIVE.text));
        body.append(this.bar(`Guests ${g.people.inPark} / ${OBJECTIVE.guests}`, g.people.inPark / OBJECTIVE.guests * 100, 'var(--accent)'),
          this.bar(`Rating ${r} / ${OBJECTIVE.rating}`, r / OBJECTIVE.rating * 100, 'var(--accent)'));
      }
      body.append(this.thoughtsBlock());
    });
  }

  thoughtsBlock() {
    const box = h('div', {});
    const list = [...this.game.thoughts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 7);
    box.append(h('div', { class: 'w-sub' }, 'What guests are thinking'));
    if (!list.length) box.append(h('p', { class: 'muted' }, 'Nothing yet.'));
    else box.append(h('ul', { class: 'thoughts' }, list.map(([t, v]) => h('li', { class: v.kind }, h('span', { class: 'n' }, Math.max(1, Math.round(v.n))), t))));
    return box;
  }

  openGuests() {
    const g = this.game;
    this.openWindow('guests', 'Guests', body => {
      const ppl = g.people.guests.filter(x => x.state !== 'enter' && x.state !== 'leaving');
      const avg = k => ppl.length ? ppl.reduce((a, b) => a + b[k], 0) / ppl.length : 0;
      body.append(h('div', { class: 'stat-grid' },
        this.row('In the park', ppl.length), this.row('Most at once', g.stats.peak),
        this.row('Visitors so far', g.stats.visitors), this.row('Room for about', Math.round(g.guestCapacity())),
        this.row('Average cash', money(avg('cash'))), this.row('Happiness', pct(avg('happy')))));
      body.append(this.bar('Average happiness', avg('happy')), this.bar('Average hunger', avg('hunger'), null, true), this.bar('Average thirst', avg('thirst'), null, true), this.bar('Average toilet need', avg('toilet'), null, true));
      body.append(this.thoughtsBlock());
    });
  }

  openFinances() {
    const g = this.game;
    this.openWindow('fin', 'Finances', body => {
      body.append(h('div', { class: 'w-row' }, h('span', { class: 'big' }, g.mode === 'sandbox' ? 'Sandbox — money is no object' : money(g.cash)), h('span', { class: 'muted' }, 'cash')));
      if (g.mode !== 'sandbox') {
        body.append(h('div', { class: 'w-row' }, h('span', {}, `Loan (${Math.round(START.interest * 100)}% a year)`),
          this.stepper(g.loan, () => { if (!g.borrow(-1000)) this.toast('Not enough cash to repay'); this.refreshWindows(); }, () => { if (!g.borrow(1000)) this.toast('Loan limit reached'); this.refreshWindows(); })));
        body.append(h('div', { class: 'muted small right' }, `Up to ${money(START.maxLoan)}`));
      }
      const L = g.ledger;
      const names = { rides: 'Ride tickets', shops: 'Shop sales', entry: 'Park entry', construction: 'Construction', wages: 'Staff wages', upkeep: 'Running costs', stock: 'Shop stock', interest: 'Loan interest' };
      body.append(h('div', { class: 'w-sub' }, `${g.monthName} so far`));
      let tot = 0;
      const tbl = h('div', { class: 'ledger' });
      for (const k of LEDGER) { const v = L[k] || 0; tot += v; if (v) tbl.append(this.row(names[k], money(v), v < 0 ? 'neg' : 'pos')); }
      tbl.append(this.row('Total', money(tot), 'total ' + (tot < 0 ? 'neg' : 'pos')));
      body.append(tbl);
      if (g.history.length) {
        const last = g.history[g.history.length - 1];
        body.append(h('div', { class: 'muted small' }, `Last month (${MONTHS[last.month % YEAR_MONTHS]}): ${last.profit >= 0 ? 'profit' : 'loss'} of ${money(Math.abs(last.profit))}`));
        body.append(this.cashChart(g.history));
      }
    });
  }

  cashChart(hist) {
    const c = h('canvas', { class: 'gchart', width: 560, height: 130 });
    requestAnimationFrame(() => {
      const x = c.getContext('2d'), W = c.width, H = c.height;
      const cs = getComputedStyle(document.documentElement);
      const vals = hist.map(m => m.cash);
      const lo = Math.min(0, ...vals), hi = Math.max(1, ...vals);
      const py = v => H - 10 - (v - lo) / (hi - lo || 1) * (H - 20);
      x.strokeStyle = cs.getPropertyValue('--border'); x.beginPath(); x.moveTo(0, py(0)); x.lineTo(W, py(0)); x.stroke();
      x.strokeStyle = cs.getPropertyValue('--accent'); x.lineWidth = 3; x.beginPath();
      vals.forEach((v, n) => { const px = vals.length < 2 ? W / 2 : n / (vals.length - 1) * (W - 10) + 5; n ? x.lineTo(px, py(v)) : x.moveTo(px, py(v)); });
      x.stroke();
    });
    return h('div', { class: 'gwrap' }, h('div', { class: 'legend' }, 'Cash at the end of each month'), c);
  }

  // ---------- notifications & money pop-ups ----------

  onGame(type, data) {
    if (type === 'note') this.note(data);
    if (type === 'income') this.moneyPop(data);
    if (type === 'objective') this.app.showObjective(data.win);
  }

  note(n) {
    const box = $('notes');
    const el = h('button', { class: 'note ' + n.kind, onclick: () => { if (n.target) { this.app.focus(n.target.cx, n.target.cz); this.openObject(n.target); } el.remove(); } },
      h('span', { class: 'dot' }), n.text);
    box.prepend(el);
    while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => { el.classList.add('fade'); setTimeout(() => el.remove(), 600); }, 9000);
    if (n.kind === 'bad' || n.kind === 'good') sfx.notify(n.kind);
  }

  moneyPop({ amount, src }) {
    const view = this.app.view;
    if (view.zoom > 22 || view.rideCam) return;
    const key = src.id;
    const now = performance.now();
    const last = this.lastPop.get(key);
    if (last && now - last.t < 500) { last.sum += amount; last.el.textContent = '+' + money(last.sum); return; }
    const y = src.cat === 'coaster' ? 1.6 : src.cat === 'shop' ? 1.4 : 2.4;
    const [sx, sy, z] = view.toScreen(src.cx, y, src.cz);
    if (z > 1) return;
    const el = h('div', { class: 'pop', style: { left: sx + 'px', top: sy + 'px' } }, '+' + money(amount));
    $('pops').append(el);
    this.lastPop.set(key, { t: now, sum: amount, el });
    setTimeout(() => el.remove(), 1400);
    if (Math.random() < 0.35) sfx.coin();
  }

  // ---------- per frame ----------

  update(dt) {
    this.tick += dt;
    if (this.tick > 0.5) {
      this.tick = 0;
      this.renderTop();
      this.winTick = (this.winTick || 0) + 1;
      if (this.winTick % 2 === 0) this.refreshWindows();
      this.checkSteps();
    }
  }
}

export { STATION_LEN };
