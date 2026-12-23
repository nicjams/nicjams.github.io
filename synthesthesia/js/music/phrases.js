// Cuts a stream of notes into phrases, and names each phrase by its shape.
// Every phrase becomes one constellation.

const CHORD_WINDOW = 0.045;  // onsets this close belong to one chord
const MAX_ONSETS = 28;       // long unbroken passages are still cut somewhere
const SOFT_MAX = 16;         // after this many onsets, any small breath ends the phrase

export class PhraseTracker {
  /** handlers: start(phrase), star(phrase, note, joinsLine), end(phrase) */
  constructor(handlers) {
    this.h = handlers;
    this.phrase = null;
  }

  noteOn(note, vel, t) {
    let p = this.phrase;
    if (p) {
      const gap = t - p.lastOnset;
      if (gap > CHORD_WINDOW && (gap > this.breath(p) || p.onsets.length >= MAX_ONSETS)) { this.finish(); p = null; }
    }
    if (!p) {
      p = this.phrase = { t0: t, lastOnset: t, notes: [], onsets: [], gaps: [] };
      this.h.start?.(p);
    }
    const n = { note, vel, t: t - p.t0, dur: null };
    p.notes.push(n);
    const last = p.onsets[p.onsets.length - 1];
    if (last && t - (p.t0 + last.t) <= CHORD_WINDOW) {
      last.notes.push(n);
      if (note > last.top.note) last.top = n;
    } else {
      if (last) p.gaps.push(t - p.lastOnset);
      p.onsets.push({ t: n.t, notes: [n], top: n });
      p.lastOnset = t;
    }
    // Notes under a melody note that is still being held are accompaniment, not line.
    const o = p.onsets[p.onsets.length - 1];
    o.line = !p.notes.some(x => x.dur === null && x.note > o.top.note);
    this.h.star?.(p, n, p.onsets.length - 1);
    return n;
  }

  /** How long a silence must be to end this phrase, judged by its own pace. */
  breath(p) {
    if (p.gaps.length < 3) return 2.2;
    const g = [...p.gaps].sort((a, b) => a - b);
    const typical = g[Math.floor(g.length * 0.6)];
    const factor = p.onsets.length >= SOFT_MAX ? 1.6 : 3.4;
    return Math.min(2.8, Math.max(p.onsets.length >= SOFT_MAX ? 0.45 : 0.9, typical * factor));
  }

  /** Call regularly; ends a phrase once everyone has stopped playing. */
  tick(t, anyHeld) {
    if (this.phrase && !anyHeld && t - this.phrase.lastOnset > Math.max(1.6, this.breath(this.phrase))) this.finish();
  }

  finish() {
    const p = this.phrase;
    if (!p) return;
    this.phrase = null;
    p.duration = Math.max(...p.notes.map(n => n.t + (n.dur ?? 0.4)));
    p.name = nameFor(p.onsets.filter(o => o.line).map(o => o.top.note));
    this.h.end?.(p);
  }
}

const NAMES = {
  rising: ['The Heron', 'The Ladder', 'The Kite', 'The Lark', 'The Sapling'],
  falling: ['The Willow', 'The Anchor', 'The Otter', 'The Waterfall', 'The Diver'],
  arch: ['The Whale', 'The Bridge', 'The Hill', 'The Hare', 'The Parasol'],
  valley: ['The Cradle', 'The Boat', 'The Swallow', 'The Hammock', 'The Bowl'],
  weaving: ['The Loom', 'The Eel', 'The River', 'The Moth', 'The Vine'],
  still: ['The Reed', 'The Oar', 'The Lantern', 'The Shore', 'The Sleeper'],
};

/** Which picture the melodic line draws. */
export function contour(m) {
  if (m.length < 2) return 'still';
  const lo = Math.min(...m), hi = Math.max(...m), range = hi - lo;
  if (range <= 2) return 'still';
  let turns = 0, dir = 0;
  for (let i = 1; i < m.length; i++) {
    const d = Math.sign(m[i] - m[i - 1]);
    if (d && dir && d !== dir) turns++;
    if (d) dir = d;
  }
  const third = Math.max(1, Math.floor(m.length / 3));
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const a = avg(m.slice(0, third)), c = avg(m.slice(-third));
  const mid = avg(m.slice(third, m.length - third).length ? m.slice(third, m.length - third) : m);
  if (c - a > range * 0.38) return 'rising';
  if (a - c > range * 0.38) return 'falling';
  if (mid - (a + c) / 2 > range * 0.16) return 'arch';
  if ((a + c) / 2 - mid > range * 0.16) return 'valley';
  return turns >= 2 ? 'weaving' : 'arch';
}

export function nameFor(melody) {
  const pool = NAMES[contour(melody)];
  let h = 7;
  for (let i = 1; i < melody.length; i++) h = (h * 31 + (melody[i] - melody[i - 1]) + 64) % 100003;
  return pool[h % pool.length];
}
