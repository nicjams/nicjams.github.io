// main.js — Rollback: a marble-chain shooter.
//
// Each track holds a chain made of segments, rear to front. Inside a segment the
// marbles touch, so marble k sits at seg.s + k·D along the track. Only the
// rearmost segment is pushed; segments ahead of a gap sit still, unless the
// marbles either side of the gap share a colour, in which case the front
// segment rolls back to close it, and a match on contact scores a combo.
//
// Shots travel along the ground in small steps and can bounce off walls,
// cushions and spinners, pass through portals, collect gems, and stop on tunnel
// roofs. Marbles up on a bridge or high in a jump are out of their reach. The
// aiming guide runs the very same step function on a ghost shot.
//
// All of this happens on a flat 1000 × 700 board; view.js shows it in 3D.

import { BW, BH, D, R, REACH, buildPath } from './paths.js';
import { LEVELS, ENVS } from './levels.js';
import { Sound } from './audio.js';
import * as P from './render.js';
import * as V from './view.js';

const { PALETTE } = P;
const SHOT_R = R * 0.8;
const POWERS = {
  slow: { label: 'Slow', time: 6 },
  reverse: { label: 'Reverse', time: 2.6 },
  bomb: { label: 'Burst', time: 0 },
  aim: { label: 'Sharp shot', time: 9 },
};

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const frame = $('frame');
const sound = new Sound();

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (n) => Math.floor(Math.random() * n);

// ---- state ------------------------------------------------------------------

const G = {
  state: 'menu',            // menu | play | paused | losing | failed | clear
  li: 0, level: null, env: ENVS.paper,
  tracks: [], shots: [], gems: [],
  walls: [], spinners: [], portals: [], wallList: [],
  shooter: { x: 500, y: 350 }, ammo: [0, 1], aim: -Math.PI / 2, cooldown: 0,
  colors: 4, fx: { slow: 0, reverse: 0, aim: 0 },
  specialTimer: 8, gemTimer: 6, t: 0, shake: 0,
  score: 0, maxCombo: 0, streak: 0, symbols: true,
};
let progress = { best: {}, cleared: {} };
try {
  progress = JSON.parse(localStorage.getItem('rollback.progress')) || progress;
  G.symbols = localStorage.getItem('rollback.symbols') !== '0';
} catch (e) {}
const saveProgress = () => { try { localStorage.setItem('rollback.progress', JSON.stringify(progress)); } catch (e) {} };

// ---- sizing ---------------------------------------------------------------------

function resize() {
  const w = Math.max(50, frame.clientWidth), h = Math.max(50, frame.clientHeight);
  V.resize(w, h);
}

// ---- level setup ----------------------------------------------------------------

function genChain(count) {
  const out = [];
  let run = 0;
  for (let i = 0; i < count; i++) {
    let c = i > 0 && Math.random() < 0.42 ? out[i - 1] : randInt(G.colors);
    if (i > 0 && c === out[i - 1] && run >= 2) {
      do c = randInt(G.colors); while (c === out[i - 1]);
    }
    run = i > 0 && c === out[i - 1] ? run + 1 : 1;
    out.push(c);
  }
  return out.map((c) => ({ c, off: 0, sp: null, fly: null, check: false, bonus: null, seed: Math.random() }));
}

function setupLevel(li, { parked = false } = {}) {
  const L = LEVELS[li];
  G.li = li;
  G.level = L;
  G.env = ENVS[L.env];
  G.colors = L.colors;
  G.shooter = { ...L.shooter };
  G.tracks = L.tracks.map((td) => {
    const path = buildPath(td);
    const balls = genChain(parked ? Math.round(td.count * 0.7) : td.count);
    const s = parked ? path.L * 0.06 : -(balls.length - 1) * D;
    return {
      path, segs: [{ s, v: 0, balls, combo: 0 }], total: balls.length,
      rollIn: !parked, rollEnd: path.L * 0.2, delay: td.delay || 0, chainV: L.speed,
    };
  });
  G.walls = (L.walls || []).map(([[x1, y1], [x2, y2]]) => ({ x1, y1, x2, y2, flash: 0 }));
  for (const side of L.cushions || []) {
    const e = { left: [0, 0, 0, BH], right: [BW, 0, BW, BH], top: [0, 0, BW, 0], bottom: [0, BH, BW, BH] }[side];
    G.walls.push({ x1: e[0], y1: e[1], x2: e[2], y2: e[3], flash: 0, edge: true });
  }
  G.spinners = (L.spinners || []).map((s, i) => ({ ...s, phase: i * 0.8, flash: 0 }));
  G.portals = L.portals || [];
  G.shots = []; G.gems = [];
  G.fx = { slow: 0, reverse: 0, aim: 0 };
  G.specialTimer = rand(7, 10);
  G.gemTimer = rand(5, 8);
  G.score = 0; G.maxCombo = 0; G.streak = 0;
  $('floats').innerHTML = '';
  G.ammo = [pickAmmo(), pickAmmo()];
  const first = G.tracks[0].path.at(G.tracks[0].path.L * 0.25);
  G.aim = Math.atan2(first.y - G.shooter.y, first.x - G.shooter.x);
  updateWallList();
  V.loadLevel(G);
}

function startLevel(li) {
  sound.unlock();
  setupLevel(li);
  G.state = 'play';
  hideAll();
  banner(`Level ${li + 1}`, G.level.name, G.level.tags.join(' · '));
  hud();
}

// ---- chain helpers --------------------------------------------------------------

const ballS = (seg, k) => seg.s + k * D - seg.balls[k].off;

// where a marble is: board position, and h, the height of its centre
function ballXY(tr, seg, k) {
  const b = seg.balls[k];
  const s = ballS(seg, k);
  const p = tr.path.at(s);
  const h = R + 1 + tr.path.alt(s) + tr.path.lift(s);
  if (b.fly) {
    const u = 1 - (1 - b.fly.t) ** 2;
    return { x: b.fly.x + (p.x - b.fly.x) * u, y: b.fly.y + (p.y - b.fly.y) * u, h: R + 1 + (h - R - 1) * u, s };
  }
  return { x: p.x, y: p.y, h, s };
}

function headS(tr) {
  const last = tr.segs[tr.segs.length - 1];
  return last ? last.s + (last.balls.length - 1) * D : -Infinity;
}

function forEachBall(fn) {
  for (const tr of G.tracks) for (const sg of tr.segs) sg.balls.forEach((b, k) => fn(tr, sg, b, k));
}

function presentColors() {
  const set = new Set();
  forEachBall((tr, sg, b) => set.add(b.c));
  return set;
}
function pickAmmo() {
  const set = [...presentColors()];
  return set.length ? set[randInt(set.length)] : randInt(G.colors);
}
function fixAmmo() {
  const set = presentColors();
  if (!set.size) return;
  for (let i = 0; i < 2; i++) if (!set.has(G.ammo[i])) G.ammo[i] = pickAmmo();
}

function removeBalls(tr, dead, combo) {
  const out = [];
  for (const sg of tr.segs) {
    let cur = null, first = true, afterGap = false;
    sg.balls.forEach((b, k) => {
      if (dead.has(b)) { cur = null; afterGap = true; return; }
      if (!cur) {
        cur = { s: sg.s + k * D, v: first ? sg.v : 0, balls: [], combo: afterGap ? combo : sg.combo || 0 };
        first = false;
        out.push(cur);
      }
      cur.balls.push(b);
    });
  }
  tr.segs = out;
}

function matchAt(tr, seg, idx, combo) {
  const bs = seg.balls;
  if (!bs[idx] || bs[idx].fly) return false;
  const c = bs[idx].c;
  let a = idx, b = idx;
  while (a > 0 && bs[a - 1].c === c && !bs[a - 1].fly) a--;
  while (b < bs.length - 1 && bs[b + 1].c === c && !bs[b + 1].fly) b++;
  if (b - a + 1 < 3) return false;

  const dead = new Set(bs.slice(a, b + 1));
  const mid = ballXY(tr, seg, Math.round((a + b) / 2));
  const powers = [];
  let bonus = null;
  for (let i = a; i <= b; i++) {
    if (bs[i].sp) powers.push({ type: bs[i].sp.type, at: ballXY(tr, seg, i) });
    if (bs[i].bonus) bonus = bs[i].bonus;
  }
  for (const p of powers) {
    if (p.type !== 'bomb') continue;
    forEachBall((t2, sg, ball, k) => {
      const q = ballXY(t2, sg, k);
      if (q.s >= 0 && Math.hypot(q.x - p.at.x, q.y - p.at.y) < 115) dead.add(ball);
    });
  }
  forEachBall((t2, sg, ball, k) => {
    if (!dead.has(ball)) return;
    const xy = ballXY(t2, sg, k);
    V.burst(xy.x, xy.y, xy.h, PALETTE[ball.c].hex, combo);
  });

  let pts = dead.size * 10 * (combo + 1) + (combo > 0 ? 50 * combo : 0);
  const notes = [];
  if (bonus) {
    if (bonus.bank) { pts += 60 * bonus.bank; notes.push(bonus.bank > 1 ? `Bank shot ×${bonus.bank}` : 'Bank shot'); }
    if (bonus.portal) { pts += 80; notes.push('Through the portal'); }
    if (bonus.air) { pts += 120; notes.push('Mid-air'); }
  }
  addScore(pts);
  floatText(mid, '+' + pts, 'pts');
  notes.forEach((n, i) => floatText(mid, n, 'note', i + 1));
  if (combo > 0) {
    G.maxCombo = Math.max(G.maxCombo, combo + 1);
    bigText(`Combo ×${combo + 1}`);
    flash(Math.min(0.4, 0.14 + combo * 0.07));
    G.shake = Math.min(0.4, 0.12 + combo * 0.07);
  }
  sound.pop(dead.size, combo);

  for (const t2 of G.tracks) removeBalls(t2, dead, combo);
  for (const p of powers) triggerPower(p.type, p.at);
  fixAmmo();
  return true;
}

function triggerPower(type, at) {
  floatText(at, POWERS[type].label, 'note', 2);
  if (type === 'bomb') { sound.boom(); G.shake = 0.4; flash(0.35); return; }
  sound.power();
  G.fx[type] = POWERS[type].time;
}

function addScore(n) { G.score += n; hud(); }

// ---- simulation -------------------------------------------------------------------

function update(dt) {
  G.t += dt;
  for (const k in G.fx) G.fx[k] = Math.max(0, G.fx[k] - dt);
  G.cooldown = Math.max(0, G.cooldown - dt);
  G.shake = Math.max(0, G.shake - dt);
  for (const w of G.walls) w.flash = Math.max(0, w.flash - dt * 3);
  for (const s of G.spinners) s.flash = Math.max(0, s.flash - dt * 3);
  updateWallList();

  if (G.state === 'play' || G.state === 'losing') {
    for (const tr of G.tracks) stepChain(tr, dt);
    if (G.state === 'play' || G.state === 'losing') settle(dt);
    stepShots(dt);
    stepSpecials(dt);
    stepGems(dt);
  }
}

function updateWallList() {
  G.wallList = G.walls.slice();
  for (const s of G.spinners) {
    const a = s.phase + G.t * s.speed, c = Math.cos(a) * s.len, n = Math.sin(a) * s.len;
    G.wallList.push({ x1: s.x - c, y1: s.y - n, x2: s.x + c, y2: s.y + n, owner: s });
  }
}

function stepChain(tr, dt) {
  const segs = tr.segs;
  const L = tr.path.L;
  const losing = G.state === 'losing';
  const head = headS(tr);
  let target = tr.chainV;
  if (tr.delay > 0) { tr.delay -= dt; target = 0; }
  else if (tr.rollIn) {
    const rem = tr.rollEnd - head;
    if (rem <= 0) tr.rollIn = false;
    else target = tr.chainV + (360 - tr.chainV) * Math.min(1, rem / 260);
  }
  if (!tr.rollIn && tr.delay <= 0) {
    const near = clamp((head - (L - 420)) / 420, 0, 1);
    target *= 1 - 0.45 * near;
    if (G.fx.slow) target *= 0.35;
    if (G.fx.reverse) target = -Math.max(110, tr.chainV * 2.4);
  }

  segs.forEach((sg, i) => {
    if (losing) { sg.v = Math.max(260, Math.min(1000, sg.v + 1600 * dt)); return; }
    if (i === 0) {
      const acc = sg.v < target ? 520 : 700;
      sg.v += clamp(target - sg.v, -acc * dt, acc * dt);
    } else {
      const rear = segs[i - 1];
      if (rear.balls[rear.balls.length - 1].c === sg.balls[0].c) sg.v = Math.max(-620, Math.min(sg.v, 0) - 1900 * dt);
      else sg.v = 0;
    }
  });
  for (const sg of segs) sg.s += sg.v * dt;

  for (let i = 0, guard = 0; i < tr.segs.length - 1 && guard < 100; guard++) {
    const a = tr.segs[i], b = tr.segs[i + 1];
    if (a.s + a.balls.length * D < b.s - 0.01) { i++; continue; }
    const pulled = b.v < 0;
    const j = a.balls.length;
    b.balls.forEach((ball, k) => { ball.off = a.s + (j + k) * D - (b.s + k * D - ball.off); });
    a.balls.push(...b.balls);
    tr.segs.splice(i + 1, 1);
    if (pulled && !losing) {
      sound.clack();
      const combo = (b.combo || 0) + 1;
      // the impact knocks the pushed end of the chain back a little
      if (matchAt(tr, a, j, combo) && i === 0 && tr.segs[0]) tr.segs[0].v = Math.min(tr.segs[0].v, -90 - 45 * combo);
      i = 0;
    }
  }

  if (losing) {
    for (let i = tr.segs.length - 1; i >= 0; i--) {
      const sg = tr.segs[i];
      while (sg.balls.length && sg.s + (sg.balls.length - 1) * D > L) sg.balls.pop();
      if (!sg.balls.length) tr.segs.splice(i, 1);
    }
  }
}

function settle(dt) {
  const decay = Math.exp(-dt * 16);
  for (const tr of G.tracks) for (const sg of tr.segs) for (const b of sg.balls) {
    b.off *= decay;
    if (Math.abs(b.off) < 0.05) b.off = 0;
    if (b.fly && (b.fly.t += dt / 0.09) >= 1) b.fly = null;
  }
  // a marble that has just landed looks for a match
  outer: for (const tr of G.tracks) for (const sg of tr.segs) {
    for (let k = 0; k < sg.balls.length; k++) {
      const b = sg.balls[k];
      if (b.check && !b.fly) {
        b.check = false;
        if (matchAt(tr, sg, k, 0)) {
          G.streak++;
          if (G.streak >= 3) { const bonus = 20 * G.streak; addScore(bonus); floatText({ x: G.shooter.x, y: G.shooter.y, h: 70 }, `Streak ${G.streak}  +${bonus}`, 'note'); }
        } else { G.streak = 0; sound.land(); }
        b.bonus = null;
        break outer;
      }
    }
  }

  if (G.state === 'losing') {
    if (G.tracks.every((tr) => !tr.segs.length)) levelFailed();
    return;
  }
  if (G.tracks.every((tr) => !tr.segs.length)) { levelClear(); return; }
  if (G.tracks.some((tr) => headS(tr) >= tr.path.L - R)) {
    G.state = 'losing';
    G.shots = [];
    sound.lose();
  }
}

// ---- shots ------------------------------------------------------------------------

// Move a shot one short step: bounce off walls, pass through portals.
// live = false for the aiming ghost, which only records where it turns.
function moveShot(p, ds, live) {
  p.x += p.dx * ds;
  p.y += p.dy * ds;
  p.dist += ds;
  for (const w of G.wallList) {
    const ex = w.x2 - w.x1, ey = w.y2 - w.y1;
    const len2 = ex * ex + ey * ey || 1;
    const u = clamp(((p.x - w.x1) * ex + (p.y - w.y1) * ey) / len2, 0, 1);
    const cx = w.x1 + ex * u, cy = w.y1 + ey * u;
    const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
    const rad = w.edge ? SHOT_R : SHOT_R + 4.5;
    if (d < rad && d > 0.0001) {
      const nx = dx / d, ny = dy / d, dot = p.dx * nx + p.dy * ny;
      if (dot < 0) {
        p.dx -= 2 * dot * nx;
        p.dy -= 2 * dot * ny;
        p.x = cx + nx * rad;
        p.y = cy + ny * rad;
        p.bounces++;
        if (live) {
          (w.owner || w).flash = 1;
          sound.bounce();
          V.sparks(p.x, p.y, R, '#ffffff', 6);
        } else p.marks.push({ x: p.x, y: p.y });
      }
    }
  }
  G.portals.forEach((pair) => {
    for (let e = 0; e < 2; e++) {
      const a = pair[e], b = pair[1 - e];
      if (p.lock === a) { if (Math.hypot(p.x - a.x, p.y - a.y) > 34) p.lock = null; continue; }
      if (Math.hypot(p.x - a.x, p.y - a.y) < 18) {
        const turn = ((b.a - a.a) * Math.PI) / 180 + Math.PI;
        const c = Math.cos(turn), s = Math.sin(turn);
        const ndx = p.dx * c - p.dy * s, ndy = p.dx * s + p.dy * c;
        if (!live) p.marks.push({ x: a.x, y: a.y, cut: true });
        p.dx = ndx; p.dy = ndy;
        p.x = b.x + ndx * 2;
        p.y = b.y + ndy * 2;
        p.lock = b;
        p.portals++;
        if (live) { sound.portal(); V.sparks(a.x, a.y, 30, P.PORTAL_COLORS[G.portals.indexOf(pair) % 2], 12); V.sparks(b.x, b.y, 30, P.PORTAL_COLORS[G.portals.indexOf(pair) % 2], 12); }
        else p.marks.push({ x: p.x, y: p.y, start: true });
        return;
      }
    }
  });
}

function hitTest(x, y) {
  let best = null, bestD = (D * 0.92) ** 2;
  for (const tr of G.tracks) for (const sg of tr.segs) sg.balls.forEach((b, k) => {
    const s = ballS(sg, k);
    if (s < R * 0.5 || s > tr.path.L || tr.path.hidden(s)) return;
    const p = ballXY(tr, sg, k);
    if (p.h - R > REACH && !b.fly) return;   // up on a bridge or high in a jump
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) { bestD = d; best = { tr, sg, k, s, air: tr.path.lift(s) > 5 }; }
  });
  return best;
}

function roofHit(x, y) {
  for (const tr of G.tracks) for (const q of tr.path.roof) {
    if (Math.abs(q.x - x) < 30 && Math.abs(q.y - y) < 30 && Math.hypot(q.x - x, q.y - y) < R + 11) return true;
  }
  return false;
}

const outOfBoard = (p) => p.x < -40 || p.x > BW + 40 || p.y < -40 || p.y > BH + 40;

function newShot(ghost) {
  const sh = G.shooter, dx = Math.cos(G.aim), dy = Math.sin(G.aim);
  return { x: sh.x + dx * 46, y: sh.y + dy * 46, dx, dy, dist: 0, bounces: 0, portals: 0, lock: null, marks: [], c: G.ammo[0], ghost };
}

function shoot() {
  if (G.state !== 'play' || G.cooldown > 0) return;
  const p = newShot(false);
  p.speed = G.fx.aim ? 2000 : 1200;
  G.shots.push(p);
  G.ammo = [G.ammo[1], pickAmmo()];
  G.cooldown = 0.16;
  sound.shoot();
}

function swap() {
  if (G.state !== 'play') return;
  G.ammo = [G.ammo[1], G.ammo[0]];
  sound.swap();
}

function stepShots(dt) {
  for (let i = G.shots.length - 1; i >= 0; i--) {
    const p = G.shots[i];
    const total = p.speed * dt;
    const steps = Math.ceil(total / 6);
    let gone = false;
    for (let n = 0; n < steps && !gone; n++) {
      moveShot(p, total / steps, true);
      // gems are collected by passing through
      for (let g = G.gems.length - 1; g >= 0; g--) {
        const gem = G.gems[g];
        if (Math.hypot(gem.x - p.x, gem.y - p.y) < 26) {
          const pts = 150 * (1 + (p.bounces || p.portals ? 1 : 0));
          addScore(pts);
          floatText({ x: gem.x, y: gem.y, h: 40 }, `Gem +${pts}`, 'gem');
          V.sparks(gem.x, gem.y, 26, '#ffd34d', 18);
          sound.gem();
          G.gems.splice(g, 1);
        }
      }
      const hit = hitTest(p.x, p.y);
      if (hit) {
        const { tr, sg, k, s, air } = hit;
        const at = tr.path.at(s), tan = tr.path.tan(s);
        const idx = (p.x - at.x) * tan.x + (p.y - at.y) * tan.y > 0 ? k + 1 : k;
        for (let j = idx; j < sg.balls.length; j++) sg.balls[j].off += D;
        const bonus = (p.bounces || p.portals || air) ? { bank: p.bounces, portal: p.portals, air } : null;
        sg.balls.splice(idx, 0, { c: p.c, off: 0, sp: null, fly: { x: p.x, y: p.y, t: 0 }, check: true, bonus, seed: Math.random() });
        gone = true;
      } else if (roofHit(p.x, p.y)) {
        V.sparks(p.x, p.y, R, PALETTE[p.c].hex, 12);
        sound.thud();
        G.streak = 0;
        gone = true;
      } else if (outOfBoard(p) || p.dist > 4000) {
        G.streak = 0;
        gone = true;
      }
    }
    if (!gone) V.trail(p.x, p.y, R, PALETTE[p.c].hex);
    if (gone) G.shots.splice(i, 1);
  }
}

// Where would a shot go? Follow a ghost through bounces and portals.
function aimGuide() {
  const p = newShot(true);
  const lines = [[{ x: p.x, y: p.y }]];
  const maxLen = G.fx.aim ? 2600 : 1150;
  let end = null;
  while (p.dist < maxLen) {
    const before = p.marks.length;
    moveShot(p, 6, false);
    for (let m = before; m < p.marks.length; m++) {
      const mk = p.marks[m];
      if (mk.start) lines.push([{ x: mk.x, y: mk.y }]);
      else lines[lines.length - 1].push({ x: mk.x, y: mk.y, bounce: !mk.cut });
    }
    const hit = hitTest(p.x, p.y);
    if (hit) { end = { x: p.x, y: p.y, kind: 'ball' }; break; }
    if (roofHit(p.x, p.y)) { end = { x: p.x, y: p.y, kind: 'roof' }; break; }
    if (outOfBoard(p)) break;
  }
  lines[lines.length - 1].push({ x: p.x, y: p.y });
  return { lines, end, maxLen };
}

// ---- specials & gems -------------------------------------------------------------------

function stepSpecials(dt) {
  if (G.state !== 'play') return;
  forEachBall((tr, sg, b) => { if (b.sp && (b.sp.t -= dt) <= 0) b.sp = null; });
  G.specialTimer -= dt;
  if (G.specialTimer > 0 || G.tracks.some((t) => t.rollIn)) return;
  G.specialTimer = rand(9, 14);
  const pool = [];
  forEachBall((tr, sg, b, k) => {
    const s = ballS(sg, k);
    if (!b.sp && s > tr.path.L * 0.08 && s < tr.path.L * 0.8 && !tr.path.hidden(s)) pool.push(b);
  });
  if (!pool.length) return;
  const types = Object.keys(POWERS);
  pool[randInt(pool.length)].sp = { type: types[randInt(types.length)], t: 11 };
}

function stepGems(dt) {
  for (let i = G.gems.length - 1; i >= 0; i--) if ((G.gems[i].t += dt) >= G.gems[i].life) G.gems.splice(i, 1);
  if (G.state !== 'play' || (G.gemTimer -= dt) > 0 || G.gems.length >= 2) return;
  G.gemTimer = rand(7, 12);
  for (let tries = 0; tries < 60; tries++) {
    const x = rand(50, BW - 50), y = rand(50, BH - 50);
    if (Math.hypot(x - G.shooter.x, y - G.shooter.y) < 110) continue;
    if (G.tracks.some((tr) => tr.path.coarse.some((q) => Math.abs(q.x - x) < 52 && Math.abs(q.y - y) < 52))) continue;
    if (G.portals.some((pair) => pair.some((q) => Math.hypot(q.x - x, q.y - y) < 60))) continue;
    if (G.wallList.some((w) => segDist(x, y, w) < 34)) continue;
    G.gems.push({ x, y, t: 0, life: 10 });
    return;
  }
}
function segDist(x, y, w) {
  const ex = w.x2 - w.x1, ey = w.y2 - w.y1, len2 = ex * ex + ey * ey || 1;
  const u = clamp(((x - w.x1) * ex + (y - w.y1) * ey) / len2, 0, 1);
  return Math.hypot(x - w.x1 - ex * u, y - w.y1 - ey * u);
}

// ---- words on screen ----------------------------------------------------------------

// at: a board point {x, y, h}. row stacks several notes above one another.
function floatText(at, text, kind, row = 0) {
  const p = V.project(at.x, at.y, (at.h || R) + 20);
  const el = document.createElement('span');
  el.className = 'float ' + kind;
  el.textContent = text;
  el.style.left = clamp(p.x, 60, frame.clientWidth - 60) + 'px';
  el.style.top = clamp(p.y - row * 24, 24, frame.clientHeight - 20) + 'px';
  el.addEventListener('animationend', () => el.remove());
  $('floats').append(el);
}
function bigText(text) {
  const el = $('big');
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
function flash(amount) {
  const el = $('flash');
  el.style.setProperty('--amount', amount);
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

// ---- drawing ------------------------------------------------------------------------

// Hand the 3D view everything that moves.
function draw(dt = 0) {
  const items = [], warn = [];
  for (const tr of G.tracks) {
    const L = tr.path.L;
    warn.push(clamp((headS(tr) - (L - 600)) / 600, 0, 1));
    for (const sg of tr.segs) sg.balls.forEach((b, k) => {
      const s = ballS(sg, k);
      if (s < -R && !b.fly) return;
      const p = ballXY(tr, sg, k);
      let size = 1;
      if (s < R) size = clamp((s + R) / D, 0, 1);        // emerging
      if (s > L - D) size = clamp((L - s) / D, 0, 1);    // dropping into the hole
      if (size <= 0.02) return;
      const t = tr.path.tan(s);
      items.push({ c: b.c, x: p.x, y: p.y, h: p.h - (1 - size) * R, size, roll: s / R, tx: t.x, ty: t.y, seed: b.seed, sp: b.sp });
    });
  }
  V.sync({ G, items, guide: G.state === 'play' ? aimGuide() : null, warn, shake: G.shake, dt });
}

// ---- HUD, menu & dialogs ---------------------------------------------------------------

function hud() {
  $('levelNum').textContent = G.li + 1;
  $('levelName').textContent = G.level ? G.level.name : '';
  $('score').textContent = G.score.toLocaleString();
  $('best').textContent = (progress.best[G.level?.id] || 0).toLocaleString();
}

function hudTick() {
  let left = 0, total = 0;
  for (const tr of G.tracks) { total += tr.total; for (const sg of tr.segs) left += sg.balls.length; }
  $('progress').style.transform = `scaleX(${G.state === 'menu' ? 0 : clamp(total ? 1 - left / total : 0, 0, 1)})`;
  const fx = $('effects');
  const active = Object.keys(G.fx).filter((k) => G.fx[k] > 0 && G.state === 'play');
  const key = active.map((k) => k + Math.ceil(G.fx[k])).join();
  if (fx.dataset.key !== key) {
    fx.dataset.key = key;
    fx.innerHTML = active.map((k) => `<span>${POWERS[k].label} ${Math.ceil(G.fx[k])}s</span>`).join('');
  }
}

function hideAll() { $('overlay').hidden = true; $('menu').hidden = true; }

function showDialog({ eyebrow, title, body = '', buttons }) {
  $('menu').hidden = true;
  $('ovEyebrow').textContent = eyebrow;
  $('ovTitle').textContent = title;
  $('ovBody').innerHTML = body;
  const row = $('ovButtons');
  row.innerHTML = '';
  buttons.forEach(([label, fn, primary], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = primary ? 'btn' : 'btn ghost';
    b.textContent = label;
    b.addEventListener('click', () => { sound.unlock(); fn(); });
    row.append(b);
    if (i === 0) setTimeout(() => b.focus({ preventScroll: true }), 0);
  });
  $('overlay').hidden = false;
}

function levelClear() {
  G.state = 'clear';
  const bonus = 300 + 100 * G.li;
  addScore(bonus);
  const id = G.level.id;
  const isBest = G.score > (progress.best[id] || 0);
  if (isBest) progress.best[id] = G.score;
  progress.cleared[id] = true;
  saveProgress();
  hud();
  sound.clear();
  const last = G.li === LEVELS.length - 1;
  showDialog({
    eyebrow: `Level ${G.li + 1} · ${G.level.name}`,
    title: last ? 'Every level cleared' : 'Track cleared',
    body: `<dl class="tally"><dt>Score</dt><dd>${(G.score - bonus).toLocaleString()}</dd>
      <dt>Clear bonus</dt><dd>${bonus.toLocaleString()}</dd>
      <dt>Best combo</dt><dd>${G.maxCombo ? '×' + G.maxCombo : '—'}</dd>
      <dt>Total</dt><dd>${G.score.toLocaleString()}${isBest ? ' <span class="new">best</span>' : ''}</dd></dl>`,
    buttons: last
      ? [['Levels', showMenu, true], ['Play again', () => startLevel(G.li)]]
      : [['Next level', () => startLevel(G.li + 1), true], ['Levels', showMenu]],
  });
}

function levelFailed() {
  G.state = 'failed';
  showDialog({
    eyebrow: `Level ${G.li + 1} · ${G.level.name}`,
    title: 'The chain got through',
    body: `<p>Score ${G.score.toLocaleString()}. Best ${(progress.best[G.level.id] || 0).toLocaleString()}.</p>`,
    buttons: [['Try again', () => startLevel(G.li), true], ['Levels', showMenu]],
  });
}

function setPaused(p) {
  if (p && G.state === 'play') {
    G.state = 'paused';
    showDialog({
      eyebrow: `Level ${G.li + 1} · ${G.level.name}`, title: 'Paused',
      buttons: [['Resume', () => setPaused(false), true], ['Restart', () => startLevel(G.li)], ['Levels', showMenu]],
    });
  } else if (!p && G.state === 'paused') {
    G.state = 'play';
    hideAll();
  }
  $('pauseBtn').setAttribute('aria-pressed', String(G.state === 'paused'));
}

let bannerTimer = 0;
function banner(eyebrow, title, sub) {
  const b = $('banner');
  b.innerHTML = `<span>${eyebrow}</span><strong>${title}</strong><em>${sub}</em>`;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove('show'), 2400);
}

// the level menu, with a small picture of each board
function buildMenu() {
  const grid = $('levelGrid');
  grid.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'level';
    const thumb = document.createElement('canvas');
    thumb.width = 400; thumb.height = 280;
    const best = progress.best[L.id];
    btn.innerHTML = `<span class="num">${i + 1}</span>${progress.cleared[L.id] ? '<span class="done" aria-label="cleared">✓</span>' : ''}`;
    btn.prepend(thumb);
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.innerHTML = `<strong>${L.name}</strong><small>${L.tags.join(' · ')}</small>${best ? `<small class="best">Best ${best.toLocaleString()}</small>` : ''}`;
    btn.append(meta);
    btn.title = L.blurb;
    btn.addEventListener('click', () => startLevel(i));
    li.append(btn);
    grid.append(li);
    paintThumb(thumb, i);
  });
}

function paintThumb(c, i) {
  const L = LEVELS[i], env = ENVS[L.env];
  const g = c.getContext('2d');
  const k = c.width / BW;
  g.setTransform(k, 0, 0, k, 0, 0);
  P.paintBackground(g, env, i * 13 + 5);
  const paths = L.tracks.map((td) => buildPath(td));
  for (const p of paths) P.paintTrackBase(g, p, env);
  for (const p of paths) P.paintTrackTop(g, p, env);
  for (const p of paths) P.paintHole(g, p, env, 0, 0);
  const walls = (L.walls || []).map(([[x1, y1], [x2, y2]]) => ({ x1, y1, x2, y2, flash: 0 }));
  for (const side of L.cushions || []) {
    const e = { left: [0, 0, 0, BH], right: [BW, 0, BW, BH], top: [0, 0, BW, 0], bottom: [0, BH, BW, BH] }[side];
    walls.push({ x1: e[0], y1: e[1], x2: e[2], y2: e[3], flash: 0, edge: true });
  }
  P.paintWalls(g, walls, env);
  (L.spinners || []).forEach((s, j) => P.paintSpinner(g, s, j * 0.8, env));
  P.paintPortals(g, L.portals || [], 0);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 2;
  g.beginPath(); g.arc(L.shooter.x, L.shooter.y, 40, 0, Math.PI * 2); g.fill(); g.stroke();
}

function showMenu() {
  if (G.state !== 'menu') {
    setupLevel(G.li, { parked: true });
    G.state = 'menu';
  }
  $('overlay').hidden = true;
  buildMenu();
  $('menu').hidden = false;
  $('pauseBtn').setAttribute('aria-pressed', 'false');
  hud();
}

// ---- input ------------------------------------------------------------------------------

function boardPoint(e) {
  const r = canvas.getBoundingClientRect();
  return V.pick(e.clientX - r.left, e.clientY - r.top) || { x: G.shooter.x, y: G.shooter.y - 1 };
}
function aimAt(p) { G.aim = Math.atan2(p.y - G.shooter.y, p.x - G.shooter.x); }
const nearShooter = (p) => Math.hypot(p.x - G.shooter.x, p.y - G.shooter.y) < 52;

canvas.addEventListener('pointermove', (e) => {
  if (G.state !== 'play') return;
  if (e.pointerType === 'mouse' || (e.buttons && !G.touchSwap)) aimAt(boardPoint(e));
});
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (G.state !== 'play') return;
  const p = boardPoint(e);
  if (e.pointerType === 'mouse') {
    if (e.button === 2) { swap(); return; }
    if (e.button === 0) { aimAt(p); shoot(); }
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  G.touchSwap = nearShooter(p);
  if (!G.touchSwap) aimAt(p);
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse' || G.state !== 'play') return;
  const p = boardPoint(e);
  if (G.touchSwap) { if (nearShooter(p)) swap(); }
  else { aimAt(p); shoot(); }
  G.touchSwap = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const held = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ' && G.state === 'play') { e.preventDefault(); swap(); return; }
  if (k === 'p' || k === 'escape') { if (G.state === 'play' || G.state === 'paused') setPaused(G.state === 'play'); return; }
  if (k === 'm') { toggleSound(); return; }
  if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) { held.add(k); if (G.state === 'play') e.preventDefault(); }
  if ((k === 'arrowup' || k === 'w') && G.state === 'play') { e.preventDefault(); sound.unlock(); shoot(); }
});
addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));

function steer(dt) {
  if (G.state !== 'play') return;
  let d = 0;
  if (held.has('arrowleft') || held.has('a')) d -= 1;
  if (held.has('arrowright') || held.has('d')) d += 1;
  G.aim += d * dt * 2.4;
}

function toggleSound() {
  sound.unlock();
  sound.setMuted(!sound.muted);
  $('soundBtn').setAttribute('aria-pressed', String(!sound.muted));
}
$('soundBtn').addEventListener('click', toggleSound);
$('soundBtn').setAttribute('aria-pressed', String(!sound.muted));
$('pauseBtn').addEventListener('click', () => setPaused(G.state === 'play'));
$('menuBtn').addEventListener('click', () => { if (G.state === 'play') G.state = 'paused'; showMenu(); });
$('symbolsBtn').addEventListener('click', () => {
  G.symbols = !G.symbols;
  V.setSymbols(G.symbols);
  $('symbolsBtn').setAttribute('aria-pressed', String(G.symbols));
  try { localStorage.setItem('rollback.symbols', G.symbols ? '1' : '0'); } catch (e) {}
});
$('symbolsBtn').setAttribute('aria-pressed', String(G.symbols));
$('themeBtn').addEventListener('click', () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
});
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

// ---- boot ---------------------------------------------------------------------------------

let last = performance.now();
function loop(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  steer(dt);
  update(dt);
  draw(dt);
  hudTick();
  requestAnimationFrame(loop);
}

V.init(canvas);
V.setSymbols(G.symbols);
resize();
setupLevel(0, { parked: true });
new ResizeObserver(resize).observe(frame);
showMenu();
requestAnimationFrame(loop);

// handy for testing from the console
window.rollback = { G, V, startLevel, update, draw, shoot, swap, hitTest, ballXY, ballS, aimGuide, LEVELS, D };
