import test from 'node:test';
import assert from 'node:assert/strict';
import { chordName, roseFor, groundFor, tension, KeyTracker } from '../js/music/theory.js';
import { PhraseTracker, contour } from '../js/music/phrases.js';
import { parseMidi } from '../js/music/midifile.js';
import { decode } from '../js/input/midi.js';
import { PIECES } from '../js/music/pieces.js';
import { Channels, Ensemble, MAX_AREAS } from '../js/music/parts.js';
import { PALETTES } from '../js/palettes.js';
import { readFileSync } from 'node:fs';

globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(readFileSync(url)) });

test('chord names', () => {
  assert.equal(chordName([60, 64, 67]), 'C');
  assert.equal(chordName([64, 67, 72]), 'C/E');
  assert.equal(chordName([57, 60, 64, 67]), 'Am7');
  assert.equal(chordName([62, 66, 69, 73]), 'Dmaj7');
  assert.equal(chordName([63, 67, 70]), 'E♭');
  assert.equal(chordName([60, 63, 66, 69]), 'Cdim7');
  assert.equal(chordName([60, 61, 62, 63]), null);
  assert.equal(chordName([]), null);
});

test('rose curves follow just ratios to the bass', () => {
  assert.deepEqual(roseFor(48, 48), { k: 0, p: 1, q: 1, turns: 1 });
  assert.deepEqual(roseFor(55, 48), { k: 1.5, p: 3, q: 2, turns: 2 });
  assert.deepEqual(roseFor(60, 48), { k: 2, p: 2, q: 1, turns: 1 });
  assert.deepEqual(roseFor(64, 48), { k: 2.5, p: 5, q: 2, turns: 2 });
  for (let n = 21; n < 109; n++) for (let b = 21; b <= n; b++) {
    const r = roseFor(n, b);
    assert.ok(r.k <= 9);
    if (r.k) assert.ok(Math.abs(r.p - r.k * r.q) < 1e-9 && Math.abs(Math.cos(r.k * 2 * Math.PI * r.turns) - 1) < 1e-6, 'curve closes');
  }
});

test('what each flower is measured against', () => {
  assert.equal(groundFor(64, [60, 67]), 60);
  assert.equal(groundFor(40, [60, 67]), 40, 'a new bass is a circle');
  assert.equal(groundFor(76, [], 0), 60);
  assert.equal(roseFor(79, groundFor(79, [], 0)).k, 3, 'a lone fifth has three petals');
  assert.equal(roseFor(72, groundFor(72, [], 0)).k, 2);
});

test('tension orders consonance before clusters', () => {
  assert.ok(tension([60, 67]) < tension([60, 64, 67]));
  assert.ok(tension([60, 64, 67]) < tension([60, 64, 67, 71]));
  assert.ok(tension([60, 64, 67, 71]) < tension([60, 61, 62]));
});

test('finds keys', () => {
  const hear = notes => { const k = new KeyTracker(); notes.forEach((n, i) => k.hear(n, 0.6, i * 0.2)); return k.name; };
  assert.equal(hear([60, 62, 64, 65, 67, 69, 71, 72, 67, 64, 60]), 'C major');
  assert.equal(hear([62, 66, 69, 74, 67, 71, 74, 69, 73, 76, 62, 66, 69]), 'D major');
  const d = new KeyTracker();
  [62, 66, 69, 74, 67, 71, 74, 69, 73, 76, 62, 66, 69].forEach((n, i) => d.hear(n, 0.6, i * 0.2));
  assert.equal(chordName([58, 62, 65], pc => d.spell(pc)), 'B♭');
  assert.equal(chordName([54, 57, 61], pc => d.spell(pc)), 'F♯m');
  assert.equal(hear([60, 63, 67, 72, 65, 68, 72, 67, 71, 74, 60, 63, 67]), 'C minor');
});

test('phrases split at breaths, keep chords together, and report every note', () => {
  const log = { start: 0, star: 0, ends: [] };
  const p = new PhraseTracker({ start: () => log.start++, star: () => log.star++, end: x => log.ends.push(x) });
  let t = 0;
  for (const n of [60, 62, 64, 65, 67]) { p.noteOn(n, 0.5, t); p.noteOn(n - 12, 0.5, t + 0.01); t += 0.4; }
  t += 3;
  p.noteOn(72, 0.5, t);
  assert.equal(log.ends.length, 1);
  assert.equal(log.ends[0].onsets.length, 5);
  assert.deepEqual(log.ends[0].onsets.map(o => o.top.note), [60, 62, 64, 65, 67]);
  p.tick(t + 1, false); assert.equal(log.ends.length, 1);
  p.tick(t + 9, true); assert.equal(log.ends.length, 1, 'held notes keep a phrase open');
  p.tick(t + 9, false); assert.equal(log.ends.length, 2);
  assert.equal(log.star, 11);
});

test('accompaniment under a held melody note is not part of the line', () => {
  const p = new PhraseTracker({});
  const a = p.noteOn(76, 0.6, 0);
  p.noteOn(60, 0.4, 0.3).dur = 0.2; p.noteOn(64, 0.4, 0.6).dur = 0.2;
  a.dur = 0.8;
  p.noteOn(74, 0.6, 0.9);
  assert.deepEqual(p.phrase.onsets.map(o => o.line), [true, false, false, true]);
});

test('contours', () => {
  assert.equal(contour([60, 62, 64, 67, 72]), 'rising');
  assert.equal(contour([72, 67, 64, 62, 60]), 'falling');
  assert.equal(contour([60, 64, 69, 72, 69, 64, 60]), 'arch');
  assert.equal(contour([72, 67, 60, 59, 60, 67, 72]), 'valley');
  assert.equal(contour([60, 61, 60]), 'still');
});

test('MIDI messages', () => {
  assert.deepEqual(decode([0x90, 60, 127]), { type: 'on', note: 60, vel: 1, ch: 0 });
  assert.deepEqual(decode([0x91, 60, 0]), { type: 'off', note: 60, ch: 1 });
  assert.equal(decode([0xe0, 0, 64]).value, 0);
  assert.equal(decode([0xe0, 127, 127]).value, 1);
  assert.equal(decode([0xb0, 64, 127]).type, 'pedal');
  assert.equal(decode([0xf8]), null);
});

test('MIDI files: running status, tempo changes, zero-velocity offs', () => {
  const trk = [
    0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20,       // 120 bpm
    0, 0x90, 60, 100, 0x60, 60, 0,            // one quarter, running status
    0, 0xff, 0x51, 3, 0x0f, 0x42, 0x40,       // 60 bpm
    0, 0x90, 62, 100, 0x60, 0x80, 62, 0,
    0, 0xff, 0x2f, 0];
  const bytes = [...'MThd'].map(c => c.charCodeAt()).concat([0, 0, 0, 6, 0, 0, 0, 1, 0, 0x60],
    [...'MTrk'].map(c => c.charCodeAt()), [0, 0, 0, trk.length], trk);
  const { events } = parseMidi(new Uint8Array(bytes).buffer);
  assert.deepEqual(events.map(e => [e.type, e.note, +e.t.toFixed(3)]), [['on', 60, 0], ['off', 60, 0.5], ['on', 62, 0.5], ['off', 62, 1.5]]);
  assert.throws(() => parseMidi(new ArrayBuffer(20)), /not a MIDI file/);
});

test('every built-in piece is playable', async () => {
  for (const piece of PIECES) {
    const data = await piece.load({});
    const lists = data.next ? Array.from({ length: 60 }, () => data.next().events) : [data.events];
    for (const ev of lists) {
      assert.ok(ev.length > 4, piece.name);
      const open = new Map();
      let last = 0;
      for (const e of ev) {
        assert.ok(Number.isFinite(e.t) && e.t >= last - 1e-9, piece.name + ' is in order');
        last = e.t;
        const id = (e.part ?? 0) + '/' + e.note;
        assert.ok(!e.part || e.part < data.parts.length, `${piece.name}: part ${e.part} is declared`);
        if (e.type === 'on') { assert.ok(e.note >= 21 && e.note <= 108 && e.vel > 0.05 && e.vel <= 1, `${piece.name} ${e.note} ${e.vel}`); open.set(id, (open.get(id) ?? 0) + 1); assert.equal(open.get(id), 1, `${piece.name}: ${id} is not struck while sounding`); }
        if (e.type === 'off') open.set(id, open.get(id) - 1);
      }
      for (const [n, c] of open) assert.equal(c, 0, `${piece.name}: note ${n} is let go`);
    }
  }
});

test('palettes have twelve valid, distinct colors', () => {
  for (const p of Object.values(PALETTES)) {
    assert.equal(p.colors.length, 12);
    assert.equal(new Set(p.colors).size, 12);
    for (const c of p.colors) assert.match(c, /^#[0-9a-f]{6}$/);
  }
});

const smf = tracks => new Uint8Array([...'MThd'].map(c => c.charCodeAt()).concat([0, 0, 0, 6, 0, 1, 0, tracks.length, 0, 96],
  tracks.flatMap(t => [...[...'MTrk'].map(c => c.charCodeAt()), 0, 0, t.length >> 8, t.length & 255, ...t]))).buffer;
const named = s => [0, 0xff, 3, s.length, ...[...s].map(c => c.charCodeAt())];
const END = [0, 0xff, 0x2f, 0];

test('MIDI files split into named instruments, low to high, drums last', () => {
  const { parts, events } = parseMidi(smf([
    [...named('My song'), ...END],
    [...named('Tune'), 0, 0xc1, 73, 0, 0x91, 84, 90, 96, 0x81, 84, 0, ...END],
    [0, 0x99, 36, 100, 48, 0x89, 36, 0, ...END],
    [0, 0xc2, 42, 0, 0x92, 40, 90, 96, 0x82, 40, 0, ...END],
  ]));
  assert.deepEqual(parts.map(p => p.name), ['Cello', 'Tune', 'Drums']);
  assert.deepEqual(parts.map(p => p.drums), [false, false, true]);
  assert.equal(parts[1].voice, 'choir');
  for (const e of events) assert.equal(e.part, { 40: 0, 84: 1, 36: 2 }[e.note]);
});

test('two hands on two tracks are one piano, and share a pedal', () => {
  const { parts, events } = parseMidi(smf([
    [...named('Right'), 0, 0xc0, 0, 0, 0x90, 72, 90, 96, 0x80, 72, 0, ...END],
    [...named('Left'), 0, 0x90, 48, 90, 96, 0x80, 48, 0, ...END],
    [0, 0xb0, 64, 127, 96, 0xb0, 64, 0, ...END],
  ]));
  assert.deepEqual(parts.map(p => p.name), ['Piano']);
  assert.equal(events.filter(e => e.type === 'pedal' && e.part === 0).length, 2);
});

test('channels of one device are separate instruments', () => {
  const c = new Channels();
  assert.equal(c.hear({ type: 'on', ch: 0 }), 0);
  assert.equal(c.hear({ type: 'on', ch: 1 }), 1);
  assert.equal(c.hear({ type: 'bend', ch: 1 }), 1);
  assert.equal(c.hear({ type: 'on', ch: 9 }), 9);
  c.choice = true;
  assert.equal(c.hear({ type: 'on', ch: 1 }), 'all');
});

test('an MPE keyboard is one instrument, announced or not', () => {
  const said = new Channels();
  for (const [num, raw] of [[101, 0], [100, 6], [6, 15]]) said.hear({ type: 'cc', num, raw, ch: 0 });
  assert.equal(said.hear({ type: 'on', ch: 4 }), 'all');
  const quiet = new Channels();
  for (const ch of [1, 2, 3]) { quiet.hear({ type: 'bend', ch }); quiet.hear({ type: 'timbre', ch }); quiet.hear({ type: 'on', ch }); }
  assert.equal(quiet.hear({ type: 'on', ch: 5 }), 'all');
  const groovebox = new Channels();
  for (let i = 0; i < 40; i++) { groovebox.hear({ type: 'on', ch: i % 6 }); groovebox.hear({ type: 'bend', ch: i % 6 }); }
  assert.equal(groovebox.merged, false);
});

test('the ensemble gives out areas and shares them past eight', () => {
  const e = new Ensemble();
  for (let i = 0; i < 10; i++) e.join('p' + i);
  assert.equal(e.join('p3'), e.get('p3'));
  assert.deepEqual(e.list.map(p => p.slot), [0, 1, 2, 3, 4, 5, 6, 7, 0, 1]);
  e.leave(p => p.id === 'p0');
  assert.equal(e.get('p1').slot, 0);
  assert.ok(MAX_AREAS === 8);
});
