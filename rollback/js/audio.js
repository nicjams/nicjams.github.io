// audio.js — small synthesized sound effects. Nothing is loaded from disk.

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('rollback.muted') === '1'; } catch (e) {}
  }

  // Browsers only allow audio after a gesture; call this from one.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('rollback.muted', m ? '1' : '0'); } catch (e) {}
  }

  tone(freq, { type = 'sine', dur = 0.12, vol = 0.2, at = 0, slide = 0 } = {}) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur = 0.05, vol = 0.15, freq = 2500) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.ceil(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  shoot() { this.noise(0.05, 0.25, 3200); this.tone(880, { dur: 0.07, vol: 0.06, slide: 0.55 }); }
  swap() { this.tone(660, { dur: 0.04, vol: 0.08, type: 'triangle' }); this.tone(990, { dur: 0.04, vol: 0.06, type: 'triangle', at: 0.04 }); }
  land() { this.noise(0.03, 0.22, 1800); this.tone(240, { dur: 0.05, vol: 0.08, type: 'triangle' }); }
  clack() { this.noise(0.05, 0.35, 1200); }

  pop(n, combo) {
    const root = 392 * 2 ** (Math.min(combo, 6) * 2 / 12);
    const notes = Math.min(5, n);
    for (let i = 0; i < notes; i++) {
      this.tone(root * 2 ** (PENTA[i + Math.min(combo, 4)] / 12), { type: 'triangle', dur: 0.16, vol: 0.12, at: i * 0.035 });
    }
    this.noise(0.08, 0.12, 5000);
  }

  bounce() { this.tone(1320, { type: 'triangle', dur: 0.06, vol: 0.08 }); this.noise(0.02, 0.12, 4000); }
  portal() { this.tone(220, { type: 'sine', dur: 0.25, vol: 0.12, slide: 4 }); this.tone(440, { type: 'triangle', dur: 0.2, vol: 0.05, slide: 3, at: 0.03 }); }
  gem() { [0, 7, 12, 19].forEach((s, i) => this.tone(1046 * 2 ** (s / 12), { type: 'triangle', dur: 0.12, vol: 0.08, at: i * 0.04 })); }
  thud() { this.noise(0.08, 0.3, 500); this.tone(130, { dur: 0.1, vol: 0.12, slide: 0.6 }); }
  power() { this.tone(330, { type: 'sawtooth', dur: 0.35, vol: 0.05, slide: 3 }); this.tone(660, { type: 'triangle', dur: 0.3, vol: 0.08, slide: 2, at: 0.05 }); }
  boom() { this.noise(0.35, 0.5, 300); this.tone(110, { dur: 0.35, vol: 0.2, slide: 0.4 }); }
  lose() { [0, 1, 2, 3].forEach((i) => this.tone(330 * 2 ** (-i * 3 / 12), { type: 'sawtooth', dur: 0.3, vol: 0.05, at: i * 0.16 })); }
  clear() { [0, 4, 7, 12, 16].forEach((s, i) => this.tone(523 * 2 ** (s / 12), { type: 'triangle', dur: 0.3, vol: 0.12, at: i * 0.08 })); }
}
