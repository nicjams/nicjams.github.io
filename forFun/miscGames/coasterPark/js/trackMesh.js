// Coaster track, supports, station and trains as three.js meshes.

import * as THREE from 'three';
import { sampleAt, FLAGS, DIRS, buildTable, nextState, pieceLocal } from './track.js';
import { idx, PATH } from './world.js';
import { createModel } from './models.js';
import { SEATS_PER_CAR, STATION_LEN } from './coaster.js';

const GAUGE = 0.2;
const M4 = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1);
const vT = new THREE.Vector3(), vU = new THREE.Vector3(), vR = new THREE.Vector3();

function basisAt(tab, i, out = M4, pos = null) {
  vT.set(tab.T[i * 3], tab.T[i * 3 + 1], tab.T[i * 3 + 2]);
  vU.set(tab.U[i * 3], tab.U[i * 3 + 1], tab.U[i * 3 + 2]);
  vR.set(tab.R[i * 3], tab.R[i * 3 + 1], tab.R[i * 3 + 2]);
  out.makeBasis(vT, vU, vR);
  if (pos) out.setPosition(pos);
  return out;
}

// Sweep a circle (or polygon) along offset centre lines.
function sweep(tab, off, radius, segs, phase = 0, i0 = 0, i1 = null) {
  const n = tab.count;
  const closed = tab.closed && i0 === 0 && i1 === null;
  if (i1 === null) i1 = n - 1;
  const rings = i1 - i0 + 1 + (closed ? 1 : 0);
  const pos = new Float32Array(rings * segs * 3), nor = new Float32Array(rings * segs * 3);
  const index = [];
  for (let r = 0; r < rings; r++) {
    const i = (i0 + r) % n;
    const P = [tab.P[i * 3], tab.P[i * 3 + 1], tab.P[i * 3 + 2]];
    const U = [tab.U[i * 3], tab.U[i * 3 + 1], tab.U[i * 3 + 2]];
    const R = [tab.R[i * 3], tab.R[i * 3 + 1], tab.R[i * 3 + 2]];
    const c = [P[0] + R[0] * off[0] + U[0] * off[1], P[1] + R[1] * off[0] + U[1] * off[1], P[2] + R[2] * off[0] + U[2] * off[1]];
    for (let s = 0; s < segs; s++) {
      const a = phase + s / segs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const nx = R[0] * ca + U[0] * sa, ny = R[1] * ca + U[1] * sa, nz = R[2] * ca + U[2] * sa;
      const o = (r * segs + s) * 3;
      pos[o] = c[0] + nx * radius; pos[o + 1] = c[1] + ny * radius; pos[o + 2] = c[2] + nz * radius;
      nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
    }
  }
  for (let r = 0; r < rings - 1; r++) for (let s = 0; s < segs; s++) {
    const a = r * segs + s, b = r * segs + (s + 1) % segs, c = (r + 1) * segs + s, d = (r + 1) * segs + (s + 1) % segs;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}

const matCache = new Map();
function mat(color, rough = 0.55, metal = 0.15) {
  const key = color + ':' + rough + ':' + metal;
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: false }); matCache.set(key, m); }
  return m;
}
const flatMat = (color, rough = 0.8) => {
  const key = 'f' + color + ':' + rough;
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, flatShading: true }); matCache.set(key, m); }
  return m;
};

// Build the track group for a table. opts: { kind, colors, world, ghost (material), station }
export function buildTrack(tab, opts) {
  const g = new THREE.Group();
  if (!tab || tab.count < 2) return g;
  const { kind = 'steel', colors = {}, ghost = null } = opts;
  const wooden = kind === 'wooden', junior = kind === 'junior';
  const railM = ghost || (wooden ? flatMat(0x5b5f66, 0.5) : mat(colors.rail ?? 0xe2544b, 0.42, 0.35));
  const spineM = ghost || (wooden ? flatMat(colors.rail ?? 0x8a5a36) : mat(colors.spine ?? 0xf6f4ef, 0.5, 0.25));
  const tieM = ghost || (wooden ? flatMat(0x7a4f2e) : mat(colors.spine ?? 0xf6f4ef, 0.5, 0.25));
  const supM = ghost || (wooden ? flatMat(colors.support ?? 0xd8c3a0) : mat(colors.support ?? 0xd9dde3, 0.55, 0.2));
  const add = (geo, m, cast = true) => { const mesh = new THREE.Mesh(geo, m); mesh.castShadow = cast && !ghost; mesh.receiveShadow = !ghost; g.add(mesh); return mesh; };
  // rails
  const rr = junior ? 0.028 : 0.034;
  for (const side of [-1, 1]) {
    if (wooden) {
      add(sweep(tab, [side * GAUGE, -0.02], 0.045, 4, Math.PI / 4), spineM);
      add(sweep(tab, [side * GAUGE, 0.012], 0.022, 6), railM);
    } else add(sweep(tab, [side * GAUGE, 0], rr, 7), railM);
  }
  if (!wooden) add(sweep(tab, [0, -0.15], junior ? 0.045 : 0.062, 4, Math.PI / 4), spineM);
  // cross ties
  const tieStep = wooden ? 0.22 : 0.32;
  const nTies = Math.floor(tab.L / tieStep);
  const tieGeo = wooden ? new THREE.BoxGeometry(0.07, 0.035, 0.62) : new THREE.BoxGeometry(0.045, 0.04, 0.46);
  if (!wooden) tieGeo.translate(0, -0.045, 0);
  else tieGeo.translate(0, -0.06, 0);
  const ties = new THREE.InstancedMesh(tieGeo, tieM, nTies);
  const tmp = {};
  for (let n = 0; n < nTies; n++) {
    const s = n * tieStep;
    const i = Math.min(tab.count - 1, Math.round(s / tab.step));
    V.set(tab.P[i * 3], tab.P[i * 3 + 1], tab.P[i * 3 + 2]);
    basisAt(tab, i, M4, V);
    ties.setMatrixAt(n, M4);
  }
  ties.castShadow = !ghost;
  g.add(ties);
  if (!wooden) {
    // little struts down to the spine
    const strut = new THREE.BoxGeometry(0.03, 0.11, 0.03); strut.translate(0, -0.1, 0);
    const st = new THREE.InstancedMesh(strut, tieM, nTies);
    for (let n = 0; n < nTies; n++) { ties.getMatrixAt(n, M4); st.setMatrixAt(n, M4); }
    g.add(st);
  }
  // chain lift links (animated in CoasterView.update)
  const runs = [];
  for (let i = 0; i < tab.count; i++) {
    if (!(tab.flags[i] & FLAGS.CHAIN)) continue;
    const s = i * tab.step;
    const last = runs[runs.length - 1];
    if (last && s - last[1] < tab.step * 1.5) last[1] = s + tab.step; else runs.push([s, s + tab.step]);
  }
  if (runs.length && !ghost) {
    let total = 0;
    for (const r of runs) total += r[1] - r[0];
    const nLinks = Math.ceil(total / 0.09) + runs.length + 2;
    const links = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.02, 0.05), flatMat(0x3a3f4b, 0.6), nLinks);
    links.frustumCulled = false;
    g.add(links);
    g.userData.chain = { mesh: links, runs, n: nLinks };
  }
  // boosters / brakes: coloured fins between the rails
  const fins = [];
  for (let i = 0; i < tab.count; i += 2) if (tab.flags[i] & (FLAGS.BRAKES | FLAGS.BOOSTER)) fins.push(i);
  if (fins.length) {
    const fm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.07, 0.025).translate(0, -0.02, 0), ghost || flatMat(0xf4c542, 0.4), fins.length);
    fins.forEach((i, n) => { V.set(tab.P[i * 3], tab.P[i * 3 + 1], tab.P[i * 3 + 2]); basisAt(tab, i, M4, V); fm.setMatrixAt(n, M4); fm.setColorAt(n, new THREE.Color(tab.flags[i] & FLAGS.BOOSTER ? 0x14a3a8 : 0xf4c542)); });
    g.add(fm);
  }
  if (!ghost) buildSupports(g, tab, opts, supM, wooden);
  return g;
}

function buildSupports(g, tab, opts, supM, wooden) {
  const world = opts.world;
  const spots = [];
  const step = wooden ? 1.0 : 1.6;
  let last = -1e9;
  for (let i = 0; i < tab.count; i++) {
    const s = i * tab.step;
    if (s - last < step) continue;
    const y = tab.P[i * 3 + 1], uy = tab.U[i * 3 + 1], ty = tab.T[i * 3 + 1];
    if (y < 0.28 || uy < 0.55 || Math.abs(ty) > 0.8) continue;
    const x = tab.P[i * 3], z = tab.P[i * 3 + 2];
    const k = idx(Math.floor(x), Math.floor(z));
    if (world && (world.path[k] || world.hut.has(k) || world.obj[k] >= 0)) continue;
    // is there other track right below? stop the column there
    let base = 0;
    if (world) {
      const list = world.track.get(k) || [];
      for (const t of list) if (t.ymax < y - 0.6 && t.ymax > base) base = t.ymax - 0.2;
    }
    if (y - base < 0.3) continue;
    spots.push({ x, y: y - 0.2, z, base, i });
    last = s;
  }
  if (!spots.length) return;
  if (!wooden) {
    const col = new THREE.CylinderGeometry(0.055, 0.07, 1, 7); col.translate(0, 0.5, 0);
    const m = new THREE.InstancedMesh(col, supM, spots.length);
    const foot = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 8).translate(0, 0.04, 0), flatMat(0xb9b09c), spots.length);
    spots.forEach((p, n) => {
      M4.compose(V.set(p.x, p.base, p.z), Q.identity(), S.set(1, p.y - p.base, 1));
      m.setMatrixAt(n, M4);
      M4.makeTranslation(p.x, p.base, p.z);
      foot.setMatrixAt(n, M4);
    });
    m.castShadow = true; foot.receiveShadow = true;
    g.add(m, foot);
  } else {
    // a wooden bent: two posts with cross braces
    const posts = [], braces = [];
    for (const p of spots) {
      const i = p.i;
      let rx = tab.R[i * 3], rz = tab.R[i * 3 + 2];
      const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
      const w = 0.34;
      for (const sgn of [-1, 1]) posts.push([p.x + rx * w * sgn, p.base, p.z + rz * w * sgn, p.y - p.base]);
      for (let h = p.base + 0.5; h < p.y - 0.15; h += 0.75) braces.push([p.x, h, p.z, Math.atan2(rx, rz)]);
    }
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1, 0.05).translate(0, 0.5, 0), supM, posts.length);
    posts.forEach((p, n) => { M4.compose(V.set(p[0], p[1], p[2]), Q.identity(), S.set(1, p[3], 1)); pm.setMatrixAt(n, M4); });
    const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 0.8), supM, braces.length * 2);
    let n = 0;
    for (const b of braces) for (const t of [0.7, -0.7]) {
      const qa = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b[3]);
      const qb = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), t);
      M4.compose(V.set(b[0], b[1], b[2]), qa.multiply(qb), S.set(1, 1, 1));
      bm.setMatrixAt(n++, M4);
    }
    pm.castShadow = bm.castShadow = true;
    g.add(pm, bm);
  }
}

// ---------- trains ----------

function carMesh(kind, color, first) {
  const g = new THREE.Group();
  const junior = kind === 'junior';
  const L = junior ? 0.46 : 0.52, W = junior ? 0.36 : 0.42;
  const body = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, W), flatMat(color, 0.45));
  body.position.y = 0.1;
  const tub = new THREE.Mesh(new THREE.BoxGeometry(L * 0.86, 0.08, W * 0.8), flatMat(0x5a6170, 0.85));
  tub.position.y = 0.17;
  g.add(body, tub);
  for (const x of [-L * 0.22, L * 0.2]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.095, W * 0.78), flatMat(color, 0.45));
    back.position.set(x - 0.09, 0.21, 0);
    g.add(back);
  }
  if (first) {
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, W * 0.9), flatMat(color, 0.4));
    nose.position.set(L / 2 + 0.03, 0.12, 0);
    nose.rotation.z = -0.35;
    g.add(nose);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xffd36e, emissiveIntensity: 1 }));
    lamp.position.set(L / 2 + 0.08, 0.13, 0);
    g.add(lamp);
  }
  // wheels
  const wheel = new THREE.Mesh(new THREE.BoxGeometry(L * 0.7, 0.06, 0.05), flatMat(0x5d6470, 0.6));
  for (const z of [-GAUGE, GAUGE]) { const w = wheel.clone(); w.position.set(0, 0.03, z); g.add(w); }
  // riders: 2 rows × 2
  const riders = [];
  const bodyG = new THREE.CylinderGeometry(0.06, 0.07, 0.14, 6);
  const headG = new THREE.IcosahedronGeometry(0.06, 1);
  for (const x of [L * 0.2 + 0.02, -L * 0.22 + 0.02]) for (const z of [-W * 0.22, W * 0.22]) {
    const r = new THREE.Group();
    const b = new THREE.Mesh(bodyG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, flatShading: true }));
    b.position.y = 0.25;
    const h = new THREE.Mesh(headG, new THREE.MeshStandardMaterial({ color: 0xf2d3b3, roughness: 0.75, flatShading: true }));
    h.position.y = 0.37;
    // arms up!
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.025), b.material);
    const a1 = arm.clone(), a2 = arm.clone();
    a1.position.set(0, 0.38, 0.07); a2.position.set(0, 0.38, -0.07);
    a1.rotation.x = -0.3; a2.rotation.x = 0.3;
    r.add(b, h, a1, a2);
    r.position.set(x, 0, z);
    r.userData = { body: b, head: h, arms: [a1, a2] };
    r.visible = false;
    g.add(r);
    riders.push(r);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData.riders = riders;
  return g;
}

export class CoasterView {
  constructor(scene, coaster, world) {
    this.scene = scene;
    this.c = coaster;
    this.world = world;
    this.group = new THREE.Group();
    this.group.userData.objId = coaster.id;
    scene.add(this.group);
    this.track = null; this.ver = -1; this.trainVer = -1;
    this.cars = [];
    this.station = new THREE.Group();
    this.group.add(this.station);
    this.buildStation();
    this.tmp = {};
    this.chainPhase = 0;
  }

  buildStation() {
    const c = this.c;
    const F = DIRS[c.start.h], R = DIRS[(c.start.h + 1) & 3];
    const plat = flatMat(0xe3dccb, 0.9);
    for (let k = 0; k < STATION_LEN; k++) {
      const x = c.start.x + F[0] * (k + 0.5), z = c.start.z + F[1] * (k + 0.5);
      for (const sgn of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(F[0] ? 1 : 0.3, 0.16, F[0] ? 0.3 : 1), plat);
        b.position.set(x + R[0] * 0.36 * sgn, 0.08, z + R[1] * 0.36 * sgn);
        b.receiveShadow = true; b.castShadow = true;
        this.station.add(b);
      }
      const roof = createModel('stationRoof', { color: c.colors.car });
      roof.root.position.set(x, 0, z);
      roof.root.rotation.y = -c.start.h * Math.PI / 2;
      this.station.add(roof.root);
    }
  }

  rebuildTrack() {
    if (this.track) { this.group.remove(this.track); disposeGroup(this.track); }
    const tab = this.c.drawTable();
    this.track = buildTrack(tab, { kind: this.c.kind, colors: this.c.colors, world: this.world });
    this.track.userData.objId = this.c.id;
    this.group.add(this.track);
  }

  rebuildTrain() {
    for (const car of this.cars) { this.group.remove(car); disposeGroup(car, false); }
    this.cars = [];
    if (!this.c.sim) return;
    for (let k = 0; k < this.c.cars; k++) {
      const car = carMesh(this.c.kind, this.c.colors.car, k === 0);
      this.group.add(car);
      this.cars.push(car);
    }
  }

  update(dt) {
    const c = this.c;
    if (this.ver !== c.version || this.colorKey !== JSON.stringify(c.colors)) {
      this.ver = c.version; this.colorKey = JSON.stringify(c.colors); this.rebuildTrack(); this.rebuildTrain();
      this.trainVer = c.trainVersion;
    }
    if (this.trainVer !== c.trainVersion) { this.trainVer = c.trainVersion; this.rebuildTrain(); }
    const sim = c.sim;
    if (sim && this.cars.length) {
      const tab = c.tab;
      for (let k = 0; k < this.cars.length; k++) {
        const car = this.cars[k];
        sampleAt(tab, sim.s - k * sim.prm.spacing, this.tmp);
        const t = this.tmp;
        vT.set(t.t[0], t.t[1], t.t[2]); vU.set(t.u[0], t.u[1], t.u[2]); vR.set(t.r[0], t.r[1], t.r[2]);
        vR.crossVectors(vT, vU).normalize(); vU.crossVectors(vR, vT).normalize();
        M4.makeBasis(vT, vU, vR);
        car.quaternion.setFromRotationMatrix(M4);
        car.position.set(t.p[0] + t.u[0] * 0.03, t.p[1] + t.u[1] * 0.03, t.p[2] + t.u[2] * 0.03);
        const riders = car.userData.riders;
        const excited = sim.v > 4 ? 1 : 0;
        for (let r = 0; r < riders.length; r++) {
          const gst = c.seats[k * SEATS_PER_CAR + r];
          const rv = riders[r];
          rv.visible = !!gst && !(this.hideSeat === k && r < 2);
          if (gst) {
            rv.userData.body.material.color.setHex(gst.shirt);
            rv.userData.head.material.color.setHex(gst.skin);
            for (const a of rv.userData.arms) a.visible = excited;
          }
        }
      }
    }
    const ch = this.track && this.track.userData.chain;
    if (ch) {
      this.chainPhase = (this.chainPhase + dt * (c.speeds.chainSpeed || 2.3)) % 0.09;
      const tab = c.drawTable();
      let n = 0;
      for (const [s0, s1] of ch.runs) {
        for (let ss = s0 + this.chainPhase; ss < s1 && n < ch.n; ss += 0.09) {
          sampleAt(tab, ss, this.tmp);
          const t = this.tmp;
          vT.set(t.t[0], t.t[1], t.t[2]); vU.set(t.u[0], t.u[1], t.u[2]); vR.set(t.r[0], t.r[1], t.r[2]);
          M4.makeBasis(vT, vU, vR);
          M4.setPosition(t.p[0] - t.u[0] * 0.02, t.p[1] - t.u[1] * 0.02, t.p[2] - t.u[2] * 0.02);
          ch.mesh.setMatrixAt(n++, M4);
        }
      }
      ch.mesh.count = n;
      ch.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Camera pose for a rider: seat row `row` (0 = front) of car `car`, looking `look` = { yaw, pitch } off straight ahead.
  rideCamera(cam, ride = {}) {
    const c = this.c;
    if (!c.sim) return false;
    const car = Math.min(ride.car || 0, c.cars - 1);
    this.hideSeat = car;
    sampleAt(c.tab, c.sim.s - car * c.sim.prm.spacing + 0.12, this.tmp);
    const t = this.tmp;
    vT.set(t.t[0], t.t[1], t.t[2]).normalize(); vU.set(t.u[0], t.u[1], t.u[2]);
    vR.crossVectors(vT, vU).normalize(); vU.crossVectors(vR, vT).normalize();
    // a little rattle, more on wooden track
    const v = Math.abs(c.sim.v);
    const sh = (c.kind === 'wooden' ? 0.006 : 0.0015) * Math.min(v, 9) * (c.sim.mode === 'loading' ? 0 : 1);
    const jx = (Math.random() - 0.5) * sh, jy = (Math.random() - 0.5) * sh;
    cam.position.set(t.p[0] + vU.x * 0.46 + vR.x * jx, t.p[1] + vU.y * 0.46 + vR.y * jx + jy, t.p[2] + vU.z * 0.46 + vR.z * jx);
    const yaw = ride.yaw || 0, pitch = ride.pitch || 0;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // look direction: turn about the car's up, then tip about its right
    const dx = (vT.x * cy + vR.x * sy) * cp + vU.x * sp - 0.06 * vU.x;
    const dy = (vT.y * cy + vR.y * sy) * cp + vU.y * sp - 0.06 * vU.y;
    const dz = (vT.z * cy + vR.z * sy) * cp + vU.z * sp - 0.06 * vU.z;
    cam.up.copy(vU);
    V.set(cam.position.x + dx, cam.position.y + dy, cam.position.z + dz);
    cam.lookAt(V);
    return true;
  }

  dispose() {
    this.scene.remove(this.group);
    disposeGroup(this.group);
  }
}

// A single translucent piece for the builder.
export function ghostPiece(state, spec, material, kind) {
  const tab = buildTable({ ...state }, [spec], false);
  return buildTrack(tab, { kind, ghost: material });
}

export function disposeGroup(g, geos = true) {
  g.traverse(o => { if (o.isMesh && geos) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
}

export { nextState, pieceLocal, PATH };
