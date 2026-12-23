// Who is playing. Every instrument (a synth, one channel of a synth, the
// computer keyboard, one voice of a piece) is a Part with its own area of the
// picture, its own pitch range, and its own wheels.

export const MAX_AREAS = 8;

export class Part {
  constructor(id, { name = '', kind = 'live', voice = null, drums = false } = {}) {
    Object.assign(this, { id, name, kind, voice, drums });
    this.window = { c: 64, s: 50 };        // the pitches this area shows: center and span
    this.windowGoal = { c: 64, s: 50 };
    this.recent = [];                      // [time, note]
    this.lastAt = -99;
    this.slot = 0;                         // which area, 0…MAX_AREAS−1
    this.box = this.goal = null;           // where the area is and where it is gliding to, set by the scene
    this.show = 0;                         // 0…1, fading in and out
    this.gone = false;
    for (const k of ['bend', 'mod', 'pressure']) this[k] = this[k + 'Goal'] = 0;
    this.storm = 0;
  }

  focus(center, span) { this.windowGoal = { c: center, s: span }; }

  hear(note, t) { this.recent.push([t, note]); this.lastAt = t; }

  /** Pitch → −1…1 across the area; the extremes are gently compressed. */
  across(note) {
    const x = (note - this.window.c) / (this.window.s / 2);
    return Math.abs(x) < 0.75 ? x : Math.sign(x) * (0.75 + 0.27 * Math.tanh((Math.abs(x) - 0.75) / 0.3));
  }
  noteAt(x) { return this.window.c + x * this.window.s / 2; }

  /** Zoom to the pitches of the last little while. */
  frame(t) {
    this.recent = this.recent.filter(([at]) => t - at < 24);
    if (this.recent.length < 6) return;
    const ns = this.recent.map(r => r[1]), lo = Math.min(...ns), hi = Math.max(...ns);
    this.focus((lo + hi) / 2, Math.max(this.drums ? 14 : 30, hi - lo + 8));
  }
}

export class Ensemble extends EventTarget {
  constructor() { super(); this.list = []; }

  get(id) { return this.list.find(p => p.id === id); }

  join(id, meta) {
    let p = this.get(id);
    if (p) return p;
    p = new Part(id, meta);
    this.list.push(p);
    this.settle();
    return p;
  }

  leave(which) {
    const out = this.list.filter(which);
    if (!out.length) return out;
    for (const p of out) p.gone = true;
    this.list = this.list.filter(p => !p.gone);
    this.settle();
    return out;
  }

  /** Beyond eight instruments, areas are shared. */
  settle() {
    this.list.forEach((p, i) => { p.slot = i % MAX_AREAS; });
    this.dispatchEvent(new Event('change'));
  }
}

/**
 * Decides whether the channels of one MIDI device are separate instruments.
 * They usually are (a split keyboard, a groovebox). But expressive controllers
 * (MPE) put every finger on its own channel; those are one instrument.
 */
export class Channels {
  constructor(merged = null) {
    this.choice = merged;                  // true | false once the player decides, null = judge by ear
    this.mpe = false;
    this.primed = new Set();               // channels that were tuned before their first note
    this.played = new Set();
    this.rpn = null;
  }

  get merged() { return this.choice ?? this.mpe; }

  /** The part this event belongs to: a channel number, or 'all'. */
  hear(e) {
    const { ch } = e;
    if (e.type === 'cc') {
      if (e.num === 101) this.rpn = [e.raw, null];
      else if (e.num === 100 && this.rpn) this.rpn[1] = e.raw;
      // The standard's own announcement: registered parameter 6, "MPE zone of n channels".
      else if (e.num === 6 && this.rpn?.[0] === 0 && this.rpn[1] === 6 && (ch === 0 || ch === 15)) this.mpe = e.raw > 0;
    }
    if ((e.type === 'bend' || e.type === 'timbre' || e.type === 'pressure') && !this.played.has(ch)) this.primed.add(ch);
    if (e.type === 'on') {
      this.played.add(ch);
      // Setting up each new channel just before its first note is how MPE keyboards behave.
      if ([...this.played].filter(c => this.primed.has(c)).length >= 3) this.mpe = true;
    }
    return ch === 9 && !this.merged ? 9 : this.merged ? 'all' : ch;
  }
}

// General MIDI program names, for naming the parts of a MIDI file.
const GM = `Piano|Bright piano|Electric grand|Honky-tonk|Electric piano|Electric piano|Harpsichord|Clavinet
Celesta|Glockenspiel|Music box|Vibraphone|Marimba|Xylophone|Tubular bells|Dulcimer
Organ|Organ|Rock organ|Church organ|Reed organ|Accordion|Harmonica|Bandoneon
Nylon guitar|Steel guitar|Jazz guitar|Clean guitar|Muted guitar|Overdriven guitar|Distorted guitar|Guitar harmonics
Double bass|Bass|Picked bass|Fretless bass|Slap bass|Slap bass|Synth bass|Synth bass
Violin|Viola|Cello|Contrabass|Tremolo strings|Pizzicato|Harp|Timpani
Strings|Slow strings|Synth strings|Synth strings|Choir|Voices|Synth voice|Orchestra hit
Trumpet|Trombone|Tuba|Muted trumpet|Horn|Brass|Synth brass|Synth brass
Soprano sax|Alto sax|Tenor sax|Baritone sax|Oboe|English horn|Bassoon|Clarinet
Piccolo|Flute|Recorder|Pan flute|Bottle|Shakuhachi|Whistle|Ocarina
Square lead|Saw lead|Calliope|Chiff lead|Charang|Voice lead|Fifths lead|Bass lead
New age pad|Warm pad|Polysynth|Choir pad|Bowed pad|Metallic pad|Halo pad|Sweep pad
Rain|Soundtrack|Crystal|Atmosphere|Brightness|Goblins|Echoes|Sci-fi
Sitar|Banjo|Shamisen|Koto|Kalimba|Bagpipe|Fiddle|Shanai
Tinkle bell|Agogo|Steel drums|Woodblock|Taiko|Melodic tom|Synth drum|Reverse cymbal
Fret noise|Breath|Seashore|Bird|Telephone|Helicopter|Applause|Gunshot`.split(/[|\n]/);

export const programName = n => GM[n] ?? 'Instrument';

/** The built-in voice closest to a General MIDI program. */
export function voiceFor(n) {
  if (n < 8) return 'felt';
  if (n < 16 || n === 98 || n === 108 || n === 112) return 'glass';
  if (n < 24) return 'choir';
  if (n < 32 || n === 45 || n === 46 || (n > 103 && n < 109)) return 'harp';
  if (n < 40) return 'felt';
  return n < 96 ? 'choir' : 'felt';
}
