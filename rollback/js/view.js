// view.js — the 3D scene. The game itself (main.js) lives on a flat 1000 × 700
// board; this file builds that board as a lit model and places everything on it.
// Board (x, y) at height h sits at world (x − 500, h, y − 350).

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BW, BH, D, R } from './paths.js';
import * as P from './render.js';

const { PALETTE, PORTAL_COLORS } = P;
const TAU = Math.PI * 2;
const MAX_MARBLES = 260;
const rand = (a, b) => a + Math.random() * (b - a);
const wx = (x) => x - BW / 2;
const wz = (y) => y - BH / 2;
const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const DARK_ENVS = ['crypt', 'brass', 'night'];

let renderer, scene, camera, composer, bloom, sun, hemi;
let level = null;           // everything belonging to the current board
let portrait = false, viewW = 1, viewH = 1, camDist = 2000;
const camBase = new THREE.Vector3(), camTarget = new THREE.Vector3(0, 0, 10);

// long-lived pieces
let marbles = [], marbleMats = [], badgeTex = {}, badges = [];
let guideDots, guideRing, shards, sparkMesh, rings = [], gemPool = [];
let swirlTex = null, symbolsOn = true;
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpE = new THREE.Euler(), tmpC = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// ---- set-up -------------------------------------------------------------------

export function init(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  camera = new THREE.PerspectiveCamera(26, 1, 50, 12000);

  hemi = new THREE.HemisphereLight(0xffffff, 0x556070, 0.55);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff4e6, 2.6);
  sun.position.set(-340, 780, -300);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -700, right: 700, top: 560, bottom: -560, near: 100, far: 2000 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 2;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.7, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  swirlTex = makeSwirlTexture();
  buildMarbles();
  buildEffects();
}

export function resize(w, h) {
  viewW = w; viewH = h;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  camera.aspect = w / h;
  portrait = h > w * 1.1;
  fitCamera();
}

// Tilt the camera a little off vertical and back it away until the board fits.
function fitCamera() {
  const tilt = 0.36;
  const dir = portrait
    ? new THREE.Vector3(Math.sin(tilt), Math.cos(tilt), 0)
    : new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
  camera.up.set(0, 1, 0);
  camera.updateProjectionMatrix();
  const corners = [];
  for (const x of [-545, 545]) for (const z of [-395, 395]) for (const y of [0, 70]) corners.push(new THREE.Vector3(x, y, z));
  let lo = 300, hi = 8000;
  for (let i = 0; i < 28; i++) {
    const d = (lo + hi) / 2;
    camera.position.copy(camTarget).addScaledVector(dir, d);
    camera.lookAt(camTarget);
    camera.updateMatrixWorld();
    const fits = corners.every((c) => { tmpV.copy(c).project(camera); return Math.abs(tmpV.x) < 0.98 && Math.abs(tmpV.y) < 0.97; });
    if (fits) hi = d; else lo = d;
  }
  camera.position.copy(camTarget).addScaledVector(dir, hi);
  camera.lookAt(camTarget);
  camBase.copy(camera.position);
  camDist = hi;
  if (scene.fog) { scene.fog.near = hi * 1.25; scene.fog.far = hi * 3.2; }
}

export const isPortrait = () => portrait;

// screen position (CSS px) of a point on the board
export function project(x, y, h = 0) {
  tmpV.set(wx(x), h, wz(y)).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * viewW, y: (-tmpV.y * 0.5 + 0.5) * viewH };
}

// board point under a screen position (at marble height)
const ray = new THREE.Raycaster();
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
export function pick(px, py) {
  ray.setFromCamera(new THREE.Vector2((px / viewW) * 2 - 1, -(py / viewH) * 2 + 1), camera);
  const hit = ray.ray.intersectPlane(aimPlane, tmpV);
  return hit ? { x: hit.x + BW / 2, y: hit.z + BH / 2 } : null;
}

// ---- textures -------------------------------------------------------------------

function canvasTex(w, h, paint, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// glass marble skin: colour, ribbons of lighter and darker glass, and its symbol
function makeMarbleTexture({ hex, glyph }, symbols) {
  const t = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = hex;
    g.fillRect(0, 0, w, h);
    const rnd = P.rng(parseInt(hex.slice(1), 16));
    const ribbon = (style, width, yc, amp, k, ph) => {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.beginPath();
      for (let x = -8; x <= w + 8; x += 8) {
        const y = yc + Math.sin((x / w) * TAU * k + ph) * amp;
        x < 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    };
    for (let i = 0; i < 4; i++) ribbon(P.shade(hex, -0.3 - rnd() * 0.25), 16 + rnd() * 26, rnd() * h, 20 + rnd() * 50, 1 + Math.floor(rnd() * 2), rnd() * TAU);
    for (let i = 0; i < 2; i++) ribbon(P.shade(hex, 0.25 + rnd() * 0.2), 6 + rnd() * 12, rnd() * h, 20 + rnd() * 60, 1 + Math.floor(rnd() * 3), rnd() * TAU);
    ribbon('rgba(255,255,255,0.6)', 4, h * 0.5, 70, 2, rnd() * TAU);
    if (symbols) {
      for (const x of [86, 256, 426]) {
        g.save();
        g.translate(x, h / 2);
        g.fillStyle = P.shade(hex, -0.5);
        g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.fill();
        g.strokeStyle = g.fillStyle = '#ffffff';
        g.lineWidth = 8;
        g.lineJoin = 'round';
        P.drawGlyph(g, glyph, 22);
        g.restore();
      }
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function makeSwirlTexture() {
  return canvasTex(256, 256, (g) => {
    g.translate(128, 128);
    g.lineCap = 'round';
    for (let arm = 0; arm < 5; arm++) {
      g.rotate(TAU / 5);
      for (let u = 0; u < 1; u += 0.02) {
        const r = 118 * (1 - u * 0.92), a = u * 3.2;
        g.strokeStyle = `rgba(255,255,255,${0.15 + 0.85 * u})`;
        g.lineWidth = 2 + 5 * (1 - u);
        g.beginPath();
        g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        g.lineTo(Math.cos(a + 0.08) * (r - 2.4), Math.sin(a + 0.08) * (r - 2.4));
        g.stroke();
      }
    }
  });
}

function makeBadgeTexture(type) {
  return canvasTex(128, 128, (g) => {
    g.translate(64, 64);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.fill();
    g.strokeStyle = '#16181e';
    g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.stroke();
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    if (type === 'slow') { g.arc(0, 0, 32, 0, TAU); g.moveTo(0, 0); g.lineTo(0, -22); g.moveTo(0, 0); g.lineTo(16, 8); }
    else if (type === 'reverse') { g.moveTo(30, 0); g.lineTo(-26, 0); g.moveTo(-6, -20); g.lineTo(-28, 0); g.lineTo(-6, 20); }
    else if (type === 'bomb') { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 20 : 38; g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }
    else { g.arc(0, 0, 22, 0, TAU); g.moveTo(-40, 0); g.lineTo(-12, 0); g.moveTo(12, 0); g.lineTo(40, 0); g.moveTo(0, -40); g.lineTo(0, -12); g.moveTo(0, 12); g.lineTo(0, 40); }
    g.stroke();
  });
}

// ---- marbles & effects (built once) ------------------------------------------------

function buildMarbles() {
  const geo = new THREE.SphereGeometry(R, 32, 22);
  PALETTE.forEach((p) => {
    const mat = new THREE.MeshPhysicalMaterial({
      map: makeMarbleTexture(p, symbolsOn), roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_MARBLES);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    marbles.push(mesh);
    marbleMats.push(mat);
  });
  for (const type of ['slow', 'reverse', 'bomb', 'aim']) badgeTex[type] = makeBadgeTexture(type);
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
    s.renderOrder = 10;
    s.visible = false;
    scene.add(s);
    badges.push(s);
  }
}

export function setSymbols(on) {
  symbolsOn = on;
  PALETTE.forEach((p, i) => { marbleMats[i].map.dispose(); marbleMats[i].map = makeMarbleTexture(p, on); marbleMats[i].needsUpdate = true; });
}

const SH = { n: 700, pos: null, vel: null, life: null, max: null, size: null, spin: null, next: 0 };
const SP = { n: 500, pos: null, vel: null, life: null, max: null, grav: null, size: null, next: 0 };

function buildEffects() {
  guideDots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 240);
  guideDots.frustumCulled = false;
  guideDots.count = 0;
  guideRing = new THREE.Mesh(new THREE.TorusGeometry(R + 5, 1.8, 8, 40), new THREE.MeshBasicMaterial({ toneMapped: false }));
  guideRing.rotation.x = Math.PI / 2;
  guideRing.visible = false;
  scene.add(guideDots, guideRing);

  shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.1 }), SH.n);
  shards.castShadow = true;
  shards.frustumCulled = false;
  SH.pos = new Float32Array(SH.n * 3); SH.vel = new Float32Array(SH.n * 3); SH.spin = new Float32Array(SH.n * 3);
  SH.life = new Float32Array(SH.n); SH.max = new Float32Array(SH.n).fill(1); SH.size = new Float32Array(SH.n);
  sparkMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), SP.n);
  sparkMesh.frustumCulled = false;
  SP.pos = new Float32Array(SP.n * 3); SP.vel = new Float32Array(SP.n * 3);
  SP.life = new Float32Array(SP.n); SP.max = new Float32Array(SP.n).fill(1);
  SP.grav = new Float32Array(SP.n); SP.size = new Float32Array(SP.n);
  for (let i = 0; i < SH.n; i++) shards.setColorAt(i, tmpC.set(0xffffff));
  for (let i = 0; i < SP.n; i++) sparkMesh.setColorAt(i, tmpC.set(0xffffff));
  scene.add(shards, sparkMesh);

  const ringGeo = new THREE.RingGeometry(0.8, 1, 48);
  for (let i = 0; i < 28; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    m.userData = { t: 1, life: 1 };
    scene.add(m);
    rings.push(m);
  }

  const gemGeo = new THREE.OctahedronGeometry(13);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(gemGeo, new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffa800, emissiveIntensity: 1.1, metalness: 0.3, roughness: 0.15, flatShading: true }));
    m.scale.set(1, 1.4, 1);
    m.castShadow = true;
    m.visible = false;
    scene.add(m);
    gemPool.push(m);
  }
}

export function burst(x, y, h, hex, combo = 0) {
  const ring = rings.find((r) => !r.visible) || rings[0];
  ring.visible = true;
  ring.position.set(wx(x), Math.max(3, h - R + 3), wz(y));
  ring.material.color.copy(col(hex, 1.6));
  ring.userData = { t: 0, life: 0.5 };
  const n = 9 + Math.min(8, combo * 3);
  for (let i = 0; i < n; i++) {
    const k = SH.next = (SH.next + 1) % SH.n;
    const a = rand(0, TAU), v = rand(110, 380);
    SH.pos.set([wx(x), h, wz(y)], k * 3);
    SH.vel.set([Math.cos(a) * v, rand(220, 560), Math.sin(a) * v], k * 3);
    SH.spin.set([rand(-9, 9), rand(-9, 9), rand(-9, 9)], k * 3);
    SH.life[k] = 0; SH.max[k] = rand(0.7, 1.2); SH.size[k] = rand(3.5, 7);
    shards.setColorAt(k, tmpC.set(i % 4 === 0 ? P.shade(hex, 0.5) : hex));
  }
  shards.instanceColor.needsUpdate = true;
  sparks(x, y, h, '#ffffff', 6);
}

export function sparks(x, y, h, hex, n) {
  for (let i = 0; i < n; i++) {
    const k = SP.next = (SP.next + 1) % SP.n;
    const a = rand(0, TAU), v = rand(60, 300);
    SP.pos.set([wx(x), h, wz(y)], k * 3);
    SP.vel.set([Math.cos(a) * v, rand(40, 320), Math.sin(a) * v], k * 3);
    SP.life[k] = 0; SP.max[k] = rand(0.3, 0.6);
    SP.grav[k] = 500; SP.size[k] = 2.6;
    sparkMesh.setColorAt(k, col(hex, 2.2));
  }
  sparkMesh.instanceColor.needsUpdate = true;
}

// a short-lived glowing dot that stays where it was left: the wake of a shot
export function trail(x, y, h, hex) {
  const k = SP.next = (SP.next + 1) % SP.n;
  SP.pos.set([wx(x), h, wz(y)], k * 3);
  SP.vel.set([0, 0, 0], k * 3);
  SP.life[k] = 0; SP.max[k] = 0.22;
  SP.grav[k] = 0; SP.size[k] = 7;
  sparkMesh.setColorAt(k, col(hex, 1.6));
  sparkMesh.instanceColor.needsUpdate = true;
}

function stepEffects(dt) {
  for (let k = 0; k < SH.n; k++) {
    const i = k * 3;
    if (SH.life[k] >= SH.max[k]) { tmpM.makeScale(0, 0, 0); shards.setMatrixAt(k, tmpM); continue; }
    SH.life[k] += dt;
    SH.vel[i + 1] -= 1500 * dt;
    SH.pos[i] += SH.vel[i] * dt; SH.pos[i + 1] += SH.vel[i + 1] * dt; SH.pos[i + 2] += SH.vel[i + 2] * dt;
    if (SH.pos[i + 1] < 3 && SH.vel[i + 1] < 0) { SH.pos[i + 1] = 3; SH.vel[i + 1] *= -0.42; SH.vel[i] *= 0.7; SH.vel[i + 2] *= 0.7; }
    const u = SH.life[k] / SH.max[k], sc = SH.size[k] * (u > 0.7 ? (1 - u) / 0.3 : 1), t = SH.life[k];
    tmpQ.setFromEuler(tmpE.set(SH.spin[i] * t, SH.spin[i + 1] * t, SH.spin[i + 2] * t));
    tmpM.compose(tmpV.set(SH.pos[i], SH.pos[i + 1], SH.pos[i + 2]), tmpQ, tmpS.set(sc, sc, sc));
    shards.setMatrixAt(k, tmpM);
  }
  shards.instanceMatrix.needsUpdate = true;
  for (let k = 0; k < SP.n; k++) {
    const i = k * 3;
    if (SP.life[k] >= SP.max[k]) { tmpM.makeScale(0, 0, 0); sparkMesh.setMatrixAt(k, tmpM); continue; }
    SP.life[k] += dt;
    SP.vel[i + 1] -= SP.grav[k] * dt;
    SP.pos[i] += SP.vel[i] * dt; SP.pos[i + 1] += SP.vel[i + 1] * dt; SP.pos[i + 2] += SP.vel[i + 2] * dt;
    const sc = SP.size[k] * (1 - SP.life[k] / SP.max[k]);
    tmpM.makeScale(sc, sc, sc).setPosition(SP.pos[i], Math.max(2, SP.pos[i + 1]), SP.pos[i + 2]);
    sparkMesh.setMatrixAt(k, tmpM);
  }
  sparkMesh.instanceMatrix.needsUpdate = true;
  for (const r of rings) {
    if (!r.visible) continue;
    const d = r.userData;
    d.t += dt;
    const u = d.t / d.life;
    if (u >= 1) { r.visible = false; continue; }
    const s = R * (0.9 + 2.6 * u);
    r.scale.set(s, s, s);
    r.material.opacity = 1 - u;
  }
}

// ---- level geometry ------------------------------------------------------------------

// Sweep a cross-section along a stretch of track. profile(s) gives the section
// as [offset across, height, colour] points.
function sweep(path, s0, s1, profile, ds = 4) {
  const pos = [], colr = [], idx = [];
  let rows = 0, cols = 0;
  for (let s = s0; ; s = Math.min(s1, s + ds)) {
    const p = path.at(s), t = path.tan(s), a = path.alt(s);
    const pts = profile(s);
    cols = pts.length;
    for (const [o, y, c] of pts) {
      pos.push(wx(p.x) - t.y * o, a + y, wz(p.y) + t.x * o);
      colr.push(c.r, c.g, c.b);
    }
    rows++;
    if (s >= s1) break;
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildTrack(group, path, env) {
  const rim = col(env.rim), edge = col(env.edge), groove = col(P.shade(env.groove, -0.16)), light = col(P.shade(env.groove, -0.06)), accent = col(env.accent);
  const nearJump = (s) => path.jumps.some((jp) => (s > jp.s0 - 56 && s <= jp.s0 + 1) || (s >= jp.s1 - 1 && s < jp.s1 + 56));
  const channel = (s) => {
    const r = nearJump(s) && Math.floor(s / 9) % 2 ? accent : rim;
    return [[-28, -9, r], [-28, 5, r], [-26, 8, r], [-21.5, 8, r], [-18.5, 3, edge], [-11, 1.3, groove], [0, 0.6, light],
      [11, 1.3, groove], [18.5, 3, edge], [21.5, 8, r], [26, 8, r], [28, 5, r], [28, -9, r]];
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });
  const open = [];
  let from = 0;
  for (const jp of path.jumps) { open.push([from, jp.s0]); from = jp.s1; }
  open.push([from, path.L]);
  for (const [a, b] of open) {
    const m = new THREE.Mesh(sweep(path, a, b, channel), mat);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }

  // roofs: declared tunnels, plus a gatehouse where the chain enters
  const roofA = col(env.roof[0]), roofB = col(env.roof[1]);
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  const arch = (a, b) => (s) => {
    const rib = (s - a) % 26 < 5 || s > b - 5;
    const k = rib ? 1.09 : 1, c = rib ? roofB : roofA, pts = [];
    for (let i = 0; i <= 12; i++) {
      const ang = (Math.PI * i) / 12;
      pts.push([-Math.cos(ang) * 29 * k, Math.sin(ang) * 40 * k - (i === 0 || i === 12 ? 9 : 0), c]);
    }
    return pts;
  };
  const roofs = path.tunnels.slice();
  if (!roofs.some(([a]) => a <= 1)) roofs.push([0, 30]);
  for (const [a, b] of roofs) {
    const m = new THREE.Mesh(sweep(path, a, b, arch(a, b), 2.5), roofMat);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }

  // legs under the bridge ramps
  const legMat = new THREE.MeshStandardMaterial({ color: env.roof[1], roughness: 0.8 });
  for (const [a, b] of path.bridges) {
    for (let s = a - 80; s <= b + 80; s += 34) {
      if (s < 4 || s > path.L) continue;
      const h = path.alt(s);
      if (h < 14 || (s > a - 6 && s < b + 6)) continue;
      const p = path.at(s), t = path.tan(s);
      for (const side of [-24, 24]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, h, 10), legMat);
        leg.position.set(wx(p.x) - t.y * side, h / 2 - 4, wz(p.y) + t.x * side);
        leg.castShadow = true;
        group.add(leg);
      }
    }
  }

  // the hole
  const e = path.at(path.L);
  const hole = new THREE.Group();
  hole.position.set(wx(e.x), 0, wz(e.y));
  const rimMat = new THREE.MeshStandardMaterial({ color: env.holeRim, metalness: 0.7, roughness: 0.3, emissive: 0xe5484d, emissiveIntensity: 0 });
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(R + 14, 6, 14, 48), rimMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 5;
  ringMesh.castShadow = true;
  const pit = new THREE.Mesh(new THREE.CircleGeometry(R + 13, 40), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  pit.rotation.x = -Math.PI / 2;
  pit.position.y = 1.6;
  const swirl = new THREE.Mesh(new THREE.CircleGeometry(R + 12, 40), new THREE.MeshBasicMaterial({
    map: swirlTex, color: col(env.holeRim, 1.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  swirl.rotation.x = -Math.PI / 2;
  swirl.position.y = 2.2;
  const glow = new THREE.PointLight(0xff3b40, 0, 420, 1.4);
  glow.position.y = 50;
  hole.add(ringMesh, pit, swirl, glow);
  group.add(hole);
  return { swirl, rimMat, glow };
}

function buildBoard(group, G, env) {
  const tex = canvasTex(2000, 1400, (g) => {
    g.scale(2, 2);
    P.paintBackground(g, env, G.li * 13 + 5);
    for (const tr of G.tracks) P.paintChasms(g, tr.path, env);
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0 }));
  top.rotation.x = -Math.PI / 2;
  top.receiveShadow = true;
  group.add(top);

  const frameMat = new THREE.MeshStandardMaterial({ color: env.roof[1], roughness: 0.6, metalness: 0.1 });
  const t = 28, hgt = 26;
  for (const [w, d, x, z] of [[BW + 2 * t, t, 0, -(BH + t) / 2], [BW + 2 * t, t, 0, (BH + t) / 2], [t, BH, -(BW + t) / 2, 0], [t, BH, (BW + t) / 2, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), frameMat);
    m.position.set(x, hgt / 2 - 10, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(BW + 130, 22, BH + 130), new THREE.MeshStandardMaterial({ color: P.shade(env.roof[1], -0.35), roughness: 0.7 }));
  plinth.position.y = -21;
  plinth.receiveShadow = plinth.castShadow = true;
  group.add(plinth);

  const dark = DARK_ENVS.includes(G.level.env);
  const ground = new THREE.Color(env.bg[1]).multiplyScalar(dark ? 0.45 : 0.6);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: ground, roughness: 0.9 }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -32;
  table.receiveShadow = true;
  group.add(table);
  scene.background = ground.clone().multiplyScalar(0.8);
  scene.fog = new THREE.Fog(scene.background, camDist * 1.25, camDist * 3.2);
  hemi.intensity = dark ? 0.22 : 0.4;
  hemi.groundColor.set(env.bg[1]).multiplyScalar(0.5);
  sun.intensity = dark ? 1.5 : 1.4;
  sun.color.set(dark ? 0xdfe6ff : 0xfff4e6);
  scene.environmentIntensity = dark ? 0.4 : 0.55;
  bloom.strength = dark ? 0.7 : 0.35;
  bloom.threshold = dark ? 1.08 : 1.25;
}

function barMesh(len, env) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: env.wall, metalness: 0.85, roughness: 0.25, emissive: 0xffffff, emissiveIntensity: 0 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 24, 9), mat);
  bar.position.y = 13;
  bar.castShadow = bar.receiveShadow = true;
  g.add(bar);
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 28, 16), mat);
    cap.position.set((side * len) / 2, 14, 0);
    cap.castShadow = true;
    g.add(cap);
  }
  g.userData.mat = mat;
  return g;
}

function buildFixtures(group, G, env) {
  const out = { walls: [], spinners: [], portals: [] };
  for (const w of G.walls) {
    if (w.edge) {
      const horiz = w.y1 === w.y2;
      const mat = new THREE.MeshStandardMaterial({ color: env.accent, emissive: env.accent, emissiveIntensity: 1.4 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(horiz ? BW : 5, 10, horiz ? 5 : BH), mat);
      m.position.set(horiz ? 0 : wx(w.x1) + (w.x1 ? -2.5 : 2.5), 8, horiz ? wz(w.y1) + (w.y1 ? -2.5 : 2.5) : 0);
      group.add(m);
      out.walls.push({ w, mat, base: 1.4 });
      continue;
    }
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const g = barMesh(len, env);
    g.position.set(wx((w.x1 + w.x2) / 2), 0, wz((w.y1 + w.y2) / 2));
    g.rotation.y = -Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
    group.add(g);
    out.walls.push({ w, mat: g.userData.mat, base: 0 });
  }
  for (const s of G.spinners) {
    const g = barMesh(s.len * 2, env);
    g.position.set(wx(s.x), 4, wz(s.y));
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(11, 13, 34, 24), new THREE.MeshStandardMaterial({ color: P.shade(env.wall, -0.45), metalness: 0.8, roughness: 0.35 }));
    hub.position.set(wx(s.x), 17, wz(s.y));
    hub.castShadow = true;
    const sweepRing = new THREE.Mesh(new THREE.RingGeometry(s.len - 1.2, s.len + 1.2, 64), new THREE.MeshBasicMaterial({ color: env.wall, transparent: true, opacity: 0.28 }));
    sweepRing.rotation.x = -Math.PI / 2;
    sweepRing.position.set(wx(s.x), 0.8, wz(s.y));
    group.add(g, hub, sweepRing);
    out.spinners.push({ s, g, mat: g.userData.mat });
  }
  G.portals.forEach((pair, pi) => {
    const hex = PORTAL_COLORS[pi % PORTAL_COLORS.length];
    for (const p of pair) {
      const g = new THREE.Group();
      g.position.set(wx(p.x), 30, wz(p.y));
      g.rotation.y = Math.PI / 2 - (p.a * Math.PI) / 180;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(30, 4.5, 14, 48), new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.3 }));
      ring.castShadow = true;
      const back = new THREE.Mesh(new THREE.CircleGeometry(29, 40), new THREE.MeshBasicMaterial({ color: 0x06030c, side: THREE.DoubleSide }));
      const discMat = new THREE.MeshBasicMaterial({ map: swirlTex, color: col(hex, 1.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const front = new THREE.Mesh(new THREE.CircleGeometry(28, 40), discMat);
      front.position.z = 0.8;
      const rear = new THREE.Mesh(new THREE.CircleGeometry(28, 40), discMat);
      rear.position.z = -0.8;
      rear.rotation.y = Math.PI;
      const light = new THREE.PointLight(hex, 260, 300, 1.2);
      light.position.set(0, 0, 0);
      // feet, so the ring reads as standing on the board
      const footMat = new THREE.MeshStandardMaterial({ color: 0x2a2d36, metalness: 0.7, roughness: 0.4 });
      for (const sx of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 22), footMat);
        foot.position.set(sx * 24, -26, 0);
        foot.castShadow = true;
        g.add(foot);
      }
      g.add(ring, back, front, rear, light);
      group.add(g);
      out.portals.push({ front, rear });
    }
  });
  return out;
}

function buildShooter(group, sh, env) {
  const g = new THREE.Group();
  g.position.set(wx(sh.x), 0, wz(sh.y));
  const steel = new THREE.MeshStandardMaterial({ color: 0xb4bcc8, metalness: 0.9, roughness: 0.32 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x262b36, metalness: 0.7, roughness: 0.35 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(52, 58, 14, 56), steel);
  base.position.y = 7;
  base.castShadow = base.receiveShadow = true;
  const dialTex = canvasTex(512, 512, (c) => {
    c.translate(256, 256);
    const gr = c.createRadialGradient(0, 0, 60, 0, 0, 256);
    gr.addColorStop(0, '#aab2be'); gr.addColorStop(1, '#eef1f5');
    c.fillStyle = gr;
    c.beginPath(); c.arc(0, 0, 256, 0, TAU); c.fill();
    for (let i = 0; i < 48; i++) {
      c.rotate(TAU / 48);
      c.fillStyle = i % 4 ? 'rgba(30,35,45,0.45)' : 'rgba(30,35,45,0.9)';
      c.fillRect(i % 4 ? 214 : 196, -3, i % 4 ? 30 : 48, 6);
    }
  });
  const dial = new THREE.Mesh(new THREE.CircleGeometry(51, 56), new THREE.MeshStandardMaterial({ map: dialTex, metalness: 0.6, roughness: 0.4 }));
  dial.rotation.x = -Math.PI / 2;
  dial.position.y = 14.3;
  dial.receiveShadow = true;

  const turret = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(31, 40, 20, 0, TAU, 0, Math.PI / 2), dark);
  dome.position.y = 13;
  dome.castShadow = true;
  const barrelG = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(19.5, 21, 50, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xaab2bf, metalness: 0.9, roughness: 0.34, side: THREE.DoubleSide }));
  barrel.rotation.z = -Math.PI / 2;
  barrel.position.set(40, 30, 0);
  barrel.castShadow = true;
  const muzzle = new THREE.Mesh(new THREE.TorusGeometry(20.5, 3, 12, 40), new THREE.MeshStandardMaterial({ color: env.accent, emissive: env.accent, emissiveIntensity: 1.2, metalness: 0.5, roughness: 0.3 }));
  muzzle.rotation.y = Math.PI / 2;
  muzzle.position.set(65, 30, 0);
  const cradle = new THREE.Mesh(new THREE.TorusGeometry(11, 2.6, 10, 28), steel);
  cradle.rotation.x = Math.PI / 2;
  cradle.position.set(-30, 30, 0);
  barrelG.add(barrel, muzzle);
  turret.add(dome, barrelG, cradle);
  const glow = new THREE.PointLight(0xffffff, 45, 260, 1.2);
  glow.position.set(0, 70, 0);
  g.add(base, dial, turret, glow);
  group.add(g);
  return { g, dial, turret, barrelG, glow };
}

// scenery beyond the board, different for every environment
function buildProps(group, key, env) {
  const anim = [];
  const stone = (hex, rough = 0.85) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, flatShading: true });
  const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
  const corners = [[-514, -364], [514, -364], [-514, 364], [514, 364]];
  const rnd = P.rng(key.length * 97 + 11);
  const around = (n, fn) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.5, rx = 720 + rnd() * 520, rz = 520 + rnd() * 420;
      fn(Math.cos(a) * rx, Math.sin(a) * rz, rnd);
    }
  };
  switch (key) {
    case 'crypt':
      corners.forEach(([x, z], i) => {
        add(new THREE.Mesh(new THREE.CylinderGeometry(15, 18, 84, 8), stone(0x5d5852)), x, 30, z);
        add(new THREE.Mesh(new THREE.CylinderGeometry(22, 12, 14, 8), stone(0x2a2724, 0.5)), x, 78, z);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(10, 12, 10), new THREE.MeshBasicMaterial({ color: col('#ff8a3d', 2.6), toneMapped: false }));
        flame.position.set(x, 94, z);
        group.add(flame);
        const light = new THREE.PointLight(0xff8a3d, 900, 900, 1.1);
        light.position.set(x, 120, z);
        group.add(light);
        anim.push((t) => { const f = 0.8 + 0.2 * Math.sin(t * 11 + i * 2) + 0.12 * Math.sin(t * 23 + i); flame.scale.set(f, f * 1.5, f); light.intensity = 900 * f; });
      });
      break;
    case 'brass': {
      const brass = new THREE.MeshStandardMaterial({ color: 0x9a7430, metalness: 0.9, roughness: 0.55, envMapIntensity: 0.5 });
      const gear = (r, teeth) => {
        const shape = new THREE.Shape();
        for (let k = 0; k <= teeth * 4; k++) {
          const a = (k / (teeth * 4)) * TAU, rr = k % 4 < 2 ? r : r * 0.86;
          k ? shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        const hole = new THREE.Path();
        hole.absarc(0, 0, r * 0.28, 0, TAU, true);
        shape.holes.push(hole);
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 16, bevelEnabled: true, bevelSize: 2, bevelThickness: 2, bevelSegments: 1 });
        geo.rotateX(-Math.PI / 2);
        return new THREE.Mesh(geo, brass);
      };
      [[-640, -330, 150, 22, 0.25], [660, 300, 190, 28, -0.2], [-600, 420, 110, 16, -0.35], [600, -470, 120, 18, 0.32], [0, -560, 140, 20, -0.27], [-80, 600, 170, 24, 0.22]]
        .forEach(([x, z, r, teeth, speed]) => { const m = add(gear(r, teeth), x, -28, z); anim.push((t) => { m.rotation.y = t * speed; }); });
      break;
    }
    case 'night': {
      const n = 900, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - 0.5) * 6000; pos[i * 3 + 1] = -30 + rnd() * 6; pos[i * 3 + 2] = (rnd() - 0.5) * 5000; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: col('#cfd8ff', 2), size: 7, sizeAttenuation: true, toneMapped: false })));
      corners.forEach(([x, z], i) => {
        const c = new THREE.Mesh(new THREE.OctahedronGeometry(16), new THREE.MeshStandardMaterial({ color: 0x7b8cff, emissive: 0x7b8cff, emissiveIntensity: 1.8, flatShading: true }));
        c.position.set(x, 50, z);
        c.scale.y = 1.6;
        group.add(c);
        anim.push((t) => { c.rotation.y = t * 0.8 + i; c.position.y = 50 + Math.sin(t * 1.5 + i) * 6; });
      });
      break;
    }
    case 'meadow':
      around(16, (x, z, r) => {
        const s = 0.8 + r() * 0.9;
        add(new THREE.Mesh(new THREE.CylinderGeometry(7 * s, 9 * s, 50 * s, 7), stone(0x6b4a2c)), x, -32 + 25 * s, z);
        add(new THREE.Mesh(new THREE.ConeGeometry(42 * s, 80 * s, 8), stone(0x3f8a45)), x, -32 + 80 * s, z);
        add(new THREE.Mesh(new THREE.ConeGeometry(30 * s, 64 * s, 8), stone(0x56a558)), x, -32 + 118 * s, z);
      });
      corners.forEach(([x, z]) => add(new THREE.Mesh(new THREE.IcosahedronGeometry(22, 1), stone(0x4f9a4f)), x, 26, z));
      break;
    case 'lagoon':
      around(18, (x, z, r) => {
        const m = add(new THREE.Mesh(new THREE.DodecahedronGeometry(30 + r() * 50, 0), stone(0x6f8f93)), x, -30, z);
        m.scale.y = 0.55; m.rotation.y = r() * 6;
      });
      corners.forEach(([x, z]) => add(new THREE.Mesh(new THREE.SphereGeometry(16, 20, 14), new THREE.MeshPhysicalMaterial({ color: 0x9fe8e6, roughness: 0.05, transmission: 0, clearcoat: 1, metalness: 0.2 })), x, 30, z));
      break;
    case 'dunes':
      around(12, (x, z, r) => {
        if (r() < 0.45) {
          const s = 0.8 + r() * 0.8;
          add(new THREE.Mesh(new THREE.CapsuleGeometry(13 * s, 70 * s, 4, 10), stone(0x4f8f4a, 0.7)), x, -32 + 48 * s, z);
          add(new THREE.Mesh(new THREE.CapsuleGeometry(8 * s, 26 * s, 4, 8), stone(0x4f8f4a, 0.7)), x + 22 * s, -32 + 62 * s, z);
        } else {
          const m = add(new THREE.Mesh(new THREE.DodecahedronGeometry(26 + r() * 40, 0), stone(0xb58a52)), x, -30, z);
          m.scale.y = 0.6; m.rotation.y = r() * 6;
        }
      });
      corners.forEach(([x, z]) => add(new THREE.Mesh(new THREE.ConeGeometry(18, 40, 4), stone(0xd8b06a)), x, 36, z));
      break;
    case 'slate':
      corners.forEach(([x, z]) => {
        add(new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 46, 20), new THREE.MeshStandardMaterial({ color: 0x8e9bb0, roughness: 0.6 })), x, 26, z);
        add(new THREE.Mesh(new THREE.SphereGeometry(15, 24, 16), new THREE.MeshStandardMaterial({ color: 0x2f6fde, metalness: 0.3, roughness: 0.15 })), x, 62, z);
      });
      break;
    default: {   // paper: a desk, with pencils
      const pencil = (hex, x, z, rotY) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 520, 6), new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45, flatShading: true }));
        const tip = new THREE.Mesh(new THREE.ConeGeometry(11, 40, 6), new THREE.MeshStandardMaterial({ color: 0xe8c9a0, roughness: 0.7, flatShading: true }));
        tip.position.y = 280;
        const lead = new THREE.Mesh(new THREE.ConeGeometry(4, 14, 6), new THREE.MeshStandardMaterial({ color: 0x333333 }));
        lead.position.y = 294;
        const rubber = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 26, 12), new THREE.MeshStandardMaterial({ color: 0xe98b8b, roughness: 0.8 }));
        rubber.position.y = -273;
        g.add(body, tip, lead, rubber);
        g.traverse((o) => { o.castShadow = true; });
        g.rotation.set(Math.PI / 2, 0, rotY);
        g.position.set(x, -21, z);
        group.add(g);
      };
      pencil(0xf2b22e, -640, 60, 0.12);
      pencil(0x2f6fde, 650, -40, -0.2);
      pencil(0xe5484d, 120, 470, 1.45);
      corners.forEach(([x, z]) => add(new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 8, 24), new THREE.MeshStandardMaterial({ color: 0xcbbfa9, metalness: 0.6, roughness: 0.35 })), x, 20, z));
    }
  }
  return anim;
}

function buildMotes(group, env, key) {
  const n = 110, pos = new Float32Array(n * 3), seed = [];
  for (let i = 0; i < n; i++) {
    pos.set([rand(-520, 520), rand(20, 190), rand(-370, 370)], i * 3);
    seed.push(rand(0, TAU));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dark = DARK_ENVS.includes(key);
  const hex = { embers: '#ff8a3d', fireflies: '#ffe98a', sparks: '#f0b44c', bubbles: '#ffffff', dust: '#ffffff' }[env.motes];
  const pts = new THREE.Points(g, new THREE.PointsMaterial({
    color: col(hex, dark || env.motes === 'fireflies' ? 2.4 : 1), size: env.motes === 'bubbles' ? 7 : 4.5, transparent: true,
    opacity: dark ? 0.9 : 0.55, depthWrite: false, toneMapped: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  group.add(pts);
  const rise = env.motes === 'embers' || env.motes === 'bubbles' ? 16 : 0;
  return (t, dt) => {
    for (let i = 0; i < n; i++) {
      pos[i * 3] += Math.sin(t * 0.6 + seed[i]) * 6 * dt;
      pos[i * 3 + 2] += Math.cos(t * 0.5 + seed[i] * 2) * 6 * dt;
      pos[i * 3 + 1] += (rise + Math.sin(t + seed[i]) * 4) * dt;
      if (pos[i * 3 + 1] > 200) pos[i * 3 + 1] = 20;
    }
    g.attributes.position.needsUpdate = true;
  };
}

export function loadLevel(G) {
  if (level) {
    scene.remove(level.group);
    level.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) for (const m of [].concat(o.material)) { if (m.map && m.map !== swirlTex) m.map.dispose(); m.dispose(); }
    });
  }
  const group = new THREE.Group();
  const env = G.env;
  buildBoard(group, G, env);
  const holes = G.tracks.map((tr) => buildTrack(group, tr.path, env));
  const fixtures = buildFixtures(group, G, env);
  const shooter = buildShooter(group, G.shooter, env);
  const anim = buildProps(group, G.level.env, env);
  const motes = buildMotes(group, env, G.level.env);
  scene.add(group);
  for (const r of rings) r.visible = false;
  SH.life.fill(9); SP.life.fill(9);
  level = { group, holes, fixtures, shooter, anim, motes };
}

// ---- per frame -----------------------------------------------------------------------

const counts = new Array(PALETTE.length).fill(0);

function putMarble(c, x, y, h, size, q) {
  const mesh = marbles[c], i = counts[c]++;
  if (i >= MAX_MARBLES) return;
  tmpM.compose(tmpV.set(wx(x), h, wz(y)), q, tmpS.set(size, size, size));
  mesh.setMatrixAt(i, tmpM);
}

// orientation of a marble that has rolled `roll` radians along direction (tx, ty)
function rollQuat(roll, tx, ty, seed) {
  tmpQ.setFromAxisAngle(tmpV.set(ty, 0, -tx), roll);
  tmpQ2.setFromEuler(tmpE.set(seed * 6.1, seed * 17.3, seed * 29.7));
  return tmpQ.multiply(tmpQ2);
}

// state: { G, items, guide, warn[], shake, dt }
export function sync({ G, items, guide, warn, shake, dt }) {
  const t = G.t;
  counts.fill(0);
  let nb = 0;
  for (const it of items) {
    putMarble(it.c, it.x, it.y, it.h, it.size, rollQuat(it.roll, it.tx, it.ty, it.seed));
    if (it.sp && nb < badges.length) {
      const b = badges[nb++];
      b.visible = true;
      if (b.material.map !== badgeTex[it.sp.type]) { b.material.map = badgeTex[it.sp.type]; b.material.needsUpdate = true; }
      const pulse = 1 + 0.12 * Math.sin(t * 6);
      b.scale.set(27 * pulse, 27 * pulse, 1);
      b.position.set(wx(it.x), it.h + R + 20, wz(it.y));
    }
  }
  for (let i = nb; i < badges.length; i++) badges[i].visible = false;

  // shots, and the two marbles waiting in the shooter
  for (const p of G.shots) putMarble(p.c, p.x, p.y, R + 1, 1, rollQuat(p.dist / R, p.dx, p.dy, 0.3));
  const sh = level.shooter, ca = Math.cos(G.aim), sa = Math.sin(G.aim);
  const recoil = G.cooldown > 0 ? (G.cooldown / 0.16) * 12 : 0;
  sh.turret.rotation.y = -G.aim;
  sh.barrelG.position.x = -recoil;
  sh.dial.rotation.z = t * 0.25;
  sh.glow.color.set(PALETTE[G.ammo[0]].hex);
  if (G.state !== 'losing') {
    putMarble(G.ammo[0], G.shooter.x + ca * (70 - recoil), G.shooter.y + sa * (70 - recoil), 30, 1, rollQuat(0.4, ca, sa, 0.7));
    putMarble(G.ammo[1], G.shooter.x - ca * 30, G.shooter.y - sa * 30, 36, 0.62, rollQuat(1.1, ca, sa, 0.2));
  }
  marbles.forEach((m, c) => { m.count = Math.min(MAX_MARBLES, counts[c]); m.instanceMatrix.needsUpdate = true; });

  // aiming guide
  let nd = 0;
  guideRing.visible = false;
  if (guide) {
    const hex = PALETTE[G.ammo[0]].hex;
    guideDots.material.color.copy(col(hex, 1.9));
    let travelled = 0;
    for (const line of guide.lines) {
      let carry = 12;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], len = Math.hypot(b.x - a.x, b.y - a.y);
        let d = carry;
        for (; d < len && nd < 240; d += 15) {
          const u = d / len, fade = 1 - (travelled + d) / guide.maxLen;
          const sc = (b.bounce && len - d < 15 ? 5 : 2.4) * (0.55 + 0.6 * fade) * (G.fx.aim ? 1.3 : 1);
          tmpM.makeScale(sc, sc, sc).setPosition(wx(a.x + (b.x - a.x) * u), R, wz(a.y + (b.y - a.y) * u));
          guideDots.setMatrixAt(nd++, tmpM);
        }
        carry = d - len;
        travelled += len;
      }
    }
    if (guide.end) {
      guideRing.visible = true;
      guideRing.position.set(wx(guide.end.x), R, wz(guide.end.y));
      guideRing.material.color.copy(guide.end.kind === 'ball' ? col(hex, 2) : col('#ff5560', 2));
      const k = guide.end.kind === 'ball' ? 1 : 0.5;
      guideRing.scale.set(k, k, k);
    }
  }
  guideDots.count = nd;
  guideDots.instanceMatrix.needsUpdate = true;

  // fixtures
  for (const f of level.fixtures.walls) f.mat.emissiveIntensity = f.base + f.w.flash * 2.5;
  for (const f of level.fixtures.spinners) { f.g.rotation.y = -(f.s.phase + t * f.s.speed); f.mat.emissiveIntensity = f.s.flash * 2.5; }
  level.fixtures.portals.forEach((p, i) => { p.front.rotation.z = t * 2.2 * (i % 2 ? -1 : 1); p.rear.rotation.z = -p.front.rotation.z; });
  level.holes.forEach((h, i) => {
    const w = warn[i] || 0, pulse = 0.6 + 0.4 * Math.sin(t * 9);
    h.swirl.rotation.z = -t * 2.4;
    h.rimMat.emissiveIntensity = w * 2.2 * pulse;
    h.glow.intensity = w * 1400 * pulse;
  });
  gemPool.forEach((m, i) => {
    const gem = G.gems[i];
    m.visible = !!gem;
    if (!gem) return;
    const life = gem.t / gem.life, a = life < 0.08 ? life / 0.08 : life > 0.88 ? (1 - life) / 0.12 : 1;
    m.position.set(wx(gem.x), 26 + Math.sin(t * 3 + gem.x) * 5, wz(gem.y));
    m.rotation.y = t * 2.2 + gem.x;
    m.scale.set(a, 1.4 * a, a);
  });
  for (const fn of level.anim) fn(t);
  level.motes(t, dt);
  stepEffects(dt);

  camera.position.copy(camBase);
  if (shake > 0) camera.position.add(tmpV.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(shake * 26));
  composer.render(dt);
}

// for poking at the scene from the console
export const debug = () => ({ renderer, scene, camera, composer, bloom, sun, hemi });
