// Small synthesized sound set: clicks, building, coins, chain-lift clacks, screams and park ambience.

let ctx = null, master = null, amb = null, ambGain = null, noiseBuf = null;
let muted = false;
try { muted = localStorage.getItem('coasterPark.muted') === '1'; } catch { /* storage blocked */ }

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.7;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // crowd murmur: looped noise through a soft band-pass, level follows the guest count
  amb = ctx.createBufferSource();
  amb.buffer = noiseBuf; amb.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
  ambGain = ctx.createGain(); ambGain.gain.value = 0;
  amb.connect(bp); bp.connect(lp); lp.connect(ambGain); ambGain.connect(master);
  amb.start();
}

export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('coasterPark.muted', m ? '1' : '0'); } catch { /* ignore */ }
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.05);
}

const now = () => ctx.currentTime;

function env(g, t, a, peak, dcy) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
}

function tone(freq, dur, type = 'sine', vol = 0.2, when = 0) {
  if (!ctx || muted) return;
  const t = now() + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  env(g, t, 0.005, vol, dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
  return o;
}

function noise(dur, freq, q, vol, when = 0, type = 'bandpass') {
  if (!ctx || muted) return;
  const t = now() + when;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  env(g, t, 0.004, vol, dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

export const sfx = {
  click() { tone(1800, 0.03, 'triangle', 0.05); },
  soft() { tone(900, 0.05, 'sine', 0.05); },
  build() { noise(0.12, 380, 0.8, 0.25); tone(140, 0.12, 'sine', 0.18); },
  path() { noise(0.06, 900, 1.2, 0.08); },
  demolish() { noise(0.35, 260, 0.6, 0.35); noise(0.2, 1200, 0.7, 0.12, 0.05); },
  error() { tone(220, 0.12, 'square', 0.05); tone(180, 0.15, 'square', 0.05, 0.08); },
  coin() { tone(1319, 0.08, 'triangle', 0.06); tone(1760, 0.14, 'triangle', 0.06, 0.06); },
  open() { tone(660, 0.1, 'triangle', 0.08); tone(880, 0.1, 'triangle', 0.08, 0.09); tone(1320, 0.18, 'triangle', 0.08, 0.18); },
  notify(kind) { if (kind === 'bad') { tone(523, 0.12, 'sine', 0.07); tone(392, 0.2, 'sine', 0.07, 0.11); } else { tone(784, 0.1, 'sine', 0.06); tone(1047, 0.16, 'sine', 0.06, 0.1); } },
  clack(vol = 0.1) { noise(0.025, 2400, 3, vol); },
  scream(vol = 0.3) {
    if (!ctx || muted || vol < 0.02) return;
    // a few voices: saw through two formant filters, gliding pitch with vibrato
    const n = 2 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const t = now() + Math.random() * 0.15;
      const dur = 0.9 + Math.random() * 0.7;
      const base = 520 + Math.random() * 380;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * 0.8, t);
      o.frequency.linearRampToValueAtTime(base * 1.25, t + 0.15);
      o.frequency.exponentialRampToValueAtTime(base * 0.75, t + dur);
      const vib = ctx.createOscillator(); vib.frequency.value = 6 + Math.random() * 3;
      const vg = ctx.createGain(); vg.gain.value = base * 0.03;
      vib.connect(vg); vg.connect(o.frequency);
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 900; f1.Q.value = 5;
      const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1500; f2.Q.value = 6;
      const g = ctx.createGain();
      env(g, t, 0.06, vol * 0.25 / n, dur);
      o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g); g.connect(master);
      o.start(t); vib.start(t); o.stop(t + dur + 0.1); vib.stop(t + dur + 0.1);
    }
  },
  bird() {
    if (!ctx || muted) return;
    const t = now();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    const f = 2600 + Math.random() * 1400;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.06);
    o.frequency.exponentialRampToValueAtTime(f * 0.9, t + 0.12);
    env(g, t, 0.01, 0.025, 0.13);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.2);
  },
};

let wind = null;
export function setWind(level) {
  if (!ctx) return;
  if (!wind) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); src.start();
    wind = { g, f };
  }
  const t = ctx.currentTime;
  wind.g.gain.setTargetAtTime(muted ? 0 : level * level * 0.3, t, 0.15);
  wind.f.frequency.setTargetAtTime(500 + level * 1400, t, 0.2);
}

export function setAmbience(level) {
  if (!ctx || !ambGain) return;
  ambGain.gain.setTargetAtTime(muted ? 0 : Math.min(0.22, level), ctx.currentTime, 0.5);
}
