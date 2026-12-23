// The pieces that can play themselves. Each load() resolves to
// { events, duration } or, for the endless one, { next(t0) } in chunks.

export const PIECES = [
  { id: 'first-light', name: 'First Light', by: 'written for this lake', load: async () => firstLight() },
  { id: 'bach', name: 'Prelude in C', by: 'J. S. Bach', load: async () => bachPrelude() },
  { id: 'shores', name: 'Four Shores', by: 'for four instruments', load: async () => fourShores() },
  { id: 'canon', name: 'Canon in D', by: 'after Pachelbel', load: async () => canon() },
  { id: 'chopin', name: 'Prelude in A', by: 'Frédéric Chopin', load: () => fromFile('chopin-prelude-7') },
  { id: 'prayer', name: 'Morning Prayer', by: 'Pyotr Tchaikovsky', load: () => fromFile('morning-prayer') },
  { id: 'elise', name: 'Für Elise', by: 'Ludwig van Beethoven', load: () => fromFile('fur-elise') },
  { id: 'drift', name: 'Drift', by: 'improvised, never ends', load: async ctx => drift(ctx) },
];

/** Notes [t, dur, midi, vel] and pedals [down, up] → a sorted event list. */
export function toEvents(notes, pedals = []) {
  const ev = [];
  // Two voices can share a pitch: end the first note where the second begins.
  const next = new Map(), kept = [];
  for (const [t, d, m, v] of [...notes].sort((a, b) => b[0] - a[0] || b[3] - a[3])) {
    const n = next.get(m);
    if (n !== undefined && n - t < 0.07) continue;
    kept.push([t, n === undefined ? d : Math.min(d, n - t), m, v]);
    next.set(m, t);
  }
  for (const [t, d, m, v] of kept) ev.push({ t, type: 'on', note: m, vel: v }, { t: t + Math.max(0.05, d - 0.012), type: 'off', note: m });
  for (const [a, b] of pedals) ev.push({ t: a, type: 'pedal', value: 1 }, { t: b, type: 'pedal', value: 0 });
  const rank = { off: 0, pedal: 1, on: 2 };
  ev.sort((x, y) => x.t - y.t || rank[x.type] - rank[y.type]);
  return ev;
}

/** parts: [{ name, voice, drums?, notes, pedals? }] → one event list that remembers who plays what. */
function ensemble(parts) {
  const events = parts.flatMap((p, part) => toEvents(p.notes, p.pedals).map(e => ({ ...e, part, ...(p.drums ? { ch: 9 } : {}) })));
  const rank = { off: 0, pedal: 1, on: 2 };
  events.sort((a, b) => a.t - b.t || rank[a.type] - rank[b.type]);
  return { events, parts: parts.map(({ name, voice, drums }) => ({ name, voice, drums })), duration: events[events.length - 1].t + 3 };
}

const finish = (notes, pedals) => {
  const events = toEvents(notes, pedals);
  return { events, duration: events[events.length - 1].t + 3 };
};

async function fromFile(name) {
  const r = await fetch(new URL(`../../pieces/${name}.json`, import.meta.url));
  if (!r.ok) throw new Error(`Could not load ${name}.`);
  const { notes, pedals } = await r.json();
  return finish(notes, pedals);
}

// ---------------------------------------------------------------- First Light

function firstLight() {
  const Q = 0.78, BAR = 3 * Q;
  const A = [
    [38, 45, 54, 57, 61, 57], [35, 42, 50, 54, 57, 54], [31, 43, 50, 57, 59, 57], [33, 40, 50, 52, 57, 52],
    [42, 50, 57, 62, 57, 50], [31, 43, 50, 55, 59, 55], [40, 47, 54, 55, 59, 55], [33, 45, 49, 52, 57, 52],
  ];
  const B = [
    [35, 42, 50, 54, 59, 54], [31, 43, 50, 55, 59, 55], [38, 45, 54, 57, 62, 57], [37, 45, 52, 57, 61, 57],
    [35, 42, 50, 54, 59, 54], [40, 47, 55, 59, 62, 59], [31, 43, 52, 58, 62, 58], [33, 45, 50, 55, 57, 55],
  ];
  const melA = [[[78, 2], [76, 1]], [[74, 2], [69, 1]], [[71, 1], [74, 1], [81, 1]], [[76, 3]],
    [[78, 1], [81, 1], [83, 1]], [[81, 2], [74, 1]], [[79, 1], [78, 1], [71, 1]], [[76, 2], [73, 1]]];
  const melB = [[[74, 1], [78, 1], [83, 1]], [[81, 2], [79, 1]], [[78, 1], [81, 1], [86, 1]], [[85, 2], [76, 1]],
    [[83, 1], [81, 1], [78, 1]], [[79, 2], [76, 1]], [[82, 2], [74, 1]], [[81, 3]]];
  const notes = [], pedals = [];
  let bar = 0;
  const lay = (chords, mel, { up = 0, soft = 0, sparkle = false }) => chords.forEach((c, i) => {
    const t0 = bar * BAR, arc = Math.sin(Math.PI * (i + 1) / (chords.length + 1));
    c.forEach((n, j) => notes.push([t0 + j * Q / 2, Q * (j ? 0.6 : 2.6), n, 0.3 + 0.12 * arc + (j ? 0 : 0.1) - soft]));
    let b = 0;
    for (const [n, d] of mel?.[i] ?? []) {
      notes.push([t0 + b * Q + 0.012, d * Q * 0.98, n + up, 0.52 + 0.2 * arc + (b ? 0 : 0.05) - soft]);
      if (up) notes.push([t0 + b * Q + 0.03, d * Q * 0.98, n, 0.36 + 0.1 * arc - soft]);
      b += d;
    }
    if (sparkle && i % 2 === 1) [0, 1, 2, 3].forEach(j => notes.push([t0 + (1.5 + j * 0.25) * Q, Q * 0.4, [81, 86, 90, 93][j], 0.22 + 0.03 * j]));
    pedals.push([t0 + 0.05, t0 + BAR - 0.04]);
    bar++;
  });
  lay(A.slice(0, 2), null, { soft: 0.02 });
  lay(A, melA, {});
  lay(B, melB, {});
  lay(A, melA, { up: 12, sparkle: true });
  const t = bar * BAR;
  [31, 43, 50, 57, 59, 66, 69].forEach((n, i) => notes.push([t + i * 0.13, 2.2, n, 0.4 - i * 0.015]));
  [38, 45, 50, 54, 57, 64, 69, 74, 78, 81, 86, 93].forEach((n, i) => notes.push([t + BAR * 1.1 + i * 0.16, 5 - i * 0.1, n, 0.42 - i * 0.012]));
  pedals.push([t + 0.05, t + BAR * 1.1 - 0.05], [t + BAR * 1.1 + 0.05, t + BAR * 1.1 + 6]);
  return finish(notes, pedals);
}

// ------------------------------------------------------------------ Bach, BWV 846

function bachPrelude() {
  // Bars 1–32 are one broken chord each: two bass notes, then three above, twice.
  const bars = `60 64 67 72 76|60 62 69 74 77|59 62 67 74 77|60 64 67 72 76|60 64 69 76 81|60 62 66 69 74|59 62 67 74 79|59 60 64 67 72
57 60 64 67 72|50 57 62 66 72|55 59 62 67 71|55 58 64 67 73|53 57 62 69 74|53 56 62 65 71|52 55 60 67 72|52 53 57 60 65
50 53 57 60 65|43 50 55 59 65|48 52 55 60 64|48 55 58 60 64|41 53 57 60 64|42 48 57 60 63|44 53 59 60 62|43 53 55 59 62
43 52 55 60 64|43 50 55 60 65|43 50 55 59 65|43 51 57 60 66|43 52 55 60 67|43 50 55 60 65|43 50 55 59 65|36 48 55 58 64`
    .split(/[|\n]/).map(b => b.split(' ').map(Number));
  const S = 0.215, notes = [], pedals = [];
  const shape = [0.45, 0.4, 0.45, 0.4, 0.5, 0.42, 0.5, 0.4, 0.36, 0.42, 0.45, 0.5, 0.42, 0.46, 0.4, 0.36,
    0.34, 0.38, 0.42, 0.48, 0.42, 0.5, 0.54, 0.46, 0.5, 0.52, 0.55, 0.6, 0.62, 0.56, 0.5, 0.42];
  bars.forEach((c, i) => {
    const t0 = i * 16 * S, v = shape[i];
    for (const half of [0, 8]) {
      notes.push([t0 + half * S, 7.8 * S, c[0], v + 0.06], [t0 + (half + 1) * S, 6.8 * S, c[1], v]);
      for (let j = 0; j < 6; j++) notes.push([t0 + (half + 2 + j) * S, S * 1.4, c[2 + (j % 3)], v - 0.04 + (j % 3) * 0.03]);
    }
    pedals.push([t0 + 0.05, t0 + 16 * S - 0.03]);
  });
  let t = bars.length * 16 * S;
  const close = [
    [[36, 48], [53, 57, 60, 65, 60, 57, 60, 57, 53, 57, 53, 50, 53, 50]],
    [[36, 47], [67, 71, 74, 77, 74, 71, 74, 71, 67, 71, 62, 65, 64, 62]],
  ];
  close.forEach(([bass, run], k) => {
    const s = S * (1.04 + k * 0.12);
    notes.push([t, 15.6 * s, bass[0], 0.45], [t + s, 14.6 * s, bass[1], 0.4]);
    run.forEach((n, j) => notes.push([t + (2 + j) * s, s * 1.3, n, 0.42 - j * 0.008]));
    pedals.push([t + 0.05, t + 16 * s - 0.03]);
    t += 16 * s;
  });
  [36, 48, 64, 67, 72].forEach((n, j) => notes.push([t + j * 0.07, 5, n, 0.42]));
  pedals.push([t + 0.1, t + 5]);
  return finish(notes, pedals);
}

// ------------------------------------------------------------------ Canon in D

function canon() {
  const Q = 0.92;
  const N = { 'B3': 59, 'C#4': 61, 'D4': 62, 'E4': 64, 'F#4': 66, 'G4': 67, 'A4': 69, 'B4': 71, 'C#5': 73, 'D5': 74, 'E5': 76, 'F#5': 78, 'G5': 79, 'A5': 81, 'B5': 83 };
  const line = (s, d) => s.split(' ').map(x => { const [n, k] = x.split('*'); return [N[n], d * (k ? +k : 1)]; });
  const voice = [
    ...line('F#5 E5 D5 C#5 B4 A4 B4 C#5', 1),
    ...line('D5 C#5 B4 A4 G4 F#4 G4 E4', 1),
    ...line('D4 F#4 A4 G4 F#4 D4 F#4 E4 D4 B3 D4 A4 G4 B4 A4 G4', 0.5),
    ...line('F#4 D4 E4 C#5 D5 F#5 A5 A4 B4 G4 A4 F#4 D4 D5 D5*1.5 C#5*0.5', 0.5),
    ...line('D5 C#5 D5 D4 C#4 A4 E4 F#4 D4 D5 C#5 B4 C#5 F#5 A5 B5 G5 F#5 E5 G5 F#5 E5 D5 C#5 B4 A4 G4 F#4 E4 G4 F#4 E4', 0.25),
    ...line('A5 F#5*0.5 G5*0.5 A5 F#5*0.5 G5*0.5 A5*0.5 A4*0.5 B4*0.5 C#5*0.5 D5*0.5 E5*0.5 F#5*0.5 G5*0.5', 0.25),
    ...line('F#5 D5*0.5 E5*0.5 F#5 F#4*0.5 G4*0.5 A4*0.5 B4*0.5 A4*0.5 G4*0.5 A4*0.5 F#4*0.5 G4*0.5 A4*0.5', 0.25),
    ...line('G4 B4*0.5 A4*0.5 G4 F#4*0.5 E4*0.5 F#4*0.5 E4*0.5 D4*0.5 E4*0.5 F#4*0.5 G4*0.5 A4*0.5 B4*0.5', 0.25),
    ...line('G4 B4*0.5 A4*0.5 B4 C#5*0.5 D5*0.5 A4*0.5 B4*0.5 C#5*0.5 D5*0.5 E5*0.5 F#5*0.5 G5*0.5 A5*0.5', 0.25),
  ];
  const ground = [50, 45, 47, 42, 43, 38, 43, 45];
  const bass = [];
  const total = voice.reduce((s, [, d]) => s + d, 0);
  const rounds = 1 + 2 + Math.ceil(total / 8);
  for (let r = 0; r < rounds; r++) ground.forEach((n, i) => {
    const t = (r * 8 + i) * Q;
    bass.push([t, Q * 0.98, n, 0.46], [t, Q * 0.98, n - 12, 0.34]);
  });
  // The three voices enter two bars apart, each its own instrument.
  const upper = [[0, 0, 0.56], [1, 12, 0.36], [2, 0, 0.46]].map(([k, oct, vel]) => {
    const notes = [];
    let b = 8 + k * 8;
    voice.forEach(([n, d], i) => {
      if (b < rounds * 8 - 0.01) notes.push([b * Q + k * 0.008, d * Q * 0.97, n + (oct && n < 76 ? oct : 0), vel + 0.05 * Math.sin(i * 0.7)]);
      b += d;
    });
    return notes;
  });
  const t = rounds * 8 * Q;
  [38, 50].forEach((n, i) => bass.push([t + i * 0.06, 4.5, n, 0.46]));
  [[62, 66], [74, 78], [57, 69]].forEach((ns, k) => ns.forEach((n, i) => upper[k].push([t + 0.12 + (k * 2 + i) * 0.06, 4.3, n, 0.46])));
  return ensemble([
    { name: 'Ground', voice: 'felt', notes: bass },
    { name: 'First voice', voice: 'felt', notes: upper[0] },
    { name: 'Second voice', voice: 'glass', notes: upper[1] },
    { name: 'Third voice', voice: 'harp', notes: upper[2] },
  ]);
}

// ---------------------------------------------------------------- Four Shores

/** Four instruments that greet each other, trade phrases, and end together. */
function fourShores() {
  const Q = 0.6, BAR = 4 * Q;
  // Each chord: bass, harp figure, choir. Eight bars, G major leaning on E minor.
  const C = [
    { b: 43, h: [55, 62, 66, 71, 74, 71, 66, 62], c: [62, 66, 71] },   // Gmaj7
    { b: 42, h: [54, 62, 69, 74, 76, 74, 69, 62], c: [62, 66, 69] },   // D/F♯
    { b: 40, h: [52, 59, 66, 67, 71, 67, 66, 59], c: [59, 66, 67] },   // Em9
    { b: 36, h: [52, 60, 64, 71, 74, 71, 64, 60], c: [60, 64, 71] },   // Cmaj9
    { b: 45, h: [57, 60, 67, 72, 76, 72, 67, 60], c: [60, 64, 67] },   // Am7
    { b: 47, h: [54, 62, 66, 69, 74, 69, 66, 62], c: [62, 66, 69] },   // Bm7
    { b: 48, h: [55, 60, 64, 67, 71, 67, 64, 60], c: [60, 64, 67] },   // C
    { b: 38, h: [57, 62, 64, 69, 74, 69, 64, 62], c: [57, 64, 67] }, // D7sus
  ];
  // Tunes as [beat, length, note]; two bars each, so they can be traded.
  const call = [[[0, 1.5, 83], [1.5, 0.5, 81], [2, 1, 78], [3, 1, 74], [4, 2.5, 76], [6.5, 0.5, 78], [7, 1, 81]],
    [[0, 1.5, 79], [1.5, 0.5, 78], [2, 1, 74], [3, 1, 71], [4, 3.5, 76]],
    [[0, 1, 76], [1, 1, 79], [2, 1.5, 84], [3.5, 0.5, 83], [4, 1.5, 81], [5.5, 0.5, 78], [6, 2, 74]],
    [[0, 1, 76], [1, 1, 79], [2, 1, 83], [3, 1, 86], [4, 3.5, 81]]];
  const answer = [[[0, 1, 59], [1, 1, 62], [2, 2, 66], [4, 1, 64], [5, 1, 62], [6, 2, 57]],
    [[0, 1, 59], [1, 1, 64], [2, 2, 67], [4, 1, 71], [5, 1, 67], [6, 2, 64]],
    [[0, 1, 64], [1, 1, 60], [2, 2, 67], [4, 1, 66], [5, 1, 62], [6, 2, 59]],
    [[0, 1, 64], [1, 1, 67], [2, 2, 72], [4, 1, 69], [5, 1, 67], [6, 2, 62]]];
  const piano = [], harp = [], choir = [], bells = [], drums = [], pp = [], hp = [];
  const at = (bar, beat = 0) => (bar * 4 + beat) * Q;
  const harpBars = (from, n, v) => { for (let i = 0; i < n; i++) { const c = C[i % 8]; c.h.forEach((m, j) => harp.push([at(from + i, j / 2), Q * 0.9, m, v + (j ? 0 : 0.07) + 0.03 * Math.sin(j)])); hp.push([at(from + i) + 0.04, at(from + i + 1) - 0.04]); } };
  const bassBars = (from, n, v) => { for (let i = 0; i < n; i++) { const { b } = C[i % 8]; piano.push([at(from + i), Q * 3.8, b, v], [at(from + i, 2), Q * 1.8, b + 12, v - 0.1]); pp.push([at(from + i) + 0.04, at(from + i + 1) - 0.04]); } };
  const choirBars = (from, n, v) => { for (let i = 0; i < n; i++) C[i % 8].c.forEach((m, j) => choir.push([at(from + i) + j * 0.02, BAR * 0.97, m, v])); };
  const tune = (out, bar, t, v, up = 0) => t.forEach(([b, d, m], i) => out.push([at(bar, b), d * Q * 0.96, m + up, v + 0.06 * Math.sin(i * 1.3)]));
  const beat = (from, n) => { for (let i = 0; i < n; i++) { for (const b of [0, 2.5]) drums.push([at(from + i, b), 0.1, 36, 0.5]); drums.push([at(from + i, 2), 0.1, 38, 0.24]); for (let j = 0; j < 8; j++) drums.push([at(from + i, j / 2), 0.06, 42, 0.2 + 0.1 * (j % 2)]); } };

  harpBars(0, 4, 0.36);                              // the harp, alone
  harpBars(4, 8, 0.34); choirBars(4, 8, 0.30);       // the choir comes in, then bells over it
  [0, 1, 2, 3].forEach(i => tune(bells, 4 + 2 * i, call[i], 0.40));
  harpBars(12, 16, 0.32); bassBars(12, 16, 0.44); choirBars(20, 8, 0.32);
  [0, 1, 2, 3].forEach(i => { tune(bells, 12 + 4 * i, call[i], 0.40); tune(piano, 14 + 4 * i, answer[(i + 1) % 4], 0.52); });   // bells ask, piano answers
  harpBars(28, 8, 0.38); bassBars(28, 8, 0.48); choirBars(28, 8, 0.36); beat(28, 8);
  [0, 1, 2, 3].forEach(i => { tune(bells, 28 + 2 * i, call[i], 0.46); tune(piano, 28 + 2 * i, answer[i], 0.42); });             // everyone at once
  harpBars(36, 4, 0.3); choirBars(36, 4, 0.26);
  tune(bells, 38, call[1], 0.3);
  const end = at(40);
  piano.push([end, 6, 31, 0.44], [end + 0.05, 6, 43, 0.4]); pp.push([end + 0.1, end + 6]);
  [55, 62, 67, 71, 74, 79].forEach((m, i) => harp.push([end + 0.15 + i * 0.13, 5, m, 0.38])); hp.push([end + 0.1, end + 6]);
  [59, 62, 67].forEach(m => choir.push([end, 5, m, 0.28]));
  [83, 86, 91].forEach((m, i) => bells.push([end + 1.1 + i * 0.4, 4, m, 0.32]));
  return ensemble([
    { name: 'Piano', voice: 'felt', notes: piano, pedals: pp },
    { name: 'Harp', voice: 'harp', notes: harp, pedals: hp },
    { name: 'Choir', voice: 'choir', notes: choir },
    { name: 'Bells', voice: 'glass', notes: bells },
    { name: 'Drums', drums: true, notes: drums },
  ]);
}

// ---------------------------------------------------------------------- Drift

/** An endless improvisation in whatever key was heard last. */
function drift({ key } = {}) {
  const tonic = key?.tonic ?? 7, minor = key?.minor ?? false;
  const scale = minor ? [0, 2, 3, 5, 7, 9, 10] : [0, 2, 4, 6, 7, 9, 11];  // Dorian or Lydian
  const deg = (d, oct = 0) => tonic + 12 * (oct + Math.floor(d / 7)) + scale[((d % 7) + 7) % 7];
  const moves = { 0: [3, 5, 1, 4], 1: [4, 0, 5], 3: [0, 1, 5], 4: [0, 5, 3], 5: [3, 1, 4, 0] };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  let root = 0, motif = null, step = 9, bars = 0;
  return {
    next() {
      const beat = 0.62 + 0.05 * Math.sin(bars * 0.6), len = 8 * beat, notes = [];
      const v = 0.36 + 0.1 * Math.sin(bars * 0.45);
      const bass = deg(root, 3) > 47 ? deg(root, 2) : deg(root, 3);
      notes.push([0, len, bass, v + 0.08]);
      const chord = [0, 2, 4, 6, 8, 9, 11].map(x => deg(root + x, 4));
      const pattern = pick([[0, 2, 4, 5, 4, 2, 3, 1], [1, 3, 2, 4, 3, 5, 4, 6], [0, 1, 2, 3, 4, 5, 6, 4]]);
      pattern.forEach((p, i) => { if (Math.random() < 0.86) notes.push([(i + 0.5) * beat, beat * 2, chord[p], v - 0.08 + Math.random() * 0.06]); });
      if (bars > 0) {
        // Say a short motif, then answer it a step or so away.
        if (!motif || Math.random() < 0.35) motif = Array.from({ length: 3 + Math.floor(Math.random() * 3) }, () => [pick([-2, -1, 1, 1, 2, 3]), pick([0.5, 1, 1, 1.5, 2])]);
        let t = pick([0, 0.5, 1]);
        for (const [d, w] of motif) {
          if (t >= 7) break;
          step = Math.max(6, Math.min(18, step + d));
          notes.push([t * beat, w * beat, deg(step, 5) > 91 ? deg(step, 4) : deg(step, 5), v + 0.18]);
          t += w;
        }
        step += pick([-1, 0, 1]);
      }
      root = pick(moves[root]);
      bars++;
      return { events: toEvents(notes, [[0.06, len - 0.05]]), length: len + (bars % 6 === 0 ? 2.4 : 0) };
    },
  };
}
