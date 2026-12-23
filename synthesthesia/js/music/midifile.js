// Reads a Standard MIDI File into the same event list the built-in pieces use.
// Returns { name, events, parts, duration } with times in seconds. Each event
// says which part (instrument) it belongs to; parts are named after the file's
// own tracks where possible.

import { programName, voiceFor } from './parts.js';

export function parseMidi(buffer) {
  const d = new DataView(buffer);
  let pos = 0;
  const str = n => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(pos++)); return s; };
  if (d.byteLength < 14 || str(4) !== 'MThd') throw new Error('That is not a MIDI file.');
  const headerLength = d.getUint32(pos); pos += 4;
  const format = d.getUint16(pos), trackCount = d.getUint16(pos + 2), division = d.getUint16(pos + 4);
  pos += headerLength;
  if (format > 1) throw new Error('This kind of MIDI file (format 2) is not supported.');

  const raw = [];
  let name = '';
  const trackNames = [], setup = new Map();
  for (let k = 0; k < trackCount && pos + 8 <= d.byteLength; k++) {
    const id = str(4), length = d.getUint32(pos); pos += 4;
    const end = Math.min(pos + length, d.byteLength);
    if (id !== 'MTrk') { pos = end; k--; continue; }
    let tick = 0, status = 0;
    const program = new Map();
    const vlq = () => { let v = 0, b; do { b = d.getUint8(pos++); v = (v << 7) | (b & 127); } while (b & 128); return v; };
    while (pos < end) {
      tick += vlq();
      let b = d.getUint8(pos);
      if (b & 128) { pos++; if (b < 0xf0) status = b; } else b = status;
      if (b === 0xff) {
        const type = d.getUint8(pos++), len = vlq();
        if (type === 0x51 && len === 3) raw.push({ tick, order: 0, tempo: (d.getUint8(pos) << 16) | d.getUint16(pos + 1) });
        if (type === 0x03 && len) { const at = pos; trackNames[k] ||= str(len).replace(/[^\x20-\x7e]/g, '').trim(); name ||= trackNames[k]; pos = at; }
        pos += len;
        if (type === 0x2f) break;
      } else if (b === 0xf0 || b === 0xf7) {
        const len = vlq();
        pos += len;
      } else {
        const kind = b >> 4, ch = b & 15, a = d.getUint8(pos++);
        const c = kind === 0xc || kind === 0xd ? 0 : d.getUint8(pos++);
        if (kind === 0xc) { program.set(ch, a); if (!setup.has(ch)) setup.set(ch, a); continue; }
        const from = { ch, track: k, program: program.get(ch) };
        if (kind === 9 && c > 0) raw.push({ tick, order: 2, type: 'on', note: a, vel: c / 127, ...from });
        else if (kind === 8 || kind === 9) raw.push({ tick, order: 1, type: 'off', note: a, ...from });
        else if (kind === 0xb && a === 64) raw.push({ tick, order: 1, type: 'pedal', value: c / 127, ...from });
        else if (kind === 0xb && a === 1) raw.push({ tick, order: 1, type: 'mod', value: c / 127, ...from });
        else if (kind === 0xe) raw.push({ tick, order: 1, type: 'bend', value: Math.max(-1, Math.min(1, ((c << 7 | a) - 8192) / 8191)), ...from });
      }
    }
    pos = end;
  }

  raw.sort((x, y) => x.tick - y.tick || x.order - y.order);
  const smpte = division & 0x8000;
  let perTick = smpte ? 1 / ((256 - (division >> 8)) * (division & 255)) : 0.5 / division;
  let t = 0, last = 0;
  const events = [];
  for (const e of raw) {
    t += (e.tick - last) * perTick;
    last = e.tick;
    if (e.tempo) { if (!smpte) perTick = e.tempo / 1e6 / division; continue; }
    const { tick, order, ...rest } = e;
    events.push({ t, ...rest });
  }
  if (!events.some(e => e.type === 'on')) throw new Error('That MIDI file has no notes in it.');
  const lead = Math.max(0, events.find(e => e.type === 'on').t - 0.4);
  for (const e of events) e.t = Math.max(0, e.t - lead);
  return { name, ...split(events, trackNames, setup), duration: events[events.length - 1].t + 1.5 };
}

/**
 * Sort events into instruments. A channel is an instrument, even when its notes
 * are spread over tracks (the two hands of a piano), unless those tracks ask for
 * different sounds. Changing sound partway through a track does not split it.
 * Instruments are ordered from low to high, like a keyboard, with drums last.
 */
function split(events, trackNames, setup) {
  const first = new Map();   // channel/track → the first sound it plays with
  for (const e of events) {
    const id = e.ch + '/' + e.track;
    if (e.type === 'on' && !first.has(id)) first.set(id, e.program ?? setup.get(e.ch) ?? 0);
  }
  const groupOf = e => { const p = first.get(e.ch + '/' + e.track); return p === undefined ? null : e.ch === 9 ? 'drums' : e.ch + '/' + p; };
  const groups = new Map();
  for (const e of events) {
    if (e.type !== 'on') continue;
    const id = groupOf(e), g = groups.get(id) ?? { ch: e.ch, program: first.get(e.ch + '/' + e.track), tracks: new Set(), sum: 0, n: 0 };
    groups.set(id, g);
    g.tracks.add(e.track); g.sum += e.note; g.n++;
  }
  const order = [...groups.values()].sort((a, b) => (a.ch === 9) - (b.ch === 9) || a.sum / a.n - b.sum / b.n);
  order.forEach((g, i) => { g.index = i; });

  const out = events.flatMap(({ track, program, ...e }) => {
    const g = groups.get(groupOf({ ch: e.ch, track }));
    // A pedal or wheel on a track of its own still belongs to everything on its channel.
    return (g ? [g] : order.filter(x => x.ch === e.ch)).map(x => ({ ...e, part: x.index }));
  });

  const used = new Map();
  const parts = order.map(g => {
    const own = g.tracks.size === 1 ? trackNames[[...g.tracks][0]] : '';
    let name = g.ch === 9 ? 'Drums' : own && own.length <= 28 ? own : programName(g.program);
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    if (n > 1) name += ' ' + n;
    return { name, voice: voiceFor(g.program), drums: g.ch === 9 };
  });
  return { events: out, parts };
}
