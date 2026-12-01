// The tile grid: paths, queue lines, what occupies each tile, track clearance,
// scenery beauty, and the distance fields guests use to find their way.

import { GRID, PARK, GATE } from './config.js';
import { DIRS } from './track.js';

export const N = GRID;
export const idx = (i, j) => j * N + i;
export const ti = k => k % N;
export const tj = k => (k / N) | 0;
export const inGrid = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
export const owned = (i, j) => i >= PARK.x0 && i < PARK.x1 && j >= PARK.z0 && j < PARK.z1;
export const GATE_IN = idx(GATE.x, GATE.z - 1);      // first tile inside the park

export const PATH = 1, QUEUE = 2;
const PATH_CLEAR = 1.35;                            // track must be this high above a path

export class World {
  constructor() {
    const n = N * N;
    this.path = new Uint8Array(n);
    this.qlink = new Uint8Array(n);                 // queue links, bit d = towards DIRS[d]
    this.addition = new Array(n).fill(null);        // { kind, side }
    this.litter = new Uint8Array(n);
    this.vomit = new Uint8Array(n);
    this.obj = new Int32Array(n).fill(-1);          // object occupying the tile
    this.objH = new Float32Array(n);                // that object's height
    this.hut = new Map();                           // tile → { rideId, type: 'entrance'|'exit', front }
    this.water = new Uint8Array(n);
    this.track = new Map();                         // tile → [{ cid, k, ymin, ymax }]
    this.beauty = new Float32Array(n);
    this.version = 1;                               // bumps when the walkable network changes
    this.pathVersion = 1;                           // bumps when path visuals change
    this.fields = new Map();
  }

  dirty() { this.version++; this.fields.clear(); }

  // ---------- occupancy ----------

  isFree(i, j) {
    if (!inGrid(i, j)) return false;
    const k = idx(i, j);
    return !this.path[k] && this.obj[k] < 0 && !this.hut.has(k) && !this.water[k];
  }

  trackMinAt(k) {
    const list = this.track.get(k);
    if (!list) return Infinity;
    let m = Infinity;
    for (const t of list) m = Math.min(m, t.ymin);
    return m;
  }

  // Why a ground object of `height` can't go on these tiles (or null if it can).
  blockReason(cells, height, { allowOutside = false } = {}) {
    for (const [i, j] of cells) {
      if (!inGrid(i, j)) return 'Off the map';
      if (!allowOutside && !owned(i, j)) return 'Outside the park';
      const k = idx(i, j);
      if (this.water[k]) return 'In the lake';
      if (this.path[k]) return 'A path is in the way';
      if (this.hut.has(k)) return 'A ride entrance is in the way';
      if (this.obj[k] >= 0) return 'Something is in the way';
      if (this.trackMinAt(k) < height + 0.1) return 'Coaster track is in the way';
    }
    return null;
  }

  occupy(cells, id, height) {
    for (const [i, j] of cells) { const k = idx(i, j); this.obj[k] = id; this.objH[k] = height; }
    this.dirty();
  }

  vacate(cells) {
    for (const [i, j] of cells) { const k = idx(i, j); this.obj[k] = -1; this.objH[k] = 0; }
    this.dirty();
  }

  // ---------- coaster track clearance ----------

  trackBlockReason(cells, cid, skipPieces = []) {
    for (const c of cells) {
      if (!inGrid(c.i, c.j)) return 'Off the map';
      if (!owned(c.i, c.j)) return 'Outside the park';
      if (c.ymin < -0.5) return 'Too low';
      const k = idx(c.i, c.j);
      if (this.hut.has(k)) return 'A ride entrance is in the way';
      if (this.obj[k] >= 0 && c.ymin < this.objH[k] + 0.05) return 'Something is in the way';
      if (this.path[k] && c.ymin < PATH_CLEAR) return 'Too low above a path';
      const list = this.track.get(k);
      if (list) for (const t of list) {
        if (t.cid === cid && skipPieces.includes(t.k)) continue;
        if (c.ymin < t.ymax && t.ymin < c.ymax) return 'Track is in the way';
      }
    }
    return null;
  }

  addTrack(cells, cid, k) {
    for (const c of cells) {
      const key = idx(c.i, c.j);
      let list = this.track.get(key);
      if (!list) this.track.set(key, list = []);
      list.push({ cid, k, ymin: c.ymin, ymax: c.ymax });
    }
  }

  removeTrack(cid, k = null) {
    for (const [key, list] of this.track) {
      const keep = list.filter(t => !(t.cid === cid && (k === null || t.k === k)));
      if (keep.length) this.track.set(key, keep); else this.track.delete(key);
    }
  }

  // ---------- paths and queues ----------

  pathBlockReason(i, j) {
    if (!inGrid(i, j) || !owned(i, j)) return 'Outside the park';
    const k = idx(i, j);
    if (this.water[k]) return 'In the lake';
    if (this.obj[k] >= 0) return 'Something is in the way';
    if (this.hut.has(k)) return 'A ride entrance is in the way';
    if (this.trackMinAt(k) < PATH_CLEAR) return 'Coaster track is in the way';
    return null;
  }

  linkCount(k) {
    let c = 0, m = this.qlink[k];
    while (m) { c += m & 1; m >>= 1; }
    if (this.isEntranceAccess(k)) c++;
    return c;
  }

  isEntranceAccess(k) {
    const i = ti(k), j = tj(k);
    for (let d = 0; d < 4; d++) {
      const ni = i + DIRS[d][0], nj = j + DIRS[d][1];
      if (!inGrid(ni, nj)) continue;
      const h = this.hut.get(idx(ni, nj));
      if (h && h.type === 'entrance' && h.front === ((d + 2) & 3)) return true;
    }
    return false;
  }

  setPath(i, j, type, prevK = -1) {
    const k = idx(i, j);
    if (this.path[k] === type) return false;
    if (this.path[k] === QUEUE) this.unlinkQueue(k);
    this.path[k] = type;
    if (type === QUEUE) {
      if (prevK >= 0 && this.path[prevK] === QUEUE) this.tryLink(k, prevK);
      for (let d = 0; d < 4; d++) {
        const ni = i + DIRS[d][0], nj = j + DIRS[d][1];
        if (!inGrid(ni, nj)) continue;
        const nk = idx(ni, nj);
        if (nk !== prevK && this.path[nk] === QUEUE) this.tryLink(k, nk);
      }
    }
    this.dirty(); this.pathVersion++;
    return true;
  }

  tryLink(a, b) {
    if (this.linkCount(a) >= 2 || this.linkCount(b) >= 2) return;
    const d = dirBetween(a, b);
    if (d < 0) return;
    this.qlink[a] |= 1 << d;
    this.qlink[b] |= 1 << ((d + 2) & 3);
  }

  unlinkQueue(k) {
    const i = ti(k), j = tj(k);
    for (let d = 0; d < 4; d++) {
      if (!(this.qlink[k] & (1 << d))) continue;
      const ni = i + DIRS[d][0], nj = j + DIRS[d][1];
      if (inGrid(ni, nj)) this.qlink[idx(ni, nj)] &= ~(1 << ((d + 2) & 3));
    }
    this.qlink[k] = 0;
  }

  clearPath(i, j) {
    const k = idx(i, j);
    if (!this.path[k]) return false;
    if (this.path[k] === QUEUE) this.unlinkQueue(k);
    this.path[k] = 0;
    this.addition[k] = null;
    this.litter[k] = 0; this.vomit[k] = 0;
    this.dirty(); this.pathVersion++;
    return true;
  }

  isWalk(k) { return this.path[k] === PATH; }

  walkNeighbors(k, out = []) {
    out.length = 0;
    const i = ti(k), j = tj(k);
    for (let d = 0; d < 4; d++) {
      const ni = i + DIRS[d][0], nj = j + DIRS[d][1];
      if (!inGrid(ni, nj)) continue;
      const nk = idx(ni, nj);
      if (this.path[nk] === PATH) out.push(nk);
    }
    return out;
  }

  // Follow a ride's queue line from its entrance. Returns { chain:[tile...], join:tile|-1 }.
  queueFrom(entranceK) {
    const h = this.hut.get(entranceK);
    if (!h) return { chain: [], join: -1 };
    const ei = ti(entranceK), ej = tj(entranceK);
    const ai = ei + DIRS[h.front][0], aj = ej + DIRS[h.front][1];
    if (!inGrid(ai, aj)) return { chain: [], join: -1 };
    const a = idx(ai, aj);
    if (this.path[a] === PATH) return { chain: [], join: a };
    if (this.path[a] !== QUEUE) return { chain: [], join: -1 };
    const chain = [a];
    const seen = new Set([entranceK, a]);
    let cur = a, back = (h.front + 2) & 3;
    for (let guard = 0; guard < 400; guard++) {
      let next = -1, nd = -1;
      for (let d = 0; d < 4; d++) {
        if (d === back || !(this.qlink[cur] & (1 << d))) continue;
        const nk = idx(ti(cur) + DIRS[d][0], tj(cur) + DIRS[d][1]);
        if (!seen.has(nk)) { next = nk; nd = d; break; }
      }
      if (next < 0) break;
      chain.push(next); seen.add(next); cur = next; back = (nd + 2) & 3;
    }
    // the tail must open onto a footpath
    const ci = ti(cur), cj = tj(cur);
    const order = [(back + 2) & 3, (back + 1) & 3, (back + 3) & 3];
    for (const d of order) {
      const ni = ci + DIRS[d][0], nj = cj + DIRS[d][1];
      if (inGrid(ni, nj) && this.path[idx(ni, nj)] === PATH) return { chain, join: idx(ni, nj) };
    }
    return { chain, join: -1 };
  }

  exitJoin(exitK) {
    const h = this.hut.get(exitK);
    if (!h) return -1;
    const ni = ti(exitK) + DIRS[h.front][0], nj = tj(exitK) + DIRS[h.front][1];
    if (!inGrid(ni, nj)) return -1;
    const k = idx(ni, nj);
    return this.path[k] === PATH ? k : -1;
  }

  // ---------- distance fields over footpaths ----------

  field(key, targets) {
    let f = this.fields.get(key);
    if (f) return f;
    f = new Int16Array(N * N).fill(-1);
    const q = new Int32Array(N * N);
    let h = 0, t = 0;
    for (const k of targets) if (k >= 0 && this.path[k] === PATH && f[k] < 0) { f[k] = 0; q[t++] = k; }
    const nb = [];
    while (h < t) {
      const k = q[h++];
      for (const nk of this.walkNeighbors(k, nb)) if (f[nk] < 0) { f[nk] = f[k] + 1; q[t++] = nk; }
    }
    this.fields.set(key, f);
    return f;
  }

  // ---------- scenery beauty ----------

  recomputeBeauty(objects) {
    this.beauty.fill(0);
    for (const o of objects) {
      if (!o.beauty) continue;
      const ci = o.i + o.w / 2, cj = o.j + o.d / 2;
      const r = 3;
      for (let j = Math.floor(cj - r); j <= cj + r; j++) for (let i = Math.floor(ci - r); i <= ci + r; i++) {
        if (!inGrid(i, j)) continue;
        const d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj);
        if (d <= r) this.beauty[idx(i, j)] += o.beauty / (1 + d);
      }
    }
  }
}

export function dirBetween(a, b) {
  const di = ti(b) - ti(a), dj = tj(b) - tj(a);
  for (let d = 0; d < 4; d++) if (DIRS[d][0] === di && DIRS[d][1] === dj) return d;
  return -1;
}

// Rotated footprint: anchor (min corner) for a w×d object centred on tile (ci, cj) area.
export function footprintCells(i, j, w, d) {
  const cells = [];
  for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) cells.push([i + a, j + b]);
  return cells;
}

// Model rotation r (0..3): front faces DIRS[(1 + r) & 3]; root.rotation.y = −r·π/2.
export const frontDir = r => (1 + r) & 3;
export function rotDims(w, d, r) { return r & 1 ? [d, w] : [w, d]; }

// local (lx, lz) relative to an object's centre → world (x, z)
export function localToWorld(cx, cz, r, lx, lz) {
  const th = -r * Math.PI / 2, c = Math.cos(th), s = Math.sin(th);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}
