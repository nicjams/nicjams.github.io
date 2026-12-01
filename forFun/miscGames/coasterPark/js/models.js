// Coaster Park — procedural low-poly models: flat rides, stalls, scenery and small structures.
//
// Every model is centred on its footprint at the origin, sits on y = 0 and faces +z (guests
// enter / are served from +z). 1 unit = 1 tile ≈ 3 m. Geometry is built once per kind (or per
// scenery variant) and shared; materials are shared per colour. createModel() only assembles
// meshes, so hundreds of instances are cheap to make.
//
//   createModel(kind, { color, seed }) -> { root, update(dt, state) }
//   state = { time, running, phase, broken, occupancy }

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// Palette, footprints, heights
// ---------------------------------------------------------------------------

export const PALETTE = {
  wood: 0xb07a4a, darkWood: 0x7a4f2e,
  stone: 0xe3dccb, stoneDark: 0xb9b09c,
  metal: 0xc9ced6, darkMetal: 0x5d6470,
  red: 0xe2544b, cobalt: 0x2f6fde, teal: 0x14a3a8, yellow: 0xf4c542,
  orange: 0xf28c38, purple: 0x8e6bd8, pink: 0xec6aa0, white: 0xf6f4ef,
  leaf1: 0x4f9d4a, leaf2: 0x3f8a43, leaf3: 0x6dbb5a, pine: 0x2f6b45, trunk: 0x7a5232,
  water: 0x4aa8d8, grass: 0x8cc46a, path: 0xe3d6bd,
  green: 0x3fae6a, brass: 0xe2b245, ink: 0x2b2f38,
};
const P = PALETTE;

export const FOOTPRINTS = {
  carousel: [3, 3], ferris: [4, 2], swings: [4, 4], teacups: [3, 3], pirateShip: [5, 3], dropTower: [2, 2],
  burger: [1, 1], drinks: [1, 1], icecream: [1, 1], balloons: [1, 1], toilets: [1, 1],
  treeOak: [1, 1], treePine: [1, 1], treeBirch: [1, 1], treePalm: [1, 1], bush: [1, 1],
  flowers: [1, 1], hedge: [1, 1], fountain: [2, 2], statue: [1, 1],
  bench: [1, 1], lamp: [1, 1], bin: [1, 1],
  rideEntrance: [1, 1], rideExit: [1, 1], parkGate: [3, 1], stationRoof: [1, 1],
};

// Approximate maximum height (tiles) over the whole animation, for clearance checks.
export const HEIGHTS = {
  carousel: 2.0, ferris: 4.2, swings: 3.2, teacups: 1.15, pirateShip: 3.85, dropTower: 8.65,
  burger: 1.2, drinks: 1.35, icecream: 1.4, balloons: 1.7, toilets: 1.0,
  treeOak: 1.8, treePine: 2.5, treeBirch: 2.0, treePalm: 2.1, bush: 0.6,
  flowers: 0.3, hedge: 0.65, fountain: 1.45, statue: 1.7,
  bench: 0.3, lamp: 1.1, bin: 0.3,
  rideEntrance: 1.3, rideExit: 1.2, parkGate: 2.45, stationRoof: 1.4,
};

export const KINDS = Object.keys(FOOTPRINTS);
export const RIDE_KINDS = ['carousel', 'ferris', 'swings', 'teacups', 'pirateShip', 'dropTower'];

// ---------------------------------------------------------------------------
// Small math + deterministic random helpers
// ---------------------------------------------------------------------------

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const smoother = (x) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };

function hash32(...xs) {
  let h = 0x811c9dc5;
  for (const x of xs) {
    h ^= x | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
  }
  return h >>> 0;
}
function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (o) => (Number.isFinite(+o.seed) ? Math.abs(+o.seed | 0) : 0);
const colorOf = (c, fallback) => (c == null ? fallback : new THREE.Color(c).getHex());

function shade(hex, dl, dh = 0, ds = 0) {
  const c = new THREE.Color(hex), hsl = {};
  c.getHSL(hsl, THREE.SRGBColorSpace);
  c.setHSL((hsl.h + dh + 1) % 1, clamp01(hsl.s + ds), clamp01(hsl.l + dl), THREE.SRGBColorSpace);
  return c.getHex();
}

// Ride motion envelope: 0 at phase 0 and 1, ramps over the first / last 15 %.
const RAMP = 0.15;
export function envelope(phase) {
  const p = clamp01(phase);
  if (p < RAMP) return smooth(p / RAMP);
  if (p > 1 - RAMP) return smooth((1 - p) / RAMP);
  return 1;
}
// Rotation speed so that `revs` full turns happen over one cycle.
const spinRate = (revs) => (TAU * revs) / (1 - RAMP);

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

const _mats = new Map();
function mat(color, o = {}) {
  const key = [color, o.rough ?? 0.75, o.metal ?? 0, o.emissive ?? '', o.ei ?? 1,
    o.double ? 1 : 0, o.opacity ?? 1, o.map ? o.map.uuid : '', o.vc ? 1 : 0].join('|');
  let m = _mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.75, metalness: o.metal ?? 0, flatShading: true,
    });
    if (o.emissive != null) { m.emissive.setHex(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
    if (o.double) m.side = THREE.DoubleSide;
    if (o.opacity != null && o.opacity < 1) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
    if (o.map) m.map = o.map;
    if (o.vc) m.vertexColors = true;
    _mats.set(key, m);
  }
  return m;
}
const brass = () => mat(P.brass, { metal: 0.35, rough: 0.45 });
const metal = () => mat(P.metal, { metal: 0.25, rough: 0.5 });
const darkMetal = () => mat(P.darkMetal, { metal: 0.2, rough: 0.6 });
const cloth = (c) => mat(c, { double: true, rough: 0.8 });

const BULB = {
  on: mat(0xfff4d6, { emissive: 0xffc861, ei: 1.5, rough: 0.4 }),
  dim: mat(0xf1e4c4, { emissive: 0xffc861, ei: 0.3, rough: 0.4 }),
  off: mat(0x9e968a, { rough: 0.5 }),
};
const HAZ = {
  on: mat(0xffa23a, { emissive: 0xff5a00, ei: 2.4, rough: 0.35 }),
  off: mat(0x8a4a22, { rough: 0.5 }),
  smoke: mat(0xd9dcdf, { rough: 1 }),
};
const BEACON_RED = mat(0xff6a5a, { emissive: 0xff2a1a, ei: 2.2, rough: 0.35 });
const riderMat = mat(0xffffff, { vc: true, rough: 0.8 });

// ---------------------------------------------------------------------------
// Geometry helpers. A Kit collects transformed parts per material "slot" and merges each
// slot into one BufferGeometry; kits are cached by key so instances share geometry.
// ---------------------------------------------------------------------------

const _geo = new Map();
function cached(key, make) {
  let g = _geo.get(key);
  if (g === undefined) { g = make(); _geo.set(key, g); }
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3();

function placed(g, pos, rot, scale) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(out.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'color') out.deleteAttribute(name);
  }
  if (rot && rot.isQuaternion) _q.copy(rot);
  else if (rot) _q.setFromEuler(_e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0));
  else _q.identity();
  if (scale == null) _s.set(1, 1, 1);
  else if (typeof scale === 'number') _s.set(scale, scale, scale);
  else _s.set(scale[0], scale[1], scale[2]);
  _m4.compose(_p.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0), _q, _s);
  out.applyMatrix4(_m4);
  return out;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const cylG = (rt, rb, h, seg, open = false) =>
  cached(`cyl|${rt}|${rb}|${h}|${seg}|${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
const coneG = (r, h, seg) => cached(`cone|${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg));
const icoG = (r, d) => cached(`ico|${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d));
const sphG = (r, w, h, t0 = 0, tl = Math.PI) =>
  cached(`sph|${r}|${w}|${h}|${t0}|${tl}`, () => new THREE.SphereGeometry(r, w, h, 0, TAU, t0, tl));
const torusG = (R, t, rs, ts, arc = TAU) =>
  cached(`tor|${R}|${t}|${rs}|${ts}|${arc}`, () => new THREE.TorusGeometry(R, t, rs, ts, arc));
const latheG = (pts, seg) =>
  cached(`lathe|${pts.join(';')}|${seg}`, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg));

function triGeom(tris) {
  const arr = new Float32Array(tris.length * 3);
  tris.forEach((p, i) => { arr[i * 3] = p[0]; arr[i * 3 + 1] = p[1]; arr[i * 3 + 2] = p[2]; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  g.computeVertexNormals();
  return g;
}
const quad = (out, a, b, c, d) => { out.push(a, b, c, a, c, d); };

// Flip triangles of a convex solid so they face away from `c` (lets FrontSide culling work).
function orientOut(tris, c) {
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, d] = [tris[i], tris[i + 1], tris[i + 2]];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (a[0] + b[0] + d[0]) / 3 - c[0], my = (a[1] + b[1] + d[1]) / 3 - c[1], mz = (a[2] + b[2] + d[2]) / 3 - c[2];
    if (nx * mx + ny * my + nz * mz < 0) { tris[i + 1] = d; tris[i + 2] = b; }
  }
  return tris;
}

// Unit triangular prism: x ∈ [-.5,.5], base z ∈ [-.5,.5] at y = 0, ridge at y = 1, z = 0.
const prismG = () => cached('prism', () => {
  const a = [-0.5, 0, -0.5], b = [-0.5, 0, 0.5], c = [-0.5, 1, 0];
  const d = [0.5, 0, -0.5], e = [0.5, 0, 0.5], f = [0.5, 1, 0];
  const t = [a, b, c, d, f, e]; quad(t, a, d, e, b); quad(t, b, e, f, c); quad(t, c, f, d, a);
  return triGeom(orientOut(t, [0, 0.33, 0]));
});

// Leafy blob: icosahedron with deterministic per-vertex jitter (shared vertices move together).
function blobG(r, detail, seed, amt = 0.14) {
  return cached(`blob|${r}|${detail}|${seed}|${amt}`, () => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const h = hash32(Math.round(x * 997), Math.round(y * 997), Math.round(z * 997), seed);
      const f = 1 + amt * (((h & 1023) / 1023) * 2 - 1);
      pos.setXYZ(i, x * f, y * f, z * f);
    }
    g.computeVertexNormals();
    return g;
  });
}

class Kit {
  constructor() { this.parts = new Map(); }
  add(slot, g, pos, rot, scale) {
    let l = this.parts.get(slot);
    if (!l) this.parts.set(slot, (l = []));
    l.push(placed(g, pos, rot, scale));
    return this;
  }
  box(slot, size, pos, rot) { return this.add(slot, BOX, pos, rot, size); }
  cyl(slot, rt, rb, h, seg, pos, rot) { return this.add(slot, cylG(rt, rb, h, seg), pos, rot); }
  ball(slot, r, pos, scale, detail = 1) {
    return this.add(slot, icoG(1, detail), pos, null, scale ? [r * scale[0], r * scale[1], r * scale[2]] : r);
  }
  // Cylinder from a to b (radius ra at a, rb at b).
  beam(slot, a, b, ra, rb = ra, seg = 6) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, _d.normalize());
    return this.add(slot, cylG(rb, ra, 1, seg), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q, [1, len, 1]);
  }
  // Box from a to b with cross-section w × d.
  bar(slot, a, b, w, d = w) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, _d.normalize());
    return this.add(slot, BOX, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q, [w, len, d]);
  }
  build() {
    const out = {};
    for (const [slot, list] of this.parts) out[slot] = list.length === 1 ? list[0] : mergeGeometries(list, false);
    return out;
  }
}
const _kits = new Map();
function kit(key, fn) {
  let k = _kits.get(key);
  if (!k) { const K = new Kit(); fn(K); k = K.build(); _kits.set(key, k); }
  return k;
}

// Instantiate a kit: one mesh per slot. Slots named bulb*/glow*/spray* don't cast shadows.
function addKit(parent, geoms, mats) {
  const out = {};
  for (const slot in geoms) {
    const m = mats[slot];
    if (!m) throw new Error(`models.js: no material for slot "${slot}"`);
    const mesh = new THREE.Mesh(geoms[slot], m);
    const light = /^(bulb|glow|spray)/.test(slot);
    mesh.castShadow = !light;
    mesh.receiveShadow = !light;
    parent.add(mesh);
    out[slot] = mesh;
  }
  return out;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}

// Striped tent / cone canopy. profile: [[radius, y], ...] from the rim up to the top.
// Returns geometry for even (a) and odd (b) stripes, including a scalloped valance.
function tentGeoms(profile, segs, drop) {
  const A = [], B = [];
  const pt = (r, y, a) => [r * Math.cos(a), y, -r * Math.sin(a)];
  for (let i = 0; i < segs; i++) {
    const out = i & 1 ? B : A;
    const a0 = (i / segs) * TAU, a1 = ((i + 1) / segs) * TAU;
    for (let j = 0; j < profile.length - 1; j++) {
      const [r0, y0] = profile[j], [r1, y1] = profile[j + 1];
      if (r1 < 1e-6) out.push(pt(r0, y0, a0), pt(r0, y0, a1), [0, y1, 0]);
      else quad(out, pt(r0, y0, a0), pt(r0, y0, a1), pt(r1, y1, a1), pt(r1, y1, a0));
    }
    if (drop > 0) {
      const [r, y] = profile[0], n = 4;
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const b0 = a0 + (a1 - a0) * t0, b1 = a0 + (a1 - a0) * t1;
        const d0 = drop * (0.3 + 0.7 * Math.sin(Math.PI * t0)), d1 = drop * (0.3 + 0.7 * Math.sin(Math.PI * t1));
        quad(out, pt(r, y, b0), pt(r, y - d0, b0), pt(r, y - d1, b1), pt(r, y, b1));
      }
    }
  }
  return { a: triGeom(A), b: triGeom(B) };
}

// Striped shop awning: back edge along x at the origin, sloping to (y=-rise, z=depth).
function awningGeoms(w, depth, rise, stripes, drop) {
  return cached(`awning|${w}|${depth}|${rise}|${stripes}|${drop}`, () => {
    const A = [], B = [];
    for (let i = 0; i < stripes; i++) {
      const out = i & 1 ? B : A;
      const x0 = -w / 2 + (w * i) / stripes, x1 = -w / 2 + (w * (i + 1)) / stripes;
      const zm = depth * 0.5, ym = -rise * 0.38;
      quad(out, [x0, 0, 0], [x0, ym, zm], [x1, ym, zm], [x1, 0, 0]);
      quad(out, [x0, ym, zm], [x0, -rise, depth], [x1, -rise, depth], [x1, ym, zm]);
      const n = 4;
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const xa = x0 + (x1 - x0) * t0, xb = x0 + (x1 - x0) * t1;
        const d0 = drop * (0.3 + 0.7 * Math.sin(Math.PI * t0)), d1 = drop * (0.3 + 0.7 * Math.sin(Math.PI * t1));
        quad(out, [xa, -rise, depth], [xa, -rise - d0, depth], [xb, -rise - d1, depth], [xb, -rise, depth]);
      }
    }
    return { a: triGeom(A), b: triGeom(B) };
  });
}

// Flat disc (or annulus) split into alternating wedges, top at y = h, bottom at 0.
function wedgeDiscGeoms(rOut, rIn, h, segs) {
  return cached(`wdisc|${rOut}|${rIn}|${h}|${segs}`, () => {
    const A = [], B = [];
    const pt = (r, y, a) => [r * Math.cos(a), y, -r * Math.sin(a)];
    for (let i = 0; i < segs; i++) {
      const out = i & 1 ? B : A;
      const a0 = (i / segs) * TAU, a1 = ((i + 1) / segs) * TAU;
      if (rIn > 0) quad(out, pt(rIn, h, a0), pt(rOut, h, a0), pt(rOut, h, a1), pt(rIn, h, a1));
      else out.push([0, h, 0], pt(rOut, h, a0), pt(rOut, h, a1));
      quad(out, pt(rOut, 0, a0), pt(rOut, 0, a1), pt(rOut, h, a1), pt(rOut, h, a0));
    }
    return { a: triGeom(A), b: triGeom(B) };
  });
}

// Text / pictogram textures for signs.
const _tex = new Map();
function canvasTexture(key, w, h, draw) {
  let t = _tex.get(key);
  if (t !== undefined) return t;
  t = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  }
  _tex.set(key, t);
  return t;
}
const FONT = 'Inter, "Helvetica Neue", system-ui, -apple-system, sans-serif';
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function textSign(text, { w = 512, h = 128, bg = '#f6f4ef', fg = '#2f6fde', border = null, weight = 800, size = 0.62 } = {}) {
  return canvasTexture(`txt|${text}|${w}|${h}|${bg}|${fg}|${border}|${weight}|${size}`, w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (border) { g.strokeStyle = border; g.lineWidth = h * 0.08; roundRect(g, h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16, h * 0.14); g.stroke(); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let px = Math.round(h * size);
    g.font = `${weight} ${px}px ${FONT}`;
    while (g.measureText(text).width > w * 0.86 && px > 8) { px -= 2; g.font = `${weight} ${px}px ${FONT}`; }
    g.fillText(text, w / 2, h / 2 + px * 0.04);
  });
}
// A sign panel (plane) with a texture; falls back to a plain colour without a DOM.
function signMesh(tex, w, h, fallback = P.white) {
  const m = new THREE.Mesh(cached(`plane|${w}|${h}`, () => new THREE.PlaneGeometry(w, h)),
    tex ? mat(0xffffff, { map: tex, rough: 0.6 }) : mat(fallback));
  m.castShadow = false; m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------------------
// Shared bits: riders, ride motion, bulbs, breakdown cue
// ---------------------------------------------------------------------------

const SHIRTS = [P.red, P.cobalt, P.teal, P.yellow, P.orange, P.purple, P.pink, P.white, 0x4f9d4a, 0x35466e];
const SKINS = [0xf3cfac, 0xe2ad80, 0xb57a4f, 0x7a4c2e];
const HAIR = [0x2a211c, 0x5a3a22, 0xc9a35a, 0x1d1d20, 0x8c4a2a];
const PANTS = [0x35466e, 0x56606e, 0xa48c62, 0x2c3440];

function paint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// Seated figure (~0.29 tall), origin at the seat surface, facing +z. One draw call (vertex colours).
function riderGeom(v) {
  return cached(`rider|${v}`, () => {
    const h = hash32(v, 77);
    const shirt = SHIRTS[h % SHIRTS.length], skin = SKINS[(h >>> 5) % SKINS.length];
    const hair = HAIR[(h >>> 9) % HAIR.length], pants = PANTS[(h >>> 13) % PANTS.length];
    const parts = [
      paint(placed(BOX, [0, 0.025, 0.05], null, [0.1, 0.05, 0.12]), pants),
      paint(placed(BOX, [0, -0.04, 0.105], null, [0.09, 0.09, 0.045]), pants),
      paint(placed(cylG(0.048, 0.06, 0.15, 6), [0, 0.12, 0]), shirt),
      paint(placed(BOX, [-0.064, 0.125, 0.035], [-0.7, 0, 0], [0.028, 0.11, 0.03]), shirt),
      paint(placed(BOX, [0.064, 0.125, 0.035], [-0.7, 0, 0], [0.028, 0.11, 0.03]), shirt),
      paint(placed(sphG(0.05, 7, 5), [0, 0.235, 0]), skin),
      paint(placed(sphG(0.054, 7, 3, 0, Math.PI * 0.5), [0, 0.242, -0.006]), hair),
    ];
    return mergeGeometries(parts, false);
  });
}
function riderMesh(v) {
  const m = new THREE.Mesh(riderGeom(v), riderMat);
  m.castShadow = true;
  return m;
}

// Seat riders; visible in a deterministic order as occupancy rises.
class Riders {
  constructor(seed) { this.seed = seed >>> 0; this.list = []; this.occ = -1; this.order = null; }
  add(parent, x, y, z, ry = 0, s = 1) {
    const m = riderMesh(hash32(this.seed, this.list.length, 7) % 60);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    if (s !== 1) m.scale.setScalar(s);
    m.visible = false;
    parent.add(m);
    this.list.push(m);
    return m;
  }
  set(occ) {
    occ = clamp01(+occ || 0);
    if (occ === this.occ) return;
    this.occ = occ;
    if (!this.order || this.order.length !== this.list.length) {
      const r = rng(hash32(this.seed, 0x51ed));
      this.order = this.list.map((_, i) => i);
      for (let i = this.order.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
      }
    }
    const n = Math.round(occ * this.list.length);
    for (let k = 0; k < this.order.length; k++) this.list[this.order[k]].visible = k < n;
  }
}

// Turns the sim's (running, phase) into smooth motion. While running everything follows the
// phase exactly (so game-speed changes just work); if a ride is stopped mid-cycle (breakdown)
// it coasts to rest over COAST seconds instead of snapping.
//   ph    – phase used for poses (slows down while coasting)
//   dph   – phase advanced this frame (rotations integrate  angle += k · w · dph)
//   clock – like ph, but keeps its full rate while coasting (pendulums keep their period)
//   w     – motion strength 0..1 (envelope × coast fade)
const COAST = 2.2;
class Motion {
  constructor() { this.ph = 0; this.dph = 0; this.clock = 0; this.fade = 0; this.fadeS = 0; this.rate = 0; this.live = false; this.w = 0; this.time = 0; }
  step(dt, s) {
    dt = dt > 0 ? Math.min(dt, 0.25) : 0;
    this.time = Number.isFinite(s.time) ? s.time : this.time + dt;
    if (s.running && !s.broken) {
      const p = clamp01(+s.phase || 0);
      let d = p - this.ph;
      if (!this.live || d < 0 || d > 0.1) d = 0;
      if (d > 0 && dt > 0) this.rate = this.rate ? this.rate * 0.8 + (0.2 * d) / dt : d / dt;
      this.ph = p; this.dph = d; this.clock = p; this.fade = 1; this.live = true;
    } else {
      this.live = false;
      if (this.fade > 0) {
        this.fade = Math.max(0, this.fade - dt / COAST);
        const r = Math.min(this.rate, 0.2) * dt;
        this.dph = Math.min(r * smooth(this.fade), 1 - this.ph);
        this.ph += this.dph;
        this.clock += r;
      } else this.dph = 0;
    }
    this.fadeS = smooth(this.fade);
    this.w = envelope(this.ph) * this.fadeS;
  }
}

// Two interleaved sets of light bulbs: steady when idle, chasing while running, off when broken.
class Bulbs {
  constructor(meshes, a = 'bulbA', b = 'bulbB') { this.a = meshes[a]; this.b = meshes[b]; }
  update(time, running, broken) {
    let ma = BULB.on, mb = BULB.on;
    if (broken) ma = mb = BULB.off;
    else if (running) {
      const on = Math.floor(time * 3) % 2 === 0;
      ma = on ? BULB.on : BULB.dim; mb = on ? BULB.dim : BULB.on;
    }
    if (this.a) this.a.material = ma;
    if (this.b) this.b.material = mb;
  }
}
const bulbG = (r = 0.026) => cached(`bulb|${r}`, () => new THREE.OctahedronGeometry(r * 1.15, 0));

// Breakdown cue: blinking orange beacon + a wisp of smoke.
class Hazard {
  constructor(parent, x, y, z, s = 1.6) {
    this.g = group(parent, x, y, z);
    this.g.scale.setScalar(s);
    this.g.visible = false;
    const base = new THREE.Mesh(cylG(0.045, 0.055, 0.04, 8), darkMetal());
    base.position.y = 0.02;
    this.lens = new THREE.Mesh(sphG(0.045, 8, 4, 0, Math.PI * 0.5), HAZ.off);
    this.lens.position.y = 0.04;
    this.lens.scale.y = 1.3;
    this.g.add(base, this.lens);
    this.puffs = [];
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(icoG(1, 0), HAZ.smoke);
      p.scale.setScalar(0.03);
      this.g.add(p);
      this.puffs.push(p);
    }
    this.g.traverse((o) => { o.userData.fx = true; });
  }
  update(time, broken) {
    broken = !!broken;
    if (this.g.visible !== broken) this.g.visible = broken;
    if (!broken) return;
    this.lens.material = (time * 2.5) % 1 < 0.5 ? HAZ.on : HAZ.off;
    this.puffs.forEach((p, i) => {
      const t = (time * 0.45 + i / 3) % 1;
      p.position.set(0.05 * Math.sin(t * 5 + i * 2), 0.14 + t * 0.6, 0.04 * Math.cos(t * 4 + i));
      p.scale.setScalar(0.03 + 0.08 * Math.sin(Math.PI * t));
      p.rotation.set(t * 3, i, t * 2);
    });
  }
}

const noop = () => {};

// ---------------------------------------------------------------------------
// Carousel (3×3)
// ---------------------------------------------------------------------------

const HORSE_COATS = [
  { body: 0xf6f4ef, mane: 0xd9ad4f },
  { body: 0xc98f5e, mane: 0x4e3220 },
  { body: 0x8f99a8, mane: 0xf6f4ef },
];
const SADDLES = [P.cobalt, P.teal, P.pink, P.purple, P.yellow, P.orange];
const DECK = 0xcda477, DECK_B = 0xc0966a; // light deck boards for ride platforms (two tones)

function buildCarousel(o) {
  const accent = colorOf(o.color, P.red);
  const seed = seedOf(o);
  const root = new THREE.Group();
  const R = 1.0; // horse ring radius

  const base = kit('carousel.base', (k) => {
    k.cyl('stone', 1.47, 1.49, 0.08, 24, [0, 0.04, 0]);
  });
  addKit(root, base, { stone: mat(P.stone) });

  const spin = group(root);
  const spinK = kit('carousel.spin', (k) => {
    const dg = wedgeDiscGeoms(1.36, 0, 0.08, 24);
    k.add('deck', dg.a, [0, 0.08, 0]);
    k.add('deckB', dg.b, [0, 0.08, 0]);
    k.cyl('brass', 1.375, 1.375, 0.035, 24, [0, 0.135, 0]);
    k.cyl('white', 0.24, 0.27, 1.0, 12, [0, 0.66, 0]);
    k.cyl('canA', 0.3, 0.3, 0.07, 12, [0, 0.2, 0]);
    k.cyl('canA', 0.29, 0.29, 0.07, 12, [0, 1.11, 0]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      k.box('brass', [0.12, 0.52, 0.02], [0.262 * Math.cos(a), 0.66, -0.262 * Math.sin(a)], [0, a + Math.PI / 2, 0]);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      k.cyl('brass', 0.016, 0.016, 1.0, 5, [R * Math.cos(a), 0.66, -R * Math.sin(a)]);
    }
    // rounding board: a drum under the canopy rim, then the striped tent
    k.cyl('white', 1.37, 1.37, 0.035, 24, [0, 1.155, 0]);
    k.cyl('canA', 1.34, 1.34, 0.08, 24, [0, 1.19, 0]);
    const t = tentGeoms([[1.42, 0], [1.02, 0.24], [0.48, 0.5], [0, 0.63]], 12, 0.14);
    k.add('canA', t.a, [0, 1.23, 0]);
    k.add('canB', t.b, [0, 1.23, 0]);
    k.cyl('brass', 0.035, 0.065, 0.08, 8, [0, 1.88, 0]);
    k.ball('brass', 0.05, [0, 1.94, 0]);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      k.add(i & 1 ? 'bulbB' : 'bulbA', bulbG(0.028), [1.43 * Math.cos(a), 1.23, -1.43 * Math.sin(a)]);
    }
  });
  const spinMeshes = addKit(spin, spinK, {
    deck: mat(DECK), deckB: mat(DECK_B), brass: brass(), white: mat(P.white),
    canA: cloth(accent), canB: cloth(P.white), bulbA: BULB.on, bulbB: BULB.on,
  });
  const bulbs = new Bulbs(spinMeshes);

  // Horse, facing +z, body centred on its pole.
  const horseK = kit('carousel.horse', (k) => {
    k.add('coat', cylG(0.06, 0.06, 0.26, 6), [0, 0, 0], [Math.PI / 2, 0, 0]);
    k.bar('coat', [0, 0.0, 0.09], [0, 0.15, 0.16], 0.065, 0.075);
    k.box('coat', [0.065, 0.07, 0.14], [0, 0.17, 0.205], [0.6, 0, 0]);
    k.box('coat', [0.014, 0.045, 0.014], [-0.022, 0.225, 0.165]);
    k.box('coat', [0.014, 0.045, 0.014], [0.022, 0.225, 0.165]);
    k.bar('coat', [-0.03, -0.03, 0.08], [-0.03, -0.11, 0.19], 0.03);
    k.bar('coat', [0.03, -0.03, 0.08], [0.03, -0.16, 0.12], 0.03);
    k.bar('coat', [-0.03, -0.03, -0.08], [-0.03, -0.15, -0.17], 0.03);
    k.bar('coat', [0.03, -0.03, -0.08], [0.03, -0.165, -0.12], 0.03);
    k.bar('mane', [0, 0.07, 0.09], [0, 0.205, 0.165], 0.026, 0.035);
    k.bar('mane', [0, 0.03, -0.12], [0, -0.07, -0.2], 0.032, 0.03);
    k.box('saddle', [0.135, 0.06, 0.12], [0, 0.03, -0.01]);
    k.box('saddle', [0.1, 0.03, 0.09], [0, 0.07, -0.01]);
  });

  const riders = new Riders(hash32(seed, 1));
  const horses = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const g = group(spin, R * Math.cos(a), 0.5, -R * Math.sin(a));
    g.rotation.y = a + Math.PI;
    g.scale.setScalar(1.15);
    const coat = HORSE_COATS[i % 3];
    addKit(g, horseK, { coat: mat(coat.body), mane: mat(coat.mane), saddle: mat(SADDLES[i % SADDLES.length]) });
    riders.add(g, 0, 0.085, -0.01, 0, 0.87);
    horses.push(g);
  }

  const motion = new Motion();
  const hazard = new Hazard(root, 0, 1.98, 0);
  let angle = 0;
  const pose = () => {
    spin.rotation.y = angle;
    for (let i = 0; i < horses.length; i++) horses[i].position.y = 0.5 + 0.065 * Math.sin(3 * angle + (i * TAU) / 3);
  };
  pose();
  return {
    root,
    update(dt, s = {}) {
      motion.step(dt, s);
      angle += spinRate(3) * motion.w * motion.dph;
      pose();
      riders.set(s.occupancy);
      bulbs.update(motion.time, motion.live, s.broken);
      hazard.update(motion.time, s.broken);
    },
  };
}

// ---------------------------------------------------------------------------
// Ferris wheel (4×2): wheel in the x–y plane, faces ±z
// ---------------------------------------------------------------------------

const FERRIS_R = 1.75, FERRIS_HUB = 2.42, FERRIS_N = 10;
const GONDOLA_COLORS = [P.red, P.yellow, P.teal, P.cobalt, P.orange, P.purple, P.pink, 0x4fb36a, P.yellow, P.teal];

function buildFerris(o) {
  const seed = seedOf(o);
  const root = new THREE.Group();
  const R = FERRIS_R, H = FERRIS_HUB;

  const frameK = kit('ferris.frame', (k) => {
    k.box('stone', [3.5, 0.04, 1.75], [0, 0.02, 0]);
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        k.beam('frame', [sx * 1.32, 0.04, sz * 0.74], [0, H, sz * 0.37], 0.06, 0.045);
        k.box('stoneDark', [0.22, 0.08, 0.22], [sx * 1.32, 0.06, sz * 0.74]);
      }
      const t = (1.05 - 0.04) / (H - 0.04);
      k.beam('frame', [-1.32 * (1 - t), 1.05, sz * (0.74 - 0.37 * t)], [1.32 * (1 - t), 1.05, sz * (0.74 - 0.37 * t)], 0.035);
      k.cyl('frame', 0.11, 0.11, 0.1, 10, [0, H, sz * 0.4], [Math.PI / 2, 0, 0]);
    }
    k.cyl('dark', 0.05, 0.05, 0.9, 8, [0, H, 0], [Math.PI / 2, 0, 0]);
    // boarding platform with rails and steps
    k.box('deck', [1.1, 0.12, 1.15], [0, 0.06, 0.32]);
    k.box('stoneDark', [1.14, 0.03, 1.19], [0, 0.015, 0.32]);
    k.box('stoneDark', [0.62, 0.06, 0.12], [0, 0.03, 0.935]);
    for (const sx of [-1, 1]) {
      for (const z of [-0.2, 0.32, 0.84]) k.box('rail', [0.03, 0.22, 0.03], [sx * 0.53, 0.23, z]);
      k.box('rail', [0.035, 0.03, 1.08], [sx * 0.53, 0.34, 0.32]);
    }
    // operator booth
    k.box('white', [0.32, 0.34, 0.3], [0.82, 0.21, 0.62]);
    k.box('glass', [0.22, 0.12, 0.31], [0.82, 0.27, 0.62]);
    k.box('gondola', [0.38, 0.05, 0.36], [0.82, 0.405, 0.62]);
  });
  addKit(root, frameK, {
    stone: mat(P.stone), stoneDark: mat(P.stoneDark), frame: metal(), dark: darkMetal(), deck: mat(DECK),
    rail: mat(P.white), white: mat(P.white), glass: mat(0x3e4a5c, { rough: 0.3 }), gondola: mat(colorOf(o.color, P.red)),
  });

  const wheel = group(root, 0, H, 0);
  const wheelK = kit('ferris.wheel', (k) => {
    for (const z of [-0.18, 0.18]) {
      k.add('rim', torusG(R, 0.032, 5, 44), [0, 0, z]);
      k.add('rim', torusG(R * 0.42, 0.024, 4, 24), [0, 0, z]);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU;
        k.beam('rim', [0, 0, z * 1.9], [R * Math.cos(a), R * Math.sin(a), z], 0.011, 0.011, 4);
      }
      for (let i = 0; i < 30; i++) {
        const a = ((i + 0.5) / 30) * TAU;
        k.add(i & 1 ? 'bulbB' : 'bulbA', bulbG(0.03), [R * Math.cos(a), R * Math.sin(a), z * 1.22]);
      }
    }
    for (let i = 0; i < FERRIS_N; i++) {
      const a = -Math.PI / 2 + (i / FERRIS_N) * TAU;
      k.cyl('dark', 0.018, 0.018, 0.44, 5, [R * Math.cos(a), R * Math.sin(a), 0], [Math.PI / 2, 0, 0]);
      // zig-zag truss between the two rims
      const b = a + Math.PI / FERRIS_N;
      k.beam('rim', [R * Math.cos(a), R * Math.sin(a), -0.18], [R * Math.cos(b), R * Math.sin(b), 0.18], 0.01, 0.01, 3);
      k.beam('rim', [R * Math.cos(a), R * Math.sin(a), 0.18], [R * Math.cos(b), R * Math.sin(b), -0.18], 0.01, 0.01, 3);
    }
    k.cyl('hub', 0.11, 0.11, 0.5, 12, [0, 0, 0], [Math.PI / 2, 0, 0]);
    k.cyl('white', 0.18, 0.18, 0.04, 12, [0, 0, 0.27], [Math.PI / 2, 0, 0]);
    k.cyl('white', 0.18, 0.18, 0.04, 12, [0, 0, -0.27], [Math.PI / 2, 0, 0]);
    k.cyl('hub', 0.08, 0.08, 0.05, 12, [0, 0, 0.3], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(i & 1 ? 'bulbB' : 'bulbA', bulbG(0.024), [0.14 * Math.cos(a), 0.14 * Math.sin(a), 0.3]);
    }
  });
  const wm = addKit(wheel, wheelK, { rim: mat(P.white, { rough: 0.6 }), dark: darkMetal(), hub: mat(colorOf(o.color, P.cobalt)), white: mat(P.white), bulbA: BULB.on, bulbB: BULB.on });
  const bulbs = new Bulbs(wm);

  // Gondola: hangs below its pivot (origin).
  const gondK = kit('ferris.gondola', (k) => {
    k.bar('dark', [0, 0.02, 0], [0, -0.03, 0], 0.03);
    k.add('roof', coneG(0.2, 0.08, 8), [0, -0.06, 0], null, [1, 1, 0.78]);
    k.add('roof', cylG(0.2, 0.2, 0.025, 8), [0, -0.11, 0], null, [1, 1, 0.78]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.bar('dark', [sx * 0.13, -0.12, sz * 0.085], [sx * 0.135, -0.29, sz * 0.09], 0.014);
    k.add('cabin', cylG(0.17, 0.13, 0.23, 8), [0, -0.405, 0], null, [1, 1, 0.8]);
    k.add('trim', cylG(0.175, 0.175, 0.03, 8), [0, -0.29, 0], null, [1, 1, 0.8]);
  });
  const riders = new Riders(hash32(seed, 2));
  const gondolas = [];
  for (let i = 0; i < FERRIS_N; i++) {
    const a = -Math.PI / 2 + (i / FERRIS_N) * TAU;
    const g = group(wheel, R * Math.cos(a), R * Math.sin(a), 0);
    const c = o.color != null ? colorOf(o.color, P.red) : GONDOLA_COLORS[i % GONDOLA_COLORS.length];
    addKit(g, gondK, { dark: darkMetal(), roof: mat(P.white), cabin: mat(c), trim: mat(shade(c, -0.12)) });
    riders.add(g, -0.065, -0.42, -0.05, 0, 0.9);
    riders.add(g, 0.065, -0.42, -0.05, 0, 0.9);
    gondolas.push(g);
  }

  const motion = new Motion();
  const hazard = new Hazard(root, 0, H + 0.12, 0.39);
  let angle = 0;
  return {
    root,
    update(dt, s = {}) {
      motion.step(dt, s);
      angle += spinRate(1.5) * motion.w * motion.dph;
      wheel.rotation.z = angle;
      const sway = 0.05 * motion.w * Math.sin(motion.time * 1.7);
      for (let i = 0; i < gondolas.length; i++) gondolas[i].rotation.z = -angle + sway * Math.sin(i * 1.3 + motion.time * 0.6);
      riders.set(s.occupancy);
      bulbs.update(motion.time, motion.live, s.broken);
      hazard.update(motion.time, s.broken);
    },
  };
}

// ---------------------------------------------------------------------------
// Wave swinger (4×4): rising, tilting, spinning top with chairs on chains
// ---------------------------------------------------------------------------

const SW = { R0: 0.85, L: 1.3, REST: 1.72, RISE: 0.9, N: 12, MAXPHI: 40 * DEG, TILT: 6 * DEG };

function buildSwings(o) {
  const accent = colorOf(o.color, P.purple);
  const seed = seedOf(o);
  const root = new THREE.Group();

  const baseK = kit('swings.base', (k) => {
    k.cyl('stone', 1.94, 1.96, 0.08, 24, [0, 0.04, 0]);
    const dg = wedgeDiscGeoms(1.8, 0, 0.03, 24);
    k.add('deck', dg.a, [0, 0.08, 0]);
    k.add('deckB', dg.b, [0, 0.08, 0]);
    const n = 20, rr = 1.88;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI / 2 + Math.PI / n; // gap centred on +z
      k.cyl('dark', 0.014, 0.014, 0.22, 4, [rr * Math.cos(a), 0.19, -rr * Math.sin(a)]);
      if (i < n - 1) {
        const b = ((i + 1) / n) * TAU - Math.PI / 2 + Math.PI / n;
        k.beam('dark', [rr * Math.cos(a), 0.3, -rr * Math.sin(a)], [rr * Math.cos(b), 0.3, -rr * Math.sin(b)], 0.014, 0.014, 4);
      }
    }
    k.cyl('canA', 0.36, 0.38, 0.42, 12, [0, 0.29, 0]);
    k.cyl('white', 0.39, 0.39, 0.05, 12, [0, 0.52, 0]);
    k.cyl('tower', 0.16, 0.17, 2.85, 10, [0, 1.5, 0]);
    for (const y of [0.9, 1.4, 2.4, 2.75]) k.cyl('canA', 0.18, 0.18, 0.05, 10, [0, y, 0]);
    k.cyl('brass', 0.04, 0.12, 0.12, 8, [0, 2.98, 0]);
    k.ball('brass', 0.06, [0, 3.08, 0]);
  });
  addKit(root, baseK, { stone: mat(P.stone), deck: mat(DECK), deckB: mat(DECK_B), dark: darkMetal(), canA: mat(accent), white: mat(P.white), tower: mat(P.white), brass: brass() });

  const lift = group(root, 0, SW.REST, 0);
  const tilt = group(lift);
  const spin = group(tilt);
  const topK = kit('swings.top', (k) => {
    const t = tentGeoms([[1.0, 0], [0.62, 0.24], [0.24, 0.42]], 12, 0.13);
    k.add('canA', t.a);
    k.add('canB', t.b);
    k.cyl('white', 0.98, 0.98, 0.04, 24, [0, -0.02, 0]);
    k.cyl('canA', 0.24, 0.24, 0.15, 12, [0, 0.49, 0]);
    k.cyl('white', 0.26, 0.26, 0.03, 12, [0, 0.42, 0]);
    k.cyl('dark', 0.22, 0.22, 0.2, 12, [0, -0.12, 0]);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      k.add(i & 1 ? 'bulbB' : 'bulbA', bulbG(0.026), [1.005 * Math.cos(a), 0.005, -1.005 * Math.sin(a)]);
    }
    for (let i = 0; i < SW.N; i++) {
      const a = ((i + 0.5) / SW.N) * TAU;
      k.box('dark', [0.2, 0.03, 0.03], [SW.R0 * Math.cos(a), -0.045, -SW.R0 * Math.sin(a)], [0, a, 0]);
    }
  });
  const tm = addKit(spin, topK, { canA: cloth(accent), canB: cloth(P.white), white: mat(P.white), dark: darkMetal(), bulbA: BULB.on, bulbB: BULB.on });
  const bulbs = new Bulbs(tm);

  const chairK = kit('swings.chair', (k) => {
    const L = SW.L;
    k.box('chair', [0.17, 0.03, 0.15], [0, -L, 0]);
    k.box('chair', [0.17, 0.15, 0.025], [0, -L + 0.085, -0.075]);
    for (const sx of [-1, 1]) {
      k.box('dark', [0.018, 0.018, 0.14], [sx * 0.085, -L + 0.07, 0]);
      k.beam('chain', [sx * 0.07, 0, 0], [sx * 0.085, -L + 0.16, -0.075], 0.0055, 0.0055, 3);
      k.beam('chain', [sx * 0.07, 0, 0], [sx * 0.085, -L + 0.07, 0.07], 0.0055, 0.0055, 3);
    }
    k.box('dark', [0.12, 0.015, 0.03], [0, -L - 0.11, 0.1]);
    k.bar('dark', [0, -L - 0.015, 0.07], [0, -L - 0.11, 0.1], 0.015);
  });
  const riders = new Riders(hash32(seed, 3));
  const chairs = [];
  for (let i = 0; i < SW.N; i++) {
    const a = ((i + 0.5) / SW.N) * TAU;
    const pivot = group(spin, SW.R0 * Math.cos(a), -0.06, -SW.R0 * Math.sin(a));
    pivot.rotation.y = a;
    const swing = group(pivot);
    addKit(swing, chairK, { chair: mat(i & 1 ? P.yellow : P.white), dark: darkMetal(), chain: metal() });
    riders.add(swing, 0, -SW.L + 0.015, 0);
    chairs.push({ pivot, swing });
  }

  const motion = new Motion();
  const hazard = new Hazard(root, 0, 3.13, 0);
  let angle = 0;
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
  const va = new THREE.Vector3(), D = new THREE.Vector3();
  return {
    root,
    update(dt, s = {}) {
      motion.step(dt, s);
      const w = motion.w;
      angle -= spinRate(5) * w * motion.dph; // clockwise: chairs face +z of their pivot
      lift.position.y = SW.REST + SW.RISE * smooth(w * 1.15);
      const tw = SW.TILT * smooth((w - 0.55) / 0.45);
      const tp = TAU * 3 * motion.ph;
      tilt.rotation.set(tw * Math.cos(tp), 0, tw * Math.sin(tp));
      spin.rotation.y = angle;
      // Chains hang along gravity + centrifugal force, measured in the (unrotated) lift frame.
      const phi = Math.atan(Math.tan(SW.MAXPHI) * w * w);
      const sp = Math.sin(phi), cp = Math.cos(phi);
      tilt.updateMatrix(); spin.updateMatrix();
      qa.copy(tilt.quaternion).multiply(spin.quaternion);
      qb.copy(qa).invert();
      for (const c of chairs) {
        va.copy(c.pivot.position).applyQuaternion(qa);
        const rl = Math.hypot(va.x, va.z) || 1;
        D.set((sp * va.x) / rl, -cp, (sp * va.z) / rl).applyQuaternion(qb);
        qc.copy(c.pivot.quaternion).invert();
        D.applyQuaternion(qc);
        c.swing.quaternion.setFromUnitVectors(DOWN, D);
      }
      riders.set(s.occupancy);
      bulbs.update(motion.time, motion.live, s.broken);
      hazard.update(motion.time, s.broken);
    },
  };
}

// ---------------------------------------------------------------------------
// Teacups (3×3): base disc → 3 turntables → 2 cups each, plus a teapot centrepiece
// ---------------------------------------------------------------------------

const CUP_COLORS = [P.teal, P.yellow, P.cobalt, P.orange, P.purple, P.red];

function buildTeacups(o) {
  const accent = colorOf(o.color, P.pink);
  const seed = seedOf(o);
  const root = new THREE.Group();

  const staticK = kit('teacups.static', (k) => {
    k.cyl('stone', 1.46, 1.48, 0.07, 24, [0, 0.035, 0]);
    k.cyl('white', 0.13, 0.2, 0.5, 10, [0, 0.3, 0]);
    k.cyl('brass', 0.22, 0.22, 0.04, 10, [0, 0.54, 0]);
    // teapot (body lathe, lid, spout, handle) on the pedestal
    const y0 = 0.55;
    k.add('pot', latheG([[0, 0], [0.18, 0.01], [0.27, 0.09], [0.31, 0.2], [0.29, 0.3], [0.22, 0.37], [0.15, 0.39], [0, 0.39]], 12), [0, y0, 0]);
    k.cyl('brass', 0.16, 0.16, 0.025, 12, [0, y0 + 0.395, 0]);
    k.cyl('pot', 0.1, 0.15, 0.06, 12, [0, y0 + 0.435, 0]);
    k.ball('brass', 0.045, [0, y0 + 0.5, 0]);
    k.beam('pot', [0.24, y0 + 0.14, 0], [0.47, y0 + 0.38, 0], 0.06, 0.03, 8);
    k.cyl('pot', 0.035, 0.035, 0.03, 8, [0.48, y0 + 0.395, 0]);
    k.add('pot', torusG(0.12, 0.03, 5, 10, Math.PI), [-0.27, y0 + 0.2, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.3, yy = i & 1 ? 0.25 : 0.14, rr = i & 1 ? 0.3 : 0.29;
      k.add('dots', cylG(1, 1, 1, 7), [rr * Math.cos(a), y0 + yy, -rr * Math.sin(a)], [Math.PI / 2, a + Math.PI / 2, 0], [0.036, 0.014, 0.036]);
    }
  });
  addKit(root, staticK, { stone: mat(P.stone), white: mat(P.white), brass: brass(), pot: mat(accent, { rough: 0.5 }), dots: mat(P.white, { rough: 0.5 }) });

  const disc = group(root);
  const dg = wedgeDiscGeoms(1.34, 0.22, 0.06, 16);
  const discK = kit('teacups.disc', (k) => {
    k.add('discA', dg.a, [0, 0.07, 0]);
    k.add('discB', dg.b, [0, 0.07, 0]);
    k.add('brass', torusG(1.34, 0.022, 4, 32), [0, 0.13, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      k.add(i & 1 ? 'bulbB' : 'bulbA', bulbG(0.024), [1.34 * Math.cos(a), 0.155, -1.34 * Math.sin(a)]);
    }
  });
  const dm = addKit(disc, discK, { discA: mat(accent), discB: mat(P.white), brass: brass(), bulbA: BULB.on, bulbB: BULB.on });
  const bulbs = new Bulbs(dm);

  const ttK = kit('teacups.turntable', (k) => {
    k.cyl('tt', 0.5, 0.5, 0.04, 16, [0, 0.02, 0]);
    k.cyl('ttRim', 0.52, 0.52, 0.02, 16, [0, 0.01, 0]);
    k.cyl('ttRim', 0.08, 0.08, 0.02, 8, [0, 0.045, 0]);
  });
  const cupK = kit('teacups.cup', (k) => {
    k.add('cup', latheG([[0, 0.04], [0.1, 0.04], [0.155, 0.085], [0.19, 0.16], [0.205, 0.245], [0.205, 0.285]], 12));
    k.add('cupIn', latheG([[0.205, 0.285], [0.185, 0.26], [0.17, 0.17], [0.13, 0.11], [0, 0.1]], 12));
    k.cyl('cup', 0.09, 0.11, 0.045, 12, [0, 0.022, 0]);
    k.add('brass', torusG(0.205, 0.011, 3, 16), [0, 0.282, 0], [Math.PI / 2, 0, 0]);
    k.add('cup', torusG(0.065, 0.022, 4, 8, Math.PI), [0.19, 0.17, 0], [0, 0, -Math.PI / 2]);
    k.cyl('dark', 0.018, 0.018, 0.1, 5, [0, 0.15, 0]);
    k.add('brass', torusG(0.055, 0.012, 3, 10), [0, 0.205, 0], [Math.PI / 2, 0, 0]);
  });

  const riders = new Riders(hash32(seed, 4));
  const tts = [], cups = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2;
    const tt = group(disc, 0.74 * Math.cos(a), 0.13, -0.74 * Math.sin(a));
    addKit(tt, ttK, { tt: mat(P.white), ttRim: mat(P.yellow) });
    tts.push(tt);
    for (let j = 0; j < 2; j++) {
      const cup = group(tt, j ? 0.24 : -0.24, 0.04, 0);
      addKit(cup, cupK, { cup: mat(CUP_COLORS[(i * 2 + j) % CUP_COLORS.length], { rough: 0.5 }), cupIn: mat(P.white, { double: true, rough: 0.5 }), brass: brass(), dark: darkMetal() });
      riders.add(cup, 0.085, 0.1, 0, -Math.PI / 2);
      riders.add(cup, -0.085, 0.1, 0, Math.PI / 2);
      cup.rotation.y = hash32(seed, i, j) % 628 / 100;
      cups.push({ g: cup, dir: (i + j) & 1 ? 1 : -1, k: 4 + ((i * 2 + j) % 3), off: i * 2.1 + j });
    }
  }

  const motion = new Motion();
  const hazard = new Hazard(root, 0, 1.1, 0);
  let a0 = 0, a1 = 0;
  return {
    root,
    update(dt, s = {}) {
      motion.step(dt, s);
      const dw = motion.w * motion.dph;
      a0 += spinRate(2) * dw;
      a1 -= spinRate(3) * dw;
      disc.rotation.y = a0;
      for (const t of tts) t.rotation.y = a1;
      for (const c of cups) {
        const k = c.k + 2.5 * Math.sin(TAU * 2 * motion.ph + c.off); // riders turn the wheel
        c.g.rotation.y += c.dir * spinRate(k) * dw;
      }
      riders.set(s.occupancy);
      bulbs.update(motion.time, motion.live, s.broken);
      hazard.update(motion.time, s.broken);
    },
  };
}

// ---------------------------------------------------------------------------
// Pirate ship (5×3): boat along x swinging about a z axle at y = PIV
// ---------------------------------------------------------------------------

const PS = { PIV: 3.05, L: 1.38, AMP: 65 * DEG, SWINGS: 7 };
const hullYS = (u) => -2.1 + 0.62 * Math.pow(u, 2.3); // gunwale (sheer) height, ship-local
const hullYK = (u) => -2.6 + 1.0 * Math.pow(u, 2.0);  // keel height
const hullB = (u) => 0.05 + 0.44 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.2)), 0.5); // half beam

function pirateHull(k) {
  const N = 14, L = PS.L, st = [];
  for (let j = 0; j <= N; j++) {
    const x = -L + (2 * L * j) / N, u = Math.abs(x / L);
    const b = hullB(u), ys = hullYS(u), yk = hullYK(u), ym = ys - 0.42 * (ys - yk);
    st.push({ x, b, ys, yk, pts: [[x, ys, -b], [x, ym, -0.97 * b], [x, yk, -0.55 * b], [x, yk, 0.55 * b], [x, ym, 0.97 * b], [x, ys, b]] });
  }
  const band = [], low = [], inner = [], deck = [];
  for (let j = 0; j < N; j++) {
    const A = st[j].pts, B = st[j + 1].pts;
    for (let s = 0; s < 5; s++) {
      quad(s === 0 || s === 4 ? band : low, A[s], B[s], B[s + 1], A[s + 1]);
      quad(inner, A[s + 1], B[s + 1], B[s], A[s]);
    }
    const fa = st[j].yk + 0.1, fb = st[j + 1].yk + 0.1;
    const wa = 0.7 * st[j].b, wb = 0.7 * st[j + 1].b;
    quad(deck, [st[j].x, fa, -wa], [st[j + 1].x, fb, -wb], [st[j + 1].x, fb, wb], [st[j].x, fa, wa]);
    for (const sz of [-1, 1]) k.bar('brass', [st[j].x, st[j].ys + 0.012, sz * st[j].b], [st[j + 1].x, st[j + 1].ys + 0.012, sz * st[j + 1].b], 0.035, 0.035);
  }
  const caps = [];
  for (const e of [st[0], st[N]]) for (let s = 1; s < 5; s++) caps.push(e.pts[0], e.pts[s], e.pts[s + 1]);
  orientOut(caps, [0, -2.3, 0]);
  for (let i = 0; i < caps.length; i += 3) { low.push(caps[i], caps[i + 1], caps[i + 2]); inner.push(caps[i], caps[i + 2], caps[i + 1]); }
  k.add('band', triGeom(band));
  k.add('hull', triGeom(low));
  k.add('inner', triGeom(inner));
  k.add('deck', triGeom(deck));
}

function buildPirateShip(o) {
  const accent = colorOf(o.color, P.red);
  const seed = seedOf(o);
  const root = new THREE.Group();

  const frameK = kit('pirate.frame', (k) => {
    k.box('stone', [4.3, 0.04, 2.8], [0, 0.02, 0]);
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        k.beam('frame', [sx * 1.85, 0.04, sz * 1.22], [0, PS.PIV + 0.05, sz * 1.08], 0.06, 0.045, 8);
        k.box('stoneDark', [0.26, 0.08, 0.26], [sx * 1.85, 0.06, sz * 1.22]);
      }
      const t = (1.3 - 0.04) / (PS.PIV + 0.01);
      k.beam('frame', [-1.85 * (1 - t), 1.3, sz * (1.22 - 0.14 * t)], [1.85 * (1 - t), 1.3, sz * (1.22 - 0.14 * t)], 0.035);
      k.cyl('joint', 0.13, 0.13, 0.14, 10, [0, PS.PIV, sz * 1.1], [Math.PI / 2, 0, 0]);
    }
    k.cyl('dark', 0.05, 0.05, 2.3, 8, [0, PS.PIV, 0], [Math.PI / 2, 0, 0]);
    // boarding platform + steps on the +z side
    k.box('stoneDark', [2.0, 0.46, 0.46], [0, 0.23, 0.84]);
    k.box('deckP', [2.04, 0.04, 0.5], [0, 0.48, 0.84]);
    for (let i = 0; i < 3; i++) k.box('stoneDark', [0.6, 0.34 - i * 0.11, 0.13], [0, (0.34 - i * 0.11) / 2, 1.135 + i * 0.13]);
    for (const sx of [-1, 1]) {
      for (const z of [0.64, 1.04]) k.box('rail', [0.03, 0.22, 0.03], [sx * 0.99, 0.61, z]);
      k.box('rail', [0.035, 0.03, 0.44], [sx * 0.99, 0.72, 0.84]);
    }
  });
  addKit(root, frameK, { stone: mat(P.stone), stoneDark: mat(P.stoneDark), frame: metal(), joint: mat(colorOf(o.color, P.red)), dark: darkMetal(), deckP: mat(DECK), rail: mat(P.white) });

  const ship = group(root, 0, PS.PIV, 0);
  const shipK = kit('pirate.ship', (k) => {
    pirateHull(k);
    // swing arms (A-shapes on both sides) + hub
    k.cyl('dark', 0.1, 0.1, 1.24, 10, [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) k.beam('arm', [0, 0, sz * 0.56], [sx * 0.62, hullYS(0.45) + 0.03, sz * 0.53], 0.055, 0.05);
      k.beam('arm', [-0.62, hullYS(0.45) + 0.03, sz * 0.53], [0.62, hullYS(0.45) + 0.03, sz * 0.53], 0.04);
      k.beam('arm', [-0.33, -1.15, sz * 0.545], [0.33, -1.15, sz * 0.545], 0.03);
    }
    // gun ports
    for (const x of [-0.85, -0.45, 0.45, 0.85]) {
      const u = Math.abs(x / PS.L), b = hullB(u), ys = hullYS(u), yk = hullYK(u);
      const y = ys - 0.2 * (ys - yk);
      for (const sz of [-1, 1]) k.box('ports', [0.1, 0.07, 0.02], [x, y, sz * (0.985 * b + 0.012)]);
    }
    // benches: rows face the middle of the boat
    for (const x of [0.3, 0.57, 0.84]) {
      for (const sx of [-1, 1]) {
        const u = x / PS.L, b = hullB(u);
        const floor = hullYK(u) + 0.1, seat = Math.max(hullYS(u) - 0.16, floor + 0.07);
        k.box('deck', [0.12, seat - floor, 1.6 * b], [sx * x, (seat + floor) / 2, 0]);
        k.box('band', [0.035, 0.2, 1.6 * b], [sx * (x + 0.075), seat + 0.08, 0]);
      }
    }
    // mast, yards, sail
    k.beam('wood', [0, hullYK(0) + 0.1, 0], [0, -0.72, 0], 0.04, 0.03);
    k.beam('wood', [0, -1.12, -0.44], [0, -1.12, 0.44], 0.02);
    k.beam('wood', [0, -1.96, -0.44], [0, -1.96, 0.44], 0.02);
    k.cyl('wood', 0.1, 0.08, 0.08, 8, [0, -0.86, 0]);
    const S = { sail: [], canA: [] };
    const nz = 4, ny = 3, sailX = (zt, yt) => 0.09 * Math.sin(Math.PI * zt) * Math.sin(Math.PI * (0.15 + 0.7 * yt));
    for (let iy = 0; iy < ny; iy++) {
      for (let iz = 0; iz < nz; iz++) {
        const z0 = iz / nz, z1 = (iz + 1) / nz, y0 = iy / ny, y1 = (iy + 1) / ny;
        const P0 = (zt, yt) => [sailX(zt, yt), -1.94 + 0.8 * yt, -0.4 + 0.8 * zt];
        quad(iy === 1 ? S.canA : S.sail, P0(z0, y0), P0(z1, y0), P0(z1, y1), P0(z0, y1));
      }
    }
    k.add('sail', triGeom(S.sail));
    k.add('stripe', triGeom(S.canA));
    k.add('flag', triGeom([[0, -0.7, 0], [0, -0.82, 0], [0.24, -0.76, 0.02]]));
    k.add('flag', triGeom([[0.24, -0.76, 0.02], [0.18, -0.69, 0.0], [0, -0.7, 0]]));
    // figurehead at the bow
    k.add('brass', coneG(0.05, 0.24, 6), [PS.L + 0.06, hullYS(1) + 0.02, 0], [0, 0, -1.0]);
    k.ball('brass', 0.05, [-PS.L - 0.02, hullYS(1) + 0.04, 0], null, 0);
  });
  addKit(ship, shipK, {
    band: mat(accent), hull: mat(P.darkWood), inner: mat(P.wood), deck: mat(0x946238, { double: true }),
    brass: brass(), dark: darkMetal(), arm: metal(), ports: mat(0x2a2522), wood: mat(P.darkWood),
    sail: cloth(P.white), stripe: cloth(accent), flag: cloth(0x2b2b30),
  });

  const riders = new Riders(hash32(seed, 5));
  for (const x of [0.3, 0.57, 0.84]) {
    for (const sx of [-1, 1]) {
      const u = x / PS.L, b = hullB(u);
      const floor = hullYK(u) + 0.1, seat = Math.max(hullYS(u) - 0.16, floor + 0.07);
      const n = 3, span = 1.25 * b;
      for (let i = 0; i < n; i++) riders.add(ship, sx * (x - 0.01), seat, -span / 2 + (span * i) / (n - 1), sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
  }

  const motion = new Motion();
  const hazard = new Hazard(root, 0, PS.PIV + 0.13, 1.1);
  return {
    root,
    update(dt, s = {}) {
      motion.step(dt, s);
      const p = motion.ph;
      const amp = PS.AMP * smooth(p / 0.4) * smooth((1 - p) / 0.4) * motion.fadeS;
      ship.rotation.z = amp * Math.sin(TAU * PS.SWINGS * motion.clock);
      riders.set(s.occupancy);
      hazard.update(motion.time, s.broken);
    },
  };
}

// ---------------------------------------------------------------------------
// Drop tower (2×2)
// ---------------------------------------------------------------------------

const DROP = { REST: 0.29, TOP: 7.45, HB: 2.6, HE: 1.15 };
function dropHeight(p) {
  const { REST, TOP, HB, HE } = DROP;
  if (p <= 0.05) return REST;
  if (p < 0.6) return REST + (TOP - REST) * smoother((p - 0.05) / 0.55);
  if (p < 0.72) return TOP;
  const T1 = 0.06;
  if (p < 0.72 + T1) { const u = (p - 0.72) / T1; return TOP - (TOP - HB) * u * u; } // free fall
  const v = (2 * (TOP - HB)) / T1, T2 = (2 * (HB - HE)) / v, s = p - 0.72 - T1;
  if (s < T2) return HB - v * s + 0.5 * (v / T2) * s * s; // magnetic brakes
  const p2 = 0.72 + T1 + T2;
  return HE - (HE - REST) * smooth((p - p2) / (0.95 - p2)); // lower back into the station
}
const dropRise = (p) => smoother((p - 0.05) / 0.55);

function buildDropTower(o) {
  const accent = colorOf(o.color, P.teal);
  const seed = seedOf(o);
  const root = new THREE.Group();

  const towerK = kit('drop.tower', (k) => {
    k.box('stone', [1.94, 0.06, 1.94], [0, 0.03, 0]);
    k.cyl('deck', 0.94, 0.96, 0.14, 16, [0, 0.13, 0]);
    k.cyl('accent', 0.965, 0.965, 0.05, 16, [0, 0.13, 0]);
    const n = 16, rr = 0.93;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI / 2 + Math.PI / n; // gap centred on +z
      k.cyl('dark', 0.012, 0.012, 0.2, 4, [rr * Math.cos(a), 0.3, -rr * Math.sin(a)]);
      if (i < n - 1) {
        const b = ((i + 1) / n) * TAU - Math.PI / 2 + Math.PI / n;
        k.beam('dark', [rr * Math.cos(a), 0.4, -rr * Math.sin(a)], [rr * Math.cos(b), 0.4, -rr * Math.sin(b)], 0.012, 0.012, 4);
      }
    }
    k.cyl('tower', 0.27, 0.27, 7.8, 12, [0, 4.1, 0]);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      k.box('accent', [0.07, 7.8, 0.03], [0.272 * Math.cos(a), 4.1, -0.272 * Math.sin(a)], [0, a + Math.PI / 2, 0]);
    }
    for (let y = 1.2; y < 7.9; y += 1.0) k.cyl('dark', 0.285, 0.285, 0.05, 12, [0, y, 0]);
    k.cyl('dark', 0.29, 0.29, 0.1, 12, [0, 0.25, 0]);
    k.cyl('accent', 0.42, 0.4, 0.36, 12, [0, 8.18, 0]);
    k.cyl('white', 0.44, 0.44, 0.04, 12, [0, 8.0, 0]);
    k.cyl('white', 0.1, 0.45, 0.12, 12, [0, 8.42, 0]);
    k.beam('dark', [0, 8.47, 0], [0, 8.6, 0], 0.015);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.add(i & 1 ? 'bulbB' : 'bulbA', bulbG(0.028), [0.445 * Math.cos(a), 8.06, -0.445 * Math.sin(a)]);
    }
    for (let j = 0; j < 14; j++) {
      for (const a of [Math.PI / 4, (5 * Math.PI) / 4]) {
        k.add(j & 1 ? 'bulbB' : 'bulbA', bulbG(0.022), [0.29 * Math.cos(a), 1.0 + j * 0.5, -0.29 * Math.sin(a)]);
      }
    }
  });
  const tm = addKit(root, towerK, { stone: mat(P.stone), deck: mat(DECK), tower: mat(P.white), accent: mat(accent), dark: darkMetal(), white: mat(P.white), bulbA: BULB.on, bulbB: BULB.on });
  const bulbs = new Bulbs(tm);
  const beacon = new THREE.Mesh(icoG(0.04, 1), HAZ.off);
  beacon.position.y = 8.62;
  root.add(beacon);

  const ring = group(root, 0, DROP.REST, 0);
  const ringK = kit('drop.ring', (k) => {
    k.add('ring', latheG([[0.31, -0.05], [0.78, -0.05], [0.8, 0], [0.78, 0.05], [0.31, 0.05], [0.31, -0.05]], 16));
    k.add('dark', latheG([[0.295, -0.12], [0.33, -0.12], [0.33, 0.12], [0.295, 0.12], [0.295, -0.12]], 12));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, th = a + Math.PI / 2;
      const q = new THREE.Quaternion().setFromAxisAngle(UP, th);
      const at = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyQuaternion(q); return [v.x + 0.6 * Math.cos(a), v.y, v.z - 0.6 * Math.sin(a)]; };
      k.add('seat', BOX, at(0, 0.07, 0), q, [0.15, 0.04, 0.13]);
      k.add('seat', BOX, at(0, 0.22, -0.08), q, [0.15, 0.3, 0.04]);
      k.add('seat', BOX, at(0, 0.41, -0.08), q, [0.11, 0.08, 0.04]);
      for (const sx of [-1, 1]) k.bar('harness', at(sx * 0.055, 0.36, -0.05), at(sx * 0.055, 0.16, 0.06), 0.022);
      k.add('harness', BOX, at(0, 0.16, 0.07), q, [0.13, 0.03, 0.03]);
    }
  });
  addKit(ring, ringK, { ring: mat(accent, { double: true }), dark: mat(P.darkMetal, { double: true }), seat: mat(P.ink), harness: mat(P.yellow) });
  const riders = new Riders(hash32(seed, 6));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    riders.add(ring, 0.6 * Math.cos(a), 0.09, -0.6 * Math.sin(a), a + Math.PI / 2);
  }

  const motion = new Motion();
  const hazard = new Hazard(root, 0.62, 0.2, 0.62);
  let y = DROP.REST, vy = 0, off = 0, wasLive = false, spinA = 0;
  return {
    root,
    update(dt, s = {}) {
      motion.step(dt, s);
      const h = dt > 0 ? Math.min(dt, 0.25) : 0;
      if (motion.live) {
        const ny = dropHeight(motion.ph);
        if (!wasLive) off = y - ny; // restarted before the ring settled: glide back onto the profile
        off = Math.abs(off) < 1e-4 ? 0 : off * Math.exp(-2.5 * h);
        if (h > 0) vy = (ny + off - y) / h;
        y = ny + off;
      } else if (y > DROP.REST || vy !== 0) { // stopped mid-cycle: ease into a slow emergency descent
        const target = -Math.min(0.9, Math.sqrt(2 * 1.2 * Math.max(0, y - DROP.REST)));
        vy += Math.max(-2 * h, Math.min(2 * h, target - vy));
        y += vy * h;
        if (y <= DROP.REST) { y = DROP.REST; vy = 0; }
      }
      spinA += Math.PI * (dropRise(motion.ph) - dropRise(motion.ph - motion.dph));
      wasLive = motion.live;
      ring.position.y = y;
      ring.rotation.y = spinA;
      riders.set(s.occupancy);
      bulbs.update(motion.time, motion.live, s.broken);
      beacon.material = (motion.time * (s.broken ? 2.5 : 0.8)) % 1 < 0.5 ? (s.broken ? HAZ.on : BEACON_RED) : HAZ.off;
      hazard.update(motion.time, s.broken);
    },
  };
}

// ---------------------------------------------------------------------------
// Stalls (1×1): kiosk shell + striped awning + vendor + rooftop icon
// ---------------------------------------------------------------------------

function stallShell(k) {
  k.box('slab', [0.88, 0.05, 0.88], [0, 0.025, 0]);
  k.box('trim', [0.78, 0.07, 0.64], [0, 0.085, -0.01]);
  k.box('wall', [0.74, 0.74, 0.06], [0, 0.42, -0.29]);
  k.box('wall', [0.06, 0.74, 0.6], [-0.34, 0.42, -0.02]);
  k.box('wall', [0.06, 0.74, 0.6], [0.34, 0.42, -0.02]);
  k.box('front', [0.62, 0.28, 0.06], [0, 0.19, 0.25]);
  k.box('white', [0.62, 0.035, 0.062], [0, 0.27, 0.25]);
  k.box('counter', [0.8, 0.04, 0.15], [0, 0.35, 0.27]);
  k.box('interior', [0.62, 0.66, 0.02], [0, 0.44, -0.255]);
  k.box('interior', [0.62, 0.02, 0.5], [0, 0.11, -0.02]);
  k.box('counter', [0.56, 0.025, 0.07], [0, 0.5, -0.21]);
  for (let i = 0; i < 5; i++) k.box(i & 1 ? 'goodsB' : 'goodsA', [0.07, 0.08 + 0.02 * (i % 3), 0.05], [-0.22 + i * 0.11, 0.55 + 0.01 * (i % 3), -0.21]);
  k.box('roof', [0.86, 0.05, 0.7], [0, 0.815, -0.01]);
  k.box('white', [0.88, 0.02, 0.72], [0, 0.785, -0.01]);
  k.box('menu', [0.012, 0.24, 0.3], [0.375, 0.52, -0.06]);
  k.box('menu', [0.012, 0.24, 0.3], [-0.375, 0.52, -0.06]);
}
function stallMats(accent, wall) {
  return {
    slab: mat(P.stone), trim: mat(P.darkWood), wall: mat(wall), front: mat(accent), white: mat(P.white), counter: mat(P.wood),
    interior: mat(0x5e4a3a), roof: mat(accent), menu: mat(0x343a44), goodsA: mat(P.yellow), goodsB: mat(P.teal),
  };
}

// Icons (centred on x/z, base at y = 0).
const ICONS = {
  burger: (k) => {
    k.cyl('bun', 0.19, 0.17, 0.065, 14, [0, 0.0325, 0]);
    k.cyl('patty', 0.205, 0.205, 0.055, 14, [0, 0.09, 0]);
    k.box('cheese', [0.31, 0.018, 0.31], [0, 0.125, 0], [0, Math.PI / 4, 0]);
    k.cyl('lettuce', 0.21, 0.21, 0.025, 10, [0, 0.142, 0]);
    k.add('bun', sphG(0.195, 14, 5, 0, Math.PI / 2), [0, 0.15, 0], null, [1, 0.62, 1]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.4, r = i === 6 ? 0 : 0.105;
      const yy = 0.15 + 0.62 * Math.sqrt(Math.max(0, 0.195 * 0.195 - r * r)) + 0.004;
      const tilt = Math.asin(Math.min(1, r / 0.195)) * 0.75;
      k.box('seed', [0.026, 0.008, 0.013], [r * Math.cos(a), yy - 0.006, -r * Math.sin(a)], [0, a, -tilt]);
    }
  },
  drinks: (k) => {
    k.cyl('cup', 0.125, 0.09, 0.3, 12, [0, 0.15, 0]);
    k.cyl('white', 0.112, 0.103, 0.07, 12, [0, 0.16, 0]);
    k.cyl('white', 0.135, 0.135, 0.03, 12, [0, 0.315, 0]);
    k.add('white', sphG(0.12, 12, 3, 0, Math.PI / 2), [0, 0.33, 0], null, [1, 0.3, 1]);
    k.beam('straw', [0.02, 0.33, 0], [0.09, 0.5, 0.02], 0.018, 0.018, 6);
    k.beam('straw', [0.09, 0.5, 0.02], [0.15, 0.53, 0.02], 0.018, 0.018, 6);
  },
  icecream: (k) => {
    k.add('cone', coneG(0.1, 0.27, 8), [0, 0.135, 0], [Math.PI, 0, 0]);
    k.cyl('cone', 0.11, 0.105, 0.03, 8, [0, 0.27, 0]);
    k.ball('scoop1', 0.12, [0, 0.33, 0], [1, 0.85, 1]);
    k.ball('scoop2', 0.1, [0.01, 0.44, 0.005], [1, 0.85, 1]);
    k.ball('cherry', 0.035, [0.015, 0.53, 0.01], null, 1);
    k.beam('cherryStem', [0.015, 0.55, 0.01], [0.04, 0.6, 0.0], 0.006, 0.006, 3);
  },
};

function buildStall(kind, o) {
  const cfg = {
    burger: { accent: P.red, wall: P.white, icon: { bun: mat(0xe3a04f), patty: mat(0x6b3a20), cheese: mat(P.yellow), lettuce: mat(P.leaf3), seed: mat(P.white) }, iconScale: 1 },
    drinks: { accent: P.teal, wall: P.white, icon: { cup: mat(P.red, { rough: 0.5 }), white: mat(P.white), straw: mat(P.yellow) }, iconScale: 0.9 },
    icecream: { accent: P.pink, wall: P.white, icon: { cone: mat(0xd9a35b), scoop1: mat(0xf7b3cc), scoop2: mat(0x9fdcc6), cherry: mat(0xd8323c, { rough: 0.4 }), cherryStem: mat(P.darkWood) }, iconScale: 0.88 },
    balloons: { accent: P.purple, wall: P.white },
  }[kind];
  const accent = colorOf(o.color, cfg.accent);
  const seed = seedOf(o);
  const root = new THREE.Group();
  addKit(root, kit('stall.shell', stallShell), stallMats(accent, cfg.wall));
  const aw = awningGeoms(0.9, 0.13, 0.06, 7, 0.045);
  addKit(root, kit('stall.awning', (k) => { k.add('awA', aw.a, [0, 0.8, 0.345]); k.add('awB', aw.b, [0, 0.8, 0.345]); }), { awA: cloth(accent), awB: cloth(P.white) });
  const vendor = riderMesh(hash32(seed, kind.length, 9) % 60);
  vendor.position.set(0, 0.27, 0.1);
  root.add(vendor);

  if (cfg.icon) {
    const post = kit('stall.post', (k) => { k.cyl('dark', 0.03, 0.04, 0.06, 6, [0, 0.87, 0]); });
    addKit(root, post, { dark: darkMetal() });
    const icon = group(root, 0, 0.9, -0.02);
    icon.scale.setScalar(cfg.iconScale);
    addKit(icon, kit('icon.' + kind, ICONS[kind]), cfg.icon);
    icon.rotation.y = 0.35;
    return { root, update: noop };
  }

  // balloons: a bobbing bunch tied to a post on the roof
  addKit(root, kit('balloons.post', (k) => {
    k.cyl('dark', 0.02, 0.03, 0.22, 6, [0, 0.95, 0]);
    k.ball('dark', 0.03, [0, 1.07, 0], null, 0);
  }), { dark: darkMetal() });
  const BAL = [P.red, P.yellow, P.cobalt, P.pink, P.teal, P.orange, P.purple];
  const balloonG = cached('balloon', () => mergeGeometries([
    placed(sphG(1, 10, 7), [0, 0, 0], null, [0.095, 0.115, 0.095]),
    placed(coneG(0.022, 0.035, 5), [0, -0.122, 0], [Math.PI, 0, 0]),
  ]));
  const anchor = new THREE.Vector3(0, 1.08, 0);
  const balloons = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * TAU + 0.3, r = i === 6 ? 0 : 0.19 + 0.04 * (i % 2);
    const base = new THREE.Vector3(r * Math.cos(a), i === 6 ? 1.53 : 1.33 + 0.08 * ((i * 3) % 4) / 3, -r * Math.sin(a));
    const m = new THREE.Mesh(balloonG, mat(BAL[i], { rough: 0.35 }));
    m.castShadow = true;
    const str = new THREE.Mesh(cylG(0.0035, 0.0035, 1, 3), mat(0xf0ede6));
    root.add(m, str);
    balloons.push({ m, str, base, ph: i * 1.7 });
  }
  const tmp = new THREE.Vector3(), bottom = new THREE.Vector3();
  const pose = (t) => {
    for (const b of balloons) {
      b.m.position.set(b.base.x + 0.02 * Math.sin(t * 0.9 + b.ph), b.base.y + 0.03 * Math.sin(t * 1.3 + b.ph), b.base.z + 0.02 * Math.cos(t * 0.8 + b.ph));
      b.m.rotation.z = 0.12 * Math.sin(t * 0.9 + b.ph);
      bottom.copy(b.m.position); bottom.y -= 0.13;
      tmp.subVectors(bottom, anchor);
      const len = tmp.length();
      b.str.position.copy(anchor).addScaledVector(tmp, 0.5);
      b.str.quaternion.setFromUnitVectors(UP, tmp.normalize());
      b.str.scale.set(1, len, 1);
    }
  };
  pose(0);
  let time = 0;
  return {
    root,
    update(dt, s = {}) { time = Number.isFinite(s.time) ? s.time : time + (dt || 0); pose(time); },
  };
}

function buildToilets(o) {
  const accent = colorOf(o.color, 0x5aa8e0);
  const root = new THREE.Group();
  const K = kit('toilets', (k) => {
    k.box('slab', [0.9, 0.05, 0.9], [0, 0.025, 0]);
    k.box('wall', [0.82, 0.66, 0.66], [0, 0.38, -0.05]);
    k.box('band', [0.84, 0.16, 0.68], [0, 0.13, -0.05]);
    k.add('roof', prismG(), [0, 0.71, -0.05], null, [0.9, 0.2, 0.8]);
    k.box('white', [0.92, 0.035, 0.82], [0, 0.71, -0.05]);
    for (const sx of [-1, 1]) {
      k.box('frame', [0.25, 0.47, 0.03], [sx * 0.19, 0.285, 0.285]);
      k.box('door', [0.2, 0.42, 0.04], [sx * 0.19, 0.27, 0.29]);
      k.box('frame', [0.03, 0.03, 0.03], [sx * 0.19 - sx * 0.065, 0.27, 0.315]);
    }
    k.box('band', [0.04, 0.5, 0.05], [0, 0.3, 0.28]);
    k.box('white', [0.14, 0.04, 0.12], [0.26, 0.91, -0.1]);
    k.box('vent', [0.1, 0.1, 0.1], [0.26, 0.86, -0.1]);
  });
  addKit(root, K, { slab: mat(P.stone), wall: mat(P.white), band: mat(accent), roof: mat(accent), white: mat(P.white), frame: mat(P.white), door: mat(shade(accent, -0.08)), vent: mat(P.metal) });
  // "WC" sign on the roof + door pictograms
  const sign = signMesh(textSign('WC', { w: 256, h: 128, bg: '#ffffff', fg: '#2f6fde', border: '#2f6fde', size: 0.6 }), 0.36, 0.18);
  sign.position.set(0, 0.86, 0.3 + 0.012 * Math.cos(0.25));
  sign.position.y += 0.012 * Math.sin(0.25);
  sign.rotation.x = -0.25;
  root.add(sign);
  const backing = new THREE.Mesh(BOX, mat(P.white));
  backing.scale.set(0.38, 0.2, 0.02);
  backing.position.set(0, 0.86, 0.3);
  backing.rotation.x = -0.25;
  backing.castShadow = true;
  root.add(backing);
  for (const [sx, who] of [[-1, 'man'], [1, 'woman']]) {
    const t = canvasTexture('picto|' + who, 128, 128, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.48, 0, TAU); g.fill();
      g.fillStyle = '#26364f';
      g.beginPath(); g.arc(w / 2, h * 0.27, w * 0.1, 0, TAU); g.fill();
      if (who === 'man') { g.fillRect(w * 0.38, h * 0.4, w * 0.24, h * 0.42); }
      else { g.beginPath(); g.moveTo(w / 2, h * 0.38); g.lineTo(w * 0.68, h * 0.78); g.lineTo(w * 0.32, h * 0.78); g.closePath(); g.fill(); g.fillRect(w * 0.42, h * 0.75, w * 0.16, h * 0.1); }
    });
    const p = signMesh(t, 0.1, 0.1);
    p.position.set(sx * 0.19, 0.39, 0.312);
    root.add(p);
  }
  return { root, update: noop };
}

// ---------------------------------------------------------------------------
// Scenery
// ---------------------------------------------------------------------------

function sceneryRoot(o, kind, salt) {
  const seed = seedOf(o);
  const r = rng(hash32(seed, salt));
  const root = new THREE.Group();
  const inner = group(root);
  inner.rotation.y = r() * TAU;
  return { root, inner, r, seed };
}
const leafColor = (base, r) => shade(base, (Math.floor(r() * 5) - 2) * 0.025, (Math.floor(r() * 3) - 1) * 0.012);

function buildTreeOak(o) {
  const { root, inner, r, seed } = sceneryRoot(o, 'oak', 21);
  const v = seed % 6;
  const K = kit('oak.' + v, (k) => {
    const q = rng(hash32(v, 101));
    k.cyl('trunk', 0.055, 0.09, 0.72, 6, [0, 0.36, 0]);
    k.beam('trunk', [0, 0.5, 0], [0.2 * (q() - 0.3), 0.78, 0.16 * (q() - 0.5)], 0.04, 0.026, 5);
    const main = 0.43 + 0.04 * q();
    k.add('leaf', blobG(main, 1, v * 7 + 1), [0, 1.08, 0], [q(), q(), 0], [1, 0.86, 1]);
    const a = q() * TAU;
    k.add('leaf', blobG(0.3 + 0.04 * q(), 1, v * 7 + 2), [0.25 * Math.cos(a), 0.94 + 0.06 * q(), 0.25 * Math.sin(a)], [q(), q(), 0], [1, 0.85, 1]);
    const b = a + 2.2 + q();
    k.add('leaf', blobG(0.29 + 0.03 * q(), 1, v * 7 + 3), [0.16 * Math.cos(b), 1.4 + 0.06 * q(), 0.16 * Math.sin(b)], [q(), q(), 0], [1, 0.9, 1]);
  });
  inner.scale.setScalar(0.9 + 0.2 * r());
  addKit(inner, K, { trunk: mat(P.trunk), leaf: mat(leafColor([P.leaf1, P.leaf2, P.leaf3][seed % 3], r)) });
  return { root, update: noop };
}

function buildTreePine(o) {
  const { root, inner, r, seed } = sceneryRoot(o, 'pine', 22);
  const v = seed % 5;
  const K = kit('pine.' + v, (k) => {
    const q = rng(hash32(v, 202));
    k.cyl('trunk', 0.045, 0.07, 0.5, 6, [0, 0.25, 0]);
    const tiers = 3 + (v % 2);
    let y = 0.3;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const rad = 0.47 - 0.25 * t, h = (tiers === 4 ? 0.85 : 0.95) - 0.22 * t;
      k.add('leaf', coneG(rad, h, 7), [0.02 * (q() - 0.5), y + h / 2, 0.02 * (q() - 0.5)], [0.04 * (q() - 0.5), q() * TAU, 0.04 * (q() - 0.5)]);
      y += h * (tiers === 4 ? 0.6 : 0.64);
    }
  });
  inner.scale.set(1, 0.92 + 0.18 * r(), 1).multiplyScalar(0.92 + 0.12 * r());
  addKit(inner, K, { trunk: mat(P.trunk), leaf: mat(leafColor(P.pine, r)) });
  return { root, update: noop };
}

function buildTreeBirch(o) {
  const { root, inner, r, seed } = sceneryRoot(o, 'birch', 23);
  const v = seed % 4;
  const K = kit('birch.' + v, (k) => {
    const q = rng(hash32(v, 303));
    const trunks = v % 2 ? [[-0.07, 0.04, -0.06], [0.08, -0.05, 0.06]] : [[0, 0, 0]];
    trunks.forEach(([tx, lean, tz], ti) => {
      const top = [tx + lean * 2, 1.35 - ti * 0.12, tz + lean];
      k.beam('bark', [tx, 0, tz], top, 0.05, 0.03, 6);
      for (let j = 0; j < 5; j++) {
        const f = 0.12 + j * 0.17, y = f * top[1];
        k.box('mark', [0.07, 0.025, 0.07], [tx + (top[0] - tx) * f, y, tz + (top[2] - tz) * f], [0, q() * 3, 0]);
      }
      const n = ti ? 2 : 3;
      for (let j = 0; j < n; j++) {
        const a = q() * TAU, rr = 0.06 + 0.1 * q();
        k.add('leaf', blobG(0.26 + 0.05 * q() - ti * 0.03, 1, v * 11 + ti * 3 + j), [top[0] + rr * Math.cos(a), top[1] - 0.22 + j * 0.24, top[2] + rr * Math.sin(a)], [q(), q(), 0], [0.95, 1.3, 0.95]);
      }
    });
  });
  inner.scale.setScalar(0.9 + 0.18 * r());
  addKit(inner, K, { bark: mat(0xeeebe2), mark: mat(0x3b3a3a), leaf: mat(leafColor(seed % 2 ? 0x8cc65a : P.leaf3, r)) });
  return { root, update: noop };
}

function frondG() {
  return cached('frond', () => {
    const tris = [], n = 5, len = 0.54, width = 0.115;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n, x = len * s, y = len * (0.32 * s - 0.75 * s * s);
      const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.05)), 0.6);
      pts.push({ c: [x, y + 0.02, 0], l: [x, y - w * 0.35, -w], r: [x, y - w * 0.35, w] });
    }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1];
      quad(tris, a.c, b.c, b.l, a.l);
      quad(tris, a.r, b.r, b.c, a.c);
    }
    return triGeom(tris);
  });
}
function buildTreePalm(o) {
  const { root, inner, r, seed } = sceneryRoot(o, 'palm', 24);
  const v = seed % 4;
  const K = kit('palm.' + v, (k) => {
    const q = rng(hash32(v, 404));
    const lean = 0.1 + 0.08 * q(), n = 6, H = 1.78;
    const pt = (t) => [lean * t * t, H * t, 0];
    for (let i = 0; i < n; i++) {
      const a = pt(i / n), b = pt((i + 1) / n);
      k.beam(i & 1 ? 'trunkB' : 'trunk', a, b, 0.075 - 0.005 * i, 0.07 - 0.005 * (i + 1), 6);
    }
    const top = pt(1);
    k.ball('trunkB', 0.075, top, [1, 0.7, 1], 1);
    const nf = 7;
    for (let i = 0; i < nf; i++) {
      const a = (i / nf) * TAU + q() * 0.4, tilt = 0.15 + 0.35 * q();
      k.add('frond', frondG(), [top[0], top[1] + 0.03, top[2]], [0, a, tilt]);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      k.ball('nut', 0.045, [top[0] + 0.07 * Math.cos(a), top[1] - 0.06, top[2] + 0.07 * Math.sin(a)], null, 0);
    }
  });
  inner.scale.setScalar(0.92 + 0.16 * r());
  addKit(inner, K, { trunk: mat(0xa9845a), trunkB: mat(0x8f6c45), frond: cloth(leafColor(P.leaf1, r)), nut: mat(0x6b4a2a) });
  return { root, update: noop };
}

function buildBush(o) {
  const { root, inner, r, seed } = sceneryRoot(o, 'bush', 25);
  const v = seed % 5;
  const K = kit('bush.' + v, (k) => {
    const q = rng(hash32(v, 505));
    k.add('leaf', blobG(0.29, 1, v * 5 + 1, 0.16), [0, 0.3, 0], [q(), q(), 0], [1.05, 0.9, 1]);
    k.add('leaf', blobG(0.22, 1, v * 5 + 2, 0.16), [0.23, 0.2, 0.1 * (q() - 0.5)], [q(), q(), 0], [1, 0.85, 1]);
    k.add('leaf', blobG(0.2, 1, v * 5 + 3, 0.16), [-0.2, 0.18, 0.18 * (q() - 0.3)], [q(), q(), 0], [1, 0.85, 1]);
    if (v >= 3) {
      for (let i = 0; i < 9; i++) {
        const a = q() * TAU, el = 0.25 + q() * 0.9, rr = 0.3;
        k.ball('bloom', 0.03, [rr * Math.cos(a) * Math.cos(el), 0.27 + rr * 0.85 * Math.sin(el), rr * Math.sin(a) * Math.cos(el)], null, 0);
      }
    }
  });
  inner.scale.setScalar(0.88 + 0.22 * r());
  addKit(inner, K, { leaf: mat(leafColor([P.leaf1, P.leaf3, P.leaf2][seed % 3], r)), bloom: mat([P.white, P.pink, P.yellow][(seed >> 2) % 3]) });
  return { root, update: noop };
}

const FLOWER_COLORS = [P.red, P.yellow, P.pink, P.purple, P.white, P.orange, 0xd94f8a];
function buildFlowers(o) {
  const seed = seedOf(o);
  const r = rng(hash32(seed, 26));
  const root = new THREE.Group();
  const v = seed % 4;
  const K = kit('flowers.' + v, (k) => {
    const q = rng(hash32(v, 606));
    k.box('border', [0.94, 0.1, 0.08], [0, 0.05, 0.43]);
    k.box('border', [0.94, 0.1, 0.08], [0, 0.05, -0.43]);
    k.box('border', [0.08, 0.1, 0.78], [0.43, 0.05, 0]);
    k.box('border', [0.08, 0.1, 0.78], [-0.43, 0.05, 0]);
    k.box('soil', [0.8, 0.07, 0.8], [0, 0.04, 0]);
    const n = 5;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = -0.3 + 0.15 * i + 0.03 * (q() - 0.5), z = -0.3 + 0.15 * j + 0.03 * (q() - 0.5);
        const ci = Math.abs(i - 2), cj = Math.abs(j - 2);
        const slot = 'f' + [j % 3, Math.max(ci, cj) % 3, (i + j) % 2 ? 0 : 1 + (ci === cj ? 1 : 0), Math.floor(q() * 3)][v];
        k.add('leaf', icoG(0.075, 0), [x, 0.1, z], [0, q() * TAU, 0], [1, 0.55, 1]);
        const tulip = v === 0;
        for (let b = 0; b < (tulip ? 1 : 3); b++) {
          const a = q() * TAU, rr = tulip ? 0 : 0.035;
          k.add(slot, icoG(tulip ? 0.042 : 0.034, 0), [x + rr * Math.cos(a), (tulip ? 0.21 : 0.155) + 0.03 * q(), z + rr * Math.sin(a)], [q(), q(), 0], tulip ? [1, 1.35, 1] : null);
          if (tulip) k.beam('leaf', [x, 0.1, z], [x, 0.19, z], 0.008, 0.008, 3);
        }
      }
    }
  });
  const pick = FLOWER_COLORS.slice();
  for (let i = pick.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pick[i], pick[j]] = [pick[j], pick[i]]; }
  addKit(root, K, { border: mat(P.stoneDark), soil: mat(0x6e4d35), leaf: mat(P.leaf1), f0: mat(pick[0]), f1: mat(pick[1]), f2: mat(pick[2]) });
  return { root, update: noop };
}

function buildHedge(o) {
  const seed = seedOf(o);
  const r = rng(hash32(seed, 27));
  const root = new THREE.Group();
  const v = seed % 3;
  const K = kit('hedge.' + v, (k) => {
    const q = rng(hash32(v, 707));
    k.box('leaf', [1.0, 0.5, 1.0], [0, 0.25, 0]);
    // chamfered top: square frustum
    k.add('leaf', cylG(0.43 * Math.SQRT2, 0.5 * Math.SQRT2, 0.09, 4), [0, 0.545, 0], [0, Math.PI / 4, 0]);
    k.box('soil', [1.0, 0.04, 1.0], [0, 0.02, 0]);
    for (let i = 0; i < 7; i++) {
      const side = i % 4, t = q() * 0.7 - 0.35, y = 0.14 + q() * 0.3;
      const e = 0.46, pos = side === 0 ? [t, y, e] : side === 1 ? [e, y, t] : side === 2 ? [t, y, -e] : [-e, y, t];
      k.add('leaf2', icoG(0.07 + 0.03 * q(), 0), pos, [q(), q(), q()], [1, 0.8, 1]);
    }
    for (let i = 0; i < 3; i++) k.add('leaf2', icoG(0.08, 0), [q() * 0.6 - 0.3, 0.6, q() * 0.6 - 0.3], [q(), q(), q()], [1, 0.45, 1]);
  });
  const lc = leafColor(P.leaf2, r);
  addKit(root, K, { leaf: mat(lc), leaf2: mat(shade(lc, 0.05)), soil: mat(0x5f4a36) });
  return { root, update: noop };
}

function buildFountain(o) {
  const root = new THREE.Group();
  const K = kit('fountain', (k) => {
    k.add('stoneL', latheG([[0.8, 0.06], [0.8, 0.3], [0.88, 0.34], [0.97, 0.33], [0.97, 0.05], [0.93, 0]], 16));
    k.cyl('stoneDark', 0.81, 0.81, 0.08, 16, [0, 0.04, 0]);
    k.cyl('water', 0.81, 0.81, 0.02, 16, [0, 0.235, 0]);
    k.cyl('stone', 0.11, 0.17, 0.52, 8, [0, 0.48, 0]);
    k.add('stoneL', latheG([[0.06, 0.66], [0.32, 0.72], [0.42, 0.79], [0.44, 0.83], [0.38, 0.82], [0.06, 0.78]], 12));
    k.cyl('water', 0.39, 0.39, 0.012, 12, [0, 0.805, 0]);
    k.cyl('stone', 0.055, 0.075, 0.16, 8, [0, 0.88, 0]);
    k.add('stoneL', latheG([[0.03, 0.95], [0.14, 0.98], [0.15, 1.01], [0.03, 1.0]], 8));
  });
  addKit(root, K, { stoneL: mat(P.stone, { double: true }), stone: mat(P.stone), stoneDark: mat(P.stoneDark), water: mat(P.water, { rough: 0.15, metal: 0.05 }) });

  const sprayMat = mat(0xf2fbff, { emissive: 0xbfe6f7, ei: 0.45, rough: 0.2, opacity: 0.85 });
  const plumeMat = mat(0xdff3fc, { emissive: 0xa9dcf2, ei: 0.3, rough: 0.2, opacity: 0.55 });
  const jet = new THREE.Mesh(cylG(0.02, 0.045, 1, 7, true), sprayMat);
  const plume = new THREE.Mesh(cylG(0.035, 0.085, 1, 7, true), plumeMat);
  root.add(jet, plume);
  const N = 40;
  const drops = new THREE.InstancedMesh(icoG(0.026, 0), sprayMat, N);
  drops.castShadow = false;
  drops.frustumCulled = false;
  root.add(drops);
  const rings = [0, 1].map(() => {
    const m = new THREE.Mesh(torusG(1, 0.012, 3, 24), sprayMat);
    m.rotation.x = Math.PI / 2;
    root.add(m);
    return m;
  });
  const dummy = new THREE.Object3D();
  const pose = (t) => {
    const h = 0.34 + 0.05 * Math.sin(t * 2.3) + 0.03 * Math.sin(t * 5.1);
    jet.scale.set(1, h, 1);
    jet.position.y = 1.0 + h / 2;
    plume.scale.set(1, h * 0.55, 1);
    plume.position.y = 1.0 + (h * 0.55) / 2;
    for (let i = 0; i < N; i++) {
      let u, x, y, z, s = 1;
      if (i < 10) { // spray falling from the jet tip into the top bowl
        const a = (i / 10) * TAU + 0.3;
        u = (t * 0.9 + i * 0.37) % 1;
        const r = 0.3 * u;
        x = r * Math.cos(a); z = -r * Math.sin(a);
        y = 1.0 + h + 0.06 * u - 1.0 * u * u * (h + 0.2);
        s = 0.8;
      } else { // cascade from the top bowl rim into the basin
        const j = i - 10, a = ((j % 15) / 15) * TAU, lane = Math.floor(j / 15);
        u = (t * 0.7 + lane * 0.5 + (j % 15) * 0.13) % 1;
        const r = 0.44 + 0.2 * u;
        x = r * Math.cos(a); z = -r * Math.sin(a);
        y = 0.83 - 0.6 * u * u;
        s = 0.85 + 0.5 * u;
      }
      dummy.position.set(x, y, z);
      dummy.scale.set(s, s * (i < 10 ? 1 : 1.6), s);
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
    rings.forEach((m, i) => {
      const u = (t * 0.35 + i * 0.5) % 1;
      const rr = 0.48 + 0.3 * u;
      m.scale.set(rr, rr, 1 - u * 0.8);
      m.position.y = 0.248;
    });
  };
  pose(0);
  let time = 0;
  return { root, update(dt, s = {}) { time = Number.isFinite(s.time) ? s.time : time + (dt || 0); pose(time); } };
}

function buildStatue(o) {
  const root = new THREE.Group();
  const K = kit('statue', (k) => {
    k.box('stoneDark', [0.74, 0.1, 0.74], [0, 0.05, 0]);
    k.box('stone', [0.52, 0.5, 0.52], [0, 0.35, 0]);
    k.box('stoneDark', [0.6, 0.07, 0.6], [0, 0.635, 0]);
    k.box('stoneDark', [0.58, 0.05, 0.58], [0, 0.125, 0]);
    k.box('brass', [0.22, 0.11, 0.012], [0, 0.36, 0.265]);
    const y = 0.67;
    k.box('bronze', [0.34, 0.04, 0.26], [0, y + 0.02, 0]);
    k.bar('bronze', [-0.055, y + 0.04, 0.01], [-0.06, y + 0.38, 0], 0.075, 0.085);
    k.bar('bronze', [0.065, y + 0.04, 0.05], [0.06, y + 0.38, 0], 0.075, 0.085);
    k.add('bronze', cylG(0.105, 0.13, 0.34, 6), [0, y + 0.53, 0]);
    k.add('bronze', cylG(0.13, 0.16, 0.14, 6), [0, y + 0.36, -0.01]);
    k.ball('bronze', 0.07, [0, y + 0.77, 0.005], [1, 1.08, 1], 1);
    k.bar('bronze', [0.12, y + 0.66, 0], [0.19, y + 0.86, 0.05], 0.05);
    k.bar('bronze', [0.19, y + 0.86, 0.05], [0.2, y + 0.95, 0.06], 0.042);
    k.cyl('bronze', 0.05, 0.05, 0.075, 8, [0.2, y + 1.01, 0.06], [0, 0, -0.15]);
    k.cyl('bronze', 0.09, 0.09, 0.012, 8, [0.205, y + 0.975, 0.06], [0, 0, -0.15]);
    k.bar('bronze', [-0.12, y + 0.66, 0], [-0.15, y + 0.42, 0.05], 0.05);
    k.ball('bronze', 0.03, [-0.15, y + 0.41, 0.05], null, 0);
  });
  addKit(root, K, { stone: mat(P.stone), stoneDark: mat(P.stoneDark), brass: brass(), bronze: mat(0x5f9c8c, { metal: 0.3, rough: 0.55 }) });
  return { root, update: noop };
}

// ---------------------------------------------------------------------------
// Path additions (placed toward the tile edge at local z = +0.4)
// ---------------------------------------------------------------------------

function buildBench(o) {
  const root = new THREE.Group();
  const K = kit('bench', (k) => {
    const z = 0.4;
    for (let s = 0; s < 3; s++) k.box('slat', [0.5, 0.022, 0.04], [0, 0.155, z - 0.055 + s * 0.045]);
    for (let s = 0; s < 2; s++) k.box('slat', [0.5, 0.045, 0.02], [0, 0.215 + s * 0.06, z + 0.075 + s * 0.01], [-0.15, 0, 0]);
    for (const sx of [-0.21, 0.21]) {
      k.box('iron', [0.025, 0.145, 0.025], [sx, 0.072, z - 0.06]);
      k.bar('iron', [sx, 0, z + 0.06], [sx, 0.3, z + 0.1], 0.025);
      k.box('iron', [0.025, 0.02, 0.15], [sx, 0.215, z]);
      k.box('iron', [0.025, 0.02, 0.13], [sx, 0.135, z + 0.0]);
    }
  });
  addKit(root, K, { slat: mat(colorOf(o.color, P.wood)), iron: darkMetal() });
  return { root, update: noop };
}

function buildLamp(o) {
  const root = new THREE.Group();
  const K = kit('lamp', (k) => {
    const z = 0.4;
    k.cyl('iron', 0.05, 0.065, 0.06, 8, [0, 0.03, z]);
    k.cyl('iron', 0.017, 0.024, 0.82, 6, [0, 0.47, z]);
    k.cyl('iron', 0.05, 0.03, 0.04, 6, [0, 0.88, z]);
    k.add('glow', cylG(0.055, 0.04, 0.1, 6), [0, 0.95, z]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      k.bar('iron', [0.05 * Math.cos(a), 0.9, z + 0.05 * Math.sin(a)], [0.06 * Math.cos(a), 1.0, z + 0.06 * Math.sin(a)], 0.008);
    }
    k.add('iron', coneG(0.085, 0.07, 6), [0, 1.035, z], [0, Math.PI / 6, 0]);
    k.ball('iron', 0.016, [0, 1.08, z], null, 0);
  });
  addKit(root, K, { iron: darkMetal(), glow: mat(0xfff0c8, { emissive: 0xffc56a, ei: 1.8, rough: 0.4 }) });
  return { root, update: noop };
}

function buildBin(o) {
  const root = new THREE.Group();
  const K = kit('bin', (k) => {
    const z = 0.4;
    k.cyl('body', 0.08, 0.068, 0.24, 8, [0, 0.12, z]);
    k.cyl('rim', 0.085, 0.085, 0.03, 8, [0, 0.215, z]);
    k.cyl('rim', 0.072, 0.072, 0.025, 8, [0, 0.04, z]);
    k.add('lid', sphG(0.088, 8, 3, 0, Math.PI / 2), [0, 0.235, z], null, [1, 0.45, 1]);
    k.ball('lid', 0.016, [0, 0.28, z], null, 0);
  });
  addKit(root, K, { body: mat(colorOf(o.color, 0x3f7a5c)), rim: mat(0x2e5a44), lid: darkMetal() });
  return { root, update: noop };
}

// ---------------------------------------------------------------------------
// Structures
// ---------------------------------------------------------------------------

function buildRideEntrance(o) {
  const accent = colorOf(o.color, P.cobalt);
  const root = new THREE.Group();
  const K = kit('entrance', (k) => {
    for (const sx of [-1, 1]) {
      k.box('stoneDark', [0.2, 0.08, 0.24], [sx * 0.39, 0.04, 0]);
      k.box('accent', [0.14, 0.78, 0.18], [sx * 0.39, 0.47, 0]);
      k.box('white', [0.16, 0.05, 0.2], [sx * 0.39, 0.25, 0]);
      k.box('white', [0.16, 0.05, 0.2], [sx * 0.39, 0.7, 0]);
    }
    k.box('accent', [0.96, 0.22, 0.22], [0, 0.95, 0]);
    k.add('roof', prismG(), [0, 1.06, 0], null, [1.02, 0.13, 0.28]);
    k.box('white', [1.02, 0.03, 0.28], [0, 1.065, 0]);
    k.cyl('brass', 0.012, 0.012, 0.16, 4, [0.36, 1.2, 0]);
  });
  addKit(root, K, { stoneDark: mat(P.stoneDark), accent: mat(accent), white: mat(P.white), roof: mat(shade(accent, -0.1)), brass: brass() });
  const tex = textSign('ENTRANCE', { w: 512, h: 112, bg: '#f6f4ef', fg: '#' + new THREE.Color(shade(accent, -0.12)).getHexString(), size: 0.6 });
  for (const sz of [1, -1]) {
    const s = signMesh(tex, 0.74, 0.15);
    s.position.set(0, 0.95, sz * 0.112);
    if (sz < 0) s.rotation.y = Math.PI;
    root.add(s);
  }
  // pennant
  const flag = new THREE.Mesh(cached('pennant', () => triGeom([[0, 0, 0], [0, -0.07, 0], [0.13, -0.035, 0]])), cloth(P.yellow));
  flag.position.set(0.36, 1.27, 0);
  flag.castShadow = true;
  root.add(flag);
  let time = 0;
  return { root, update(dt, s = {}) { time = Number.isFinite(s.time) ? s.time : time + (dt || 0); flag.rotation.y = 0.35 * Math.sin(time * 2.1); } };
}

function buildRideExit(o) {
  const green = P.green;
  const root = new THREE.Group();
  const K = kit('exit', (k) => {
    for (const sx of [-1, 1]) {
      k.box('stoneDark', [0.18, 0.08, 0.2], [sx * 0.38, 0.04, 0]);
      k.cyl('green', 0.065, 0.07, 0.6, 8, [sx * 0.38, 0.38, 0]);
      for (const y of [0.22, 0.4, 0.58]) k.cyl('white', 0.072, 0.072, 0.07, 8, [sx * 0.38, y, 0]);
    }
    k.add('green', torusG(0.38, 0.068, 6, 14, Math.PI), [0, 0.68, 0]);
    k.box('white', [0.5, 0.16, 0.05], [0, 0.76, 0]);
    k.ball('accent', 0.06, [0, 1.13, 0], null, 1);
  });
  addKit(root, K, { stoneDark: mat(P.stoneDark), green: mat(green), white: mat(P.white), accent: mat(colorOf(o.color, P.white)) });
  const tex = textSign('EXIT', { w: 256, h: 96, bg: '#f6f4ef', fg: '#2f8f55', size: 0.68 });
  for (const sz of [1, -1]) {
    const s = signMesh(tex, 0.44, 0.13);
    s.position.set(0, 0.76, sz * 0.027);
    if (sz < 0) s.rotation.y = Math.PI;
    root.add(s);
  }
  return { root, update: noop };
}

function flagGeom() { // per instance (vertices animate)
  const g = new THREE.PlaneGeometry(0.34, 0.2, 6, 2);
  g.translate(0.17, -0.1, 0);
  g.userData.rest = Float32Array.from(g.attributes.position.array);
  return g;
}
function waveFlag(m, t, off) {
  const pos = m.geometry.attributes.position, rest = m.geometry.userData.rest;
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3], y = rest[i * 3 + 1];
    const f = x / 0.34;
    pos.setXYZ(i, x * (1 - 0.06 * f * f), y - 0.02 * f * f, 0.045 * f * Math.sin(t * 5 - x * 18 + off));
  }
  pos.needsUpdate = true;
}

function buildParkGate(o) {
  const accent = colorOf(o.color, P.red);
  const root = new THREE.Group();
  const K = kit('parkGate', (k) => {
    k.box('stone', [3.0, 0.04, 0.96], [0, 0.02, 0]);
    // twin towers framing the centre tile
    for (const sx of [-1, 1]) {
      const x = sx * 0.55;
      k.box('stoneDark', [0.32, 0.12, 0.4], [x, 0.06, 0]);
      k.box('white', [0.24, 1.68, 0.32], [x, 0.96, 0]);
      for (const y of [0.34, 1.3]) k.box('accent', [0.26, 0.07, 0.34], [x, y, 0]);
      k.box('accent', [0.3, 0.08, 0.38], [x, 1.84, 0]);
      k.add('accent', coneG(0.24, 0.3, 4), [x, 2.03, 0], [0, Math.PI / 4, 0], [1, 1, 1.3]);
      k.ball('brass', 0.03, [x, 2.2, 0], null, 0);
      k.cyl('dark', 0.011, 0.011, 0.26, 4, [x, 2.32, 0]);
    }
    // beam + sign board (front and back faces carry the text)
    k.box('accent', [0.86, 0.2, 0.24], [0, 1.62, 0]);
    k.box('white', [1.34, 0.34, 0.06], [0, 1.64, 0.2]);
    k.box('white', [1.34, 0.34, 0.06], [0, 1.64, -0.2]);
    k.box('accent', [1.38, 0.04, 0.07], [0, 1.825, 0.2]);
    k.box('accent', [1.38, 0.04, 0.07], [0, 1.825, -0.2]);
    k.box('accent', [1.38, 0.04, 0.07], [0, 1.455, 0.2]);
    k.box('accent', [1.38, 0.04, 0.07], [0, 1.455, -0.2]);
    for (let i = 0; i < 13; i++) {
      const x = -0.6 + i * 0.1;
      for (const z of [0.235, -0.235]) k.add(i & 1 ? 'bulbB' : 'bulbA', bulbG(0.02), [x, 1.86, z]);
    }
    // turnstiles
    for (const sx of [-1, 1]) {
      k.cyl('dark', 0.03, 0.035, 0.3, 6, [sx * 0.17, 0.15, 0]);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        k.bar('metal', [sx * 0.17, 0.27, 0], [sx * 0.17 + 0.05 * Math.cos(a), 0.22, 0.14 * Math.sin(a)], 0.015);
      }
    }
    // ticket booths on the side tiles
    for (const sx of [-1, 1]) {
      const x = sx * 1.03;
      k.box('stoneDark', [0.7, 0.06, 0.66], [x, 0.03, 0]);
      k.box('white', [0.6, 0.74, 0.56], [x, 0.43, -0.02]);
      k.box('accent', [0.62, 0.12, 0.58], [x, 0.12, -0.02]);
      k.box('glass', [0.4, 0.26, 0.02], [x, 0.56, 0.265]);
      k.box('wood', [0.48, 0.03, 0.1], [x, 0.42, 0.3]);
      k.box('white', [0.7, 0.04, 0.64], [x, 0.82, -0.02]);
      k.add('accent', coneG(0.48, 0.3, 4), [x, 0.99, -0.02], [0, Math.PI / 4, 0], [1, 1, 0.9]);
      k.ball('brass', 0.035, [x, 1.15, -0.02], null, 0);
      k.cyl('dark', 0.01, 0.01, 0.3, 4, [x, 1.3, -0.02]);
    }
  });
  const gm = addKit(root, K, { stone: mat(P.stone), stoneDark: mat(P.stoneDark), accent: mat(accent), white: mat(P.white), dark: darkMetal(), metal: metal(), brass: brass(), glass: mat(0x3e4a5c, { rough: 0.3 }), wood: mat(P.wood), bulbA: BULB.on, bulbB: BULB.on });
  const bulbs = new Bulbs(gm);
  const tex = textSign('COASTER PARK', { w: 1024, h: 256, bg: '#f6f4ef', fg: '#' + new THREE.Color(shade(accent, -0.1)).getHexString(), size: 0.56, weight: 800 });
  for (const sz of [1, -1]) {
    const sign = signMesh(tex, 1.26, 0.3);
    sign.position.set(0, 1.64, sz * 0.2315);
    if (sz < 0) sign.rotation.y = Math.PI;
    root.add(sign);
  }
  const FLAGS = [[-0.55, 2.44, P.yellow], [0.55, 2.44, P.teal], [-1.03, 1.44, P.cobalt], [1.03, 1.44, P.yellow]];
  const flags = FLAGS.map(([x, y, c]) => {
    const m = new THREE.Mesh(flagGeom(), cloth(c));
    m.position.set(x + 0.012, y, 0);
    m.castShadow = true;
    root.add(m);
    return m;
  });
  let time = 0;
  const pose = (t) => flags.forEach((m, i) => waveFlag(m, t, i * 1.7));
  pose(0);
  return {
    root,
    update(dt, s = {}) {
      time = Number.isFinite(s.time) ? s.time : time + (dt || 0);
      pose(time);
      bulbs.update(time, true, false);
    },
  };
}

function buildStationRoof(o) {
  const accent = colorOf(o.color, P.cobalt);
  const root = new THREE.Group();
  const K = kit('stationRoof', (k) => {
    for (const x of [-0.25, 0.25]) {
      for (const z of [-0.46, 0.46]) {
        k.cyl('post', 0.024, 0.028, 1.16, 6, [x, 0.58, z]);
        k.box('stoneDark', [0.08, 0.04, 0.08], [x, 0.02, z]);
        k.bar('post', [x, 0.98, z], [x, 1.14, z * 0.6], 0.02);
      }
    }
    for (const z of [-0.46, 0.46]) k.box('post', [1.0, 0.05, 0.05], [0, 1.15, z]);
    const rise = 0.22, run = 0.49, len = Math.hypot(rise, run), ang = Math.atan2(rise, run);
    for (const sz of [-1, 1]) {
      k.box('roof', [1.0, 0.028, len], [0, 1.15 + rise / 2 + 0.024, (sz * run) / 2], [sz * ang, 0, 0]);
      k.box('under', [1.0, 0.012, len - 0.02], [0, 1.15 + rise / 2 + 0.004, (sz * run) / 2], [sz * ang, 0, 0]);
      k.box('white', [1.0, 0.05, 0.02], [0, 1.15 - 0.005, sz * (run - 0.0)]);
    }
    k.box('white', [1.0, 0.04, 0.07], [0, 1.15 + rise + 0.035, 0]);
    k.box('glow', [0.6, 0.025, 0.05], [0, 1.15 + rise - 0.06, 0]);
  });
  addKit(root, K, { post: mat(P.white), stoneDark: mat(P.stoneDark), roof: mat(accent), under: mat(P.white), white: mat(P.white), glow: mat(0xfff3d8, { emissive: 0xffd99a, ei: 1.2 }) });
  return { root, update: noop };
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

const BUILDERS = {
  carousel: buildCarousel, ferris: buildFerris, swings: buildSwings, teacups: buildTeacups,
  pirateShip: buildPirateShip, dropTower: buildDropTower,
  burger: (o) => buildStall('burger', o), drinks: (o) => buildStall('drinks', o),
  icecream: (o) => buildStall('icecream', o), balloons: (o) => buildStall('balloons', o),
  toilets: buildToilets,
  treeOak: buildTreeOak, treePine: buildTreePine, treeBirch: buildTreeBirch, treePalm: buildTreePalm,
  bush: buildBush, flowers: buildFlowers, hedge: buildHedge, fountain: buildFountain, statue: buildStatue,
  bench: buildBench, lamp: buildLamp, bin: buildBin,
  rideEntrance: buildRideEntrance, rideExit: buildRideExit, parkGate: buildParkGate, stationRoof: buildStationRoof,
};

export function createModel(kind, opts = {}) {
  const build = BUILDERS[kind];
  if (!build) throw new Error(`models.js: unknown model kind "${kind}"`);
  const out = build(opts || {});
  out.root.userData.kind = kind;
  out.root.name = kind;
  if (!out.update) out.update = noop;
  return out;
}
