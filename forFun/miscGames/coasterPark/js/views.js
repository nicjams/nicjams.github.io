// Turning game state into scene objects: paths, scenery (instanced), rides, shops, people, litter.

import * as THREE from 'three';
import { GATE } from './config.js';
import { DIRS } from './track.js';
import { N, idx, ti, tj, inGrid, PATH, QUEUE, GATE_IN } from './world.js';
import { COLORS } from './render.js';
import { createModel } from './models.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);
const rotOf = front => (front - 1) & 3;           // model rotation whose front faces DIRS[front]

// Many copies of a static model as InstancedMeshes (one per sub-mesh).
class Instancer {
  constructor(scene, kind, variants = 1, opts = {}) {
    this.scene = scene;
    this.kind = kind;
    this.parts = [];   // per variant: [{ geo, mat, local, mesh, cap }]
    for (let v = 0; v < variants; v++) {
      const m = createModel(kind, { seed: v * 977 + 13, ...opts });
      m.root.updateMatrixWorld(true);
      const parts = [];
      m.root.traverse(o => {
        if (!o.isMesh || !o.visible) return;
        parts.push({ geo: o.geometry, mat: o.material, local: o.matrixWorld.clone(), cast: o.castShadow, recv: o.receiveShadow, mesh: null, cap: 0 });
      });
      this.parts.push(parts);
    }
  }
  set(list) {
    // list: [{ x, z, rot, scale, yaw, variant }]
    const byVar = this.parts.map(() => []);
    for (const it of list) byVar[(it.variant || 0) % this.parts.length].push(it);
    this.parts.forEach((parts, v) => {
      const items = byVar[v];
      for (const p of parts) {
        if (!p.mesh || p.cap < items.length) {
          if (p.mesh) { this.scene.remove(p.mesh); p.mesh.dispose(); }
          p.cap = Math.max(8, Math.ceil(items.length * 1.5));
          p.mesh = new THREE.InstancedMesh(p.geo, p.mat, p.cap);
          p.mesh.castShadow = p.cast; p.mesh.receiveShadow = p.recv;
          p.mesh.frustumCulled = false;
          p.mesh.userData.kind = this.kind;
          this.scene.add(p.mesh);
        }
        p.mesh.count = items.length;
        items.forEach((it, n) => {
          Q.setFromAxisAngle(UP, it.yaw ?? -it.rot * Math.PI / 2);
          const s = it.scale || 1;
          M4.compose(V.set(it.x, it.y || 0, it.z), Q, S.set(s, s, s)).multiply(p.local);
          p.mesh.setMatrixAt(n, M4);
        });
        p.mesh.instanceMatrix.needsUpdate = true;
        p.mesh.computeBoundingSphere();
      }
    });
  }
}

const VARIANTS = { treeOak: 3, treePine: 3, treeBirch: 3, treePalm: 2, bush: 3, flowers: 3, hedge: 1, statue: 1, fountain: 1, bench: 1, bin: 1, lamp: 1 };
const RANDOM_YAW = new Set(['treeOak', 'treePine', 'treeBirch', 'treePalm', 'bush']);
const ANIMATED = new Set(['fountain']);

export class SceneViews {
  constructor(view, game) {
    this.view = view;
    this.game = game;
    this.scene = view.scene;
    this.instancers = new Map();
    this.models = new Map();       // object id → { root, update, huts:[] }
    this.coasterViews = null;      // set by main (track meshes)
    this.objVer = -1; this.pathVer = -1; this.litterVer = -1;
    this.buildPathMeshes();
    this.buildPeople();
    this.buildLitter();
    this.gate = createModel('parkGate', {});
    this.gate.root.position.set(GATE.x + 0.5, 0, GATE.z + 0.5);
    this.scene.add(this.gate.root);
    this.outsideTrees();
  }

  inst(kind) {
    let it = this.instancers.get(kind);
    if (!it) { it = new Instancer(this.scene, kind, VARIANTS[kind] || 1); this.instancers.set(kind, it); }
    return it;
  }

  outsideTrees() {
    let seed = 99;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lists = { treePine: [], treeOak: [], bush: [] };
    for (let n = 0; n < 900; n++) {
      const x = -24 + rand() * (N + 48), z = -24 + rand() * (N + 48);
      const inPark = x > 1.5 && x < N - 1.5 && z > 1.5 && z < N - 4.2;
      const onRoad = z > GATE.z + 1.2 && z < GATE.z + 3.8;
      if (inPark || onRoad) continue;
      const kind = rand() < 0.5 ? 'treePine' : rand() < 0.7 ? 'treeOak' : 'bush';
      lists[kind].push({ x, z, yaw: rand() * 6.28, scale: 0.8 + rand() * 0.55, variant: (rand() * 3) | 0 });
    }
    // keep them separate from the player's instancers
    this.outside = {};
    for (const k in lists) { this.outside[k] = new Instancer(this.scene, k, VARIANTS[k]); this.outside[k].set(lists[k]); }
  }

  // ---------- sync with the game ----------

  sync() {
    const g = this.game;
    if (this.objVer !== g.objectVersion) { this.objVer = g.objectVersion; this.syncObjects(); }
    if (this.pathVer !== g.world.pathVersion || this.objVer2 !== g.objectVersion) {
      this.pathVer = g.world.pathVersion; this.objVer2 = g.objectVersion; this.syncPaths();
    }
    if (this.litterVer !== g.litterVersion) { this.litterVer = g.litterVersion; this.syncLitter(); }
  }

  syncObjects() {
    const g = this.game;
    const scen = new Map();
    const seen = new Set();
    for (const o of g.objects.values()) {
      if (o.cat === 'scenery' && !ANIMATED.has(o.kind)) {
        if (!scen.has(o.kind)) scen.set(o.kind, []);
        const r = RANDOM_YAW.has(o.kind);
        const h = (o.seed * 2654435761) >>> 0;
        scen.get(o.kind).push({ x: o.cx, z: o.cz, rot: o.rot, yaw: r ? (h % 628) / 100 : undefined, scale: r ? 0.88 + (h % 97) / 300 : 1, variant: h % 7 });
        continue;
      }
      if (o.cat !== 'ride' && o.cat !== 'shop' && o.cat !== 'coaster' && o.cat !== 'scenery') continue;
      seen.add(o.id);
      let m = this.models.get(o.id);
      if (m && m.color !== o.color && o.cat !== 'coaster') { this.dropModel(o.id); m = null; }
      if (!m) {
        m = { huts: [], color: o.color };
        if (o.cat !== 'coaster') {
          const mm = createModel(o.kind, { color: o.color });
          m.root = mm.root; m.update = mm.update;
          m.root.position.set(o.cx, 0, o.cz);
          m.root.rotation.y = -o.rot * Math.PI / 2;
          m.root.userData.objId = o.id;
          this.scene.add(m.root);
        }
        if (o.entranceTile != null && o.cat !== 'shop' && o.cat !== 'scenery') {
          for (const [k, kind] of [[o.entranceTile, 'rideEntrance'], [o.exitTile, 'rideExit']]) {
            const h = createModel(kind, { color: o.color ?? o.colors?.car });
            h.root.position.set(ti(k) + 0.5, 0, tj(k) + 0.5);
            h.root.rotation.y = -rotOf(o.front) * Math.PI / 2;
            h.root.userData.objId = o.id;
            this.scene.add(h.root);
            m.huts.push(h.root);
          }
        }
        this.models.set(o.id, m);
      }
    }
    for (const id of [...this.models.keys()]) if (!seen.has(id)) this.dropModel(id);
    for (const [kind, it] of this.instancers) if (!scen.has(kind) && !['bench', 'bin', 'lamp'].includes(kind)) it.set([]);
    for (const [kind, list] of scen) this.inst(kind).set(list);
  }

  dropModel(id) {
    const m = this.models.get(id);
    if (!m) return;
    if (m.root) this.scene.remove(m.root);
    for (const h of m.huts) this.scene.remove(h);
    this.models.delete(id);
  }

  animate(dt) {
    const g = this.game;
    for (const [id, m] of this.models) {
      if (!m.update) continue;
      const o = g.objects.get(id);
      if (o && o.modelState) m.update(dt, o.modelState);
      else m.update(dt, { time: g.time, running: false, phase: 0, broken: false, occupancy: 0 });
    }
    this.gate.update(dt, { time: g.time, running: false, phase: 0, broken: false, occupancy: 0 });
    const fountains = this.instancers.get('fountain');
    void fountains;
    this.syncPeople();
  }

  pickables() {
    const out = [];
    for (const m of this.models.values()) { if (m.root) out.push(m.root); out.push(...m.huts); }
    return out;
  }

  // ---------- paths ----------

  buildPathMeshes() {
    const std = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, flatShading: true });
    const slab = new THREE.BoxGeometry(1, 0.06, 1); slab.translate(0, 0.03, 0);
    this.pathMesh = new THREE.InstancedMesh(slab, std(COLORS.path), N * N);
    this.queueMesh = new THREE.InstancedMesh(slab, std(COLORS.queue), N * N);
    const curb = new THREE.BoxGeometry(1, 0.085, 0.09); curb.translate(0, 0.0425, 0.455);
    this.curbMesh = new THREE.InstancedMesh(curb, std(COLORS.pathEdge), N * N * 2);
    const rail = new THREE.BoxGeometry(1, 0.035, 0.035);
    const railG = rail.clone().translate(0, 0.36, 0.44);
    const railG2 = rail.clone().translate(0, 0.2, 0.44);
    const both = mergeGeos([railG, railG2]);
    this.railMesh = new THREE.InstancedMesh(both, std(COLORS.rail, 0.5), N * N * 2);
    const post = new THREE.BoxGeometry(0.05, 0.4, 0.05); post.translate(0, 0.2, 0);
    this.postMesh = new THREE.InstancedMesh(post, std(COLORS.rail, 0.5), N * N * 2);
    for (const m of [this.pathMesh, this.queueMesh, this.curbMesh, this.railMesh, this.postMesh]) {
      m.receiveShadow = true; m.castShadow = m !== this.pathMesh && m !== this.queueMesh;
      m.count = 0; m.frustumCulled = false;
      this.scene.add(m);
    }
  }

  syncPaths() {
    const g = this.game, w = g.world;
    for (const r of g.attractions()) r.refreshAccess(w);
    let np = 0, nq = 0, nc = 0, nr = 0, npost = 0;
    const adds = { bench: [], bin: [], lamp: [] };
    const posts = new Set();
    const shopFront = new Set();
    for (const o of g.objects.values()) if (o.cat === 'shop') shopFront.add(o.frontTile * 4 + ((o.front + 2) & 3));
    for (let k = 0; k < w.path.length; k++) {
      const t = w.path[k];
      if (!t) continue;
      const i = ti(k), j = tj(k);
      M4.makeTranslation(i + 0.5, 0, j + 0.5);
      if (t === PATH) this.pathMesh.setMatrixAt(np++, M4); else this.queueMesh.setMatrixAt(nq++, M4);
      for (let d = 0; d < 4; d++) {
        const ni = i + DIRS[d][0], nj = j + DIRS[d][1];
        const nk = inGrid(ni, nj) ? idx(ni, nj) : -1;
        let open = false;
        if (nk >= 0) {
          const h = w.hut.get(nk);
          if (h && h.front === ((d + 2) & 3)) open = true;
          if (t === PATH && w.path[nk] === PATH) open = true;
          if (t === QUEUE && (w.qlink[k] & (1 << d))) open = true;
          if (shopFront.has(k * 4 + d)) open = true;
          if (w.path[nk] === QUEUE && t === PATH && this.queueJoins(nk, k)) open = true;
          if (t === QUEUE && w.path[nk] === PATH && this.queueJoins(k, nk)) open = true;
        }
        if (k === GATE_IN && d === 1) open = true;
        if (open) continue;
        Q.setFromAxisAngle(UP, -(d - 1) * Math.PI / 2);
        M4.compose(V.set(i + 0.5, 0, j + 0.5), Q, S.set(1, 1, 1));
        if (t === PATH) this.curbMesh.setMatrixAt(nc++, M4);
        else {
          this.railMesh.setMatrixAt(nr++, M4);
          // posts at the two ends of this edge
          const e = DIRS[d], p = DIRS[(d + 1) & 3];
          for (const sgn of [-1, 1]) {
            const px = i + 0.5 + e[0] * 0.44 + p[0] * 0.5 * sgn, pz = j + 0.5 + e[1] * 0.44 + p[1] * 0.5 * sgn;
            const key = Math.round(px * 20) * 100000 + Math.round(pz * 20);
            if (posts.has(key)) continue;
            posts.add(key);
            M4.makeTranslation(px, 0, pz);
            this.postMesh.setMatrixAt(npost++, M4);
          }
        }
      }
      const a = w.addition[k];
      if (a) adds[a.kind].push({ x: i + 0.5, z: j + 0.5, rot: rotOf(a.side), y: 0.06 });
    }
    for (const [m, n] of [[this.pathMesh, np], [this.queueMesh, nq], [this.curbMesh, nc], [this.railMesh, nr], [this.postMesh, npost]]) {
      m.count = n; m.instanceMatrix.needsUpdate = true;
    }
    for (const kind in adds) this.inst(kind).set(adds[kind]);
  }

  queueJoins(qk, pk) {
    // is footpath pk where queue tile qk's line opens? (cheap check via the rides' access)
    for (const r of this.game.attractions()) {
      const a = r.access;
      if (a.join === pk && (a.chain.length ? a.chain[a.chain.length - 1] === qk : false)) return true;
    }
    return false;
  }

  // ---------- litter ----------

  buildLitter() {
    const g = new THREE.BoxGeometry(0.09, 0.012, 0.065);
    this.litterMesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.7 }), 6000);
    this.litterMesh.count = 0;
    this.litterMesh.frustumCulled = false;
    const vg = new THREE.CylinderGeometry(0.13, 0.15, 0.012, 9);
    this.vomitMesh = new THREE.InstancedMesh(vg, new THREE.MeshStandardMaterial({ color: 0x9fbf3b, roughness: 0.4 }), 2000);
    this.vomitMesh.count = 0;
    this.vomitMesh.frustumCulled = false;
    this.scene.add(this.litterMesh, this.vomitMesh);
    this.litterCols = [0xf6f4ef, 0xe2544b, 0xf4c542, 0x2f6fde, 0xf6f4ef].map(c => new THREE.Color(c));
  }

  syncLitter() {
    const w = this.game.world;
    let n = 0, nv = 0;
    for (let k = 0; k < w.litter.length; k++) {
      const L = w.litter[k], Vv = w.vomit[k];
      if (!L && !Vv) continue;
      const i = ti(k), j = tj(k);
      for (let a = 0; a < L && n < 6000; a++) {
        const h = ((k * 7919 + a * 104729) >>> 0);
        Q.setFromAxisAngle(UP, (h % 314) / 50);
        M4.compose(V.set(i + 0.2 + (h % 61) / 100, 0.07, j + 0.2 + ((h >> 6) % 61) / 100), Q, S.set(1, 1, 1));
        this.litterMesh.setMatrixAt(n, M4);
        this.litterMesh.setColorAt(n, this.litterCols[h % 5]);
        n++;
      }
      for (let a = 0; a < Vv; a++) {
        const h = ((k * 104729 + a * 7919) >>> 0);
        M4.makeTranslation(i + 0.3 + (h % 41) / 100, 0.066, j + 0.3 + ((h >> 5) % 41) / 100);
        this.vomitMesh.setMatrixAt(nv++, M4);
      }
    }
    this.litterMesh.count = n; this.vomitMesh.count = nv;
    this.litterMesh.instanceMatrix.needsUpdate = true;
    if (this.litterMesh.instanceColor) this.litterMesh.instanceColor.needsUpdate = true;
    this.vomitMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- people ----------

  buildPeople() {
    const CAP = 2600;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, flatShading: true });
    const body = new THREE.CylinderGeometry(0.075, 0.095, 0.22, 7); body.translate(0, 0.33, 0);
    const legs = new THREE.BoxGeometry(0.13, 0.22, 0.08); legs.translate(0, 0.11, 0);
    const head = new THREE.IcosahedronGeometry(0.075, 1); head.translate(0, 0.505, 0);
    const mk = (geo) => { const m = new THREE.InstancedMesh(geo, mat.clone(), CAP); m.count = 0; m.castShadow = true; m.frustumCulled = false; this.scene.add(m); return m; };
    this.pBody = mk(body); this.pLegs = mk(legs); this.pHead = mk(head);
    // balloons
    const bg = new THREE.SphereGeometry(0.09, 10, 8); bg.scale(1, 1.18, 1);
    this.pBalloon = mk(bg);
    this.pBalloon.castShadow = false;
    const sg = new THREE.CylinderGeometry(0.004, 0.004, 0.36, 3); sg.translate(0, 0.18, 0);
    this.pString = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0x555555 }), CAP);
    this.pString.count = 0; this.pString.frustumCulled = false;
    this.scene.add(this.pString);
    // mascot heads for entertainers
    const mh = new THREE.IcosahedronGeometry(0.12, 1); mh.translate(0, 0.53, 0);
    this.pMascot = mk(mh);
    this.pickList = [];
    this.col = new THREE.Color();
  }

  syncPeople() {
    const ppl = this.game.people;
    let n = 0, nb = 0, nm = 0;
    const list = this.pickList; list.length = 0;
    const put = (p, isStaff) => {
      if (n >= 2600) return;
      const bob = Math.abs(Math.sin(p.bob)) * 0.025;
      const sway = Math.sin(p.bob) * 0.06;
      Q.setFromAxisAngle(UP, p.yaw || 0);
      M4.compose(V.set(p.x, bob, p.z), Q, S.set(1, 1, 1));
      this.pBody.setMatrixAt(n, M4); this.pHead.setMatrixAt(n, M4);
      this.pBody.setColorAt(n, this.col.setHex(p.shirt));
      this.pHead.setColorAt(n, this.col.setHex(p.skin));
      // legs: a little scissor via scale
      S.set(1, 1 - Math.abs(sway) * 0.4, 1);
      M4.compose(V.set(p.x, 0, p.z), Q, S);
      S.set(1, 1, 1);
      this.pLegs.setMatrixAt(n, M4);
      this.pLegs.setColorAt(n, this.col.setHex(p.pants));
      if (!isStaff && p.balloon && nb < 2600) {
        const bx = p.x + Math.sin(p.yaw + 1.2) * 0.12, bz = p.z + Math.cos(p.yaw + 1.2) * 0.12;
        M4.makeTranslation(bx, 0.42 + Math.sin(p.bob * 0.5) * 0.02, bz);
        this.pString.setMatrixAt(nb, M4);
        M4.makeTranslation(bx, 0.86 + Math.sin(p.bob * 0.5) * 0.02, bz);
        this.pBalloon.setMatrixAt(nb, M4);
        this.pBalloon.setColorAt(nb, this.col.setHex(p.balloon));
        nb++;
      }
      if (isStaff && p.kind === 'entertainer') {
        M4.compose(V.set(p.x, bob, p.z), Q, S.set(1, 1, 1));
        this.pMascot.setMatrixAt(nm, M4);
        this.pMascot.setColorAt(nm, this.col.setHex(0xf4c542));
        nm++;
      }
      list.push(p);
      n++;
    };
    for (const g of ppl.guests) if (g.state !== 'ride' && g.state !== 'gone') put(g, false);
    for (const s of ppl.staff) put(s, true);
    for (const m of [this.pBody, this.pHead, this.pLegs]) {
      m.count = n; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.pBalloon.count = nb; this.pString.count = nb; this.pMascot.count = nm;
    for (const m of [this.pBalloon, this.pString, this.pMascot]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  pickPerson(sx, sy) {
    const hits = this.view.rayHits(sx, sy, [this.pBody, this.pHead]);
    for (const h of hits) if (h.instanceId != null && this.pickList[h.instanceId]) return this.pickList[h.instanceId];
    return null;
  }
}

export function mergeGeos(geos) {
  // tiny merge for non-indexed / indexed position+normal geometries
  const parts = geos.map(g => g.index ? g.toNonIndexed() : g);
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}
