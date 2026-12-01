// Flat rides and shops (the coaster lives in coaster.js and shares the queue logic here).

import { FLAT_RIDES, SHOPS } from './config.js';
import { DIRS } from './track.js';
import { idx, ti, tj, rotDims, frontDir, localToWorld, PATH } from './world.js';

let nextId = 1;
export const newId = () => nextId++;
export const bumpIds = n => { nextId = Math.max(nextId, n + 1); };

// Shared by everything guests can queue for.
export class Attraction {
  initAttraction() {
    this.queue = [];
    this.queueCap = 4;
    this.queueLen = 1;
    this.access = { join: -1, chain: [], exitJoin: -1, poly: [], ver: -1 };
    this.status = 'open';
    this.broken = false;
    this.reliability = 0.985;
    this.cycles = 0;
    this.riders = [];
    this.income = 0;       // this month
    this.totalIncome = 0;
    this.totalRiders = 0;
    this.history = [];     // riders per month
    this.monthRiders = 0;
    this.mechanic = null;
    this.brokenAt = 0;
  }

  value() { return 0.6 + this.excitement * 0.95; }

  // called when a guest turns away because the queue is full
  queueFull() {
    this.fullCount = (this.fullCount || 0) + 1;
    if (this.fullCount === 12 && this.game && !this.access.chain.length) {
      this.game.notify(`Guests can't fit in the queue for ${this.name} — build a queue line from its entrance`, 'info', this);
    }
  }

  refreshAccess(world) {
    if (this.access.ver === world.version) return;
    const q = world.queueFrom(this.entranceTile);
    const exitJoin = this.exitTile >= 0 ? world.exitJoin(this.exitTile) : -1;
    // queue polyline from the entrance hut outwards
    const poly = [];
    const c = k => [ti(k) + 0.5, tj(k) + 0.5];
    poly.push(c(this.entranceTile));
    for (const k of q.chain) poly.push(c(k));
    if (q.join >= 0) {
      const last = poly[poly.length - 1], j = c(q.join);
      // with no queue line, people wait on the path tile in front of the entrance
      if (!q.chain.length) poly.push(j);
      else poly.push([(last[0] + j[0]) / 2, (last[1] + j[1]) / 2]);
    }
    let len = 0;
    const segs = [];
    for (let i = 1; i < poly.length; i++) {
      const l = Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]);
      segs.push(l); len += l;
    }
    this.access = { join: q.join, chain: q.chain, exitJoin, poly, segs, ver: world.version };
    this.queueLen = Math.max(0.5, len);
    this.queueCap = Math.max(8, Math.floor((len - 0.1) / 0.36));
    // anyone queued past the new end walks off
    if (this.queue.length > this.queueCap && this.game) {
      const extra = this.queue.splice(this.queueCap);
      for (const g of extra) { g.ride = null; this.game.people.toJoin(g, this); }
    }
  }

  // point at distance d from the entrance along the queue line, with a sideways offset
  queuePoint(d, off = 0) {
    const { poly, segs } = this.access;
    if (!poly.length) return null;
    if (poly.length === 1) return [poly[0][0], poly[0][1], 0];
    let i = 0;
    while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const a = poly[i], b = poly[i + 1];
    const t = Math.min(1, Math.max(0, d / (segs[i] || 1)));
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [a[0] + dx * t - dz / l * off, a[1] + dz * t + dx / l * off, Math.atan2(-dx, -dz)];
  }

  // front of the queue → onto the ride
  boardFromQueue(max) {
    const out = [];
    while (out.length < max && this.queue.length) {
      const g = this.queue[0];
      if (g.qd > 0.6) break;                       // still shuffling up
      this.queue.shift();
      if (g.cash < this.price) {
        g.think(`I can't afford ${this.name}`, 'bad', this.game);
        this.game.people.toJoin(g, this);
        continue;
      }
      if (this.price > 0) {
        g.cash -= this.price; g.spent += this.price;
        this.game.earn(this.price, 'rides', this);
        this.income += this.price; this.totalIncome += this.price;
      }
      this.game.people.boarded(g, this);
      out.push(g);
    }
    this.totalRiders += out.length;
    this.monthRiders += out.length;
    return out;
  }

  maybeBreak() {
    this.cycles++;
    this.reliability = Math.max(0.86, this.reliability - 0.0015);
    if (Math.random() < (1 - this.reliability) * 1.2) {
      this.broken = true;
      this.brokenAt = this.game.time;
      this.mechanic = null;
      this.game.notify(`${this.name} has broken down`, 'bad', this);
      return true;
    }
    return false;
  }

  fix() {
    this.broken = false;
    this.mechanic = null;
    this.reliability = Math.min(0.985, this.reliability + 0.05);
    this.game.notify(`${this.name} has been fixed`, 'good', this);
  }

  dropQueue() {
    for (const g of this.queue) { g.ride = null; this.game.people.toJoin(g, this); }
    this.queue = [];
  }
}

export class FlatRide extends Attraction {
  constructor(game, kind, i, j, rot, footprint) {
    super();
    this.game = game;
    this.id = newId();
    this.cat = 'ride';
    this.kind = kind;
    this.cfg = FLAT_RIDES[kind];
    this.rot = rot;
    this.baseW = footprint[0]; this.baseD = footprint[1];
    [this.w, this.d] = rotDims(footprint[0], footprint[1], rot);
    this.i = i; this.j = j;
    this.cx = i + this.w / 2; this.cz = j + this.d / 2;
    this.name = this.cfg.name;
    this.price = this.cfg.price;
    this.color = this.cfg.color;
    this.initAttraction();
    this.mode = 'loading';
    this.phase = 0;
    this.timer = 0;
    this.baseE = this.cfg.E; this.excitement = this.cfg.E; this.intensity = this.cfg.I; this.nausea = this.cfg.N;
    const huts = FlatRide.hutTiles(kind, i, j, rot, footprint);
    this.front = frontDir(rot);
    this.entranceTile = idx(huts.entrance[0], huts.entrance[1]);
    this.exitTile = idx(huts.exit[0], huts.exit[1]);
    this.modelState = { time: 0, running: false, phase: 0, broken: false, occupancy: 0 };
  }

  static hutTiles(kind, i, j, rot, footprint) {
    const [w, d] = rotDims(footprint[0], footprint[1], rot);
    const cx = i + w / 2, cz = j + d / 2;
    const lz = footprint[1] / 2 + 0.5;
    const e = localToWorld(cx, cz, rot, -footprint[0] / 2 + 0.5, lz);
    const x = localToWorld(cx, cz, rot, footprint[0] / 2 - 0.5, lz);
    return { entrance: [Math.floor(e[0]), Math.floor(e[1])], exit: [Math.floor(x[0]), Math.floor(x[1])] };
  }

  cells() {
    const out = [];
    for (let b = 0; b < this.d; b++) for (let a = 0; a < this.w; a++) out.push([this.i + a, this.j + b]);
    return out;
  }

  get capacity() { return this.cfg.cap; }

  update(dt) {
    this.refreshAccess(this.game.world);
    this.timer += dt;
    const ms = this.modelState;
    ms.time = this.game.time;
    ms.broken = this.broken;
    if (this.mode === 'loading') {
      if (this.status === 'open' && !this.broken) {
        const room = this.cfg.cap - this.riders.length;
        if (room > 0 && this.queue.length) this.riders.push(...this.boardFromQueue(room));
        const go = this.riders.length && (this.riders.length >= this.cfg.cap || this.timer > 7 || (!this.queue.length && this.timer > 3.5));
        if (go) { this.mode = 'running'; this.phase = 0; this.timer = 0; }
      } else if (this.riders.length && (this.status !== 'open')) this.unload();
    } else if (this.mode === 'running') {
      this.phase += dt / this.cfg.dur;
      if (this.phase >= 1) {
        this.phase = 0;
        this.unload();
        this.maybeBreak();
      }
    }
    ms.running = this.mode === 'running';
    ms.phase = this.phase;
    ms.occupancy = this.riders.length / this.cfg.cap;
  }

  unload() {
    for (const g of this.riders) this.game.people.finishedRide(g, this);
    this.riders = [];
    this.mode = 'loading';
    this.timer = 0;
  }

  remove() {
    this.removed = true;
    this.dropQueue();
    for (const g of this.riders) { g.ride = null; this.game.people.toJoin(g, this, true); }
    this.riders = [];
  }

  serialize() {
    return { t: 'ride', id: this.id, kind: this.kind, i: this.i, j: this.j, rot: this.rot, name: this.name, price: this.price,
      status: this.status, color: this.color, totalIncome: this.totalIncome, totalRiders: this.totalRiders, reliability: this.reliability,
      broken: this.broken, history: this.history };
  }
}

export class Shop {
  constructor(game, kind, i, j, rot) {
    this.game = game;
    this.id = newId();
    this.cat = 'shop';
    this.kind = kind;
    this.cfg = SHOPS[kind];
    this.i = i; this.j = j; this.w = 1; this.d = 1; this.rot = rot;
    this.cx = i + 0.5; this.cz = j + 0.5;
    this.name = this.cfg.name;
    this.price = this.cfg.price;
    this.color = this.cfg.color;
    this.status = 'open';
    this.front = frontDir(rot);
    this.sales = 0; this.income = 0; this.totalIncome = 0; this.monthSales = 0; this.history = [];
  }

  get frontTile() {
    const ni = this.i + DIRS[this.front][0], nj = this.j + DIRS[this.front][1];
    return idx(ni, nj);
  }

  get category() {
    if (this.kind === 'burger') return 'food';
    if (this.kind === 'icecream') return 'food';
    return this.kind;
  }

  servesCat(cat) {
    if (cat === 'food') return this.kind === 'burger' || this.kind === 'icecream';
    if (cat === 'drinks') return this.kind === 'drinks' || this.kind === 'icecream';
    return this.kind === cat;
  }

  fairPrice() { return { burger: 3, drinks: 1.6, icecream: 2, balloons: 2.5, toilets: 0.5 }[this.kind]; }

  serve(g) {
    const game = this.game;
    if (this.price > 0) {
      g.cash -= this.price; g.spent += this.price;
      game.earn(this.price, 'shops', this);
      this.income += this.price; this.totalIncome += this.price;
      game.spend(this.cfg.good, 'stock', true);
    }
    this.sales++; this.monthSales++;
    switch (this.kind) {
      case 'burger': g.hunger = Math.max(0, g.hunger - 70); g.happy += 3; g.litterTimer = 6 + Math.random() * 14; g.think('That burger was tasty', 'good', game); break;
      case 'drinks': g.thirst = Math.max(0, g.thirst - 70); g.toilet += 15; g.litterTimer = 6 + Math.random() * 14; g.think('Ahh, refreshing', 'good', game); break;
      case 'icecream': g.hunger = Math.max(0, g.hunger - 30); g.thirst = Math.max(0, g.thirst - 30); g.happy += 6; g.litterTimer = 5 + Math.random() * 10; g.think('Mmm, ice cream', 'good', game); break;
      case 'balloons': g.balloon = [0xe2544b, 0x2f6fde, 0xf4c542, 0xec6aa0, 0x14a3a8, 0x8e6bd8][(Math.random() * 6) | 0]; g.happy += 12; g.think('I love my new balloon', 'good', game); break;
      case 'toilets': g.toilet = 0; g.happy += 2; break;
    }
    g.happy = Math.min(100, g.happy);
  }

  remove() { this.removed = true; }

  serialize() {
    return { t: 'shop', id: this.id, kind: this.kind, i: this.i, j: this.j, rot: this.rot, name: this.name, price: this.price,
      color: this.color, totalIncome: this.totalIncome, sales: this.sales };
  }
}

export class Scenery {
  constructor(game, kind, i, j, rot, footprint, cfg, seed) {
    this.game = game;
    this.id = newId();
    this.cat = 'scenery';
    this.kind = kind;
    this.cfg = cfg;
    [this.w, this.d] = rotDims(footprint[0], footprint[1], rot);
    this.i = i; this.j = j; this.rot = rot;
    this.cx = i + this.w / 2; this.cz = j + this.d / 2;
    this.name = cfg.name;
    this.beauty = cfg.beauty;
    this.seed = seed ?? ((Math.random() * 1e6) | 0);
  }
  cells() {
    const out = [];
    for (let b = 0; b < this.d; b++) for (let a = 0; a < this.w; a++) out.push([this.i + a, this.j + b]);
    return out;
  }
  serialize() { return { t: 'scenery', id: this.id, kind: this.kind, i: this.i, j: this.j, rot: this.rot, seed: this.seed }; }
}

export { PATH };
