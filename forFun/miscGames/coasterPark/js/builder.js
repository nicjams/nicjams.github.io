// The coaster construction panel: pick the next piece, preview it, build it, test the ride.

import * as THREE from 'three';
import { GHOST } from './render.js';
import { ghostPiece, disposeGroup } from './trackMesh.js';
import { pieceCost } from './coaster.js';
import { TILE_M, DIRS, slopeOf } from './track.js';
import { money } from './game.js';
import { sfx } from './audio.js';
import { ICONS } from './icons.js';

const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};

const SLOPE_NAMES = { '-2': 'Steep down', '-1': 'Gentle down', '0': 'Flat', '1': 'Gentle up', '2': 'Steep up' };
const SIZE_NAMES = { S: 'Small', M: 'Medium', L: 'Large' };

export class Builder {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.coaster = null;
    this.sel = { dir: 0, size: 'M', target: 0, special: null, chain: false, banked: true };
    this.ghost = null; this.ghostKey = null;
    this.arrow = this.makeArrow();
    this.arrow.visible = false;
    app.view.scene.add(this.arrow);
    this.el = document.getElementById('builder');
    this.result = null;
  }

  makeArrow() {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: 0x2f6fde, transparent: true, opacity: 0.9, depthTest: false });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 12), m);
    cone.rotation.z = -Math.PI / 2;
    cone.position.x = 0.32;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), new THREE.MeshBasicMaterial({ color: 0x2f6fde, transparent: true, opacity: 0.5 }));
    g.add(cone, stem);
    g.userData.stem = stem;
    g.renderOrder = 10;
    cone.renderOrder = 10;
    return g;
  }

  open(coaster) {
    this.active = true;
    this.coaster = coaster;
    this.result = null;
    if (coaster.status !== 'building') { coaster.invalidate(); coaster.dropQueue(); }
    const end = coaster.endState();
    this.sel.target = end.p;
    this.sel.chain = false;
    this.sel.special = null;
    this.app.ui.closeFor(coaster);
    this.el.hidden = false;
    document.body.classList.add('building');
    this.app.tools.set({ type: 'select' });
    this.render();
    this.focusEnd(true);
  }

  close() {
    this.active = false;
    this.el.hidden = true;
    document.body.classList.remove('building');
    this.clearGhost();
    this.arrow.visible = false;
    const c = this.coaster;
    this.coaster = null;
    if (c && this.app.game.objects.has(c.id)) this.app.ui.openObject(c);
  }

  clearGhost() {
    if (this.ghost) { this.app.view.scene.remove(this.ghost); disposeGroup(this.ghost); this.ghost = null; this.ghostKey = null; }
  }

  // ---------- which piece is selected ----------

  spec() {
    const c = this.coaster, s = this.sel;
    const end = c.endState();
    const p = end.p;
    if (s.special) {
      if (p !== 0) return { error: 'Level out first' };
      if (s.special === 'brakes' || s.special === 'booster') return { type: s.special };
      return { type: s.special, dir: s.specialDir };
    }
    let spec;
    if (s.dir) {
      if (Math.abs(p) > 1) return { error: 'Can\'t turn on a steep slope' };
      spec = { type: 'turn', dir: s.dir, size: s.size, p0: p, banked: s.banked };
    } else if (s.target === p) spec = { type: 'straight', p0: p };
    else spec = { type: 'slope', p0: p, p1: p + Math.sign(s.target - p) };
    const g1 = spec.p1 ?? spec.p0;
    if (s.chain && spec.p0 >= 0 && g1 >= 0) spec.chain = true;
    return spec;
  }

  describe(spec) {
    if (spec.error) return spec.error;
    switch (spec.type) {
      case 'straight': return spec.p0 ? `${SLOPE_NAMES[spec.p0]} straight` : 'Straight';
      case 'slope': return `${SLOPE_NAMES[spec.p0]} → ${SLOPE_NAMES[spec.p1].toLowerCase()}`;
      case 'turn': return `${SIZE_NAMES[spec.size]} ${spec.dir > 0 ? 'right' : 'left'} turn${spec.p0 ? (spec.p0 > 0 ? ' going up' : ' going down') : ''}${spec.banked ? ', banked' : ''}`;
      case 'loop': return `Vertical loop (${spec.dir > 0 ? 'right' : 'left'})`;
      case 'roll': return `Barrel roll (${spec.dir > 0 ? 'right' : 'left'})`;
      case 'brakes': return 'Brakes';
      case 'booster': return 'Booster (launch)';
    }
    return spec.type;
  }

  // ---------- actions ----------

  build() {
    const c = this.coaster;
    if (!c) return;
    const spec = this.spec();
    if (spec.error) { sfx.error(); this.app.ui.toast(spec.error); return; }
    const chk = c.check(spec);
    if (!chk.ok) { sfx.error(); this.app.ui.toast(chk.reason); return; }
    c.addPiece(spec);
    sfx.build();
    // one-shot specials go back to straight
    if (this.sel.special) this.sel.special = null;
    const end = c.endState();
    if (this.sel.target === end.p && !this.sel.dir) { /* keep */ }
    this.result = null;
    if (c.isComplete()) { sfx.open(); this.app.ui.toast('Circuit complete! Run a test to rate the ride.'); }
    this.render();
    this.focusEnd();
  }

  undo() {
    const c = this.coaster;
    if (!c || !c.removeLast()) { sfx.error(); return; }
    sfx.demolish();
    this.sel.target = c.endState().p;
    this.result = null;
    this.render();
    this.focusEnd();
  }

  test() {
    const c = this.coaster;
    const r = c.test();
    this.result = r;
    if (r.ok) { sfx.open(); }
    else {
      sfx.error();
      if (r.failS != null && c.tab) {
        const i = Math.min(c.tab.count - 1, Math.floor(r.failS / c.tab.step));
        this.app.view.centerOn(c.tab.P[i * 3], c.tab.P[i * 3 + 2]);
      }
    }
    this.render();
  }

  openRide() {
    const c = this.coaster;
    const r = c.open();
    if (!r.ok) { this.app.ui.toast(r.reason); return; }
    sfx.open();
    this.app.game.notify(`${c.name} is open!`, 'good', c);
    this.app.ui.progress('coaster');
    this.close();
  }

  key(e) {
    const k = e.key;
    if (k === 'Enter') { e.preventDefault(); this.build(); return true; }
    if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); this.undo(); return true; }
    if (k === 'Escape') { this.close(); return true; }
    const kl = k.toLowerCase();
    if (kl === 'z') { this.setDir(-1); return true; }
    if (kl === 'x') { this.setDir(0); return true; }
    if (kl === 'c') { this.setDir(1); return true; }
    if (kl === 'l') { this.sel.chain = !this.sel.chain; this.render(); return true; }
    if (kl === 'b') { this.sel.banked = !this.sel.banked; this.render(); return true; }
    return false;
  }

  click(sx, sy) {
    if (!this.ghost) return;
    const hits = this.app.view.rayHits(sx, sy, [this.ghost]);
    if (hits.length) this.build();
  }

  setDir(d) {
    this.sel.dir = d; this.sel.special = null;
    const p = this.coaster.endState().p;
    if (d && Math.abs(p) <= 1) this.sel.target = p;
    this.render();
  }

  setTarget(t) {
    this.sel.target = t; this.sel.special = null;
    if (t !== this.coaster.endState().p) this.sel.dir = 0;
    this.render();
  }

  focusEnd(now = false) {
    const e = this.coaster.endState();
    const F = DIRS[e.h];
    this.app.focus(e.x + F[0] * 1.5, e.z + F[1] * 1.5, now);
  }

  // ---------- per frame ----------

  update() {
    if (!this.active) return;
    const c = this.coaster;
    if (!c || !this.app.game.objects.has(c.id)) { this.close(); return; }
    const complete = c.isComplete();
    const end = c.endState();
    const spec = complete ? { error: 'done' } : this.spec();
    const key = complete ? 'done' : JSON.stringify([end, spec, c.version, this.app.game.objectVersion, this.app.game.world.pathVersion, this.app.game.cash > (pieceCost(spec.type ? spec : { type: 'straight' }) || 0)]);
    if (key !== this.ghostKey) {
      this.clearGhost();
      this.ghostKey = key;
      if (!complete && !spec.error) {
        const chk = c.check(spec);
        this.check = chk;
        this.ghost = ghostPiece(end, spec, chk.ok ? GHOST.trackOk : GHOST.trackBad, c.kind);
        this.ghost.traverse(o => { o.renderOrder = 6; });
        this.app.view.scene.add(this.ghost);
      } else this.check = null;
      this.renderInfo();
    }
    // the arrow sits at the end of the track
    if (!complete) {
      const F = DIRS[end.h];
      this.arrow.visible = true;
      this.arrow.position.set(end.x, end.y + 0.55, end.z);
      this.arrow.rotation.y = -end.h * Math.PI / 2;
      const stem = this.arrow.userData.stem;
      stem.scale.y = end.y + 0.55;
      stem.position.set(0, -(end.y + 0.55) / 2, 0);
      void F;
    } else this.arrow.visible = false;
  }

  // ---------- panel ----------

  render() {
    const c = this.coaster;
    if (!c) return;
    const el = this.el;
    el.innerHTML = '';
    const s = this.sel;
    const end = c.endState();
    const p = end.p;
    const cfg = c.cfg;
    const complete = c.isComplete();
    const btn = (label, on, active, disabled, title, icon) => h('button', {
      class: 'seg' + (active ? ' on' : ''), disabled: !!disabled, title: title || label,
      onclick: () => { sfx.click(); on(); },
    }, icon ? h('span', { class: 'ico', html: icon }) : null, label ? h('span', {}, label) : null);

    el.append(h('div', { class: 'b-head' },
      h('div', {}, h('div', { class: 'eyebrow' }, 'Building'), h('div', { class: 'b-title' }, c.name)),
      h('button', { class: 'icon-btn', title: 'Close builder (Esc)', html: ICONS.close, onclick: () => this.close() })));

    if (!complete) {
      const steep = Math.abs(p) === 2;
      el.append(h('div', { class: 'b-row' }, h('div', { class: 'b-label' }, 'Direction'),
        h('div', { class: 'segs' },
          btn('', () => this.setDir(-1), s.dir === -1 && !s.special, steep, 'Turn left (Z)', ICONS.turnLeft),
          btn('', () => this.setDir(0), s.dir === 0 && !s.special, false, 'Straight (X)', ICONS.straight),
          btn('', () => this.setDir(1), s.dir === 1 && !s.special, steep, 'Turn right (C)', ICONS.turnRight))));
      el.append(h('div', { class: 'b-row' }, h('div', { class: 'b-label' }, 'Turn size'),
        h('div', { class: 'segs' }, ...['S', 'M', 'L'].map(z => btn(SIZE_NAMES[z], () => { s.size = z; if (!s.dir) s.dir = 1; s.special = null; this.render(); }, s.size === z && s.dir && !s.special, steep)))));
      const slopes = cfg.allowSteep ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
      el.append(h('div', { class: 'b-row' }, h('div', { class: 'b-label' }, 'Slope'),
        h('div', { class: 'segs' }, ...slopes.map(t => btn('', () => this.setTarget(t), s.target === t && !s.special,
          Math.abs(t - p) > 2 || (s.dir && t !== p && false), SLOPE_NAMES[t], ICONS['slope' + t])))));
      const sp = [];
      if (cfg.allowInversions) {
        sp.push(btn('Loop', () => { s.special = 'loop'; s.specialDir = -1; this.render(); }, s.special === 'loop' && s.specialDir < 0, p !== 0, 'Vertical loop, shifting left', ICONS.loop));
        sp.push(btn('Loop', () => { s.special = 'loop'; s.specialDir = 1; this.render(); }, s.special === 'loop' && s.specialDir > 0, p !== 0, 'Vertical loop, shifting right', ICONS.loopR));
        sp.push(btn('Roll', () => { s.special = 'roll'; s.specialDir = -1; this.render(); }, s.special === 'roll' && s.specialDir < 0, p !== 0, 'Barrel roll to the left', ICONS.roll));
        sp.push(btn('Roll', () => { s.special = 'roll'; s.specialDir = 1; this.render(); }, s.special === 'roll' && s.specialDir > 0, p !== 0, 'Barrel roll to the right', ICONS.rollR));
      }
      sp.push(btn('Brakes', () => { s.special = 'brakes'; this.render(); }, s.special === 'brakes', p !== 0, 'Brakes slow the train down', ICONS.brakes));
      if (cfg.allowBooster) sp.push(btn('Booster', () => { s.special = 'booster'; this.render(); }, s.special === 'booster', p !== 0, 'Launches the train', ICONS.booster));
      el.append(h('div', { class: 'b-row' }, h('div', { class: 'b-label' }, 'Special'), h('div', { class: 'segs wrap' }, ...sp)));
      el.append(h('div', { class: 'b-row toggles' },
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: s.chain || null, onchange: e => { s.chain = e.target.checked; this.render(); } }), h('span', { class: 'knob' }), 'Chain lift (L)'),
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: s.banked || null, onchange: e => { s.banked = e.target.checked; this.render(); } }), h('span', { class: 'knob' }), 'Banked turns (B)')));
      el.append(h('div', { class: 'b-info', id: 'b-info' }));
      el.append(h('div', { class: 'b-actions' },
        h('button', { class: 'btn ghost', onclick: () => this.undo(), disabled: c.pieces.length <= 4 || null, title: 'Remove the last piece (Backspace)' }, h('span', { class: 'ico', html: ICONS.undo }), 'Undo'),
        h('button', { class: 'btn primary', onclick: () => this.build(), title: 'Build this piece (Enter)' }, 'Build piece')));
    } else {
      el.append(this.renderComplete());
    }
    el.append(h('div', { class: 'b-foot' }, `${c.pieces.length - 4} pieces · ${Math.round((c.drawTable()?.L || 0) * TILE_M)} m of track`));
    this.ghostKey = null;
    this.renderInfo();
  }

  renderComplete() {
    const c = this.coaster;
    const r = this.result;
    const box = h('div', { class: 'b-complete' });
    box.append(h('div', { class: 'b-done' }, h('span', { class: 'ico', html: ICONS.check }), 'Circuit complete'));
    if (!r) {
      box.append(h('p', { class: 'muted' }, 'Send a test train round to measure its speed and G-forces and rate the ride.'));
      box.append(h('div', { class: 'b-actions' },
        h('button', { class: 'btn ghost', onclick: () => this.undo() }, h('span', { class: 'ico', html: ICONS.undo }), 'Undo'),
        h('button', { class: 'btn primary', onclick: () => this.test() }, 'Test ride')));
    } else if (!r.ok) {
      box.append(h('p', { class: 'bad' }, r.reason));
      if (r.failS != null && /rolled backwards/.test(r.reason)) box.append(h('button', { class: 'btn primary', onclick: () => {
        const cost = c.chainClimbAt(r.failS);
        if (!cost) { this.app.ui.toast('That hill already has a chain lift'); return; }
        sfx.build(); this.app.ui.toast(`Chain lift added · ${money(cost)}`); this.test();
      } }, 'Add a chain lift there and test again'));
      box.append(h('div', { class: 'b-actions' },
        h('button', { class: 'btn ghost', onclick: () => this.undo() }, h('span', { class: 'ico', html: ICONS.undo }), 'Undo'),
        h('button', { class: 'btn', onclick: () => this.test() }, 'Test again')));
    } else {
      box.append(this.app.ui.ratingsBlock(c));
      box.append(h('button', { class: 'btn', onclick: () => this.app.enterRideCam(c) }, h('span', { class: 'ico', html: ICONS.eye }), 'Ride it (first person)'));
      box.append(h('div', { class: 'b-actions' },
        h('button', { class: 'btn ghost', onclick: () => { this.result = null; this.undo(); } }, h('span', { class: 'ico', html: ICONS.undo }), 'Undo'),
        h('button', { class: 'btn primary', onclick: () => this.openRide() }, 'Open ride')));
    }
    return box;
  }

  renderInfo() {
    const el = document.getElementById('b-info');
    if (!el || !this.coaster) return;
    const c = this.coaster;
    const end = c.endState();
    const spec = this.spec();
    el.innerHTML = '';
    const ok = !spec.error && this.check && this.check.ok;
    el.append(h('div', { class: 'b-piece' }, h('b', {}, this.describe(spec)), spec.error ? null : h('span', { class: 'cost' }, money(pieceCost(spec)))));
    if (!ok) el.append(h('div', { class: 'bad' }, spec.error || (this.check && this.check.reason) || ''));
    else if (this.check.closes) el.append(h('div', { class: 'good' }, 'This piece completes the circuit'));
    el.append(h('div', { class: 'muted small' }, `Track end: ${Math.round(end.y * TILE_M)} m up, ${SLOPE_NAMES[end.p].toLowerCase()}`));
    void slopeOf;
  }
}
