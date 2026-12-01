// Guests and staff: needs, decisions, walking the path network, queues.

import { GATE, FIRST_NAMES, STAFF } from './config.js';
import { DIRS } from './track.js';
import { idx, ti, tj, inGrid, GATE_IN, N, PATH } from './world.js';

const SHIRTS = [0xe2544b, 0x2f6fde, 0x14a3a8, 0xf4c542, 0xf28c38, 0x8e6bd8, 0xec6aa0, 0xf6f4ef, 0x4f9d4a, 0x3a3f4b, 0x7fc8f8, 0xffb4a2];
const PANTS = [0x2d3a5a, 0x3a3f4b, 0x5b4636, 0x6b7280, 0x1f2937, 0x4a5d7a];
const SKINS = [0xf2d3b3, 0xe8b98f, 0xc68a5e, 0x9a6440, 0x6e4528, 0xf5dcc5];
const BALLOONS = [0xe2544b, 0x2f6fde, 0xf4c542, 0xec6aa0, 0x14a3a8, 0x8e6bd8];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ROAD_Z = GATE.z + 2.5;

let nextGuestId = 1;

export class Guest {
  constructor(data = null) {
    this.id = nextGuestId++;
    this.name = pick(FIRST_NAMES) + ' ' + String.fromCharCode(65 + ((Math.random() * 26) | 0)) + '.';
    this.shirt = pick(SHIRTS); this.pants = pick(PANTS); this.skin = pick(SKINS);
    this.happy = rnd(58, 82); this.hunger = rnd(5, 40); this.thirst = rnd(5, 40);
    this.toilet = rnd(0, 30); this.energy = rnd(70, 100); this.nausea = 0;
    this.cash = Math.round(rnd(25, 75));
    this.spent = 0;
    // thrill seekers tolerate more intensity; everyone has a floor of boredom
    this.iMax = clamp(rnd(3.5, 9.5) + (Math.random() < 0.25 ? 1.5 : 0), 2.5, 11);
    this.iMin = Math.max(0, this.iMax - rnd(4.5, 7.5));
    this.nTol = rnd(2.5, 7.5);
    this.stay = rnd(240, 520);
    this.time = 0;
    this.rides = new Map();
    this.thoughts = [];
    this.balloon = null;
    this.litterTimer = 0;
    this.vomitTimer = 0;
    this.state = 'enter';
    this.target = null;
    this.x = 0; this.z = 0; this.yaw = 0; this.bob = Math.random() * 10;
    this.from = GATE_IN; this.to = GATE_IN; this.t = 0;
    this.lane = rnd(-0.26, 0.26);
    this.decide = rnd(0.5, 2);
    this.lost = 0;
    this.wait = 0;
    this.ride = null;
    this.qd = 0;
    this.path = null;   // scripted waypoints while entering / leaving
    if (data) Object.assign(this, data);
  }

  think(text, kind = 'neutral', game = null) {
    const last = this.thoughts[0];
    if (last && last.text === text && this.time - last.t < 40) return;
    this.thoughts.unshift({ text, kind, t: this.time });
    if (this.thoughts.length > 6) this.thoughts.pop();
    if (game) game.tallyThought(text, kind);
  }

  get visible() { return this.state !== 'ride' && this.state !== 'gone'; }
}

export class Staff {
  constructor(kind) {
    this.id = nextGuestId++;
    this.kind = kind;
    this.cfg = STAFF[kind];
    this.name = this.cfg.name + ' ' + pick(FIRST_NAMES);
    this.shirt = this.cfg.shirt;
    this.pants = kind === 'entertainer' ? this.cfg.shirt : 0x3a3f4b;
    this.skin = kind === 'entertainer' ? 0xf6f4ef : pick(SKINS);
    this.from = GATE_IN; this.to = GATE_IN; this.t = 0;
    this.x = GATE.x + 0.5; this.z = GATE.z - 0.5; this.yaw = 0; this.bob = Math.random() * 10;
    this.lane = rnd(-0.2, 0.2);
    this.state = 'walk';
    this.work = 0;
    this.task = null;
    this.swept = 0; this.fixed = 0; this.cheered = 0;
  }
}

const center = k => [ti(k) + 0.5, tj(k) + 0.5];

export class People {
  constructor(game) {
    this.game = game;
    this.guests = [];
    this.staff = [];
    this.nb = [];
    this.sitting = new Map();      // bench tile → seats taken
  }

  get count() { return this.guests.length; }
  get inPark() { let c = 0; for (const g of this.guests) if (g.state !== 'enter' && g.state !== 'leaving') c++; return c; }

  spawn() {
    const g = new Guest();
    const side = Math.random() < 0.5 ? -1.5 : N + 1.5;
    g.x = side; g.z = ROAD_Z + rnd(-0.3, 0.3);
    g.path = [[GATE.x + 0.5 + rnd(-0.3, 0.3), ROAD_Z + rnd(-0.3, 0.3)], [GATE.x + 0.5 + g.lane, GATE.z + 0.5], [GATE.x + 0.5 + g.lane, GATE.z - 0.5]];
    g.state = 'enter';
    this.guests.push(g);
    return g;
  }

  hire(kind) {
    const s = new Staff(kind);
    this.staff.push(s);
    return s;
  }

  fire(s) {
    const i = this.staff.indexOf(s);
    if (i >= 0) this.staff.splice(i, 1);
  }

  remove(g) {
    g.state = 'gone';
    const i = this.guests.indexOf(g);
    if (i >= 0) this.guests.splice(i, 1);
  }

  // ---------- per-frame ----------

  update(dt) {
    const game = this.game;
    for (let n = this.guests.length - 1; n >= 0; n--) {
      const g = this.guests[n];
      this.needs(g, dt);
      switch (g.state) {
        case 'enter': case 'leaving': this.followScript(g, dt); break;
        case 'walk': this.walk(g, dt); break;
        case 'queue': this.queueing(g, dt); break;
        case 'shop': case 'sit': case 'sick': case 'look':
          g.wait -= dt;
          if (g.state === 'sit') { g.energy = Math.min(100, g.energy + 7 * dt); g.happy = Math.min(100, g.happy + 0.15 * dt); }
          if (g.wait <= 0) this.endPause(g);
          break;
        case 'ride': break;
      }
    }
    for (const s of this.staff) this.staffUpdate(s, dt);
  }

  needs(g, dt) {
    if (g.state === 'enter' || g.state === 'leaving') return;
    g.time += dt;
    const riding = g.state === 'ride';
    g.hunger = Math.min(100, g.hunger + 0.2 * dt);
    g.thirst = Math.min(100, g.thirst + 0.27 * dt);
    g.toilet = Math.min(100, g.toilet + 0.14 * dt);
    if (!riding && g.state !== 'sit') g.energy = Math.max(0, g.energy - (g.state === 'queue' ? 0.05 : 0.085) * dt);
    g.nausea = Math.max(0, g.nausea - 0.7 * dt);
    let dh = -0.02;
    if (g.hunger > 70) dh -= 0.08;
    if (g.thirst > 70) dh -= 0.09;
    if (g.toilet > 80) dh -= 0.14;
    if (g.energy < 15) dh -= 0.06;
    if (g.nausea > 50) dh -= 0.06;
    g.happy = clamp(g.happy + dh * dt, 0, 100);
    if (g.litterTimer > 0 && !riding) {
      g.litterTimer -= dt;
      if (g.litterTimer <= 0) this.dropLitter(g);
    }
    if (g.vomitTimer > 0 && !riding && g.state === 'walk') {
      g.vomitTimer -= dt;
      if (g.vomitTimer <= 0) {
        const k = this.tileOf(g);
        if (this.game.world.path[k] === PATH) { this.game.world.vomit[k] = Math.min(3, this.game.world.vomit[k] + 1); this.game.litterVersion++; }
        g.nausea = 10; g.happy = Math.max(0, g.happy - 12);
        g.state = 'sick'; g.wait = 2.5;
        g.think('I feel sick', 'bad', this.game);
      }
    }
  }

  tileOf(g) { return g.t < 0.5 ? g.from : g.to; }

  dropLitter(g) {
    const w = this.game.world;
    const k = this.tileOf(g);
    if (w.path[k] !== PATH) return;
    const i = ti(k), j = tj(k);
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      if (Math.abs(di) + Math.abs(dj) > 2 || !inGrid(i + di, j + dj)) continue;
      const a = w.addition[idx(i + di, j + dj)];
      if (a && a.kind === 'bin') return;              // into the bin
    }
    if (Math.random() < 0.35) return;                 // pocketed it
    if (w.litter[k] < 5) { w.litter[k]++; this.game.litterVersion++; }
  }

  // ---------- scripted walking (entering / leaving) ----------

  followScript(g, dt) {
    const tgt = g.path[0];
    const dx = tgt[0] - g.x, dz = tgt[1] - g.z;
    const d = Math.hypot(dx, dz);
    const step = 1.25 * dt;
    if (d > 1e-4) g.yaw = Math.atan2(dx, dz);
    if (d <= step) {
      g.x = tgt[0]; g.z = tgt[1];
      g.path.shift();
      if (g.state === 'enter' && g.path.length === 1) {
        // at the gate: pay to get in
        const fee = this.game.entryFee;
        if (fee > g.cash || !this.game.parkOpen) {
          g.think(this.game.parkOpen ? 'I can\'t afford to get in' : 'The park is closed', 'bad', this.game);
          this.leaveByRoad(g); return;
        }
        if (fee > 0) { g.cash -= fee; g.spent += fee; this.game.earn(fee, 'entry'); }
        this.game.stats.visitors++;
      }
      if (!g.path.length) {
        if (g.state === 'enter') {
          g.state = 'walk'; g.from = g.to = GATE_IN; g.t = 1; g.decide = 0.3;
          if (this.game.world.path[GATE_IN] !== PATH) { this.leaveByRoad(g); }
        } else this.remove(g);
      }
    } else { g.x += dx / d * step; g.z += dz / d * step; }
    g.bob += dt * 8;
  }

  leaveByRoad(g) {
    const side = Math.random() < 0.5 ? -1.5 : N + 1.5;
    g.path = [[GATE.x + 0.5 + g.lane, GATE.z + 0.5], [GATE.x + 0.5 + rnd(-0.3, 0.3), ROAD_Z + rnd(-0.3, 0.3)], [side, ROAD_Z + rnd(-0.3, 0.3)]];
    g.state = 'leaving';
    g.target = null;
    if (g.ride) this.leaveQueue(g);
  }

  // ---------- path walking ----------

  walk(g, dt) {
    const w = this.game.world;
    const speed = (g.target && g.target.type === 'exit' ? 1.2 : 0.95) * (0.7 + 0.45 * g.energy / 100);
    g.t += speed * dt;
    g.bob += dt * 9 * speed;
    if (g.t >= 1) {
      g.t = 0;
      g.from = g.to;
      if (w.path[g.from] !== PATH) { this.rescue(g); return; }
      this.arrive(g);
      if (g.state !== 'walk') return;
      g.to = this.nextTile(g);
    }
    this.place(g);
  }

  place(g) {
    const a = center(g.from), b = center(g.to);
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = g.t;
    g.x = a[0] + dx * t; g.z = a[1] + dz * t;
    if (dx || dz) {
      g.yaw = Math.atan2(dx, dz);
      g.x += -dz * g.lane; g.z += dx * g.lane;
    }
  }

  rescue(g) {
    // our path vanished: hop to the nearest footpath, or give up and go home
    const w = this.game.world;
    const k0 = this.tileOf(g);
    let best = -1, bd = 1e9;
    const ci = ti(k0), cj = tj(k0);
    for (let j = Math.max(0, cj - 6); j <= Math.min(N - 1, cj + 6); j++)
      for (let i = Math.max(0, ci - 6); i <= Math.min(N - 1, ci + 6); i++) {
        const k = idx(i, j);
        if (w.path[k] !== PATH) continue;
        const d = Math.abs(i - ci) + Math.abs(j - cj);
        if (d < bd) { bd = d; best = k; }
      }
    if (best < 0) { this.remove(g); return; }
    g.from = g.to = best; g.t = 0; g.target = null;
    this.place(g);
  }

  arrive(g) {
    const game = this.game, w = game.world;
    const k = g.from;
    // what we see on this tile
    if (w.litter[k] >= 2) { g.happy -= 0.25 * w.litter[k]; if (w.litter[k] >= 3) g.think('This path is really dirty', 'bad', game); }
    if (w.vomit[k]) { g.happy -= 2.5; g.think('Yuck — someone was sick here', 'bad', game); }
    const beauty = w.beauty[k];
    if (beauty > 0) {
      g.happy = Math.min(100, g.happy + Math.min(0.9, beauty * 0.045));
      if (beauty > 12 && Math.random() < 0.08) g.think('The scenery here is lovely', 'good', game);
    }
    // reached a destination?
    const tg = g.target;
    if (tg) {
      const f = this.fieldFor(tg);
      if (f && f[k] === 0) { this.reachTarget(g, tg, k); return; }
    }
    g.decide -= 1;
    if (!tg && g.decide <= 0) { this.choose(g); g.decide = rnd(2, 5); }
  }

  fieldFor(tg) {
    const game = this.game;
    switch (tg.type) {
      case 'ride': {
        const r = game.attraction(tg.id);
        if (!r || r.access.join < 0) return null;
        return game.world.field('ride' + r.id + ':' + r.access.join, [r.access.join]);
      }
      case 'shop': return game.shopField(tg.cat);
      case 'bench': return game.benchField();
      case 'exit': return game.world.field('exit', [GATE_IN]);
    }
    return null;
  }

  nextTile(g) {
    const w = this.game.world;
    const nbs = w.walkNeighbors(g.from, this.nb);
    if (!nbs.length) return g.from;
    if (g.target) {
      const f = this.fieldFor(g.target);
      if (f && f[g.from] > 0) {
        let best = [], bv = f[g.from];
        for (const nk of nbs) if (f[nk] >= 0 && f[nk] < bv) { bv = f[nk]; best = [nk]; } else if (f[nk] >= 0 && f[nk] === bv && bv < f[g.from]) best.push(nk);
        if (best.length) { g.lost = 0; return pick(best); }
      }
      // can't get there from here
      g.lost++;
      if (g.lost > 2) { this.giveUp(g); }
    }
    // wander: keep going, avoid turning back
    const back = g.prev;
    const fwd = [];
    for (const nk of nbs) if (nk !== back) fwd.push(nk);
    g.prev = g.from;
    if (!fwd.length) return nbs[0];
    // prefer straight ahead
    if (back !== undefined && back >= 0) {
      const di = ti(g.from) - ti(back), dj = tj(g.from) - tj(back);
      const ahead = idx(ti(g.from) + di, tj(g.from) + dj);
      if (fwd.includes(ahead) && Math.random() < 0.55) return ahead;
    }
    return pick(fwd);
  }

  giveUp(g) {
    const tg = g.target;
    g.target = null; g.lost = 0;
    if (!tg) return;
    if (tg.type === 'exit') { g.think('I\'m lost — where is the exit?', 'bad', this.game); g.happy -= 4; }
    else if (tg.type === 'ride') { const r = this.game.attraction(tg.id); g.think(`I can't find ${r ? r.name : 'that ride'}`, 'bad', this.game); g.happy -= 2; }
    else if (tg.type === 'shop') g.think(`I can't find ${tg.cat === 'toilets' ? 'the toilets' : 'anything to ' + (tg.cat === 'drinks' ? 'drink' : 'eat')}`, 'bad', this.game);
  }

  // ---------- decisions ----------

  choose(g) {
    const game = this.game;
    if (g.state !== 'walk') return;
    const k = g.from;
    // time to go home?
    if (g.happy < 18 || g.energy < 6 || g.time > g.stay || (g.cash < 1 && g.time > 60)) {
      if (g.happy < 18) g.think('I want to go home', 'bad', game);
      else if (g.cash < 1) g.think('I\'ve run out of money', 'neutral', game);
      else g.think('What a great day — time to go home', 'good', game);
      g.target = { type: 'exit' }; return;
    }
    const needs = [];
    if (g.toilet > 65) needs.push(['toilets', g.toilet]);
    if (g.thirst > 58) needs.push(['drinks', g.thirst]);
    if (g.hunger > 60) needs.push(['food', g.hunger]);
    needs.sort((a, b) => b[1] - a[1]);
    for (const [cat] of needs) {
      const f = game.shopField(cat);
      if (f && f[k] >= 0) { g.target = { type: 'shop', cat }; return; }
      g.think(cat === 'toilets' ? 'I need a toilet!' : cat === 'drinks' ? 'I\'m thirsty' : 'I\'m hungry', 'bad', game);
      g.happy -= 0.6;
    }
    if (g.energy < 25) {
      const f = game.benchField();
      if (f && f[k] >= 0 && f[k] < 25) { g.target = { type: 'bench' }; return; }
      g.think('I\'m tired — I wish there was a bench', 'bad', game);
    }
    if (!g.balloon && g.cash > 6 && Math.random() < 0.06) {
      const f = game.shopField('balloons');
      if (f && f[k] >= 0 && f[k] < 18) { g.target = { type: 'shop', cat: 'balloons' }; return; }
    }
    // pick a ride
    let best = null, bs = -1e9, reason = null;
    for (const r of game.attractions()) {
      if (r.status !== 'open' || r.broken || r.access.join < 0) continue;
      const f = this.fieldFor({ type: 'ride', id: r.id });
      if (!f || f[k] < 0) continue;
      if (r.intensity > g.iMax) { reason = reason || ['too intense', r]; continue; }
      if (r.nausea > g.nTol) { reason = reason || ['nausea', r]; continue; }
      if (r.intensity < g.iMin && r.excitement < 4.5) { reason = reason || ['boring', r]; continue; }
      if (r.price > g.cash) { reason = ['cash', r]; continue; }
      const value = r.value();
      if (r.price > value * 1.6 + 0.5) { reason = ['expensive', r]; continue; }
      if (r.queue.length >= r.queueCap) { reason = reason || ['queue', r]; r.queueFull?.(); continue; }
      const ridden = g.rides.get(r.id) || 0;
      const s = r.excitement * 1.1 + Math.random() * 2.5 - f[k] * 0.035 - ridden * 2.2 - r.queue.length * 0.08;
      if (s > bs) { bs = s; best = r; }
    }
    if (best) { g.target = { type: 'ride', id: best.id }; return; }
    if (reason && Math.random() < 0.5) {
      const r = reason[1];
      const txt = {
        'too intense': `${r.name} looks too intense for me`,
        nausea: `Just looking at ${r.name} makes me feel sick`,
        boring: `I want to go on something more thrilling than ${r.name}`,
        cash: `I can't afford ${r.name}`,
        expensive: `I'm not paying that much to go on ${r.name}`,
        queue: `The queue for ${r.name} is too long`,
      }[reason[0]];
      g.think(txt, 'bad', game);
      g.happy -= 0.8;
    } else if (!game.attractionCount() || Math.random() < 0.1) {
      g.think('There\'s nothing to do here', 'bad', game);
      g.happy -= 1.2;
    }
  }

  reachTarget(g, tg, k) {
    const game = this.game;
    g.target = null;
    if (tg.type === 'exit') { this.leaveByRoad(g); return; }
    if (tg.type === 'ride') {
      const r = game.attraction(tg.id);
      if (!r || r.status !== 'open' || r.broken) { g.think(r ? `${r.name} isn't running` : 'Where did that ride go?', 'bad', game); return; }
      if (r.queue.length >= r.queueCap) { g.think(`The queue for ${r.name} is too long`, 'bad', game); return; }
      this.joinQueue(g, r);
      return;
    }
    if (tg.type === 'shop') {
      const shop = game.shopAt(k, tg.cat);
      if (!shop) return;
      if (shop.price > g.cash) { g.think(`I can't afford the ${shop.name}`, 'bad', game); return; }
      if (shop.price > shop.fairPrice() * 1.7 + 0.3) { g.think(`The ${shop.name} is too expensive`, 'bad', game); g.happy -= 2; return; }
      shop.serve(g);
      g.state = 'shop'; g.wait = shop.kind === 'toilets' ? 3 : 1.6;
      g.yaw = Math.atan2(shop.cx - g.x, shop.cz - g.z);
      return;
    }
    if (tg.type === 'bench') {
      const taken = this.sitting.get(k) || 0;
      const a = game.world.addition[k];
      if (!a || a.kind !== 'bench' || taken >= 2) return;
      this.sitting.set(k, taken + 1);
      g.state = 'sit'; g.wait = rnd(8, 14); g.benchK = k;
      const side = DIRS[a.side];
      const along = taken ? 0.18 : -0.18;
      g.x = ti(k) + 0.5 + side[0] * 0.36 - side[1] * along;
      g.z = tj(k) + 0.5 + side[1] * 0.36 + side[0] * along;
      g.yaw = Math.atan2(-side[0], -side[1]);
    }
  }

  endPause(g) {
    if (g.state === 'sit') {
      const n = (this.sitting.get(g.benchK) || 1) - 1;
      if (n > 0) this.sitting.set(g.benchK, n); else this.sitting.delete(g.benchK);
      g.think('That was a nice rest', 'good', this.game);
    }
    g.state = 'walk';
    g.to = g.from; g.t = 1;
    this.place(g);
  }

  // ---------- queues ----------

  joinQueue(g, r) {
    g.state = 'queue';
    g.ride = r;
    g.qd = r.queueLen;
    g.wait = 0;
    r.queue.push(g);
  }

  leaveQueue(g) {
    const r = g.ride;
    if (r) { const i = r.queue.indexOf(g); if (i >= 0) r.queue.splice(i, 1); }
    g.ride = null;
  }

  queueing(g, dt) {
    const r = g.ride;
    if (!r || r.removed) { g.ride = null; this.toJoin(g, null); return; }
    const pos = r.queue.indexOf(g);
    const want = 0.32 + pos * 0.36;
    if (g.qd > want) { g.qd = Math.max(want, g.qd - 0.75 * dt); g.bob += dt * 7; }
    g.wait += dt;
    const p = r.queuePoint(g.qd, g.lane * 0.5);
    if (p) { g.x = p[0]; g.z = p[1]; g.yaw = p[2]; }
    if (g.wait > 25 && Math.random() < dt * 0.05) g.happy -= 1;
    if (g.wait > 40 && Math.random() < dt * 0.03) g.think(`I've been queuing for ${r.name} for ages`, 'bad', this.game);
    if (r.broken && g.wait > 8 && Math.random() < dt * 0.25) {
      g.think(`${r.name} has broken down — I'm leaving the queue`, 'bad', this.game);
      g.happy -= 3;
      this.leaveQueue(g); this.toJoin(g, r);
    } else if (g.wait > 150 || (r.status !== 'open' && Math.random() < dt)) {
      this.leaveQueue(g); this.toJoin(g, r); g.happy -= 4;
    }
  }

  // put a guest back on the footpath at a ride's queue join (or its exit)
  toJoin(g, r, exit = false) {
    let k = -1;
    if (r) k = exit ? r.access.exitJoin : r.access.join;
    if (k < 0 && r) k = r.access.join >= 0 ? r.access.join : r.access.exitJoin;
    g.state = 'walk'; g.target = null; g.ride = null;
    if (k < 0) { g.from = g.to = this.tileOf(g); this.rescue(g); return; }
    g.from = g.to = k; g.t = 1; g.prev = -1;
    this.place(g);
  }

  // ---------- rides call these ----------

  boarded(g, r) {
    g.state = 'ride';
    g.ride = r;
  }

  finishedRide(g, r) {
    const game = this.game;
    g.rides.set(r.id, (g.rides.get(r.id) || 0) + 1);
    g.ride = null;
    const E = r.excitement, I = r.intensity, Nn = r.nausea;
    let joy = 3 + E * 1.7;
    if (I > g.iMax - 0.5) joy -= 3;
    const value = r.value();
    if (r.price <= value * 0.6) { joy += 1.5; if (Math.random() < 0.15) g.think(`${r.name} is good value`, 'good', game); }
    else if (r.price > value * 1.25) joy -= 2;
    g.happy = clamp(g.happy + joy, 0, 100);
    g.nausea = clamp(g.nausea + Nn * 9 + (Math.random() * 10), 0, 100);
    g.energy = Math.max(0, g.energy - 4);
    if (g.nausea > 45 + g.nTol * 5 && Math.random() < 0.55) g.vomitTimer = rnd(2, 8);
    else if (E > 5.5) g.think(`${r.name} was amazing!`, 'good', game);
    else if (E > 3) g.think(`${r.name} was fun`, 'good', game);
    else g.think(`${r.name} was nice`, 'good', game);
    // step out of the exit
    const k = r.access.exitJoin;
    if (k >= 0 && r.exitTile >= 0) {
      g.state = 'walk'; g.from = r.exitTile; g.to = k; g.t = 0.2; g.prev = r.exitTile; g.target = null;
      g.decide = rnd(0, 2);
      this.place(g);
    } else this.toJoin(g, r, true);
  }

  // ---------- staff ----------

  staffUpdate(s, dt) {
    const game = this.game, w = game.world;
    if (s.state === 'work') {
      s.work -= dt;
      s.bob += dt * 4;
      if (s.work <= 0) {
        s.state = 'walk';
        if (s.kind === 'handyman') {
          const k = s.from;
          if (w.litter[k] || w.vomit[k]) { s.swept += w.litter[k] + w.vomit[k]; w.litter[k] = 0; w.vomit[k] = 0; game.litterVersion++; }
        } else if (s.kind === 'mechanic' && s.task) {
          const r = game.attraction(s.task);
          if (r && r.broken) { r.fix(); s.fixed++; }
          s.task = null;
        }
      }
      return;
    }
    if (s.kind === 'entertainer') {
      s.cheer = (s.cheer || 0) - dt;
      if (s.cheer <= 0) {
        s.cheer = 1;
        for (const g of this.guests) {
          if (g.state === 'enter' || g.state === 'leaving' || g.state === 'ride') continue;
          if (Math.abs(g.x - s.x) + Math.abs(g.z - s.z) < 3) {
            g.happy = Math.min(100, g.happy + 0.6);
            if (Math.random() < 0.02) g.think('The entertainer made me laugh', 'good', game);
            s.cheered++;
          }
        }
      }
    }
    const speed = s.kind === 'handyman' ? 1.1 : 0.95;
    s.t += speed * dt;
    s.bob += dt * 9;
    if (s.t >= 1) {
      s.t = 0;
      s.from = s.to;
      if (w.path[s.from] !== PATH) { this.rescue(s); return; }
      // jobs on arrival
      if (s.kind === 'handyman' && (w.litter[s.from] || w.vomit[s.from])) { s.state = 'work'; s.work = 1.0; this.place(s); return; }
      if (s.kind === 'mechanic') {
        if (s.task) {
          const r = game.attraction(s.task);
          if (!r || !r.broken) s.task = null;
          else if (s.from === r.access.exitJoin || s.from === r.access.join) { s.state = 'work'; s.work = 4; this.place(s); return; }
        }
        if (!s.task) {
          const r = game.brokenRideNeeding(s);
          if (r) { s.task = r.id; r.mechanic = s.id; }
        }
      }
      s.to = this.staffNext(s);
    }
    this.place(s);
  }

  staffNext(s) {
    const game = this.game, w = game.world;
    const nbs = w.walkNeighbors(s.from, this.nb);
    if (!nbs.length) return s.from;
    if (s.kind === 'mechanic' && s.task) {
      const r = game.attraction(s.task);
      if (r) {
        const tgt = r.access.exitJoin >= 0 ? r.access.exitJoin : r.access.join;
        const f = w.field('ride' + r.id + 'x:' + tgt, [tgt]);
        let best = -1, bv = f[s.from];
        for (const nk of nbs) if (f[nk] >= 0 && f[nk] < bv) { bv = f[nk]; best = nk; }
        if (best >= 0) return best;
      }
    }
    if (s.kind === 'handyman') {
      // head for nearby mess
      let best = -1, bv = 0;
      for (const nk of nbs) { const m = w.litter[nk] + w.vomit[nk] * 3; if (m > bv) { bv = m; best = nk; } }
      if (best >= 0) return best;
      const f = game.messField();
      if (f && f[s.from] > 0 && f[s.from] < 20) {
        let b2 = -1, v2 = f[s.from];
        for (const nk of nbs) if (f[nk] >= 0 && f[nk] < v2) { v2 = f[nk]; b2 = nk; }
        if (b2 >= 0) return b2;
      }
    }
    const fwd = nbs.filter(k => k !== s.prev);
    s.prev = s.from;
    return fwd.length ? pick(fwd) : nbs[0];
  }

  // ---------- save / load ----------

  serialize() {
    const keep = ['name', 'shirt', 'pants', 'skin', 'happy', 'hunger', 'thirst', 'toilet', 'energy', 'nausea', 'cash', 'spent',
      'iMax', 'iMin', 'nTol', 'stay', 'time', 'balloon', 'lane', 'from', 'to', 't'];
    const guests = [];
    for (const g of this.guests) {
      if (g.state === 'enter' || g.state === 'leaving' || g.state === 'gone') continue;
      const o = {};
      for (const k of keep) o[k] = g[k];
      if (g.state !== 'walk' && g.state !== 'shop') {
        const r = g.ride;
        const k = r ? (r.access.join >= 0 ? r.access.join : r.access.exitJoin) : this.tileOf(g);
        if (k < 0) continue;
        o.from = o.to = k; o.t = 0;
      }
      o.rides = [...g.rides];
      guests.push(o);
    }
    const staff = this.staff.map(s => ({ kind: s.kind, name: s.name, from: s.from, to: s.to, t: s.t, swept: s.swept, fixed: s.fixed }));
    return { guests, staff };
  }

  load(data) {
    this.guests = []; this.staff = []; this.sitting.clear();
    for (const o of data.guests || []) {
      const g = new Guest();
      Object.assign(g, o);
      g.rides = new Map(o.rides || []);
      g.state = 'walk'; g.target = null; g.thoughts = [];
      this.place(g);
      this.guests.push(g);
    }
    for (const o of data.staff || []) {
      const s = new Staff(o.kind);
      Object.assign(s, o);
      this.place(s);
      this.staff.push(s);
    }
  }
}

export { BALLOONS };
