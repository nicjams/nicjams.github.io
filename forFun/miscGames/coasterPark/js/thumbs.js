// Little pictures of the real models for the build menus, rendered once off-screen.

import * as THREE from 'three';
import { createModel, FOOTPRINTS, HEIGHTS } from './models.js';
import { buildTable } from './track.js';
import { buildTrack } from './trackMesh.js';

let R = null, scene = null, cam = null;
const cache = new Map();

function setup() {
  const c = document.createElement('canvas');
  c.width = c.height = 192;
  R = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1);
  R.setSize(192, 192, false);
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xeef6ff, 0x7a9a5a, 1.3));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(-4, 8, 5);
  scene.add(sun);
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
}

function shoot(obj, size) {
  if (!R) setup();
  scene.add(obj);
  const box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  const s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y * 1.1, s.z) * 0.62 * (size || 1);
  cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
  cam.updateProjectionMatrix();
  const yaw = Math.PI / 4 + 0.25, pitch = 0.55;
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * 60, c.y + Math.sin(pitch) * 60, c.z + Math.cos(yaw) * Math.cos(pitch) * 60);
  cam.lookAt(c);
  R.render(scene, cam);
  const url = R.domElement.toDataURL('image/png');
  scene.remove(obj);
  return url;
}

export function thumb(kind, opts = {}) {
  const key = kind + JSON.stringify(opts);
  if (cache.has(key)) return cache.get(key);
  let url = '';
  try {
    const m = createModel(kind, opts);
    m.update?.(0, { time: 1.3, running: true, phase: 0.42, broken: false, occupancy: 0.8 });
    url = shoot(m.root);
  } catch (e) { console.warn('thumb', kind, e); }
  cache.set(key, url);
  return url;
}

export function trackThumb(kind, pieces, colors) {
  const key = 'track:' + kind + ':' + pieces.length;
  if (cache.has(key)) return cache.get(key);
  let url = '';
  try {
    const tab = buildTable({ x: 0, z: 0.5, y: 0, h: 0, p: 0 }, pieces, false);
    const g = buildTrack(tab, { kind, colors });
    url = shoot(g, 0.95);
  } catch (e) { console.warn('trackThumb', e); }
  cache.set(key, url);
  return url;
}

export { FOOTPRINTS, HEIGHTS };
