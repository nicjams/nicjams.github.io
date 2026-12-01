// A roller coaster: its track pieces, station, train simulation and riders.

import { COASTERS, PIECE_COST } from './config.js';
import { DIRS, walk, isClosed, nextState, pieceCells, pieceLocal, analyzeCircuit, buildTable, TrainSim, statesEqual, CLOSE_TOL } from './track.js';
import { idx, ti, tj } from './world.js';
import { Attraction, newId } from './rides.js';

export const STATION_LEN = 4;
export const SEATS_PER_CAR = 4;

export function pieceCost(spec) {
  let c = spec.type === 'turn' ? PIECE_COST.turn[spec.size] : PIECE_COST[spec.type];
  if (spec.type === 'straight' && Math.abs(spec.p0) === 2) c += 20;
  if (spec.chain) c += PIECE_COST.chain;
  return c;
}

export class Coaster extends Attraction {
  constructor(game, kind, start, side = 1) {
    super();
    this.game = game;
    this.id = newId();
    this.cat = 'coaster';
    this.kind = kind;
    this.cfg = COASTERS[kind];
    this.start = { x: start.x, z: start.z, y: 0, h: start.h, p: 0 };
    this.side = side;
    this.pieces = [];
    this.name = this.cfg.name;
    this.price = this.cfg.price;
    this.cars = this.cfg.cars;
    this.colors = { rail: this.cfg.rail, spine: this.cfg.spine, car: this.cfg.carColor, support: this.cfg.support };
    this.speeds = { chainSpeed: kind === 'junior' ? 2.0 : 2.3, brakeSpeed: kind === 'junior' ? 2.6 : 3.5, boostSpeed: 9 };
    this.initAttraction();
    this.status = 'building';
    this.excitement = 0; this.intensity = 0; this.nausea = 0;
    this.ratings = null; this.stats = null; this.trace = null;
    this.tab = null; this.sim = null; this.bankTune = null;
    this.seats = [];
    this.timer = 0;
    this.testing = false;
    this.version = 0;            // bumps when the track geometry changes
    this.trainVersion = 0;       // bumps when the cars change
    this.liveG = [1, 0];
    const F = DIRS[this.start.h], R = DIRS[(this.start.h + 1) & 3];
    // station tiles and the two huts beside them
    this.stationCells = [];
    for (let k = 0; k < STATION_LEN; k++) {
      const x = this.start.x + F[0] * (k + 0.5), z = this.start.z + F[1] * (k + 0.5);
      this.stationCells.push([Math.floor(x), Math.floor(z)]);
    }
    const hut = k => { const c = this.stationCells[k]; return [c[0] + R[0] * side, c[1] + R[1] * side]; };
    const e = hut(1), x = hut(2);
    this.entranceTile = idx(e[0], e[1]);
    this.exitTile = idx(x[0], x[1]);
    this.front = side > 0 ? (this.start.h + 1) & 3 : (this.start.h + 3) & 3;
    const c = this.stationCells;
    this.cx = (c[0][0] + c[3][0]) / 2 + 0.5; this.cz = (c[0][1] + c[3][1]) / 2 + 0.5;
  }

  get capacity() { return this.cars * SEATS_PER_CAR; }

  states() { return walk(this.start, this.pieces); }
  endState() { const s = this.states(); return s[s.length - 1]; }
  isComplete() { return isClosed(this.start, this.pieces); }

  // Would this piece fit at the end of the track? Returns { ok, reason, cells, next, closes }.
  check(spec) {
    const cfg = this.cfg;
    const end = this.endState();
    if (this.isComplete()) return { ok: false, reason: 'The circuit is already complete' };
    const g = pieceLocal(spec);
    if (g.p0 !== end.p) return { ok: false, reason: 'Doesn\'t match the slope' };
    if (!cfg.allowSteep && (Math.abs(g.p0) === 2 || Math.abs(g.p1) === 2)) return { ok: false, reason: `${cfg.name}s can't do steep slopes` };
    if (!cfg.allowInversions && (spec.type === 'loop' || spec.type === 'roll')) return { ok: false, reason: `${cfg.name}s can't go upside down` };
    if (!cfg.allowBooster && spec.type === 'booster') return { ok: false, reason: `${cfg.name}s don't have boosters` };
    if (spec.chain && (g.p0 < 0 || g.p1 < 0)) return { ok: false, reason: 'Chain lifts only go up' };
    const next = nextState(end, spec);
    const maxH = cfg.maxHeight ?? 22;
    if (next.y > maxH + 1e-6) return { ok: false, reason: `Too high (max ${Math.round(maxH * 3)} m)` };
    if (next.y < -1e-6) return { ok: false, reason: 'Can\'t go underground' };
    const cells = pieceCells(end, spec);
    for (const c of cells) if (c.ymin + 0.45 < -0.02) return { ok: false, reason: 'Can\'t go underground' };
    const closes = statesEqual(next, { ...this.start, p: 0 }, CLOSE_TOL);
    const skip = [this.pieces.length - 1];
    if (closes) skip.push(0);
    const reason = this.game.world.trackBlockReason(cells, this.id, skip);
    if (reason) return { ok: false, reason, cells };
    const cost = pieceCost(spec);
    if (!this.game.canAfford(cost)) return { ok: false, reason: 'Not enough money', cells };
    return { ok: true, cells, next, closes, cost };
  }

  addPiece(spec, free = false) {
    const end = this.endState();
    const cells = pieceCells(end, spec);
    this.game.world.addTrack(cells, this.id, this.pieces.length);
    this.pieces.push({ ...spec });
    if (!free) this.game.spend(pieceCost(spec), 'construction');
    this.invalidate();
  }

  removeLast() {
    if (this.pieces.length <= STATION_LEN) return false;
    const k = this.pieces.length - 1;
    const spec = this.pieces.pop();
    this.game.world.removeTrack(this.id, k);
    this.game.earn(Math.round(pieceCost(spec) * 0.6), 'construction');
    this.invalidate();
    return true;
  }

  // Put a chain lift on the climb that contains (or leads up to) arc length s. Returns the cost, or 0.
  chainClimbAt(s) {
    const tab = this.tab || this.drawTable();
    if (!tab) return 0;
    const L = tab.L;
    let k = tab.pieceIdx[Math.min(tab.count - 1, Math.floor((((s % L) + L) % L) / tab.step))];
    const up = p => (p.p0 ?? 0) > 0 || (p.p1 ?? p.p0 ?? 0) > 0;
    while (k > 0 && !up(this.pieces[k])) k--;          // back to the hill it couldn't climb
    let cost = 0;
    while (k >= 0 && up(this.pieces[k]) && this.pieces[k].type !== 'station') {
      if (!this.pieces[k].chain) { this.pieces[k].chain = true; cost += pieceCost({ type: 'straight', chain: true }) - pieceCost({ type: 'straight' }); }
      k--;
    }
    if (cost) { this.game.spend(cost, 'construction', true); this.invalidate(); }
    return cost;
  }

  invalidate() {
    this.version++;
    this.tab = null; this.sim = null; this.ratings = null; this.stats = null; this.trace = null; this.bankTune = null;
    this.excitement = this.intensity = this.nausea = 0;
    if (this.status !== 'building') this.status = 'building';
  }

  // geometry for drawing while building (open) or once tested (closed)
  drawTable() {
    if (this.tab) return this.tab;
    if (this._drawVer === this.version && this._drawTab) return this._drawTab;
    this._drawVer = this.version;
    this._drawTab = this.pieces.length ? buildTable(this.start, this.pieces, this.isComplete()) : null;
    return this._drawTab;
  }

  sceneryBonus() {
    const w = this.game.world;
    let near = 0;
    const seen = new Set();
    for (const [key, list] of w.track) {
      if (!list.some(t => t.cid === this.id)) continue;
      const i = ti(key), j = tj(key);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const k = idx(i + di, j + dj);
        const o = w.obj[k];
        if (o >= 0 && !seen.has(o)) {
          const ob = this.game.objects.get(o);
          if (ob && ob.cat === 'scenery') { seen.add(o); near += ob.beauty || 1; }
        }
      }
      if (w.water[key]) near += 0.3;
    }
    return Math.min(0.8, near * 0.012);
  }

  // Run the test: compute ratings, then send the empty train round so the player can watch.
  test() {
    if (!this.isComplete()) return { ok: false, reason: 'Finish the circuit first' };
    const prm = { cars: this.cars, ...this.speeds };
    const r = analyzeCircuit(this.start, this.pieces, prm, this.kind, this.sceneryBonus());
    if (!r.ok) {
      this.tab = r.tab; this.sim = null;
      return r;
    }
    this.tab = r.tab; this.stats = r.stats; this.ratings = r.ratings; this.trace = r.lap.trace; this.bankTune = r.bankTune;
    this.excitement = r.ratings.excitement; this.intensity = r.ratings.intensity; this.nausea = r.ratings.nausea;
    this.sim = new TrainSim(this.tab, prm);
    // a sensible ticket price the first time it's rated (until the player sets one)
    if (!this.priceSet) this.price = Math.max(1, Math.round(this.value() * 0.9 * 2) / 2);
    this.version++;
    this.trainVersion++;
    this.status = 'testing';
    this.seats = [];
    this.timer = 0;
    this.sim.dispatch();
    return r;
  }

  open() {
    if (!this.ratings) { const r = this.test(); if (!r.ok) return r; }
    this.status = 'open';
    return { ok: true };
  }

  close() {
    if (this.status === 'open') { this.status = 'closed'; this.dropQueue(); }
  }

  setCars(n) {
    const max = Math.floor((STATION_LEN - 0.6) / 0.64) + 1;
    this.cars = Math.max(1, Math.min(max, n));
    if (this.ratings) { this.ratings = null; this.tab = null; this.sim = null; this.status = 'building'; this.version++; }
    this.trainVersion++;
  }

  update(dt) {
    this.refreshAccess(this.game.world);
    const sim = this.sim;
    if (!sim) return;
    this.timer += dt;
    if (sim.mode === 'loading') {
      if (this.status === 'testing') {
        // the test lap is over
        this.status = 'closed';
        this.game.notify(`${this.name} passed its test — open it when you're ready`, 'good', this);
        return;
      }
      if (this.status !== 'open' && this.playerRiding && !this.broken && this.timer > 3) {
        // the park manager is riding a closed ride: send empty test trains round
        sim.dispatch(); this.timer = 0;
        return;
      }
      if (this.status === 'open' && !this.broken) {
        const room = this.capacity - this.seats.filter(Boolean).length;
        if (room > 0 && this.queue.length) {
          for (const g of this.boardFromQueue(room)) {
            const free = this.seats.findIndex((s, k) => !s && k < this.capacity);
            if (free >= 0) this.seats[free] = g; else this.seats.push(g);
          }
        }
        const n = this.seats.filter(Boolean).length;
        if ((n && (n >= this.capacity || this.timer > 8 || (!this.queue.length && this.timer > 4))) || this.timer > 16) {
          sim.dispatch(); this.timer = 0;
        }
      }
      return;
    }
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    for (let n = 0; n < steps; n++) {
      if (sim.step(h)) { this.arrived(); break; }
    }
    this.liveG = sim.measureG(dt);
  }

  arrived() {
    this.timer = 0;
    this.cycles++;
    const riders = this.seats.filter(Boolean);
    this.seats = [];
    for (const g of riders) this.game.people.finishedRide(g, this);
    if (this.status === 'open') this.maybeBreak();
  }

  remove() {
    this.removed = true;
    this.dropQueue();
    for (const g of this.seats) if (g) { g.ride = null; this.game.people.toJoin(g, this, true); }
    this.seats = [];
    this.game.world.removeTrack(this.id);
  }

  serialize() {
    return { t: 'coaster', id: this.id, kind: this.kind, start: this.start, side: this.side, pieces: this.pieces,
      name: this.name, price: this.price, cars: this.cars, colors: this.colors, speeds: this.speeds,
      status: this.status === 'testing' ? 'closed' : this.status, tested: !!this.ratings,
      totalIncome: this.totalIncome, totalRiders: this.totalRiders, reliability: this.reliability, history: this.history };
  }
}
