// Coaster track geometry, train physics and ride ratings.
// Pure math (no three.js) so it runs in Node tests too.
//
// Conventions: 1 unit = 1 grid tile = 3 m, y is up. A piece starts at a tile-edge
// midpoint with a heading h (0:+x, 1:+z, 2:-x, 3:-z) and a pitch p in -2..2
// (steep down, gentle down, flat, gentle up, steep up). "Right" of heading h is
// heading h+1, so a right turn adds 1 to the heading.

export const TILE_M = 3;
export const G = 9.81 / TILE_M;            // gravity in tiles / s²
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const SLOPE = [-2, -0.5, 0, 0.5, 2];
export const ANGLE = SLOPE.map(Math.atan);
export const slopeOf = p => SLOPE[p + 2];
export const angleOf = p => ANGLE[p + 2];

export const CLOSE_TOL = 1.05;             // height mismatch absorbed when a circuit closes
// Loop: radius of curvature ρ(φ) = a + b cos φ + c cos 2φ along the pitch angle φ.
// Advance bπ = 4 tiles, height 2a − 2c/3 ≈ 4.6, top radius 1.4, bottom 3.95 (a clothoid-like teardrop).
const LOOP_B = 4 / Math.PI, LOOP_A = 2.394, LOOP_C = 0.281;
export const BANK = 0.75;                   // default bank before the ride is tested (~43°)
export const HEARTLINE = 0.32;              // riders' hearts sit this far above the rails
export const TURN_R = { S: 1.5, M: 2.5, L: 4.5 };
const ROLL_RUN = 4;

// ---------- piece definitions (local frame: start at origin heading +x, right = +z) ----------

const localCache = new Map();

export function pieceKey(spec) {
  return [spec.type, spec.dir || 0, spec.size || '', spec.p0 ?? 0, spec.p1 ?? 0, spec.banked ? 'b' : ''].join(':');
}

// Returns { pos(u)->[x,y,z], roll(u), bank, fixedFrame, end:[x,y,z], dh, p0, p1, run, inversions, len }
export function pieceLocal(spec) {
  const key = pieceKey(spec);
  let g = localCache.get(key);
  if (g) return g;
  const dir = spec.dir || 0;
  const p0 = spec.p0 ?? 0;
  let p1 = spec.p1 ?? p0;
  let pos, roll = null, bank = 0, fixedFrame = false, dh = 0, inversions = 0;
  switch (spec.type) {
    case 'straight': case 'station': case 'brakes': case 'booster': {
      const s = slopeOf(p0);
      pos = u => [u, s * u, 0];
      p1 = p0;
      break;
    }
    case 'slope': {
      const t0 = angleOf(p0), t1 = angleOf(p1);
      const k = (Math.sin(t1) - Math.sin(t0)) / 2;       // run of 2 tiles, constant curvature
      pos = u => {
        const t = t0 + (t1 - t0) * u;
        return [(Math.sin(t) - Math.sin(t0)) / k, (Math.cos(t0) - Math.cos(t)) / k, 0];
      };
      break;
    }
    case 'turn': {
      const R = TURN_R[spec.size] || 1.5;
      const s = slopeOf(p0);
      pos = u => {
        const a = u * Math.PI / 2;
        return [R * Math.sin(a), s * R * a, dir * R * (1 - Math.cos(a))];
      };
      bank = spec.banked ? dir * BANK : 0;
      dh = dir;
      p1 = p0;
      break;
    }
    case 'loop': {
      pos = u => {
        const f = u * 2 * Math.PI;
        const sf = Math.sin(f);
        const cf = Math.cos(f);
        return [
          LOOP_A * sf + LOOP_B * (f / 2 + Math.sin(2 * f) / 4) + LOOP_C * (sf / 2 + Math.sin(3 * f) / 6),
          LOOP_A * (1 - cf) + LOOP_B / 2 * sf * sf + LOOP_C * (-2 * cf * cf * cf / 3 + cf - 1 / 3),
          dir * (1 - Math.cos(f / 2)) / 2,
        ];
      };
      fixedFrame = true;
      inversions = 1;
      p1 = 0;
      break;
    }
    case 'roll': {
      pos = u => [ROLL_RUN * u, 0, 0];
      roll = u => dir * 2 * Math.PI * (u - Math.sin(2 * Math.PI * u) / (2 * Math.PI));
      inversions = 1;
      p1 = 0;
      break;
    }
    default: throw new Error('unknown piece ' + spec.type);
  }
  const end = pos(1);
  // arc length by fine sampling
  let len = 0, prev = pos(0);
  for (let i = 1; i <= 400; i++) {
    const q = pos(i / 400);
    len += Math.hypot(q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]);
    prev = q;
  }
  g = { pos, roll, bank, fixedFrame, end, dh, p0, p1, inversions, len };
  localCache.set(key, g);
  return g;
}

// ---------- placing pieces in the world ----------

export function toWorld(state, lx, ly, lz) {
  const F = DIRS[state.h], R = DIRS[(state.h + 1) & 3];
  return [state.x + lx * F[0] + lz * R[0], state.y + ly, state.z + lx * F[1] + lz * R[1]];
}

export function nextState(state, spec) {
  const g = pieceLocal(spec);
  const [x, y, z] = toWorld(state, g.end[0], g.end[1], g.end[2]);
  return { x: round6(x), y, z: round6(z), h: (state.h + g.dh + 4) & 3, p: g.p1 };
}

const round6 = v => Math.round(v * 1e6) / 1e6;

// Grid cells a piece occupies, with a height interval for clearance checks.
export function pieceCells(state, spec) {
  const g = pieceLocal(spec);
  const cells = new Map();
  const n = Math.max(12, Math.ceil(g.len * 10));
  for (let i = 0; i <= n; i++) {
    const u = 0.015 + 0.97 * i / n;
    const [lx, ly, lz] = g.pos(u);
    for (const off of [-0.3, 0, 0.3]) {
      const w = toWorld(state, lx, ly, lz + off);
      const ci = Math.floor(w[0]), cj = Math.floor(w[2]);
      const key = ci + ',' + cj;
      const c = cells.get(key);
      if (c) { c.ymin = Math.min(c.ymin, w[1]); c.ymax = Math.max(c.ymax, w[1]); }
      else cells.set(key, { i: ci, j: cj, ymin: w[1], ymax: w[1] });
    }
  }
  const out = [];
  for (const c of cells.values()) out.push({ i: c.i, j: c.j, ymin: c.ymin - 0.45, ymax: c.ymax + 0.95 });
  return out;
}

export function statesEqual(a, b, tolY = 1e-6) {
  return Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.z - b.z) < 1e-4 && a.h === b.h &&
    (a.p ?? 0) === (b.p ?? 0) && Math.abs(a.y - b.y) <= tolY;
}

// Walk a piece list from a start state; returns the state after each piece.
export function walk(start, pieces) {
  const states = [{ ...start, p: start.p ?? 0 }];
  let s = states[0];
  for (const spec of pieces) { s = nextState(s, spec); states.push(s); }
  return states;
}

export function isClosed(start, pieces) {
  if (pieces.length < 4) return false;
  const st = walk(start, pieces);
  return statesEqual(st[st.length - 1], { ...start, p: 0 }, CLOSE_TOL);
}

// ---------- the sampled table (uniform arc length) ----------

const FLAG_CHAIN = 1, FLAG_STATION = 2, FLAG_BRAKES = 4, FLAG_BOOSTER = 8;
export const FLAGS = { CHAIN: FLAG_CHAIN, STATION: FLAG_STATION, BRAKES: FLAG_BRAKES, BOOSTER: FLAG_BOOSTER };

export function buildTable(start, pieces, closed, opts = {}) {
  const ds = opts.ds || 0.1;
  const bankTune = opts.bankTune || null;
  start = { ...start, p: start.p ?? 0 };
  // 1. fine raw samples per piece
  const raw = []; // {x,y,z, piece, roll, bank, fixed:boolean, R:[rx,rz]}
  let state = start;
  let cum = 0;
  const pieceStart = [];
  for (let k = 0; k < pieces.length; k++) {
    const spec = pieces[k];
    const g = pieceLocal(spec);
    const n = Math.max(8, Math.ceil(g.len * 24));
    const Rw = DIRS[(state.h + 1) & 3];
    const bank = g.bank && bankTune && bankTune[k] != null ? Math.sign(g.bank) * bankTune[k] : g.bank;
    pieceStart.push(cum);
    for (let i = (k === 0 ? 0 : 1); i <= n; i++) {
      const u = i / n;
      const lp = g.pos(u);
      const w = toWorld(state, lp[0], lp[1], lp[2]);
      if (raw.length) {
        const q = raw[raw.length - 1];
        cum += Math.hypot(w[0] - q.x, w[1] - q.y, w[2] - q.z);
      }
      raw.push({ x: w[0], y: w[1], z: w[2], s: cum, piece: k, u, roll: g.roll ? g.roll(u) : 0,
        bank, fixed: g.fixedFrame, R: Rw });
    }
    state = nextState(state, spec);
  }
  const L = cum;
  // 2. absorb a small height mismatch when the circuit closes
  if (closed) {
    const dy = state.y - start.y;
    let st = 0;
    while (st < pieces.length && pieces[st].type === 'station') st++;
    const s0 = st < pieces.length ? pieceStart[st] : 0;
    if (Math.abs(dy) > 1e-9 && L > s0) {
      for (const r of raw) if (r.s > s0) r.y -= dy * (r.s - s0) / (L - s0);
    }
  }
  // 3. resample at uniform arc length
  const n = Math.max(2, Math.round(L / ds));
  const step = L / n;
  const count = closed ? n : n + 1;
  const P = new Float32Array(count * 3), T = new Float32Array(count * 3), U = new Float32Array(count * 3),
    Rt = new Float32Array(count * 3), K = new Float32Array(count * 3);
  const flags = new Uint8Array(count), pieceIdx = new Int16Array(count);
  const rollA = new Float32Array(count), bankT = new Float32Array(count), fixed = new Uint8Array(count);
  const refR = new Float32Array(count * 2);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = i * step;
    while (j < raw.length - 2 && raw[j + 1].s < s) j++;
    const a = raw[j], b = raw[j + 1] || a;
    const t = b.s > a.s ? Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s))) : 0;
    P[i * 3] = a.x + (b.x - a.x) * t;
    P[i * 3 + 1] = a.y + (b.y - a.y) * t;
    P[i * 3 + 2] = a.z + (b.z - a.z) * t;
    const src = t < 0.5 ? a : b;
    const spec = pieces[src.piece];
    pieceIdx[i] = src.piece;
    rollA[i] = a.piece === b.piece ? a.roll + (b.roll - a.roll) * t : src.roll;
    bankT[i] = src.bank;
    fixed[i] = src.fixed ? 1 : 0;
    refR[i * 2] = src.R[0]; refR[i * 2 + 1] = src.R[1];
    let f = 0;
    if (spec.chain) f |= FLAG_CHAIN;
    if (spec.type === 'station') f |= FLAG_STATION;
    if (spec.type === 'brakes') f |= FLAG_BRAKES;
    if (spec.type === 'booster') f |= FLAG_BOOSTER;
    flags[i] = f;
  }
  // 4. smooth the bank target along the track (so consecutive banked turns stay banked)
  const bank = smooth(bankT, closed, Math.round(0.8 / step));
  // 5. frames (twice: heartline offsets move the rails, so tangents are recomputed)
  const tangents = () => {
    for (let i = 0; i < count; i++) {
      let i0 = i - 1, i1 = i + 1;
      if (closed) { i0 = (i0 + count) % count; i1 = i1 % count; }
      else { i0 = Math.max(0, i0); i1 = Math.min(count - 1, i1); }
      let tx = P[i1 * 3] - P[i0 * 3], ty = P[i1 * 3 + 1] - P[i0 * 3 + 1], tz = P[i1 * 3 + 2] - P[i0 * 3 + 2];
      const m = Math.hypot(tx, ty, tz) || 1;
      T[i * 3] = tx / m; T[i * 3 + 1] = ty / m; T[i * 3 + 2] = tz / m;
    }
  };
  const frames = (withRoll) => {
    for (let i = 0; i < count; i++) {
      const tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2];
      let rx, ry, rz;
      if (fixed[i] || Math.abs(ty) > 0.985) { rx = refR[i * 2]; ry = 0; rz = refR[i * 2 + 1]; }
      else { rx = -tz; ry = 0; rz = tx; }                     // T × up
      const d = rx * tx + ry * ty + rz * tz;
      rx -= d * tx; ry -= d * ty; rz -= d * tz;
      const m = Math.hypot(rx, ry, rz) || 1;
      rx /= m; ry /= m; rz /= m;
      // up = R × T
      let ux = ry * tz - rz * ty, uy = rz * tx - rx * tz, uz = rx * ty - ry * tx;
      const phi = bank[i] + (withRoll ? rollA[i] : 0);
      if (phi) {
        const c = Math.cos(phi), s = Math.sin(phi);
        const nux = ux * c + rx * s, nuy = uy * c + ry * s, nuz = uz * c + rz * s;
        const nrx = rx * c - ux * s, nry = ry * c - uy * s, nrz = rz * c - uz * s;
        ux = nux; uy = nuy; uz = nuz; rx = nrx; ry = nry; rz = nrz;
      }
      U[i * 3] = ux; U[i * 3 + 1] = uy; U[i * 3 + 2] = uz;
      Rt[i * 3] = rx; Rt[i * 3 + 1] = ry; Rt[i * 3 + 2] = rz;
    }
  };
  tangents();
  frames(false);
  let anyRoll = false;
  for (let i = 0; i < count; i++) if (rollA[i]) { anyRoll = true; break; }
  if (anyRoll) {
    const U0 = U.slice();
    frames(true);
    for (let i = 0; i < count; i++) {
      if (!rollA[i]) continue;
      for (let c = 0; c < 3; c++) P[i * 3 + c] += HEARTLINE * (U0[i * 3 + c] - U[i * 3 + c]);
    }
    tangents();
  }
  frames(true);
  // 6. curvature vector of the riders' heartline (P + h·U), lightly smoothed — this is what riders feel
  const Q = new Float32Array(count * 3), TQ = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) Q[i] = P[i] + HEARTLINE * U[i];
  const nb = i => {
    let i0 = i - 1, i1 = i + 1;
    if (closed) { i0 = (i0 + count) % count; i1 = i1 % count; }
    else { i0 = Math.max(0, i0); i1 = Math.min(count - 1, i1); }
    return [i0, i1];
  };
  for (let i = 0; i < count; i++) {
    const [i0, i1] = nb(i);
    const tx = Q[i1 * 3] - Q[i0 * 3], ty = Q[i1 * 3 + 1] - Q[i0 * 3 + 1], tz = Q[i1 * 3 + 2] - Q[i0 * 3 + 2];
    const m = Math.hypot(tx, ty, tz) || 1;
    TQ[i * 3] = tx / m; TQ[i * 3 + 1] = ty / m; TQ[i * 3 + 2] = tz / m;
  }
  for (let i = 0; i < count; i++) {
    const [i0, i1] = nb(i);
    const dq = Math.hypot(Q[i1 * 3] - Q[i0 * 3], Q[i1 * 3 + 1] - Q[i0 * 3 + 1], Q[i1 * 3 + 2] - Q[i0 * 3 + 2]) || 1;
    // dT/ds_track = dT/dq · dq/ds_track; riders move at the train's speed along the heartline ≈ track
    const h = (i1 - i0) * step || 1;
    const scale = Math.min(2, dq / h);
    for (let c = 0; c < 3; c++) K[i * 3 + c] = (TQ[i1 * 3 + c] - TQ[i0 * 3 + c]) / dq * scale * scale;
  }
  for (let c = 0; c < 3; c++) {
    const comp = new Float32Array(count);
    for (let i = 0; i < count; i++) comp[i] = K[i * 3 + c];
    const sm = smooth(comp, closed, 2);
    for (let i = 0; i < count; i++) K[i * 3 + c] = sm[i];
  }
  let stationEnd = 0;
  for (let k = 0; k < pieces.length && pieces[k].type === 'station'; k++) stationEnd = (pieceStart[k + 1] ?? L);
  return { P, T, U, R: Rt, K, flags, pieceIdx, count, step, L, closed, stationEnd, pieceStart, pieces };
}

function smooth(arr, closed, rad) {
  if (rad < 1) return Float32Array.from(arr);
  const n = arr.length, out = new Float32Array(n);
  const w = [];
  let ws = 0;
  for (let k = -rad * 2; k <= rad * 2; k++) { const v = Math.exp(-0.5 * (k / rad) ** 2); w.push(v); ws += v; }
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let k = -rad * 2, q = 0; k <= rad * 2; k++, q++) {
      let j = i + k;
      if (closed) j = ((j % n) + n) % n; else j = Math.min(n - 1, Math.max(0, j));
      acc += arr[j] * w[q];
    }
    out[i] = acc / ws;
  }
  return out;
}

// Interpolated lookup at arc length s. Writes into out = {p:[3], t:[3], u:[3], r:[3], k:[3], flags}.
export function sampleAt(tab, s, out) {
  const { count, step, closed, L } = tab;
  if (closed) { s %= L; if (s < 0) s += L; } else s = Math.min(Math.max(s, 0), L);
  const f = s / step;
  let i0 = Math.floor(f), t = f - i0;
  let i1 = i0 + 1;
  if (closed) { i0 %= count; i1 %= count; } else { i0 = Math.min(i0, count - 1); i1 = Math.min(i1, count - 1); }
  for (const [name, arr] of [['p', tab.P], ['t', tab.T], ['u', tab.U], ['r', tab.R], ['k', tab.K]]) {
    const o = out[name] || (out[name] = [0, 0, 0]);
    o[0] = arr[i0 * 3] + (arr[i1 * 3] - arr[i0 * 3]) * t;
    o[1] = arr[i0 * 3 + 1] + (arr[i1 * 3 + 1] - arr[i0 * 3 + 1]) * t;
    o[2] = arr[i0 * 3 + 2] + (arr[i1 * 3 + 2] - arr[i0 * 3 + 2]) * t;
  }
  out.flags = tab.flags[t < 0.5 ? i0 : i1];
  out.piece = tab.pieceIdx[t < 0.5 ? i0 : i1];
  return out;
}

// ---------- train physics ----------

export const TRAIN_DEFAULTS = {
  cars: 5, spacing: 0.64, chainSpeed: 2.3, brakeSpeed: 3.5, boostSpeed: 9, dispatchSpeed: 1.6,
  drag: 0.0045, rolling: 0.06,
};

export class TrainSim {
  constructor(tab, params = {}) {
    this.tab = tab;
    this.prm = { ...TRAIN_DEFAULTS, ...params };
    this.trainLen = (this.prm.cars - 1) * this.prm.spacing;
    this.stop = Math.max(0.3, tab.stationEnd - 0.3);   // front car's resting place in the station
    this.base = 0;                                      // arc length of the station start for this lap
    this.s = this.stop;
    this.v = 0;
    this.accel = 0;
    this.mode = 'loading';    // loading → departing → running → arriving → loading
    this.lap = 0;
    this.gV = 1; this.gL = 0;
    this._tmp = {};
  }

  dispatch() {
    if (this.mode !== 'loading') return;
    this.mode = 'departing';
    this.base = this.s - this.stop;
  }

  // Returns true when the train has just come to rest in the station.
  step(dt) {
    const { tab, prm } = this;
    const tmp = this._tmp;
    if (this.mode === 'loading') { this.v = 0; this.accel = 0; return false; }
    let sy = 0, anyChain = false, anyBrake = false, frontBoost = false;
    for (let c = 0; c < prm.cars; c++) {
      sampleAt(tab, this.s - c * prm.spacing, tmp);
      sy += tmp.t[1];
      if (tmp.flags & FLAG_CHAIN) anyChain = true;
      if (tmp.flags & FLAG_BRAKES) anyBrake = true;
      if (c === 0 && (tmp.flags & FLAG_BOOSTER)) frontBoost = true;
    }
    sy /= prm.cars;
    const v0 = this.v;
    let v = v0 + (-G * sy - prm.drag * v0 * Math.abs(v0) - prm.rolling * Math.sign(v0)) * dt;
    if (anyChain && v < prm.chainSpeed) v = Math.min(prm.chainSpeed, Math.max(v, 0) + 6 * dt);
    if (frontBoost && v < prm.boostSpeed) v = Math.min(prm.boostSpeed, v + 12 * dt);
    if (anyBrake && v > prm.brakeSpeed) v = Math.max(prm.brakeSpeed, v - 14 * dt);
    const along = this.s - this.base;                  // distance from this lap's station start
    let arrived = false;
    if (this.mode === 'departing') {
      if (v < prm.dispatchSpeed) v = Math.min(prm.dispatchSpeed, Math.max(v, 0) + 4 * dt);
      if (along >= tab.stationEnd) this.mode = 'running';
    } else if (this.mode === 'running') {
      if (along >= tab.L) this.mode = 'arriving';
    }
    if (this.mode === 'arriving') {
      const rem = this.base + tab.L + this.stop - this.s;
      const vt = Math.sqrt(Math.max(0, 10 * rem));
      v = Math.max(Math.min(v, vt), Math.min(1.4, vt));
      if (rem <= 0.004) {
        v = 0; this.s = this.base + tab.L + this.stop;
        this.mode = 'loading'; this.lap++; arrived = true;
      }
    }
    this.v = v;
    if (!arrived) this.s += v * dt;
    this.accel = (v - v0) / dt;
    return arrived;
  }

  // specific force on the middle car, in g, along the car's up and right axes
  measureG(dt) {
    const tmp = this._tmp, prm = this.prm;
    sampleAt(this.tab, this.s - this.trainLen / 2, tmp);
    const v2 = this.v * this.v, a = this.accel || 0;
    const fx = tmp.t[0] * a + tmp.k[0] * v2;
    const fy = tmp.t[1] * a + tmp.k[1] * v2 + G;
    const fz = tmp.t[2] * a + tmp.k[2] * v2;
    const gv = (fx * tmp.u[0] + fy * tmp.u[1] + fz * tmp.u[2]) / G;
    const gl = (fx * tmp.r[0] + fy * tmp.r[1] + fz * tmp.r[2]) / G;
    const k = 1 - Math.exp(-dt / 0.09);
    this.gV += (gv - this.gV) * k;
    this.gL += (gl - this.gL) * k;
    return [this.gV, this.gL];
  }
}

// Run one full lap off-line. Returns { ok, reason, failS, stats, trace }.
export function simulateLap(tab, params = {}, maxTime = 400) {
  if (!tab.closed) return { ok: false, reason: 'The track is not a complete circuit.' };
  const sim = new TrainSim(tab, params);
  sim.dispatch();
  const dt = 1 / 120;
  let t = 0, dist = 0, maxV = 0, maxPos = -9, maxNeg = 9, maxLat = 0, air = 0, stall = 0;
  const trace = [];
  const pieceV = new Float32Array(tab.pieces ? tab.pieces.length : 0);
  let lastS = sim.s;
  while (t < maxTime) {
    const arrived = sim.step(dt);
    t += dt;
    dist += Math.abs(sim.s - lastS); lastS = sim.s;
    if (arrived) break;
    if (sim.v < -0.02 && sim.mode === 'running') {
      return { ok: false, reason: 'The train rolled backwards — it can\'t make it up a hill. Add a chain lift or a bigger drop before it.', failS: sim.s % tab.L };
    }
    if (sim.mode === 'running' && Math.abs(sim.v) < 0.03) {
      stall += dt;
      if (stall > 1.5) return { ok: false, reason: 'The train stalled on the track.', failS: sim.s % tab.L };
    } else stall = 0;
    const [gv, gl] = sim.measureG(dt);
    if (pieceV.length) { const pi = sim._tmp.piece; if (sim.v > pieceV[pi]) pieceV[pi] = sim.v; }
    if (t > 0.4) {
      maxV = Math.max(maxV, sim.v);
      maxPos = Math.max(maxPos, gv);
      maxNeg = Math.min(maxNeg, gv);
      maxLat = Math.max(maxLat, Math.abs(gl));
      if (gv < 0.15 && sim.v > 1.5) air += dt;
    }
    if ((trace.length === 0 || t - trace[trace.length - 1].t >= 0.1)) trace.push({ t, v: sim.v, gv, gl, s: sim.s });
  }
  if (t >= maxTime) return { ok: false, reason: 'The ride took too long — the train is too slow.' };
  const prof = heightProfile(tab);
  let inversions = 0;
  for (const spec of tab.pieces || []) inversions += pieceLocal(spec).inversions;
  return {
    ok: true,
    stats: {
      time: t, length: tab.L, maxSpeed: maxV, avgSpeed: dist / t, maxPosG: maxPos, maxNegG: maxNeg,
      maxLatG: maxLat, airtime: air, drops: prof.drops, highestDrop: prof.highestDrop,
      maxHeight: prof.maxHeight, inversions,
    },
    trace,
    pieceV,
  };
}

// Test a closed circuit: one lap to learn the speeds, bank each banked turn to suit them,
// then a second lap for the final G-forces and ratings.
export function analyzeCircuit(start, pieces, params = {}, kind = 'steel', sceneryBonus = 0) {
  const tab0 = buildTable(start, pieces, true);
  const lap0 = simulateLap(tab0, params);
  if (!lap0.ok) return { ...lap0, tab: tab0 };
  const bankTune = pieces.map((p, k) => {
    if (p.type !== 'turn' || !p.banked) return null;
    const v = lap0.pieceV[k] || 0;
    return clamp(Math.atan(v * v / ((TURN_R[p.size] || 1.5) * G)), 0.15, 1.25);
  });
  const tab = buildTable(start, pieces, true, { bankTune });
  const lap = simulateLap(tab, params);
  if (!lap.ok) return { ...lap, tab };
  return { ok: true, tab, lap, stats: lap.stats, bankTune, ratings: rateCoaster(lap.stats, kind, sceneryBonus) };
}

function heightProfile(tab) {
  const { P, count } = tab;
  let drops = 0, highest = 0, maxH = 0;
  let peak = P[1], trough = P[1], descending = false;
  for (let i = 0; i < count; i++) {
    const y = P[i * 3 + 1];
    maxH = Math.max(maxH, y);
    if (!descending) {
      if (y > peak) peak = y;
      else if (peak - y > 0.25) { descending = true; trough = y; }
    } else {
      if (y < trough) trough = y;
      else if (y - trough > 0.25) {
        const d = peak - trough;
        if (d > 0.66) { drops++; highest = Math.max(highest, d); }
        descending = false; peak = y;
      }
    }
  }
  if (descending) { const d = peak - trough; if (d > 0.66) { drops++; highest = Math.max(highest, d); } }
  return { drops, highestDrop: highest * TILE_M, maxHeight: maxH * TILE_M };
}

// ---------- ratings ----------

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function rateCoaster(stats, kind = 'steel', sceneryBonus = 0) {
  const vMax = stats.maxSpeed * TILE_M;            // m/s
  const posG = Math.max(0, stats.maxPosG - 1);
  const negG = Math.max(0, -stats.maxNegG);
  const lat = stats.maxLatG;
  let I = 0.4 + 0.5 * posG + 1.3 * negG + 1.35 * lat + 0.07 * vMax + 0.3 * Math.min(stats.inversions, 6);
  let N = 0.25 + 0.9 * lat + 0.3 * Math.min(stats.inversions, 6) + 0.22 * posG + 0.5 * negG + 0.01 * stats.time;
  let E = 0.9
    + 0.1 * Math.min(vMax, 32)
    + 0.4 * Math.min(stats.inversions, 5)
    + 0.22 * Math.min(stats.drops, 8)
    + 0.025 * Math.min(stats.highestDrop, 50)
    + 0.55 * Math.min(stats.airtime, 3)
    + 0.4 * Math.min(stats.length * TILE_M / 400, 1.5)
    + 0.25 * clamp(lat, 0, 1.4)
    + sceneryBonus;
  if (kind === 'wooden') { E += 0.35; I += 0.45; N += 0.2; }
  if (kind === 'junior') { E *= 0.92; I *= 0.85; }
  // too much is too much
  if (stats.maxPosG > 5) I += (stats.maxPosG - 5) * 2.2;
  if (lat > 2.2) I += (lat - 2.2) * 3;
  if (stats.maxNegG < -1.5) I += (-1.5 - stats.maxNegG) * 2;
  if (I > 8) E -= (I - 8) * 0.6;
  E = clamp(E, 0, 10); I = clamp(I, 0, 12); N = clamp(N, 0, 10);
  return { excitement: round2(E), intensity: round2(I), nausea: round2(N) };
}

const round2 = v => Math.round(v * 100) / 100;

export function ratingWord(v) {
  if (v < 1.5) return 'Very low';
  if (v < 3) return 'Low';
  if (v < 5) return 'Medium';
  if (v < 7) return 'High';
  if (v < 9) return 'Very high';
  return 'Extreme';
}
