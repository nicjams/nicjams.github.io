// The park: time, money, objects, guests and the rules for building things.

import { GRID, PARK, GATE, MONTH_SECONDS, MONTHS, YEAR_MONTHS, START, OBJECTIVE, PRICES, FLAT_RIDES, SHOPS, SCENERY, ADDITIONS, STAFF, COASTERS } from './config.js';
import { World, idx, ti, tj, inGrid, owned, GATE_IN, PATH, QUEUE, rotDims, frontDir, N } from './world.js';
import { FlatRide, Shop, Scenery, bumpIds } from './rides.js';
import { Coaster, STATION_LEN, pieceCost } from './coaster.js';
import { People } from './guests.js';
import { DIRS, pieceCells } from './track.js';

export const LEDGER = ['rides', 'shops', 'entry', 'construction', 'wages', 'upkeep', 'stock', 'interest'];

export class Game {
  constructor(footprints, heights) {
    this.FOOT = footprints;    // model footprints from models.js
    this.HEIGHT = heights;
    this.listeners = new Set();
    this.reset();
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }

  reset(mode = 'scenario') {
    this.mode = mode;
    this.world = new World();
    this.objects = new Map();
    this.people = new People(this);
    this.time = 0;
    this.cash = mode === 'sandbox' ? 250000 : START.cash;
    this.loan = mode === 'sandbox' ? 0 : START.loan;
    this.entryFee = 0;
    this.parkOpen = true;
    this.rating = 600;
    this.ratingTarget = 600;
    this.month = 0;
    this.ledger = this.blankLedger();
    this.history = [];               // finished months
    this.notes = [];
    this.thoughts = new Map();       // recent guest thoughts → { kind, n }
    this.stats = { visitors: 0, peak: 0 };
    this.spawnAcc = 0;
    this.litterVersion = 1;
    this.objectVersion = 1;
    this.finished = null;
    this.seedLand();
    this.updateRating(0);
    this.rating = this.ratingTarget;
  }

  blankLedger() { const l = {}; for (const k of LEDGER) l[k] = 0; return l; }

  // ---------- the starting land ----------

  seedLand() {
    const w = this.world;
    // a lake in the north-east
    const lx = 39, lz = 11;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const d = ((i + 0.5 - lx) / 6.2) ** 2 + ((j + 0.5 - lz) / 4.4) ** 2 + 0.18 * Math.sin(i * 0.9 + j * 0.5);
      if (d < 1 && owned(i, j)) w.water[idx(i, j)] = 1;
    }
    // entrance path and a small plaza
    for (let j = GATE.z - 1; j >= GATE.z - 7; j--) w.setPath(GATE.x, j, PATH);
    for (let i = GATE.x - 3; i <= GATE.x + 3; i++) w.setPath(i, GATE.z - 8, PATH);
    for (let i = GATE.x - 2; i <= GATE.x + 2; i++) w.setPath(i, GATE.z - 9, PATH);
    for (let j = GATE.z - 10; j >= GATE.z - 12; j--) w.setPath(GATE.x, j, PATH);
    // a few trees dotted about
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const kinds = ['treeOak', 'treePine', 'treeBirch', 'treeOak', 'bush'];
    for (let n = 0; n < 70; n++) {
      const i = PARK.x0 + Math.floor(rand() * (PARK.x1 - PARK.x0)), j = PARK.z0 + Math.floor(rand() * (PARK.z1 - PARK.z0));
      if (Math.abs(i - GATE.x) < 5 && j > GATE.z - 15) continue;
      const kind = kinds[Math.floor(rand() * kinds.length)];
      if (!w.isFree(i, j)) continue;
      this.placeScenery(kind, i, j, 0, true);
    }
    for (const [i, j] of [[GATE.x - 2, GATE.z - 3], [GATE.x + 2, GATE.z - 3], [GATE.x - 2, GATE.z - 6], [GATE.x + 2, GATE.z - 6]])
      if (w.isFree(i, j)) this.placeScenery('flowers', i, j, 0, true);
    w.recomputeBeauty(this.objects.values());
  }

  // ---------- time ----------

  get monthIndex() { return Math.floor(this.time / MONTH_SECONDS); }
  get year() { return Math.floor(this.monthIndex / YEAR_MONTHS) + 1; }
  get monthName() { return MONTHS[this.monthIndex % YEAR_MONTHS]; }
  get monthProgress() { return (this.time % MONTH_SECONDS) / MONTH_SECONDS; }
  get dayOfMonth() { return 1 + Math.floor(this.monthProgress * 30); }

  update(dt) {
    if (dt <= 0) return;
    const prevMonth = this.monthIndex;
    this.time += dt;
    for (const o of this.objects.values()) if (o.update) o.update(dt);
    this.people.update(dt);
    this.spawnGuests(dt);
    this.updateRating(dt);
    this.decayThoughts(dt);
    this.stats.peak = Math.max(this.stats.peak, this.people.count);
    if (this.monthIndex !== prevMonth) this.endOfMonth(prevMonth);
  }

  spawnGuests(dt) {
    if (!this.parkOpen) return;
    const cap = this.guestCapacity();
    const n = this.people.count;
    if (n >= cap) return;
    const fee = this.entryFee;
    const feeFactor = Math.max(0, Math.min(1, 1.25 - fee / (6 + 2.2 * this.attractionCount())));
    const rate = (0.12 + 1.2 * this.rating / 1000) * (1 - n / cap) * feeFactor;
    this.spawnAcc += rate * dt;
    while (this.spawnAcc >= 1) { this.spawnAcc -= 1; this.people.spawn(); }
  }

  guestCapacity() {
    let c = 25;
    for (const o of this.objects.values()) {
      if (o.cat === 'ride' && o.status === 'open') c += 35 + o.excitement * 8;
      else if (o.cat === 'coaster' && o.status === 'open') c += 40 + o.excitement * 18;
      else if (o.cat === 'shop') c += 6;
    }
    return c;
  }

  updateRating(dt) {
    let litter = 0, vomit = 0;
    const w = this.world;
    for (let k = 0; k < w.litter.length; k++) { litter += w.litter[k]; vomit += w.vomit[k]; }
    let happy = 0, n = 0;
    for (const g of this.people.guests) if (g.state !== 'enter' && g.state !== 'leaving') { happy += g.happy; n++; }
    happy = n ? happy / n : 60;
    let rides = 0, exc = 0, broken = 0, scenery = 0;
    for (const o of this.objects.values()) {
      if ((o.cat === 'ride' || o.cat === 'coaster') && o.status === 'open') { rides++; exc += o.excitement; }
      if ((o.cat === 'ride' || o.cat === 'coaster') && o.broken) broken++;
      if (o.cat === 'scenery') scenery++;
    }
    let r = 330 + (happy - 50) * 4 + Math.min(rides, 15) * 16 + Math.min(exc, 70) * 1.5 + Math.min(scenery, 250) * 0.4;
    r -= Math.min(220, litter * 2.2) + Math.min(160, vomit * 7) + broken * 45;
    // the basics
    if (n > 25) {
      let food = false, drink = false, loo = false;
      for (const o of this.objects.values()) if (o.cat === 'shop') { if (o.servesCat('food')) food = true; if (o.servesCat('drinks')) drink = true; if (o.kind === 'toilets') loo = true; }
      if (!food) r -= 70; if (!drink) r -= 70; if (!loo) r -= 90;
    }
    if (n < 20) r = Math.min(r, 650);
    this.ratingTarget = Math.max(0, Math.min(999, r));
    this.rating += (this.ratingTarget - this.rating) * Math.min(1, dt * 0.05);
    this.happiness = happy;
    this.litterTotal = litter + vomit;
  }

  endOfMonth(m) {
    // monthly bills
    let wages = 0, upkeep = 0;
    for (const s of this.people.staff) wages += STAFF[s.kind].wage;
    for (const o of this.objects.values()) {
      if (o.cat === 'ride') upkeep += o.cfg.upkeep;
      else if (o.cat === 'coaster' && o.ratings) upkeep += o.cfg.upkeep + Math.round(o.pieces.length * 0.6);
      else if (o.cat === 'shop') upkeep += o.cfg.upkeep;
    }
    this.spend(wages, 'wages', true);
    this.spend(upkeep, 'upkeep', true);
    this.spend(Math.round(this.loan * START.interest / YEAR_MONTHS), 'interest', true);
    for (const o of this.objects.values()) {
      if (o.history) { o.history.push(o.monthRiders ?? o.monthSales ?? 0); if (o.history.length > 12) o.history.shift(); }
      if ('monthRiders' in o) o.monthRiders = 0;
      if ('monthSales' in o) o.monthSales = 0;
      if ('income' in o) o.income = 0;
    }
    const L = this.ledger;
    let profit = 0;
    for (const k of LEDGER) profit += L[k];
    this.history.push({ month: m, ledger: L, profit, cash: this.cash, guests: this.people.count, rating: Math.round(this.rating) });
    if (this.history.length > 24) this.history.shift();
    this.ledger = this.blankLedger();
    const name = MONTHS[m % YEAR_MONTHS];
    this.notify(`${name} report: ${profit >= 0 ? 'profit' : 'loss'} of ${money(Math.abs(profit))}`, profit >= 0 ? 'good' : 'bad');
    this.emit('month', { m, profit });
    // the objective is judged at the end of October in its year
    if (this.mode === 'scenario' && !this.finished && m === OBJECTIVE.year * YEAR_MONTHS - 1) {
      const win = this.people.inPark >= OBJECTIVE.guests && this.rating >= OBJECTIVE.rating;
      this.finished = win ? 'won' : 'lost';
      this.emit('objective', { win });
    }
  }

  // ---------- money ----------

  canAfford(c) { return this.mode === 'sandbox' || this.cash >= c; }
  spend(c, cat = 'construction', force = false) {
    if (!c) return true;
    if (!force && !this.canAfford(c)) return false;
    this.cash -= c;
    this.ledger[cat] = (this.ledger[cat] || 0) - c;
    this.emit('cash', -c);
    return true;
  }
  earn(c, cat, src = null) {
    if (!c) return;
    this.cash += c;
    this.ledger[cat] = (this.ledger[cat] || 0) + c;
    if (src && cat !== 'construction') this.emit('income', { amount: c, src });
  }
  borrow(d) {
    const amt = Math.max(-this.loan, Math.min(START.maxLoan - this.loan, d));
    if (amt < 0 && this.cash < -amt) return false;
    this.loan += amt; this.cash += amt;
    return true;
  }

  notify(text, kind = 'info', target = null) {
    const n = { text, kind, target, time: this.time, id: Math.random() };
    this.notes.unshift(n);
    if (this.notes.length > 40) this.notes.pop();
    this.emit('note', n);
  }

  tallyThought(text, kind) {
    // group thoughts that mention a ride name into one line per ride
    let t = this.thoughts.get(text);
    if (!t) this.thoughts.set(text, t = { kind, n: 0 });
    t.n += 1;
  }
  decayThoughts(dt) {
    const k = Math.exp(-dt / 90);
    for (const [key, t] of this.thoughts) { t.n *= k; if (t.n < 0.3) this.thoughts.delete(key); }
  }

  // ---------- lookups ----------

  attractions() {
    const out = [];
    for (const o of this.objects.values()) if (o.cat === 'ride' || o.cat === 'coaster') out.push(o);
    return out;
  }
  attractionCount() { let n = 0; for (const o of this.objects.values()) if ((o.cat === 'ride' || o.cat === 'coaster') && o.status === 'open') n++; return n; }
  attraction(id) { const o = this.objects.get(id); return o && (o.cat === 'ride' || o.cat === 'coaster') ? o : null; }

  shopField(cat) {
    const w = this.world;
    const key = 'shop:' + cat;
    if (w.fields.has(key)) return w.fields.get(key);
    const targets = [];
    for (const o of this.objects.values()) if (o.cat === 'shop' && o.servesCat(cat) && o.status === 'open') targets.push(o.frontTile);
    return w.field(key, targets);
  }
  shopAt(k, cat) {
    for (const o of this.objects.values()) if (o.cat === 'shop' && o.frontTile === k && o.servesCat(cat)) return o;
    return null;
  }
  benchField() {
    const w = this.world;
    if (w.fields.has('bench')) return w.fields.get('bench');
    const t = [];
    for (let k = 0; k < w.addition.length; k++) if (w.addition[k] && w.addition[k].kind === 'bench') t.push(k);
    return w.field('bench', t);
  }
  messField() {
    const w = this.world;
    const key = 'mess:' + this.litterVersion;
    if (w.fields.has(key)) return w.fields.get(key);
    for (const k of [...w.fields.keys()]) if (k.startsWith('mess:')) w.fields.delete(k);
    const t = [];
    for (let k = 0; k < w.litter.length; k++) if (w.litter[k] || w.vomit[k]) t.push(k);
    return w.field(key, t);
  }
  brokenRideNeeding(mech) {
    let best = null, bd = 1e9;
    for (const r of this.attractions()) {
      if (!r.broken || (r.mechanic && r.mechanic !== mech.id)) continue;
      const d = Math.abs(r.cx - mech.x) + Math.abs(r.cz - mech.z);
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }

  objectAt(i, j) {
    if (!inGrid(i, j)) return null;
    const k = idx(i, j);
    const id = this.world.obj[k];
    if (id >= 0) return this.objects.get(id) || null;
    const h = this.world.hut.get(k);
    if (h) return this.objects.get(h.rideId) || null;
    for (const t of this.world.track.get(k) || []) { const o = this.objects.get(t.cid); if (o) return o; }
    return null;
  }

  // ---------- building ----------

  rideFootprint(kind) { return this.FOOT[kind] || [1, 1]; }

  checkRide(kind, i, j, rot) {
    const fp = this.rideFootprint(kind);
    const [w, d] = rotDims(fp[0], fp[1], rot);
    const cells = []; for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) cells.push([i + a, j + b]);
    const huts = FlatRide.hutTiles(kind, i, j, rot, fp);
    const h = this.HEIGHT[kind] || 2;
    let reason = this.world.blockReason(cells, h) || this.world.blockReason([huts.entrance, huts.exit], 1.2);
    const cost = FLAT_RIDES[kind].cost;
    if (!reason && !this.canAfford(cost)) reason = 'Not enough money';
    return { ok: !reason, reason, cells, huts, cost };
  }

  placeRide(kind, i, j, rot) {
    const c = this.checkRide(kind, i, j, rot);
    if (!c.ok) return c;
    const r = new FlatRide(this, kind, i, j, rot, this.rideFootprint(kind));
    r.name = this.uniqueName(r.cfg.name);
    this.spend(c.cost, 'construction');
    this.objects.set(r.id, r);
    this.world.occupy(c.cells, r.id, this.HEIGHT[kind] || 2);
    this.world.hut.set(r.entranceTile, { rideId: r.id, type: 'entrance', front: r.front });
    this.world.hut.set(r.exitTile, { rideId: r.id, type: 'exit', front: r.front });
    this.world.dirty();
    this.objectVersion++;
    this.emit('add', r);
    return { ok: true, obj: r };
  }

  checkShop(kind, i, j, rot) {
    let reason = this.world.blockReason([[i, j]], this.HEIGHT[kind] || 1.2);
    const cost = SHOPS[kind].cost;
    if (!reason) {
      const f = frontDir(rot);
      const ni = i + DIRS[f][0], nj = j + DIRS[f][1];
      if (!inGrid(ni, nj) || this.world.path[idx(ni, nj)] !== PATH) reason = 'Must face a footpath';
    }
    if (!reason && !this.canAfford(cost)) reason = 'Not enough money';
    return { ok: !reason, reason, cells: [[i, j]], cost };
  }

  // the rotation that makes a 1×1 thing face an adjacent footpath (or the given one)
  faceRot(i, j, pref) {
    const w = this.world;
    for (let n = 0; n < 4; n++) {
      const r = (pref + n) & 3, f = frontDir(r);
      const ni = i + DIRS[f][0], nj = j + DIRS[f][1];
      if (inGrid(ni, nj) && w.path[idx(ni, nj)] === PATH) return r;
    }
    return pref;
  }

  placeShop(kind, i, j, rot) {
    const c = this.checkShop(kind, i, j, rot);
    if (!c.ok) return c;
    const s = new Shop(this, kind, i, j, rot);
    s.name = this.uniqueName(s.cfg.name);
    this.spend(c.cost, 'construction');
    this.objects.set(s.id, s);
    this.world.occupy(c.cells, s.id, this.HEIGHT[kind] || 1.2);
    this.objectVersion++;
    this.emit('add', s);
    return { ok: true, obj: s };
  }

  checkScenery(kind, i, j, rot) {
    const fp = this.FOOT[kind] || [1, 1];
    const [w, d] = rotDims(fp[0], fp[1], rot);
    const cells = []; for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) cells.push([i + a, j + b]);
    let reason = this.world.blockReason(cells, this.HEIGHT[kind] || 1.5);
    const cost = SCENERY[kind].cost;
    if (!reason && !this.canAfford(cost)) reason = 'Not enough money';
    return { ok: !reason, reason, cells, cost };
  }

  placeScenery(kind, i, j, rot, free = false) {
    const c = this.checkScenery(kind, i, j, rot);
    if (!c.ok && !(free && c.reason === 'Not enough money')) return c;
    const fp = this.FOOT[kind] || [1, 1];
    const s = new Scenery(this, kind, i, j, rot, fp, SCENERY[kind]);
    if (!free) this.spend(c.cost, 'construction');
    this.objects.set(s.id, s);
    this.world.occupy(c.cells, s.id, this.HEIGHT[kind] || 1.5);
    this.world.recomputeBeauty(this.objects.values());
    this.objectVersion++;
    this.emit('add', s);
    return { ok: true, obj: s };
  }

  checkPath(i, j, type) {
    const k = idx(i, j);
    if (this.world.path[k] === type) return { ok: false, reason: null, same: true };
    const reason = this.world.pathBlockReason(i, j);
    if (reason) return { ok: false, reason };
    const cost = type === QUEUE ? PRICES.queue : PRICES.path;
    if (!this.canAfford(cost)) return { ok: false, reason: 'Not enough money' };
    return { ok: true, cost };
  }

  placePath(i, j, type, prevK = -1) {
    const c = this.checkPath(i, j, type);
    if (!c.ok) return c;
    this.spend(c.cost, 'construction');
    this.world.setPath(i, j, type, prevK);
    if (type === QUEUE) this.world.addition[idx(i, j)] = null;
    return { ok: true };
  }

  removePath(i, j) {
    const k = idx(i, j);
    if (k === GATE_IN) return { ok: false, reason: 'The park needs its entrance path' };
    if (!this.world.path[k]) return { ok: false };
    const add = this.world.addition[k];
    this.world.clearPath(i, j);
    this.earn(Math.round(PRICES.path * 0.5) + (add ? Math.round(ADDITIONS[add.kind].cost * 0.5) : 0), 'construction');
    this.litterVersion++;
    return { ok: true };
  }

  checkAddition(kind, i, j) {
    const w = this.world, k = idx(i, j);
    if (!inGrid(i, j) || w.path[k] !== PATH) return { ok: false, reason: 'Place it on a footpath' };
    if (w.addition[k]) return { ok: false, reason: 'There is already something here' };
    const side = this.freeSide(i, j);
    if (side < 0) return { ok: false, reason: 'No free edge on this path' };
    if (!this.canAfford(ADDITIONS[kind].cost)) return { ok: false, reason: 'Not enough money' };
    return { ok: true, side, cost: ADDITIONS[kind].cost };
  }

  freeSide(i, j) {
    const w = this.world;
    for (const d of [1, 3, 0, 2]) {
      const ni = i + DIRS[d][0], nj = j + DIRS[d][1];
      if (!inGrid(ni, nj)) return d;
      const nk = idx(ni, nj);
      if (!w.path[nk] && !w.hut.has(nk)) {
        // don't block a shop counter
        const o = this.objects.get(w.obj[nk]);
        if (o && o.cat === 'shop' && o.frontTile === idx(i, j)) continue;
        return d;
      }
    }
    return -1;
  }

  placeAddition(kind, i, j) {
    const c = this.checkAddition(kind, i, j);
    if (!c.ok) return c;
    this.spend(c.cost, 'construction');
    this.world.addition[idx(i, j)] = { kind, side: c.side };
    this.world.fields.delete('bench');
    this.world.pathVersion++;
    return { ok: true };
  }

  // ---------- coasters ----------

  stationCells(start) {
    const F = DIRS[start.h];
    const cells = [];
    for (let k = 0; k < STATION_LEN; k++) cells.push([Math.floor(start.x + F[0] * (k + 0.5)), Math.floor(start.z + F[1] * (k + 0.5))]);
    return cells;
  }

  // a station whose first tile is (i, j), heading h; huts on `side`
  stationStart(i, j, h) {
    const F = DIRS[h];
    // start point = the edge of tile (i, j) facing backwards
    return { x: i + 0.5 - F[0] * 0.5, z: j + 0.5 - F[1] * 0.5, h };
  }

  checkStation(kind, i, j, h, side) {
    const start = this.stationStart(i, j, h);
    const cells = this.stationCells(start);
    const R = DIRS[(h + 1) & 3];
    const huts = [cells[1], cells[2]].map(c => [c[0] + R[0] * side, c[1] + R[1] * side]);
    let reason = this.world.blockReason(cells, 1.4) || this.world.blockReason(huts, 1.2);
    const cost = COASTERS[kind].station;
    if (!reason && !this.canAfford(cost)) reason = 'Not enough money';
    return { ok: !reason, reason, cells, huts, start, cost };
  }

  placeCoaster(kind, i, j, h, side, design = null) {
    const c = this.checkStation(kind, i, j, h, side);
    if (!c.ok) return c;
    const co = new Coaster(this, kind, c.start, side);
    co.name = design ? this.uniqueName(design.name) : this.uniqueName(co.cfg.name);
    this.spend(c.cost, 'construction');
    this.objects.set(co.id, co);
    for (let k = 0; k < STATION_LEN; k++) co.addPiece({ type: 'station' }, true);
    this.world.hut.set(co.entranceTile, { rideId: co.id, type: 'entrance', front: co.front });
    this.world.hut.set(co.exitTile, { rideId: co.id, type: 'exit', front: co.front });
    this.world.dirty();
    this.objectVersion++;
    this.emit('add', co);
    return { ok: true, obj: co };
  }

  // Check a whole ready-made design at a station position.
  checkDesign(design, i, j, h, side) {
    const c = this.checkStation(design.kind, i, j, h, side);
    if (!c.ok) return c;
    let state = { ...c.start, y: 0, p: 0 };
    let cost = c.cost;
    const placed = [];
    const W = this.world;
    for (let k = STATION_LEN; k < design.pieces.length; k++) {
      const spec = design.pieces[k];
      const cells = pieceCells(state, spec);
      const reason = W.trackBlockReason(cells, -1);
      if (reason) return { ok: false, reason, start: c.start };
      // against itself
      for (const p of placed) {
        if (p.k === k - 1 || (k === design.pieces.length - 1 && p.k === 0)) continue;
        for (const a of cells) for (const b of p.cells) if (a.i === b.i && a.j === b.j && a.ymin < b.ymax && b.ymin < a.ymax) return { ok: false, reason: 'Track is in the way' };
      }
      placed.push({ k, cells });
      cost += pieceCost(spec);
      state = nextStateOf(state, spec);
    }
    if (!this.canAfford(cost)) return { ok: false, reason: 'Not enough money', cost, start: c.start };
    return { ok: true, cost, start: c.start, huts: c.huts, cells: c.cells };
  }

  placeDesign(design, i, j, h, side) {
    const c = this.checkDesign(design, i, j, h, side);
    if (!c.ok) return c;
    const r = this.placeCoaster(design.kind, i, j, h, side, design);
    if (!r.ok) return r;
    const co = r.obj;
    for (let k = STATION_LEN; k < design.pieces.length; k++) co.addPiece(design.pieces[k]);
    return { ok: true, obj: co };
  }

  // ---------- removing ----------

  demolish(o) {
    if (!o || !this.objects.has(o.id)) return 0;
    let refund = 0;
    if (o.cat === 'ride') {
      refund = Math.round(o.cfg.cost * 0.5);
      o.remove();
      this.world.vacate(o.cells());
      this.world.hut.delete(o.entranceTile); this.world.hut.delete(o.exitTile);
    } else if (o.cat === 'shop') {
      refund = Math.round(o.cfg.cost * 0.5);
      this.world.vacate([[o.i, o.j]]);
    } else if (o.cat === 'scenery') {
      refund = Math.round(o.cfg.cost * 0.4);
      this.world.vacate(o.cells());
    } else if (o.cat === 'coaster') {
      refund = Math.round(o.cfg.station * 0.5);
      for (const p of o.pieces) refund += Math.round(pieceCost(p) * 0.5);
      o.remove();
      this.world.hut.delete(o.entranceTile); this.world.hut.delete(o.exitTile);
    }
    this.objects.delete(o.id);
    this.world.dirty();
    if (o.cat === 'scenery') this.world.recomputeBeauty(this.objects.values());
    this.earn(refund, 'construction');
    this.objectVersion++;
    this.emit('remove', o);
    return refund;
  }

  uniqueName(base) {
    const names = new Set([...this.objects.values()].map(o => o.name));
    if (!names.has(base + ' 1')) { if (!names.has(base)) return base; }
    for (let n = 2; ; n++) if (!names.has(`${base} ${n}`)) return `${base} ${n}`;
  }

  hire(kind) {
    const s = this.people.hire(kind);
    this.emit('staff', s);
    return s;
  }

  // ---------- save / load ----------

  serialize() {
    const w = this.world;
    const paths = [];
    for (let k = 0; k < w.path.length; k++) if (w.path[k]) paths.push([k, w.path[k], w.qlink[k], w.addition[k] ? [w.addition[k].kind, w.addition[k].side] : 0, w.litter[k], w.vomit[k]]);
    return {
      v: 1, mode: this.mode, time: this.time, cash: this.cash, loan: this.loan, entryFee: this.entryFee, parkOpen: this.parkOpen,
      rating: this.rating, history: this.history, ledger: this.ledger, stats: this.stats, finished: this.finished,
      paths, objects: [...this.objects.values()].map(o => o.serialize()), people: this.people.serialize(),
    };
  }

  load(d) {
    this.reset(d.mode);
    // wipe the seeded land
    for (const o of [...this.objects.values()]) { this.objects.delete(o.id); }
    const w = this.world = new World();
    seedWater(w);
    Object.assign(this, { time: d.time, cash: d.cash, loan: d.loan, entryFee: d.entryFee, parkOpen: d.parkOpen, rating: d.rating,
      history: d.history || [], ledger: { ...this.blankLedger(), ...(d.ledger || {}) }, stats: d.stats || this.stats, finished: d.finished || null });
    for (const [k, type, ql, add, lit, vom] of d.paths) {
      w.path[k] = type; w.qlink[k] = ql; w.litter[k] = lit || 0; w.vomit[k] = vom || 0;
      if (add) w.addition[k] = { kind: add[0], side: add[1] };
    }
    let maxId = 0;
    for (const o of d.objects) {
      maxId = Math.max(maxId, o.id);
      if (o.t === 'scenery') {
        const fp = this.FOOT[o.kind] || [1, 1];
        const s = new Scenery(this, o.kind, o.i, o.j, o.rot, fp, SCENERY[o.kind], o.seed);
        s.id = o.id;
        this.objects.set(s.id, s);
        w.occupy(s.cells(), s.id, this.HEIGHT[o.kind] || 1.5);
      } else if (o.t === 'shop') {
        const s = new Shop(this, o.kind, o.i, o.j, o.rot);
        Object.assign(s, { id: o.id, name: o.name, price: o.price, color: o.color, totalIncome: o.totalIncome || 0, sales: o.sales || 0 });
        this.objects.set(s.id, s);
        w.occupy([[o.i, o.j]], s.id, this.HEIGHT[o.kind] || 1.2);
      } else if (o.t === 'ride') {
        const r = new FlatRide(this, o.kind, o.i, o.j, o.rot, this.rideFootprint(o.kind));
        Object.assign(r, { id: o.id, name: o.name, price: o.price, status: o.status, color: o.color ?? r.color, totalIncome: o.totalIncome || 0,
          totalRiders: o.totalRiders || 0, reliability: o.reliability ?? r.reliability, broken: !!o.broken, history: o.history || [] });
        this.objects.set(r.id, r);
        w.occupy(r.cells(), r.id, this.HEIGHT[o.kind] || 2);
        w.hut.set(r.entranceTile, { rideId: r.id, type: 'entrance', front: r.front });
        w.hut.set(r.exitTile, { rideId: r.id, type: 'exit', front: r.front });
      } else if (o.t === 'coaster') {
        const c = new Coaster(this, o.kind, o.start, o.side);
        c.id = o.id;
        Object.assign(c, { priceSet: true, name: o.name, price: o.price, cars: o.cars, colors: o.colors, speeds: o.speeds, totalIncome: o.totalIncome || 0,
          totalRiders: o.totalRiders || 0, reliability: o.reliability ?? c.reliability, history: o.history || [] });
        this.objects.set(c.id, c);
        for (const p of o.pieces) c.addPiece(p, true);
        w.hut.set(c.entranceTile, { rideId: c.id, type: 'entrance', front: c.front });
        w.hut.set(c.exitTile, { rideId: c.id, type: 'exit', front: c.front });
        if (o.tested && c.isComplete()) {
          const r = c.test();
          if (r.ok) { c.sim.mode = 'loading'; c.sim.s = c.sim.stop; c.status = o.status === 'open' ? 'open' : 'closed'; }
        }
      }
    }
    bumpIds(maxId + 10);
    w.recomputeBeauty(this.objects.values());
    w.dirty(); w.pathVersion++;
    this.people.load(d.people || {});
    this.objectVersion++;
    this.litterVersion++;
    this.emit('load');
  }
}

function seedWater(w) {
  const lx = 39, lz = 11;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = ((i + 0.5 - lx) / 6.2) ** 2 + ((j + 0.5 - lz) / 4.4) ** 2 + 0.18 * Math.sin(i * 0.9 + j * 0.5);
    if (d < 1 && owned(i, j)) w.water[idx(i, j)] = 1;
  }
}

import { nextState as nextStateOf } from './track.js';

export function money(v) {
  const s = Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : (Math.round(v * 100) / 100).toFixed(Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2);
  return (v < 0 ? '−$' : '$') + s.replace('-', '');
}
