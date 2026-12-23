// Plays event lists. Sound is scheduled slightly ahead on the audio clock;
// the same events are queued so the picture lands exactly with the sound.

const AHEAD = 0.14;

export class Player extends EventTarget {
  /** perform(event, source): visuals and harmony. synth: schedules sound. now(): seconds. */
  constructor({ perform, synth, now }) {
    super();
    Object.assign(this, { perform, synth, now });
    this.queue = [];
    this.playing = false;
    this.piece = null;
    this.echoes = [];
    this.sounding = new Map();   // source/note → [note, source]
    this.sources = new Set();    // every instrument the piece has used so far
    setInterval(() => this.pump(), 25);
  }

  start(piece, data) {
    this.stop();
    this.piece = piece;
    this.data = data;
    this.events = data.events ?? [];
    this.i = 0;
    this.base = this.now() + 0.25;
    this.chunkEnd = 0;
    this.playing = true;
    this.changed();
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.at = this.now() - this.base;
    this.silence();
    this.changed();
  }

  resume() {
    if (this.playing || !this.data) return;
    this.base = this.now() - this.at + 0.05;
    // Anything already scheduled past the pause point is played again.
    while (this.i > 0 && this.events[this.i - 1].t > this.at) this.i--;
    this.playing = true;
    this.changed();
  }

  stop() { this.playing = false; this.data = null; this.silence(); this.changed(); }

  silence() {
    this.queue = this.queue.filter(q => !q.source.startsWith('piece:'));
    this.synth.releaseSource('piece');
    for (const [note, source] of this.sounding.values()) this.perform({ type: 'off', note }, source);
    this.sounding.clear();
    for (const source of this.sources) for (const type of ['pedal', 'bend', 'mod']) this.perform({ type, value: 0 }, source);
    this.sources.clear();
  }

  /** Play a remembered phrase once, over whatever else is happening. */
  echo(phrase, onStart, onNote) {
    const t0 = this.now() + 0.05, id = 'echo' + Math.random().toString(36).slice(2, 7);
    onStart?.(id);
    for (const n of phrase.notes) {
      const dur = Math.max(0.12, n.dur ?? 0.4);
      this.echoes.push({ t: t0 + n.t, source: id, e: { type: 'on', note: n.note, vel: n.vel }, onNote: () => onNote?.(n) });
      this.echoes.push({ t: t0 + n.t + dur, source: id, e: { type: 'off', note: n.note } });
    }
    this.echoes.sort((a, b) => a.t - b.t);
  }

  get progress() {
    if (!this.data?.duration) return null;
    const t = this.playing ? this.now() - this.base : this.at;
    return Math.max(0, Math.min(1, t / this.data.duration));
  }

  pump() {
    const now = this.now();
    while (this.echoes.length && this.echoes[0].t < now + AHEAD) {
      const x = this.echoes.shift();
      this.synth.play(x.e, x.source, x.t - now);
      this.queue.push(x);
    }
    if (!this.playing) return;
    if (this.data.next && this.base + this.chunkEnd < now + 1) {
      const { events, length } = this.data.next();
      this.events = this.events.slice(this.i).concat(events.map(e => ({ ...e, t: e.t + this.chunkEnd })));
      this.i = 0;
      this.chunkEnd += length;
    }
    while (this.i < this.events.length && this.base + this.events[this.i].t < now + AHEAD) {
      const e = this.events[this.i++], t = this.base + e.t;
      if (t < now - 1 && e.type === 'on') continue;  // the tab was asleep; skip ahead quietly
      const source = 'piece:' + (e.part ?? 0);
      this.sources.add(source);
      this.synth.play(e, source, t - now);
      this.queue.push({ t, e, source });
    }
    if (!this.data.next && now - this.base > this.data.duration) {
      this.playing = false;
      this.data = null;
      this.changed();
      this.dispatchEvent(new Event('ended'));
    }
  }

  /** Called every frame: release the visual events whose moment has come. */
  frame() {
    const now = this.now();
    if (!this.queue.length) return;
    this.queue.sort((a, b) => a.t - b.t);
    while (this.queue.length && this.queue[0].t <= now + 0.008) {
      const { e, source, t, onNote } = this.queue.shift();
      if (e.type === 'on' && now - t > 0.7) continue;
      if (source.startsWith('piece:')) { if (e.type === 'on') this.sounding.set(source + '/' + e.note, [e.note, source]); else if (e.type === 'off') this.sounding.delete(source + '/' + e.note); }
      this.perform(e, source);
      onNote?.();
    }
  }

  changed() { this.dispatchEvent(new Event('change')); }
}
