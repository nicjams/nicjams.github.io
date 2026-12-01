// Boot, main loop, camera focus, ride camera, saving, menus.

import { FOOTPRINTS, HEIGHTS } from './models.js';
import { View } from './render.js';
import { Game, money } from './game.js';
import { SceneViews } from './views.js';
import { CoasterView } from './trackMesh.js';
import { Tools } from './tools.js';
import { Builder } from './builder.js';
import { UI, h } from './ui.js';
import { sfx, setAmbience, initAudio, setWind } from './audio.js';
import { sampleAt, FLAGS, TILE_M } from './track.js';
import { OBJECTIVE } from './config.js';
import { DESIGNS } from './designs.js';
import { ICONS } from './icons.js';

const SAVE_KEY = 'coasterPark.save.v1';

class App {
  constructor() {
    this.view = new View(document.getElementById('scene'));
    this.game = new Game(FOOTPRINTS, HEIGHTS);
    this.speed = 1;
    this.prevSpeed = 1;
    this.coasterViews = new Map();
    this.sceneViews = new SceneViews(this.view, this.game);
    this.view.setWorld(this.game.world);
    this.ui = new UI(this);
    this.tools = new Tools(this);
    this.builder = new Builder(this);
    this.focusGoal = null;
    this.last = performance.now();
    this.audioT = 0;
    this.started = false;
    this.game.on(type => { if (type === 'load') this.view.setWorld(this.game.world); if (type === 'month') this.save(true); });
    this.bindTitle();
    window.addEventListener('pagehide', () => { if (this.started) this.save(true); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.started) this.save(true); });
    requestAnimationFrame(t => this.frame(t));
  }

  // ---------- loop ----------

  frame(t) {
    const dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    this.step(dt);
    requestAnimationFrame(tt => this.frame(tt));
  }

  step(dt) {
    const gdt = this.started ? dt * this.speed : (this.demo ? dt : 0);
    let rem = gdt;
    while (rem > 1e-6) { const s = Math.min(rem, 1 / 30); this.game.update(s); rem -= s; }
    this.sceneViews.sync();
    this.sceneViews.animate(gdt);
    this.syncCoasters(gdt);
    this.builder.update();
    if (this.focusGoal) {
      const v = this.view.target, f = this.focusGoal;
      const k = 1 - Math.exp(-dt * 6);
      v.x += (f[0] - v.x) * k; v.z += (f[1] - v.z) * k;
      if (Math.hypot(f[0] - v.x, f[1] - v.z) < 0.02) this.focusGoal = null;
    }
    if (!this.started && this.demo) this.view.yawGoal += dt * 0.025;
    this.view.updateCamera(dt);
    if (this.view.rideCam) this.updateRideCam(dt);
    if (this.started) this.ui.update(dt);
    this.audio(dt);
    this.view.render();
  }

  syncCoasters(dt) {
    const seen = new Set();
    for (const o of this.game.objects.values()) {
      if (o.cat !== 'coaster') continue;
      seen.add(o.id);
      let v = this.coasterViews.get(o.id);
      if (!v) { v = new CoasterView(this.view.scene, o, this.game.world); this.coasterViews.set(o.id, v); }
      v.update(dt);
    }
    for (const [id, v] of this.coasterViews) if (!seen.has(id)) { v.dispose(); this.coasterViews.delete(id); if (this.view.rideCam?.id === id) this.exitRideCam(); }
  }

  coasterGroups() { return [...this.coasterViews.values()].map(v => v.group); }

  focus(x, z, now = false) {
    if (now) { this.view.centerOn(x, z); this.focusGoal = null; } else this.focusGoal = [x, z];
  }

  setSpeed(s) {
    if (s === 0) { if (this.speed) this.prevSpeed = this.speed; }
    this.speed = s;
    this.ui.renderTop();
  }
  togglePause() { this.setSpeed(this.speed ? 0 : (this.prevSpeed || 1)); }

  // ---------- ride camera ----------

  enterRideCam(c, car = 0) {
    if (!c.sim) return;
    if (this.view.rideCam) this.exitRideCam(true);
    this.view.rideCam = { id: c.id, car, yaw: 0, pitch: 0, idle: 9, fov: 72 };
    c.playerRiding = true;
    this.speedBeforeRide = this.speed;
    if (this.speed !== 1) this.setSpeed(1);        // ride in real time
    document.body.classList.add('riding');
    this.ui.closeTray();
    this.renderRideBar();
  }

  renderRideBar() {
    const rc = this.view.rideCam;
    const c = rc && this.game.objects.get(rc.id);
    const bar = document.getElementById('ridebar');
    if (!c) return;
    bar.hidden = false;
    bar.innerHTML = '';
    const seat = d => () => { rc.car = Math.max(0, Math.min(c.cars - 1, rc.car + d)); sfx.click(); this.renderRideBar(); };
    bar.append(
      h('div', { class: 'rb-name' }, c.name, h('div', { class: 'rb-hint' }, 'Drag to look around · scroll to zoom')),
      h('div', { class: 'rb-stats', id: 'rb-stats' }),
      h('div', { class: 'stepper rb-seat', title: 'Which car you sit in (↑ / ↓)' },
        h('button', { class: 'icon-btn small', html: ICONS.minus, title: 'Move forward a car', disabled: rc.car === 0 || null, onclick: seat(-1) }),
        h('span', { class: 'num' }, rc.car === 0 ? 'Front car' : rc.car === c.cars - 1 ? 'Back car' : `Car ${rc.car + 1}`),
        h('button', { class: 'icon-btn small', html: ICONS.plus, title: 'Move back a car', disabled: rc.car === c.cars - 1 || null, onclick: seat(1) })),
      h('button', { class: 'btn', onclick: () => this.exitRideCam() }, 'Stop riding'));
  }

  // look around while riding: called by the input code
  rideLook(dx, dy) {
    const rc = this.view.rideCam;
    if (!rc) return;
    rc.yaw = Math.max(-2.7, Math.min(2.7, rc.yaw + dx * 0.006));
    rc.pitch = Math.max(-1.1, Math.min(1.25, rc.pitch - dy * 0.006));
    rc.idle = 0;
  }
  rideZoom(f) {
    const rc = this.view.rideCam;
    if (rc) rc.fov = Math.max(40, Math.min(100, rc.fov * f));
  }
  rideSeat(d) {
    const rc = this.view.rideCam;
    const c = rc && this.game.objects.get(rc.id);
    if (!c) return;
    rc.car = Math.max(0, Math.min(c.cars - 1, rc.car + d));
    this.renderRideBar();
  }

  exitRideCam(switching = false) {
    if (!this.view.rideCam) return;
    for (const v of this.coasterViews.values()) { v.hideSeat = null; v.c.playerRiding = false; }
    this.view.rideCam = null;
    setWind(0);
    if (switching) return;
    document.body.classList.remove('riding');
    document.getElementById('ridebar').hidden = true;
    if (this.speedBeforeRide != null && this.speedBeforeRide !== this.speed) this.setSpeed(this.speedBeforeRide);
    this.speedBeforeRide = null;
  }

  updateRideCam(dt) {
    const rc = this.view.rideCam;
    const v = this.coasterViews.get(rc.id);
    // drift back to looking ahead a moment after you let go
    rc.idle += dt;
    if (rc.idle > 1.4 && !this.tools.looking) {
      const k = 1 - Math.exp(-dt * 1.6);
      rc.yaw -= rc.yaw * k; rc.pitch -= rc.pitch * k;
    }
    const cam = this.view.persp;
    if (Math.abs(cam.fov - rc.fov) > 0.01) { cam.fov += (rc.fov - cam.fov) * (1 - Math.exp(-dt * 10)); cam.updateProjectionMatrix(); }
    if (!v || !v.rideCamera(cam, rc)) { this.exitRideCam(); return; }
    const st = document.getElementById('rb-stats');
    const c = v.c;
    // keep the shadow box around the train
    this.view.target.set(cam.position.x, 0, cam.position.z);
    const sim = c.sim;
    if (st && sim) {
      if (sim.mode === 'loading') st.textContent = c.broken ? 'Broken down — waiting for a mechanic' : c.status === 'open' ? 'Waiting in the station…' : 'Test run in a moment…';
      else st.textContent = `${Math.round(Math.abs(sim.v) * TILE_M * 3.6)} km/h · ${c.liveG[0].toFixed(1)} g`;
    }
    setWind(sim && sim.mode !== 'loading' ? Math.min(1, Math.abs(sim.v) / 9) : 0);
  }

  // ---------- sound ----------

  audio(dt) {
    this.audioT += dt;
    const v = this.view;
    const zoomVol = Math.max(0, Math.min(1, (26 - v.zoom) / 18));
    setAmbience(this.started ? Math.min(1, this.game.people.count / 250) * 0.16 * (0.4 + 0.6 * zoomVol) : 0);
    if (!this.started || !this.speed) return;
    if (Math.random() < dt * 0.08 * zoomVol) sfx.bird();
    for (const cv of this.coasterViews.values()) {
      const c = cv.c, sim = c.sim;
      if (!sim || sim.mode === 'loading') continue;
      const tmp = cv.tmp;
      sampleAt(c.tab, sim.s, tmp);
      const riding = v.rideCam && v.rideCam.id === c.id;
      const dist = riding ? 0 : Math.hypot(tmp.p[0] - v.target.x, tmp.p[2] - v.target.z) / Math.max(4, v.zoom);
      const vol = riding ? 1 : Math.max(0, 1 - dist * 0.8) * zoomVol;
      if (vol < 0.03) continue;
      if (tmp.flags & FLAGS.CHAIN) {
        cv.clackT = (cv.clackT || 0) + dt * this.speed;
        if (cv.clackT > 0.13) { cv.clackT = 0; sfx.clack(0.08 * vol); }
      }
      cv.screamCool = Math.max(0, (cv.screamCool || 0) - dt * this.speed);
      const hasRiders = c.seats.some(Boolean);
      if (hasRiders && !cv.screamCool && sim.v > 4.2 && tmp.t[1] < -0.55) { sfx.scream(0.5 * vol); cv.screamCool = 5; }
    }
  }

  // ---------- title, menu, saving ----------

  bindTitle() {
    const t = document.getElementById('title');
    const hasSave = (() => { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } })();
    t.querySelector('[data-act=continue]').hidden = !hasSave;
    t.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      initAudio();
      sfx.click();
      const a = b.dataset.act;
      if (a === 'new') this.start('scenario');
      if (a === 'sandbox') this.start('sandbox');
      if (a === 'continue') this.start('load');
    });
    // a little demo behind the title: a coaster and some rides ticking over
    this.demo = true;
    try { this.buildDemo(); } catch (e) { console.warn('demo', e); }
    this.view.zoom = this.view.zoomGoal = 12;
  }

  buildDemo() {
    const g = this.game;
    g.reset('sandbox');
    const clear = (i0, j0, w, d) => { for (let j = j0; j < j0 + d; j++) for (let i = i0; i < i0 + w; i++) { const o = g.objectAt(i, j); if (o && o.cat === 'scenery') g.demolish(o); } };
    clear(17, 30, 16, 8);
    for (let i = 19; i <= 22; i++) g.placePath(i, 37, 1);
    for (let i = 28; i <= 31; i++) g.placePath(i, 37, 1);
    g.placeRide('carousel', 19, 33, 0);
    g.placeRide('teacups', 28, 33, 0);
    g.placeShop('burger', 23, 39, 2);
    g.placeShop('drinks', 27, 39, 2);
    g.placeShop('icecream', 22, 38, 3);
    const hopper = DESIGNS.find(d => d.id === 'comet');
    clear(4, 14, 44, 16);
    let placed = null;
    for (let j = 27; j >= 15 && !placed; j--) for (let i = 8; i <= 22 && !placed; i++) {
      if (g.checkDesign(hopper, i, j, 0, -1).ok) placed = g.placeDesign(hopper, i, j, 0, -1).obj;
    }
    if (placed) { placed.test(); placed.status = 'open'; }
    for (const [k, i, j] of [['flowers', 24, 36], ['flowers', 26, 36], ['treePalm', 18, 38], ['treePalm', 32, 38], ['fountain', 24, 40]]) if (g.world.isFree(i, j)) g.placeScenery(k, i, j, 0, true);
    this.view.setWorld(g.world);
    this.view.centerOn(23, 31);
    this.view.yaw = this.view.yawGoal = Math.PI / 4 + 0.3;
  }

  start(mode) {
    document.getElementById('title').hidden = true;
    this.view.yawGoal = Math.round((this.view.yawGoal - Math.PI / 4) / (Math.PI / 2)) * Math.PI / 2 + Math.PI / 4;
    document.body.classList.add('playing');
    this.demo = false;
    if (mode === 'load') { if (!this.load()) this.newGame('scenario'); }
    else this.newGame(mode);
    this.started = true;
    this.setSpeed(1);
  }

  newGame(mode) {
    this.builder.active && this.builder.close();
    this.exitRideCam();
    this.game.reset(mode);
    this.view.setWorld(this.game.world);
    this.view.centerOn(25.5, 36);
    this.view.zoom = this.view.zoomGoal = 13;
    this.ui.resetSteps();
    this.ui.renderTop();
    for (const w of [...this.ui.windows]) this.ui.closeWindow(w);
    if (mode === 'scenario') this.game.notify(`Welcome! ${OBJECTIVE.text}`, 'info');
    else this.game.notify('Sandbox: unlimited money. Build whatever you like.', 'info');
  }

  save(quiet = false) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.game.serialize()));
      if (!quiet) this.ui.toast('Park saved');
      return true;
    } catch (e) { if (!quiet) this.ui.toast('Could not save: ' + e.message); return false; }
  }

  load() {
    try {
      const s = localStorage.getItem(SAVE_KEY);
      if (!s) return false;
      this.builder.active && this.builder.close();
      this.exitRideCam();
      this.game.load(JSON.parse(s));
      for (const w of [...this.ui.windows]) this.ui.closeWindow(w);
      this.view.centerOn(25.5, 34);
      return true;
    } catch (e) { console.error(e); this.ui.toast('Could not load the saved park'); return false; }
  }

  showMenu() {
    this.ui.openWindow('menu', 'Menu', body => {
      body.append(h('div', { class: 'menu-list' },
        h('button', { class: 'btn', onclick: () => this.save() }, 'Save park'),
        h('button', { class: 'btn', onclick: () => { if (this.load()) this.ui.toast('Loaded'); } }, 'Load saved park'),
        h('button', { class: 'btn', onclick: () => this.confirmNew('scenario') }, 'New park'),
        h('button', { class: 'btn', onclick: () => this.confirmNew('sandbox') }, 'New sandbox park')));
      body.append(h('div', { class: 'w-sub' }, 'Controls'));
      body.append(h('ul', { class: 'help' },
        h('li', {}, h('b', {}, 'Drag'), ' or right-drag to move around · scroll or pinch to zoom'),
        h('li', {}, h('b', {}, 'Q / E'), ' rotate the view · ', h('b', {}, 'R'), ' rotate what you are placing'),
        h('li', {}, h('b', {}, 'Space'), ' pause · ', h('b', {}, '1 2 3'), ' game speed · ', h('b', {}, 'Esc'), ' cancel'),
        h('li', {}, h('b', {}, 'Coaster builder'), ': Enter builds, Backspace undoes, Z / X / C turn left / straight / right, L chain lift, B banking'),
        h('li', {}, 'Guests need a queue line or path from a ride\'s ', h('b', {}, 'entrance'), ' (blue) and a path from its ', h('b', {}, 'exit'), ' (green).')));
    });
  }

  confirmNew(mode) {
    this.ui.openWindow('menu', 'Start again?', body => {
      body.append(h('p', {}, 'Your current park will be replaced. Save it first if you want to keep it.'));
      body.append(h('div', { class: 'w-actions' },
        h('button', { class: 'btn', onclick: () => this.showMenu() }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: () => { this.newGame(mode); this.setSpeed(1); } }, mode === 'sandbox' ? 'New sandbox' : 'New park')));
    });
  }

  showObjective(win) {
    const g = this.game;
    this.setSpeed(0);
    this.ui.openWindow('objective', win ? 'You did it!' : 'Out of time', body => {
      body.append(h('p', {}, win
        ? `Congratulations — ${g.people.inPark} guests and a rating of ${Math.round(g.rating)}. Your park is a hit.`
        : `The objective was ${OBJECTIVE.guests} guests and a rating of ${OBJECTIVE.rating}. You finished with ${g.people.inPark} guests and a rating of ${Math.round(g.rating)}.`));
      body.append(h('p', { class: 'muted' }, 'You can keep playing this park as long as you like.'));
      body.append(h('div', { class: 'w-actions' },
        h('button', { class: 'btn', onclick: () => this.confirmNew('scenario') }, 'New park'),
        h('button', { class: 'btn primary', onclick: () => { this.ui.closeWindow(this.ui.windows.find(w => w.key === 'objective')); this.setSpeed(1); } }, 'Keep playing')));
    });
  }
}

const app = new App();
// for debugging and automated checks
window.__park = {
  app, game: app.game, view: app.view, money, ICONS,
  step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) app.step(dt); },
  render() { app.view.render(); },
};
