// Pointer / keyboard input and the placement tools.

import * as THREE from 'three';
import { FLAT_RIDES, SHOPS, SCENERY, ADDITIONS, COASTERS, PRICES } from './config.js';
import { idx, inGrid, PATH, QUEUE, rotDims, frontDir } from './world.js';
import { DIRS, buildTable } from './track.js';
import { createModel } from './models.js';
import { ghostify, setGhostState, tileMarker, GHOST } from './render.js';
import { buildTrack, disposeGroup } from './trackMesh.js';
import { STATION_LEN } from './coaster.js';
import { money } from './game.js';
import { sfx, initAudio } from './audio.js';

export class Tools {
  constructor(app) {
    this.app = app;
    this.view = app.view; this.game = app.game;
    this.tool = { type: 'select' };
    this.rot = 0; this.side = -1; this.mirror = false;
    this.hover = null;
    this.ghost = null;
    this.markers = [];
    this.drag = null;
    this.pointers = new Map();
    this.confirm = null;
    this.mouse = null;
    this.hoverMarker = tileMarker(0x2f6fde);
    this.hoverMarker.visible = false;
    this.view.scene.add(this.hoverMarker);
    this.bind();
  }

  // ---------- tool selection ----------

  set(tool) {
    this.clearGhost();
    this.confirm = null;
    this.tool = tool;
    if (tool.type === 'station' || tool.type === 'design') this.side = tool.type === 'design' ? -1 : 1;
    this.buildGhost();
    this.lastKey = null;
    this.app.ui.toolChanged(tool);
    this.refresh(true);
  }

  cancel() {
    if (this.drag && this.drag.kind === 'build') { this.drag = null; this.clearMarkers(); this.refresh(true); return; }
    if (this.tool.type !== 'select') this.set({ type: 'select' });
  }

  clearGhost() {
    if (this.ghost) { this.view.scene.remove(this.ghost); if (this.ghost.userData.dispose) disposeGroup(this.ghost); this.ghost = null; }
    this.clearMarkers();
  }

  buildGhost() {
    const t = this.tool;
    let g = null;
    if (t.type === 'ride' || t.type === 'shop' || t.type === 'scenery' || t.type === 'addition') {
      g = ghostify(createModel(t.kind, { color: t.type === 'ride' ? FLAT_RIDES[t.kind].color : t.type === 'shop' ? SHOPS[t.kind].color : undefined }).root);
      if (t.type === 'ride') {
        const fp = this.game.rideFootprint(t.kind);
        const h1 = ghostify(createModel('rideEntrance', {}).root), h2 = ghostify(createModel('rideExit', {}).root);
        g.userData.huts = [h1, h2];
        h1.position.set(-fp[0] / 2 + 0.5, 0, fp[1] / 2 + 0.5);
        h2.position.set(fp[0] / 2 - 0.5, 0, fp[1] / 2 + 0.5);
        g.add(h1, h2);
      }
      const holder = new THREE.Group();
      holder.add(g);
      g = holder;
    }
    if (g) { this.ghost = g; this.view.scene.add(g); g.visible = false; }
  }

  clearMarkers() {
    for (const m of this.markers) m.visible = false;
  }

  marker(n) {
    while (this.markers.length <= n) { const m = tileMarker(0x2f6fde); m.visible = false; this.view.scene.add(m); this.markers.push(m); }
    return this.markers[n];
  }

  // ---------- input ----------

  bind() {
    const c = this.view.canvas;
    c.addEventListener('pointerdown', e => this.down(e));
    window.addEventListener('pointermove', e => this.move(e));
    window.addEventListener('pointerup', e => this.up(e));
    window.addEventListener('pointercancel', e => this.up(e));
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => {
      e.preventDefault();
      const f = Math.exp((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0012);
      if (this.view.rideCam) { this.app.rideZoom(f); return; }
      this.view.zoomBy(f, e.clientX, e.clientY);
    }, { passive: false });
    window.addEventListener('keydown', e => this.key(e));
    c.addEventListener('pointerleave', () => { this.mouse = null; this.hoverMarker.visible = false; if (this.ghost) this.ghost.visible = false; });
  }

  down(e) {
    initAudio();
    if (e.target !== this.view.canvas) return;
    this.view.canvas.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (this.pointers.size === 2) {
      // pinch / two-finger pan
      const [a, b] = [...this.pointers.values()];
      this.drag = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: this.view.zoomGoal, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      this.clearMarkers();
      return;
    }
    const btn = e.button;
    if (this.view.rideCam) { this.drag = { kind: 'look', x: e.clientX, y: e.clientY }; this.looking = true; return; }
    if (btn === 2 || btn === 1) { this.drag = { kind: 'pan', x: e.clientX, y: e.clientY }; return; }
    const t = this.tool.type;
    const p = this.tileAt(e.clientX, e.clientY);
    if ((t === 'path' || t === 'queue' || t === 'bulldoze') && p) {
      this.drag = { kind: 'build', start: p, cur: p, sx: e.clientX, sy: e.clientY, pointer: e.pointerType };
      this.refresh(true);
      return;
    }
    this.drag = { kind: 'maybe', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
  }

  move(e) {
    const pt = this.pointers.get(e.pointerId);
    if (pt) { pt.x = e.clientX; pt.y = e.clientY; }
    if (e.target === this.view.canvas || this.drag) this.mouse = { x: e.clientX, y: e.clientY };
    const d = this.drag;
    if (d && d.kind === 'pinch' && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.view.zoomGoal = this.view.zoom = Math.min(34, Math.max(3.2, d.z0 * d.d0 / Math.max(20, dist)));
      this.view.pan(mx - d.mx, my - d.my);
      d.mx = mx; d.my = my;
      return;
    }
    if (d && d.kind === 'maybe' && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 7) { d.kind = 'pan'; }
    if (d && d.kind === 'look') {
      this.app.rideLook(e.clientX - d.x, e.clientY - d.y);
      d.x = e.clientX; d.y = e.clientY;
      return;
    }
    if (d && d.kind === 'pan') {
      this.view.pan(e.clientX - d.x, e.clientY - d.y);
      d.x = e.clientX; d.y = e.clientY;
      return;
    }
    if (d && d.kind === 'build') {
      // touch users can pan with a long first move on empty tools; keep it simple: build drag
      const p = this.tileAt(e.clientX, e.clientY);
      if (p && (p.i !== d.cur.i || p.j !== d.cur.j)) { d.cur = p; this.refresh(true); }
      return;
    }
    this.refresh();
  }

  up(e) {
    const d = this.drag;
    this.pointers.delete(e.pointerId);
    if (!d) return;
    if (d.kind === 'pinch') { if (this.pointers.size === 0) this.drag = null; return; }
    this.drag = null;
    this.looking = false;
    if (d.kind === 'build') { this.commitDrag(d); return; }
    if (d.kind === 'maybe') this.click(e.clientX, e.clientY);
  }

  key(e) {
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    const k = e.key.toLowerCase();
    const app = this.app;
    if (app.builder.active && app.builder.key(e)) return;
    if (k === 'escape') { if (this.view.rideCam) app.exitRideCam(); else if (this.tool.type !== 'select') this.cancel(); else app.ui.closeTop(); return; }
    if (this.view.rideCam) {
      const look = { arrowleft: [-60, 0], a: [-60, 0], arrowright: [60, 0], d: [60, 0] }[k];
      if (look) { e.preventDefault(); app.rideLook(look[0], look[1]); return; }
      if (k === 'arrowup' || k === 'w') { e.preventDefault(); app.rideSeat(-1); return; }
      if (k === 'arrowdown' || k === 's') { e.preventDefault(); app.rideSeat(1); return; }
    }
    if (k === 'q') { this.view.rotate(-1); return; }
    if (k === 'e') { this.view.rotate(1); return; }
    if (k === 'r') { this.rot = (this.rot + 1) & 3; this.refresh(true); sfx.soft(); return; }
    if (k === 'f') { this.side = -this.side; this.refresh(true); sfx.soft(); return; }
    if (k === 'm') { this.mirror = !this.mirror; this.refresh(true); sfx.soft(); return; }
    if (k === ' ') { e.preventDefault(); app.togglePause(); return; }
    if (k === '1' || k === '2' || k === '3') { app.setSpeed([1, 2, 4][+k - 1]); return; }
    const pan = { arrowleft: [40, 0], a: [40, 0], arrowright: [-40, 0], d: [-40, 0], arrowup: [0, 40], w: [0, 40], arrowdown: [0, -40], s: [0, -40] }[k];
    if (pan) { e.preventDefault(); this.view.pan(pan[0], pan[1]); return; }
    if (k === '=' || k === '+') this.view.zoomBy(0.85);
    if (k === '-' || k === '_') this.view.zoomBy(1.18);
  }

  tileAt(sx, sy) {
    const p = this.view.groundAt(sx, sy);
    if (!p) return null;
    const i = Math.floor(p.x), j = Math.floor(p.z);
    if (!inGrid(i, j)) return null;
    return { i, j, x: p.x, z: p.z };
  }

  // ---------- clicking ----------

  click(sx, sy) {
    const app = this.app, game = this.game;
    const t = this.tool;
    if (app.builder.active) { app.builder.click(sx, sy); return; }
    if (t.type === 'select') {
      const person = app.sceneViews.pickPerson(sx, sy);
      if (person) { app.ui.openPerson(person); sfx.click(); return; }
      const hits = this.view.rayHits(sx, sy, [...app.sceneViews.pickables(), ...app.coasterGroups()]);
      for (const h of hits) {
        let o = h.object;
        while (o && o.userData.objId == null) o = o.parent;
        if (o) { const obj = game.objects.get(o.userData.objId); if (obj) { app.ui.openObject(obj); sfx.click(); return; } }
      }
      const p = this.tileAt(sx, sy);
      if (p) {
        const obj = game.objectAt(p.i, p.j);
        if (obj) { app.ui.openObject(obj); sfx.click(); return; }
      }
      return;
    }
    const p = this.tileAt(sx, sy);
    if (!p) return;
    this.hover = p;
    this.place(p);
  }

  // ---------- previews ----------

  refresh(force = false) {
    const t = this.tool;
    const m = this.mouse;
    if (this.drag && this.drag.kind === 'build') { this.previewDrag(this.drag); return; }
    if (!m) return;
    const p = this.tileAt(m.x, m.y);
    const key = p ? `${p.i},${p.j},${this.rot},${this.side},${this.mirror},${this.game.objectVersion},${this.game.world.pathVersion},${Math.floor(this.game.cash / 50)}` : null;
    if (!force && key === this.lastKey) return;
    this.lastKey = key;
    this.hover = p;
    this.clearMarkers();
    this.hoverMarker.visible = false;
    if (!p) { if (this.ghost) this.ghost.visible = false; this.app.ui.hint(null); return; }
    if (t.type === 'select') { this.app.ui.hint(null); return; }
    const res = this.preview(p);
    this.app.ui.hint(res);
  }

  anchorFor(p, w, d) {
    return [Math.round(p.x - w / 2), Math.round(p.z - d / 2)];
  }

  preview(p) {
    const t = this.tool, game = this.game;
    const g = this.ghost;
    switch (t.type) {
      case 'path': case 'queue': {
        const m = this.hoverMarker;
        const c = game.checkPath(p.i, p.j, t.type === 'path' ? PATH : QUEUE);
        m.visible = true; m.position.set(p.i + 0.5, 0, p.j + 0.5);
        m.userData.setColor(c.ok || c.same ? 0x2f6fde : 0xe2544b);
        return { title: t.type === 'path' ? 'Footpath' : 'Queue line', cost: t.type === 'path' ? PRICES.path : PRICES.queue, ok: c.ok || c.same, reason: c.reason,
          help: t.type === 'queue' ? 'Drag from a ride entrance out to a footpath' : 'Click or drag to lay path' };
      }
      case 'bulldoze': {
        const m = this.hoverMarker;
        m.visible = true; m.position.set(p.i + 0.5, 0, p.j + 0.5); m.userData.setColor(0xe2544b);
        const obj = game.objectAt(p.i, p.j);
        const k = idx(p.i, p.j);
        if (obj) return { title: `Demolish ${obj.name}`, ok: true, help: this.confirm === obj ? 'Click again to confirm' : 'Click to demolish' };
        if (game.world.path[k]) return { title: 'Remove path', ok: true, help: 'Click or drag over paths' };
        return { title: 'Bulldozer', ok: true, help: 'Click things to demolish them' };
      }
      case 'ride': {
        const fp = game.rideFootprint(t.kind);
        const [w, d] = rotDims(fp[0], fp[1], this.rot);
        const [i, j] = this.anchorFor(p, w, d);
        const c = game.checkRide(t.kind, i, j, this.rot);
        g.visible = true; g.position.set(i + w / 2, 0, j + d / 2); g.rotation.y = -this.rot * Math.PI / 2;
        setGhostState(g, c.ok);
        return { title: FLAT_RIDES[t.kind].name, cost: c.cost, ok: c.ok, reason: c.reason, help: 'R to rotate · entrance (left) and exit (right) go on the front' };
      }
      case 'shop': {
        const rot = game.faceRot(p.i, p.j, this.rot);
        const c = game.checkShop(t.kind, p.i, p.j, rot);
        g.visible = true; g.position.set(p.i + 0.5, 0, p.j + 0.5); g.rotation.y = -rot * Math.PI / 2;
        setGhostState(g, c.ok);
        this.shopRot = rot;
        return { title: SHOPS[t.kind].name, cost: c.cost, ok: c.ok, reason: c.reason, help: 'Place next to a footpath — it turns to face it' };
      }
      case 'scenery': {
        const fp = game.FOOT[t.kind] || [1, 1];
        const [w, d] = rotDims(fp[0], fp[1], this.rot);
        const [i, j] = this.anchorFor(p, w, d);
        const c = game.checkScenery(t.kind, i, j, this.rot);
        g.visible = true; g.position.set(i + w / 2, 0, j + d / 2); g.rotation.y = -this.rot * Math.PI / 2;
        setGhostState(g, c.ok);
        return { title: SCENERY[t.kind].name, cost: c.cost, ok: c.ok, reason: c.reason, help: 'Click to plant · R rotates' };
      }
      case 'addition': {
        const c = game.checkAddition(t.kind, p.i, p.j);
        g.visible = true; g.position.set(p.i + 0.5, 0.06, p.j + 0.5);
        g.rotation.y = -(((c.side ?? 1) - 1) & 3) * Math.PI / 2;
        setGhostState(g, c.ok);
        return { title: ADDITIONS[t.kind].name, cost: ADDITIONS[t.kind].cost, ok: c.ok, reason: c.reason, help: 'Place on a footpath' };
      }
      case 'station': case 'design': {
        const design = t.type === 'design' ? this.designPieces(t.design) : null;
        const kind = design ? t.design.kind : t.kind;
        const c = design ? game.checkDesign({ ...t.design, pieces: design }, p.i, p.j, this.rot, this.side)
          : game.checkStation(kind, p.i, p.j, this.rot, this.side);
        this.showTrackGhost(kind, game.stationStart(p.i, p.j, this.rot), design, c.ok);
        // hut markers
        const R = DIRS[(this.rot + 1) & 3];
        const cells = game.stationCells(game.stationStart(p.i, p.j, this.rot));
        [cells[1], cells[2]].forEach((cl, n) => {
          const m = this.marker(n);
          m.visible = true; m.position.set(cl[0] + R[0] * this.side + 0.5, 0, cl[1] + R[1] * this.side + 0.5);
          m.userData.setColor(n ? 0x4f9d4a : 0x2f6fde);
        });
        cells.forEach((cl, n) => {
          const m = this.marker(n + 2);
          m.visible = true; m.position.set(cl[0] + 0.5, 0, cl[1] + 0.5);
          m.userData.setColor(c.ok ? 0x8fb6ff : 0xe2544b);
        });
        const name = design ? t.design.name : COASTERS[kind].name;
        return { title: name, cost: c.cost, ok: c.ok, reason: c.reason,
          help: `R turns it · F swaps the entrance side${design ? ' · M mirrors it' : ''}` };
      }
    }
    return null;
  }

  designPieces(design) {
    if (!this.mirror) return design.pieces;
    return design.pieces.map(p => p.dir ? { ...p, dir: -p.dir } : p);
  }

  showTrackGhost(kind, start, pieces, ok) {
    const key = `${start.x},${start.z},${start.h},${pieces ? pieces.length + ':' + this.mirror : 'st'},${kind}`;
    if (!this.ghost || this.ghost.userData.key !== key) {
      if (this.ghost) { this.view.scene.remove(this.ghost); disposeGroup(this.ghost); }
      const list = pieces || Array.from({ length: STATION_LEN }, () => ({ type: 'station' }));
      const tab = buildTable({ ...start, y: 0, p: 0 }, list, false);
      this.ghost = buildTrack(tab, { kind, ghost: ok ? GHOST.trackOk : GHOST.trackBad });
      this.ghost.userData.key = key;
      this.ghost.userData.dispose = true;
      this.ghost.userData.track = true;
      this.ghost.traverse(o => { if (o.isMesh) o.userData.ghost = true; });
      this.view.scene.add(this.ghost);
    }
    this.ghost.visible = true;
    setGhostState(this.ghost, ok);
  }

  // L-shaped run of tiles from a to b
  lineTiles(a, b) {
    const out = [];
    const di = Math.sign(b.i - a.i), dj = Math.sign(b.j - a.j);
    const horizFirst = Math.abs(b.i - a.i) >= Math.abs(b.j - a.j);
    let i = a.i, j = a.j;
    out.push([i, j]);
    if (horizFirst) { while (i !== b.i) { i += di; out.push([i, j]); } while (j !== b.j) { j += dj; out.push([i, j]); } }
    else { while (j !== b.j) { j += dj; out.push([i, j]); } while (i !== b.i) { i += di; out.push([i, j]); } }
    return out;
  }

  previewDrag(d) {
    const tiles = this.lineTiles(d.start, d.cur);
    this.clearMarkers();
    this.hoverMarker.visible = false;
    const t = this.tool.type;
    let cost = 0, okN = 0, reason = null;
    tiles.forEach(([i, j], n) => {
      const m = this.marker(n);
      m.visible = true; m.position.set(i + 0.5, 0, j + 0.5);
      if (t === 'bulldoze') { m.userData.setColor(0xe2544b); return; }
      const c = this.game.checkPath(i, j, t === 'path' ? PATH : QUEUE);
      m.userData.setColor(c.ok || c.same ? 0x2f6fde : 0xe2544b);
      if (c.ok) { cost += c.cost; okN++; } else if (c.reason && !reason) reason = c.reason;
    });
    if (t === 'bulldoze') this.app.ui.hint({ title: `Remove ${tiles.length} tile${tiles.length > 1 ? 's' : ''} of path`, ok: true });
    else this.app.ui.hint({ title: `${okN} tile${okN === 1 ? '' : 's'} of ${t === 'path' ? 'footpath' : 'queue'}`, cost, ok: !reason || okN > 0, reason });
  }

  commitDrag(d) {
    const t = this.tool.type;
    const tiles = this.lineTiles(d.start, d.cur);
    const game = this.game;
    let built = 0;
    if (t === 'bulldoze') {
      if (tiles.length === 1) {
        const obj = game.objectAt(tiles[0][0], tiles[0][1]);
        if (obj) { this.demolishClick(obj); this.clearMarkers(); this.refresh(true); return; }
      }
      for (const [i, j] of tiles) if (game.removePath(i, j).ok) built++;
      if (built) sfx.demolish();
    } else {
      let prev = -1;
      for (const [i, j] of tiles) {
        const r = game.placePath(i, j, t === 'path' ? PATH : QUEUE, prev);
        if (r.ok) built++;
        prev = idx(i, j);
      }
      if (built) sfx.path(); else sfx.error();
      if (built) this.app.ui.progress('path');
    }
    this.clearMarkers();
    this.refresh(true);
  }

  demolishClick(obj) {
    if (this.confirm !== obj && (obj.cat === 'ride' || obj.cat === 'coaster' || obj.cat === 'shop')) {
      this.confirm = obj;
      this.app.ui.toast(`Click ${obj.name} again to demolish it`);
      this.refresh(true);
      return;
    }
    const refund = this.game.demolish(obj);
    this.confirm = null;
    this.app.ui.closeFor(obj);
    sfx.demolish();
    if (refund) this.app.ui.toast(`Demolished ${obj.name} · refund ${money(refund)}`);
  }

  place(p) {
    const t = this.tool, game = this.game, app = this.app;
    let r = null;
    switch (t.type) {
      case 'path': case 'queue': return;
      case 'bulldoze': {
        const obj = game.objectAt(p.i, p.j);
        if (obj) this.demolishClick(obj);
        else if (game.removePath(p.i, p.j).ok) sfx.demolish();
        return;
      }
      case 'ride': {
        const fp = game.rideFootprint(t.kind);
        const [w, d] = rotDims(fp[0], fp[1], this.rot);
        const [i, j] = this.anchorFor(p, w, d);
        r = game.placeRide(t.kind, i, j, this.rot);
        if (r.ok) { sfx.build(); this.set({ type: 'select' }); app.ui.openObject(r.obj); app.ui.progress('ride'); }
        break;
      }
      case 'shop': {
        r = game.placeShop(t.kind, p.i, p.j, game.faceRot(p.i, p.j, this.rot));
        if (r.ok) { sfx.build(); app.ui.progress(t.kind === 'toilets' ? 'toilets' : 'shop'); }
        break;
      }
      case 'scenery': {
        const fp = game.FOOT[t.kind] || [1, 1];
        const [w, d] = rotDims(fp[0], fp[1], this.rot);
        const [i, j] = this.anchorFor(p, w, d);
        r = game.placeScenery(t.kind, i, j, this.rot);
        if (r.ok) sfx.build();
        break;
      }
      case 'addition': {
        r = game.placeAddition(t.kind, p.i, p.j);
        if (r.ok) sfx.build();
        break;
      }
      case 'station': {
        r = game.placeCoaster(t.kind, p.i, p.j, this.rot, this.side);
        if (r.ok) { sfx.build(); this.set({ type: 'select' }); app.builder.open(r.obj); }
        break;
      }
      case 'design': {
        const pieces = this.designPieces(t.design);
        r = game.placeDesign({ ...t.design, pieces }, p.i, p.j, this.rot, this.side);
        if (r.ok) {
          sfx.build();
          this.set({ type: 'select' });
          const res = r.obj.test();
          app.ui.openObject(r.obj);
          app.ui.progress('coaster');
          if (!res.ok) app.ui.toast(res.reason);
        }
        break;
      }
    }
    if (r && !r.ok) { sfx.error(); if (r.reason) app.ui.toast(r.reason); }
    this.refresh(true);
  }
}

export { frontDir, inGrid };
