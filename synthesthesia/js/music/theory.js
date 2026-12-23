// Just enough harmony to let the world react to what is being played.

const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
// Tonics whose key signature is written with flats.
const FLAT_MAJOR = new Set([5, 10, 3, 8, 1]);
const FLAT_MINOR = new Set([2, 7, 0, 5, 10, 3]);

const mod12 = n => ((n % 12) + 12) % 12;

// 5-limit just ratios above the bass, one per semitone.
const JUST = [[1, 1], [16, 15], [9, 8], [6, 5], [5, 4], [4, 3], [45, 32], [3, 2], [8, 5], [5, 3], [16, 9], [15, 8]];

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * The rose curve r = cos(kθ) for a note above the current bass.
 * k is the just frequency ratio p/q; the curve closes after q turns.
 * The bass itself gets k = 0, a plain circle.
 */
export function roseFor(note, bass) {
  const semis = note - bass;
  if (semis <= 0) return { k: 0, p: 1, q: 1, turns: 1 };
  let [p, q] = JUST[mod12(semis)];
  p *= 2 ** Math.floor(semis / 12);
  const g = gcd(p, q);
  p /= g; q /= g;
  while (p / q > 9) { if (p % 2 === 0) p /= 2; else q *= 2; }
  return { k: p / q, p, q, turns: q };
}

/**
 * The note a flower is measured against: the lowest note sounding beneath it.
 * A low note with nothing beneath it is the bass itself. A lone melody note is
 * measured from the tonic below, so each degree of the scale has its own flower.
 */
export function groundFor(note, held, tonic = 0) {
  const lowest = Math.min(note, ...held);
  if (lowest < note || note < 55) return lowest;
  return note - mod12(note - tonic) - 12;
}

const TEMPLATES = [
  ['', [0, 4, 7]], ['m', [0, 3, 7]], ['7', [0, 4, 7, 10]], ['maj7', [0, 4, 7, 11]], ['m7', [0, 3, 7, 10]],
  ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]], ['dim', [0, 3, 6]], ['aug', [0, 4, 8]], ['dim7', [0, 3, 6, 9]],
  ['m7♭5', [0, 3, 6, 10]], ['m(maj7)', [0, 3, 7, 11]], ['6', [0, 4, 7, 9]], ['m6', [0, 3, 7, 9]],
  ['(add9)', [0, 2, 4, 7]], ['m(add9)', [0, 2, 3, 7]], ['9', [0, 2, 4, 7, 10]], ['maj9', [0, 2, 4, 7, 11]],
  ['m9', [0, 2, 3, 7, 10]], ['7sus4', [0, 5, 7, 10]], ['5', [0, 7]],
  ['7', [0, 4, 10]], ['maj7', [0, 4, 11]], ['m7', [0, 3, 10]],
];

/** Name the chord formed by a list of MIDI notes, or null if it has no common name. spell: pitch class → name. */
export function chordName(notes, spell = pc => FLAT[pc]) {
  if (!notes.length) return null;
  const bass = mod12(Math.min(...notes));
  const pcs = new Set(notes.map(mod12));
  if (pcs.size === 1) return spell(bass);
  let best = null;
  for (let i = 0; i < 12; i++) {
    const root = mod12(bass + i);
    if (!pcs.has(root)) continue;
    TEMPLATES.forEach(([suffix, ivs], rank) => {
      if (ivs.length !== pcs.size || !ivs.every(iv => pcs.has(mod12(root + iv)))) return;
      const cost = rank + (root === bass ? 0 : 6);
      if (!best || cost < best.cost) best = { cost, root, suffix };
    });
  }
  if (!best) return null;
  return spell(best.root) + best.suffix + (best.root === bass ? '' : '/' + spell(bass));
}

const ROUGH = [0, 1, 0.55, 0.2, 0.15, 0.1, 0.75, 0, 0.2, 0.15, 0.45, 0.8];

/** 0 for open consonance, near 1 for a cluster. */
export function tension(notes) {
  const n = [...new Set(notes)];
  if (n.length < 2) return 0;
  let sum = 0, max = 0;
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) {
    const d = Math.abs(n[i] - n[j]);
    const r = ROUGH[d % 12] / (1 + 0.35 * Math.floor(d / 12));
    sum += r; max = Math.max(max, r);
  }
  return Math.min(1, 0.5 * max + 0.8 * sum / (n.length * (n.length - 1) / 2));
}

const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlate(a, b, shift) {
  const ma = a.reduce((x, y) => x + y) / 12, mb = b.reduce((x, y) => x + y) / 12;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) {
    const x = a[(i + shift) % 12] - ma, y = b[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Krumhansl–Schmuckler key finding on a fading memory of what was played. */
export class KeyTracker {
  constructor(halfLife = 9) {
    this.halfLife = halfLife;
    this.w = new Array(12).fill(0);
    this.t = 0;
    this.key = null;
  }
  hear(note, vel, t) {
    const f = 0.5 ** (Math.max(0, t - this.t) / this.halfLife);
    this.t = Math.max(t, this.t);
    for (let i = 0; i < 12; i++) this.w[i] *= f;
    this.w[mod12(note)] += 0.4 + vel;
    this.heard = (this.heard ?? 0) + 1;
    let best = null;
    for (let k = 0; k < 12; k++) for (const minor of [false, true]) {
      let r = correlate(this.w, minor ? MIN : MAJ, k);
      // Hysteresis, so the key does not flicker between relatives.
      if (this.key && this.key.tonic === k && this.key.minor === minor) r += 0.06;
      if (!best || r > best.r) best = { r, tonic: k, minor };
    }
    if (this.heard >= 9 && this.w.filter(x => x > 0.15).length >= 4) this.key = best;
  }
  get flats() {
    if (!this.key) return true;
    return (this.key.minor ? FLAT_MINOR : FLAT_MAJOR).has(this.key.tonic);
  }
  /** Spell a pitch class the way this key would: borrowed notes are flat, raised ones sharp. */
  spell(pc) {
    if (!this.key) return FLAT[pc];
    const { tonic, minor } = this.key, degree = mod12(pc - tonic);
    const diatonic = (minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).includes(degree);
    if (diatonic) return (this.flats ? FLAT : SHARP)[pc];
    return (minor ? [1] : [1, 3, 8, 10]).includes(degree) ? FLAT[pc] : SHARP[pc];
  }
  get name() {
    if (!this.key) return '';
    return (this.flats ? FLAT : SHARP)[this.key.tonic] + (this.key.minor ? ' minor' : ' major');
  }
  /** Nearest note of the current key's pentatonic scale, for playing by touch. */
  snap(note) {
    const { tonic, minor } = this.key ?? { tonic: 2, minor: false };
    const scale = (minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map(x => mod12(x + tonic));
    for (let d = 0; d < 6; d++) for (const s of [d, -d]) if (scale.includes(mod12(Math.round(note) + s))) return Math.round(note) + s;
    return Math.round(note);
  }
}

export const noteName = (n, flats = true) => (flats ? FLAT : SHARP)[mod12(n)];
