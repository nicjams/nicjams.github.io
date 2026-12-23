// The built-in instrument. Struck sounds are modal synthesis: each note is a
// sum of decaying partials, computed once into a buffer. The choir is live
// oscillators, so it can hold forever.

export const VOICES = {
  felt: { name: 'Felt piano', gain: 1 },
  glass: { name: 'Glass bells', gain: 1.25 },
  harp: { name: 'Harp', gain: 0.7 },
  choir: { name: 'Choir', gain: 1.0 },
};

const RATE = 44100;
const STEP = 4;             // one rendered buffer per this many semitones
const hz = m => 440 * 2 ** ((m - 69) / 12);

function partials(voice, f0) {
  const out = [];
  if (voice === 'glass') {
    [[1, 1, 1], [2.0, 0.42, 0.75], [3.01, 0.2, 0.42], [4.17, 0.16, 0.3], [5.43, 0.09, 0.2], [6.79, 0.07, 0.13], [8.21, 0.04, 0.09]]
      .forEach(([r, a, d]) => out.push({ f: f0 * r, a, d: d * 3.4 * (440 / f0) ** 0.35 }));
    return out;
  }
  const harp = voice === 'harp';
  const B = harp ? 5e-5 : 2.2e-4 * (f0 / 262) ** 1.1;
  const long = (harp ? 2.1 : 4.2) * (262 / f0) ** 0.55;
  for (let n = 1; n <= 28; n++) {
    const f = n * f0 * Math.sqrt(1 + B * n * n);
    if (f > 11000) break;
    const strike = Math.abs(Math.sin(Math.PI * n * (harp ? 0.36 : 0.125))) + 0.04;
    const a = strike / n ** (harp ? 1.15 : 0.95) * Math.exp(-f / (harp ? 5200 : 2300));
    out.push({ f, a, d: long / (1 + (harp ? 0.42 : 0.2) * (n - 1)) });
  }
  return out;
}

function render(voice, midi) {
  const f0 = hz(midi), ps = partials(voice, f0);
  const seconds = Math.min(7, Math.max(1.6, 4.2 * Math.max(...ps.map(p => p.d)) * 0.62));
  const N = Math.floor(seconds * RATE), out = new Float32Array(N);
  const piano = voice === 'felt';
  for (const p of ps) {
    // Two slightly detuned strings give the slow bloom and beating of a real one.
    for (const [cents, gain, slow] of piano ? [[-0.7, 0.6, 1.5], [0.8, 0.5, 0.55]] : [[0, 1, 1]]) {
      const w = 2 * Math.PI * p.f * 2 ** (cents / 1200) / RATE, c = 2 * Math.cos(w);
      const decay = Math.exp(-1 / (p.d * slow * RATE));
      let y1 = -Math.sin(w), y2 = -Math.sin(2 * w), env = p.a * gain;
      for (let i = 0; i < N && env > 1e-6; i++) {
        const y = c * y1 - y2; y2 = y1; y1 = y;
        out[i] += y * env;
        env *= decay;
      }
    }
  }
  if (piano) {
    let lp = 0, g = 0.5;
    for (let i = 0; i < 2600; i++) { lp += 0.045 * (Math.random() * 2 - 1 - lp); out[i] += lp * g; g *= 0.9985; }
  }
  const attack = Math.floor(RATE * (piano ? 0.004 : voice === 'glass' ? 0.003 : 0.0012)), fade = Math.floor(RATE * 0.25);
  let peak = 0;
  for (let i = 0; i < N; i++) {
    if (i < attack) out[i] *= i / attack;
    if (i > N - fade) out[i] *= (N - i) / fade;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < N; i++) out[i] /= peak || 1;
  const buf = new AudioBuffer({ length: N, numberOfChannels: 1, sampleRate: RATE });
  buf.copyToChannel(out, 0);
  return buf;
}

export class Synth {
  constructor() {
    this.voice = 'felt';
    this.level = 0.8;
    this.cache = new Map();
    this.live = new Map();     // source:note → sounding voice
    this.held = new Map();     // source → voices kept by the pedal
    this.pedals = new Map();
    this.bends = new Map();    // source → −1…1
    this.voiceOf = () => null; // source → a voice of its own, or null for the chosen one
  }

  get running() { return this.ctx?.state === 'running'; }

  /** Must first be called from a click or key press. */
  unlock() {
    if (!this.ctx) this.build();
    if (this.ctx.state !== 'running') return this.ctx.resume();
  }

  build() {
    const c = this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = new GainNode(c, { gain: this.level });
    const limiter = new DynamicsCompressorNode(c, { threshold: -12, knee: 10, ratio: 8, attack: 0.003, release: 0.25 });
    this.bus = new GainNode(c, { gain: 0.8 });
    const wet = new GainNode(c, { gain: 0.34 }), reverb = new ConvolverNode(c, { buffer: this.lakeside() });
    this.bus.connect(this.master);
    this.bus.connect(wet).connect(reverb).connect(this.master);
    this.master.connect(limiter).connect(c.destination);
    this.warm();
  }

  /** A long, dark reverb: water, open air, hills on the far side. */
  lakeside() {
    const c = this.ctx, n = Math.floor(c.sampleRate * 4.6), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / c.sampleRate, cut = 0.05 + 0.5 * Math.exp(-t * 1.5);
        lp += cut * (Math.random() * 2 - 1 - lp);
        d[i] = lp * Math.exp(-t * 1.35) * Math.min(1, t / 0.025);
      }
    }
    return b;
  }

  setLevel(v) { this.level = v; this.master?.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03); }
  setVoice(v) { this.voice = v; this.warm(); }

  sample(voice, midi) {
    const root = Math.round(midi / STEP) * STEP, id = voice + root;
    if (!this.cache.has(id)) this.cache.set(id, render(voice, root));
    return { buffer: this.cache.get(id), root };
  }

  /** Render the notes ahead of time, a few milliseconds of work at a time. */
  warm(extra = this.extra ?? []) {
    clearTimeout(this.warming);
    this.extra = extra;
    if (!this.ctx) return;
    const order = [];
    for (let d = 0; d <= 48; d += STEP) for (const v of new Set([this.voice, ...extra])) if (v && v !== 'choir') order.push([v, 60 + d], [v, 60 - d]);
    const next = () => {
      const x = order.shift();
      if (!x) return;
      if (x[1] >= 20 && x[1] <= 108) this.sample(...x);
      this.warming = setTimeout(next, 30);
    };
    next();
  }

  play(e, source, delay = 0) {
    if (!this.running) return;
    const t = this.ctx.currentTime + Math.max(0, delay);
    if (e.type === 'on' && e.ch === 9) this.drum(e.note, e.vel, t);
    else if (e.type === 'on') this.on(e.note, e.vel, source, t);
    else if (e.type === 'off' && e.ch !== 9) this.off(e.note, source, t);
    else if (e.type === 'pedal') this.pedal(e.value >= 0.5, source, t);
    else if (e.type === 'bend') this.setBend(e.value, source, t);
  }

  on(note, vel, source, t) {
    const id = source + ':' + note, c = this.ctx, voice = this.voiceOf(source) ?? this.voice, bend = this.bends.get(source) ?? 0;
    const old = this.live.get(id);
    if (old) this.release(old, t, 0.05);
    // Striking a string again under the pedal replaces its old sound instead of piling up.
    for (const h of this.held.get(source) ?? []) if (h.note === note) { this.held.get(source).delete(h); this.release(h, t, 0.08); }
    const f = hz(note), pan = new StereoPannerNode(c, { pan: Math.max(-0.7, Math.min(0.7, (note - 62) / 45)) });
    const amp = new GainNode(c, { gain: 0 });
    let v;
    if (voice === 'choir') {
      const lp = new BiquadFilterNode(c, { type: 'lowpass', frequency: 380 + vel * 1500 + f, Q: 0.4 });
      const nodes = [-7, 5, 0].map((cents, i) => {
        const o = new OscillatorNode(c, { type: i < 2 ? 'sawtooth' : 'sine', frequency: f, detune: cents + bend * 200 });
        const g = new GainNode(c, { gain: i < 2 ? 0.16 : 0.4 });
        const lfo = new OscillatorNode(c, { frequency: 4.4 + i * 0.5 }), depth = new GainNode(c, { gain: 3.5 });
        lfo.connect(depth).connect(o.detune);
        o.connect(g).connect(lp);
        o.start(t); lfo.start(t);
        o.lfo = lfo; o.cents = cents;
        return o;
      });
      lp.connect(amp);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.16 + 0.5 * vel, t + 0.28 - 0.2 * vel);
      v = { nodes, amp, tail: 0.5 };
    } else {
      const { buffer, root } = this.sample(voice, note);
      const src = new AudioBufferSourceNode(c, { buffer, playbackRate: 2 ** ((note - root) / 12) });
      const lp = new BiquadFilterNode(c, { type: 'lowpass', frequency: Math.min(16000, 500 + f * 1.5 + 9000 * vel ** 1.8), Q: 0.2 });
      src.connect(lp).connect(amp);
      amp.gain.setValueAtTime(0.06 + 0.94 * vel ** 1.5, t);
      src.start(t);
      src.rate = 2 ** ((note - root) / 12);
      if (bend) src.playbackRate.value = src.rate * 2 ** (bend / 6);
      v = { nodes: [src], amp, tail: voice === 'felt' ? 0.13 : 0.5 };
    }
    pan.connect(this.bus);
    amp.connect(new GainNode(c, { gain: VOICES[voice].gain })).connect(pan);
    v.start = t; v.note = note;
    this.live.set(id, v);
    const end = v.nodes[0];
    end.onended = () => { if (this.live.get(id) === v) this.live.delete(id); pan.disconnect(); };
  }

  off(note, source, t) {
    const id = source + ':' + note, v = this.live.get(id);
    if (!v) return;
    this.live.delete(id);
    if (this.pedals.get(source)) {
      if (!this.held.has(source)) this.held.set(source, new Set());
      this.held.get(source).add(v);
    } else this.release(v, t);
  }

  release(v, t, tail = v.tail) {
    if (v.done) return;
    v.done = true;
    t = Math.max(t, v.start + 0.01);
    v.amp.gain.cancelScheduledValues(t);
    if (v.nodes.length > 1) v.amp.gain.setTargetAtTime(0, t, tail);
    else v.amp.gain.setTargetAtTime(0, t, tail);
    for (const n of v.nodes) { n.stop(t + tail * 8); n.lfo?.stop(t + tail * 8); }
  }

  pedal(down, source, t) {
    this.pedals.set(source, down);
    if (down) return;
    for (const v of this.held.get(source) ?? []) this.release(v, t);
    this.held.delete(source);
  }

  setBend(x, source, t) {
    this.bends.set(source, x);
    const all = [...[...this.live].filter(([id]) => id.startsWith(source + ':')).map(([, v]) => v), ...(this.held.get(source) ?? [])];
    for (const v of all) for (const n of v.nodes) {
      if (n.playbackRate) n.playbackRate.setTargetAtTime(n.rate * 2 ** (x / 6), t, 0.01);
      else n.detune.setTargetAtTime(n.cents + x * 200, t, 0.01);
    }
  }

  /** Silence a source and everything under it: 'piece' also stops 'piece:2'. */
  releaseSource(source) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [id, v] of this.live) if (id.startsWith(source + ':')) { this.live.delete(id); v.start > t ? this.release(v, v.start, 0.01) : this.release(v, t, 0.12); }
    for (const s of [...this.pedals.keys()]) if (s === source || s.startsWith(source + ':')) this.pedal(false, s, t);
  }

  drum(note, vel, t) {
    const c = this.ctx, low = note <= 36 || note === 41 || note === 43 || note === 45;
    const g = new GainNode(c, { gain: vel * 0.7 });
    g.connect(this.bus);
    if (low) {
      const o = new OscillatorNode(c, { frequency: 130 });
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
      g.gain.setValueAtTime(vel * 0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      o.connect(g); o.start(t); o.stop(t + 0.42);
    } else {
      const n = Math.floor(c.sampleRate * 0.25), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const bright = note >= 42, s = new AudioBufferSourceNode(c, { buffer: b });
      const hp = new BiquadFilterNode(c, { type: bright ? 'highpass' : 'bandpass', frequency: bright ? 7500 : 1700, Q: 0.6 });
      g.gain.setValueAtTime(vel * (bright ? 0.16 : 0.5), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (bright ? 0.07 : 0.2));
      s.connect(hp).connect(g); s.start(t);
    }
  }
}
