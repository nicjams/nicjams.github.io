// Scene, isometric camera, lighting, ground, picking and ghosts.

import * as THREE from 'three';
import { GRID, PARK, GATE } from './config.js';
import { idx, owned } from './world.js';

export const COLORS = {
  sky: 0xcfe6f2, grass: 0x8cc46a, grassAlt: 0x86bd64, outside: 0x9cbf73, lakebed: 0x5d9fb8, water: 0x4aa8d8,
  path: 0xe3d6bd, pathEdge: 0xc9b89a, queue: 0xbfcbe0, rail: 0x6b7a99, road: 0x6f747d, fence: 0xb07a4a,
};

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.sky);

    // camera rig
    this.cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
    this.persp = new THREE.PerspectiveCamera(72, 1, 0.03, 400);
    this.target = new THREE.Vector3(GATE.x + 0.5, 0, GATE.z - 10);
    this.zoom = 13;
    this.zoomGoal = 13;
    this.yaw = Math.PI / 4;
    this.yawGoal = this.yaw;
    this.pitch = 0.6;
    this.rideCam = null;      // { obj } when riding
    this.lastFrame = performance.now();

    // light
    const hemi = new THREE.HemisphereLight(0xe8f3ff, 0x6f8f52, 1.05);
    scene.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
    sun.position.set(-18, 34, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const sc = sun.shadow.camera;
    sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 120;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.target.position.set(GRID / 2, 0, GRID / 2);
    sun.position.add(sun.target.position);
    scene.add(sun, sun.target);

    this.root = new THREE.Group();
    scene.add(this.root);
    this.buildGround();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
  }

  // ---------- ground ----------

  buildGround() {
    const tex = this.groundTexture = this.makeGroundTexture(null);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
    const g = new THREE.PlaneGeometry(GRID, GRID);
    g.rotateX(-Math.PI / 2);
    g.translate(GRID / 2, 0, GRID / 2);
    const ground = this.ground = new THREE.Mesh(g, m);
    ground.receiveShadow = true;
    this.scene.add(ground);
    // the countryside beyond
    const far = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2).translate(GRID / 2, -0.02, GRID / 2),
      new THREE.MeshStandardMaterial({ color: COLORS.outside, roughness: 1 }));
    far.receiveShadow = true;
    this.scene.add(far);
    // road
    const road = new THREE.Mesh(new THREE.BoxGeometry(600, 0.04, 1.8), new THREE.MeshStandardMaterial({ color: COLORS.road, roughness: 0.9 }));
    road.position.set(GRID / 2, 0.01, GATE.z + 2.5);
    road.receiveShadow = true;
    this.scene.add(road);
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.045, 0.06), new THREE.MeshStandardMaterial({ color: 0xf6f4ef }), 120);
    const M = new THREE.Matrix4();
    for (let n = 0; n < 120; n++) { M.makeTranslation(-60 + n * 1.5 + 0.25, 0.012, GATE.z + 2.5); dash.setMatrixAt(n, M); }
    this.scene.add(dash);
    // gate approach
    const appr = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1.6), new THREE.MeshStandardMaterial({ color: COLORS.path, roughness: 0.9 }));
    appr.position.set(GATE.x + 0.5, 0.025, GATE.z + 0.8);
    appr.receiveShadow = true;
    this.scene.add(appr);
    this.buildFence();
    // water surface
    this.waterMat = new THREE.MeshStandardMaterial({ color: COLORS.water, roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.82 });
    this.waterMesh = null;
  }

  makeGroundTexture(world) {
    const S = 8;
    const c = document.createElement('canvas');
    c.width = c.height = GRID * S;
    const x = c.getContext('2d');
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const own = owned(i, j);
      const alt = (i + j) & 1;
      let col = own ? (alt ? COLORS.grass : COLORS.grassAlt) : COLORS.outside;
      if (world && world.water[idx(i, j)]) col = COLORS.lakebed;
      const v = (rand() - 0.5) * 10;
      const r = Math.max(0, Math.min(255, ((col >> 16) & 255) + v)), g = Math.max(0, Math.min(255, ((col >> 8) & 255) + v)), b = Math.max(0, Math.min(255, (col & 255) + v * 0.6));
      x.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      x.fillRect(i * S, j * S, S, S);
      if (own && !(world && world.water[idx(i, j)])) {
        // little tufts
        for (let n = 0; n < 3; n++) {
          x.fillStyle = `rgba(60,110,40,${0.10 + rand() * 0.08})`;
          x.fillRect(i * S + (rand() * S | 0), j * S + (rand() * S | 0), 1, 1);
        }
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    return t;
  }

  setWorld(world) {
    const old = this.groundTexture;
    this.groundTexture = this.makeGroundTexture(world);
    this.ground.material.map = this.groundTexture;
    this.ground.material.needsUpdate = true;
    old.dispose();
    // water surface over lake tiles
    if (this.waterMesh) { this.scene.remove(this.waterMesh); this.waterMesh.geometry.dispose(); }
    const geos = [];
    const pos = [], ind = [];
    let v = 0;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      if (!world.water[idx(i, j)]) continue;
      pos.push(i, 0.04, j, i + 1, 0.04, j, i + 1, 0.04, j + 1, i, 0.04, j + 1);
      ind.push(v, v + 2, v + 1, v, v + 3, v + 2);
      v += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(ind);
    g.computeVertexNormals();
    this.waterMesh = new THREE.Mesh(g, this.waterMat);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);
    void geos;
  }

  buildFence() {
    const posts = [], rails = [];
    const { x0, z0, x1, z1 } = PARK;
    for (let x = x0; x <= x1; x++) { posts.push([x, z0]); posts.push([x, z1]); }
    for (let z = z0 + 1; z < z1; z++) { posts.push([x0, z]); posts.push([x1, z]); }
    const mat = new THREE.MeshStandardMaterial({ color: COLORS.fence, roughness: 0.8, flatShading: true });
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), mat, posts.length);
    const M = new THREE.Matrix4();
    posts.forEach((p, n) => { M.makeTranslation(p[0], 0.21, p[1]); pm.setMatrixAt(n, M); });
    pm.castShadow = true;
    this.scene.add(pm);
    const segs = [];
    for (let x = x0; x < x1; x++) { segs.push([x + 0.5, z0, 0]); if (x !== GATE.x) segs.push([x + 0.5, z1, 0]); }
    for (let z = z0; z < z1; z++) { segs.push([x0, z + 0.5, 1]); segs.push([x1, z + 0.5, 1]); }
    const rm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.05, 0.04), mat, segs.length * 2);
    const q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    let n = 0;
    for (const sg of segs) for (const h of [0.18, 0.34]) {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sg[2] ? Math.PI / 2 : 0);
      p.set(sg[0], h, sg[1]);
      M.compose(p, q, s);
      rm.setMatrixAt(n++, M);
    }
    rm.castShadow = true;
    this.scene.add(rm);
  }

  // ---------- camera ----------

  rotate(step) { this.yawGoal += step * Math.PI / 2; }
  zoomBy(f, sx, sy) {
    const before = sx != null ? this.groundAt(sx, sy) : null;
    this.zoomGoal = Math.min(34, Math.max(3.2, this.zoomGoal * f));
    this.zoom = this.zoomGoal;
    this.updateCamera();
    if (before) {
      const after = this.groundAt(sx, sy);
      if (after) { this.target.x += before.x - after.x; this.target.z += before.z - after.z; }
    }
    this.clampTarget();
  }
  pan(dxPx, dyPx) {
    const h = this.canvas.clientHeight || 1;
    const upp = 2 * this.zoom / h;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    // screen right in world, and screen up projected on the ground (stretched by 1/sin(pitch))
    const rx = c, rz = -s;
    const fx = -s, fz = -c;
    const k = 1 / Math.sin(this.pitch);
    this.target.x -= (rx * dxPx - fx * dyPx * k) * upp;
    this.target.z -= (rz * dxPx - fz * dyPx * k) * upp;
    this.clampTarget();
  }
  clampTarget() {
    this.target.x = Math.min(GRID + 6, Math.max(-6, this.target.x));
    this.target.z = Math.min(GRID + 8, Math.max(-6, this.target.z));
  }
  centerOn(x, z) { this.target.set(x, 0, z); this.clampTarget(); }

  updateCamera(dt = 0) {
    if (dt) {
      const k = 1 - Math.exp(-dt * 9);
      this.yaw += (this.yawGoal - this.yaw) * k;
    }
    const cam = this.cam;
    const h = this.zoom, w = h * this.aspect;
    cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h;
    cam.updateProjectionMatrix();
    const d = 120;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    cam.position.set(this.target.x + Math.sin(this.yaw) * cp * d, this.target.y + sp * d, this.target.z + Math.cos(this.yaw) * cp * d);
    cam.lookAt(this.target);
    cam.updateMatrixWorld();
    // keep the shadow box around what we're looking at
    const sun = this.sun;
    const tx = Math.min(GRID, Math.max(0, this.target.x)), tz = Math.min(GRID, Math.max(0, this.target.z));
    const ext = Math.min(48, Math.max(18, this.zoom * 2.1));
    const sc = sun.shadow.camera;
    if (Math.abs(sc.right - ext) > 0.5) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix(); }
    sun.target.position.set(tx, 0, tz);
    sun.position.set(tx - 18, 34, tz + 14);
  }

  get activeCamera() { return this.rideCam ? this.persp : this.cam; }

  // ---------- picking ----------

  ndc(sx, sy) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1);
  }
  groundAt(sx, sy, y = 0) {
    this.raycaster.setFromCamera(this.ndc(sx, sy), this.activeCamera);
    const p = new THREE.Vector3();
    this.groundPlane.constant = -y;
    return this.raycaster.ray.intersectPlane(this.groundPlane, p) ? p : null;
  }
  rayHits(sx, sy, objects) {
    this.raycaster.setFromCamera(this.ndc(sx, sy), this.activeCamera);
    return this.raycaster.intersectObjects(objects, true);
  }
  // world point → CSS pixel position
  toScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.activeCamera);
    const r = this.canvas.getBoundingClientRect();
    return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top, v.z];
  }

  render() {
    this.renderer.render(this.scene, this.activeCamera);
  }
}

// ---------- ghosts (translucent previews) ----------

const ghostOk = new THREE.MeshStandardMaterial({ color: 0x9fd89a, transparent: true, opacity: 0.55, roughness: 0.6, depthWrite: false });
const ghostBad = new THREE.MeshStandardMaterial({ color: 0xff7a6e, transparent: true, opacity: 0.55, roughness: 0.6, depthWrite: false });
const trackOk = new THREE.MeshStandardMaterial({ color: 0x3f8cff, emissive: 0x1d4fb0, emissiveIntensity: 0.35, transparent: true, opacity: 0.8, roughness: 0.5, depthWrite: false });
const trackBad = new THREE.MeshStandardMaterial({ color: 0xff6a5e, emissive: 0xa02a20, emissiveIntensity: 0.35, transparent: true, opacity: 0.8, roughness: 0.5, depthWrite: false });
export const GHOST = { ok: ghostOk, bad: ghostBad, trackOk, trackBad };

export function ghostify(obj) {
  obj.traverse(o => {
    if (o.isMesh) {
      o.userData.ghost = true;
      o.material = ghostOk;
      o.castShadow = false;
      o.receiveShadow = false;
      o.renderOrder = 5;
    }
  });
  return obj;
}

export function setGhostState(obj, ok) {
  const track = obj.userData.track;
  const m = track ? (ok ? trackOk : trackBad) : ok ? ghostOk : ghostBad;
  obj.traverse(o => { if (o.isMesh && o.userData.ghost) o.material = m; });
}

export function tileMarker(color = 0x2f6fde) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m);
  plane.position.y = 0.07;
  plane.renderOrder = 4;
  g.add(plane);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2)),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  edge.position.y = 0.075;
  g.add(edge);
  g.userData.setColor = c => { m.color.set(c); edge.material.color.set(c); };
  return g;
}
