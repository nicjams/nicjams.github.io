// The stage every scene plays on: who has which area, which notes are sounding,
// and the finishing pass (bloom, tone, grain). What it all looks like is up to
// the scene; see scenes/index.js.

import { FULL, program, hdr, into, bind, fill } from './gl.js';
import { SCENES } from './scenes/index.js';
import { roseFor, groundFor, tension } from '../music/theory.js';

const DOWN = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D S; uniform float first;
void main(){ vec2 e = 1. / vec2(textureSize(S, 0));
  vec3 a = texture(S, uv).rgb * 4.; a += texture(S, uv + e * vec2(1, 1)).rgb + texture(S, uv + e * vec2(-1, 1)).rgb + texture(S, uv + e * vec2(1, -1)).rgb + texture(S, uv + e * vec2(-1, -1)).rgb;
  a /= 8.; if (first > .5) { float l = max(a.r, max(a.g, a.b)); a *= smoothstep(.10, .9, l); a = min(a, vec3(8)); }
  o = vec4(a, 1); }`;
const UPSAMPLE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D S; uniform float k;
void main(){ vec2 e = 1. / vec2(textureSize(S, 0)); vec3 a = vec3(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) a += texture(S, uv + e * vec2(x, y)).rgb * float((2 - abs(x)) * (2 - abs(y)));
  o = vec4(a / 16. * k, 1); }`;
const FINAL = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D S, B; uniform float T, bloom, veil, film; uniform vec3 night;
void main(){
  vec3 c = texture(S, uv).rgb + texture(B, uv).rgb * bloom;
  vec2 v = uv - .5; c *= 1. - .55 * dot(v, v) * mix(.35, 1., film);
  // Dark scenes are lights in the night: roll them off like film. Light ones are printed as they are.
  float l = max(c.r, max(c.g, c.b));
  vec3 hue = c / max(l, 1e-5) * (1. - exp(-l * 1.25)), each = 1. - exp(-c * 1.25);
  vec3 f = max(mix(hue, each, .55) - .012, 0.) * 1.06;
  c = pow(mix(clamp(c, 0., 1.), f, film), vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .45 * film);
  c = mix(night, c, veil);
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(T) * 61., vec2(.06711056, .00583715))));
  o = vec4(c + (n - .5) / 170., 1);
}`;

/** Paint → light: the same hue, purer, so it survives being added to a bright scene. */
export function vivid(c) {
  const m = Math.max(...c, 1e-4), y = 0.3 * c[0] + 0.5 * c[1] + 0.2 * c[2];
  const p = c.map(v => (v / m) ** 1.7), k = Math.min(1.5, 0.42 / Math.max(0.1, 0.3 * p[0] + 0.5 * p[1] + 0.2 * p[2]));
  return p.map(v => v * k * (0.55 + 0.45 * Math.min(1, y / 0.4)));
}

export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

const MAX_NOTES = 96;

export class World {
  constructor(canvas, palette, ensemble) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    for (const x of ['EXT_color_buffer_float', 'OES_texture_float_linear']) gl.getExtension(x);
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('float');
    Object.assign(this, { gl, canvas, palette, ensemble });
    this.vao = gl.createVertexArray();
    this.down = program(gl, FULL, DOWN);
    this.ups = program(gl, FULL, UPSAMPLE);
    this.final = program(gl, FULL, FINAL);
    this.made = new Map();         // scene id → scene; built the first time it is shown
    this.notes = [];               // sounding notes, and ones still fading
    this.areas = [];               // the parts on stage, including ones on their way out
    this.T = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.mood = 0; this.moodGoal = 0;
    this.bend = this.mod = this.storm = 0;
    this.quiet = 0;
    this.pointer = [0, 0]; this.look = [0, 0];
    this.quality = 1; this.slow = 0;
    this.veil = 0; this.next = null;
    this.lake = this.make('lake'); // the sky keeps every phrase, whichever scene is showing
    ensemble.addEventListener('change', () => this.arrange());
  }

  get calm() { return this.still.matches ? 0 : 1; }
  get heavens() { return this.lake.heavens; }

  // ---- scenes ----

  make(id) {
    if (!this.made.has(id)) {
      const s = new (SCENES.find(x => x.id === id).make)(this);
      s.id = id;
      this.made.set(id, s);
      if (this.main) s.resize();
    }
    return this.made.get(id);
  }

  /** Change scene, through a short fade. */
  show(id, now = false) {
    if (!now && this.scene) { this.next = id; return; }
    this.next = null;
    // The old scene won't hear these notes end, so end them there now.
    if (this.scene) for (const n of this.notes) if (n.held && this.stages(n.part)) this.scene.noteOff(n);
    this.scene = this.make(id);
    for (const p of this.areas) p.box = null;
    this.arrange();
    for (const n of this.notes) if (n.held && this.stages(n.part)) this.scene.noteOn(n);
  }

  // ---- layout ----

  resize() {
    const { canvas, gl } = this, cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1;
    const dpr = Math.min(devicePixelRatio || 1, 2), scale = Math.min(dpr, 1.6) * this.quality;
    const w = Math.max(2, Math.round(cw * dpr)), h = Math.max(2, Math.round(ch * dpr));
    const rw = Math.max(2, Math.round(cw * scale)), rh = Math.max(2, Math.round(ch * scale));
    if (canvas.width === w && canvas.height === h && this.main?.w === rw && this.main?.h === rh) return;
    canvas.width = w; canvas.height = h;
    this.main?.dispose(); this.mips?.forEach(m => m.dispose());
    this.main = hdr(gl, rw, rh);
    this.mips = [];
    for (let i = 1, a = rw, b = rh; i <= 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(hdr(gl, a, b)); }
    this.aspect = cw / ch;
    this.css = [cw, ch];
    for (const s of this.made.values()) s.resize();
    this.arrange();
  }

  /** Does this part get an area of its own in the current scene? */
  stages(part) { return !part.drums || this.scene.drumArea; }

  /** Give every instrument an area. Existing ones glide to their new places. */
  arrange() {
    if (!this.scene) return;
    const here = this.ensemble.list.filter(p => this.stages(p));
    if (!here.length) return;
    const n = Math.min(8, here.length), goals = this.scene.layout(n, this.aspect);
    here.forEach((p, i) => { p.slot = i % n; p.of = n; p.goal = goals[p.slot]; p.box ??= { ...p.goal }; });
    for (const p of this.areas) if (p.gone) p.box ??= { ...(p.goal ?? goals[0]) };
    this.areas = [...this.areas.filter(p => p.gone && p.show > 0.02 && this.scene.id !== 'lake'), ...here];
  }

  /** Screen position (0…1, from the top left) where a note of a part lands. */
  spot(part, note) { return part.box ? this.scene.spot(part, note) : null; }
  hit(sx, sy) { return this.scene.hit(sx, sy, this.areas.filter(p => !p.gone && p.box)); }

  // ---- events ----

  noteOn(id, part, note, vel, tonic = 0) {
    this.quiet = 0;
    this.noteOff(id);
    const color = vivid(this.palette.of(note)), held = this.held().map(n => n.note);
    const ground = groundFor(note, held, tonic);
    const n = { id, part, note, vel, color, ground, rose: roseFor(note, ground), held: true, age: 0, age2: 0, energy: vel };
    this.notes.push(n);
    if (this.notes.length > MAX_NOTES) this.notes.splice(this.notes.findIndex(x => !x.held), 1);
    if (this.stages(part)) this.scene.noteOn(n);
    return n;
  }

  noteOff(id) {
    const n = this.notes.find(x => x.id === id && x.held);
    if (!n) return;
    n.held = false; n.age2 = 0;
    this.scene.noteOff(n);
  }

  drum(part, note, vel) {
    this.quiet = 0;
    const low = note <= 36 || note === 41 || note === 43 || note === 45, color = low ? [0.5, 0.65, 1] : note >= 42 ? [0.9, 0.95, 1] : [1, 0.75, 0.4];
    if (!this.scene.drumArea) { this.scene.drum(note, vel, color, low); return; }
    // Elsewhere a drum is a very short note in an area of its own.
    const n = { id: null, part, note, vel, color, ground: note, rose: { k: 0, p: 1, q: 1, turns: 1 }, drum: low ? 'low' : note >= 42 ? 'bright' : 'mid', held: true, age: 0, age2: 0, energy: vel };
    this.notes.push(n);
    this.scene.noteOn(n);
  }

  held() { return this.notes.filter(n => n.held && !n.drum); }

  // ---- each frame ----

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.T += dt; this.quiet += dt;
    this.look = this.look.map((v, k) => damp(v, this.pointer[k] * this.calm, 1.6, dt));
    this.mood = damp(this.mood, this.moodGoal, 0.35, dt);
    this.veil = this.next ? Math.max(0, this.veil - dt * 3.4) : Math.min(1, this.veil + dt * 2.2);
    if (this.next && this.veil === 0) this.show(this.next, true);

    for (const n of this.notes) {
      n.age += dt;
      if (n.drum && n.held && n.age > 0.09) { n.held = false; this.scene.noteOff(n); }
      if (!n.held) n.age2 += dt;
      else n.energy = n.vel * (0.42 + 0.58 * Math.exp(-n.age * 0.5)) * (1 + n.part.pressure * 0.8);
    }
    this.notes = this.notes.filter(n => n.held || n.age2 < this.scene.linger);

    const held = this.held(), top = k => this.ensemble.list.reduce((b, p) => (Math.abs(p[k]) > Math.abs(b) ? p[k] : b), 0);
    for (const p of this.areas) {
      const mine = held.filter(n => n.part === p);
      if (!mine.length) p.pressureGoal = 0;
      p.bend = damp(p.bend, p.bendGoal, 9, dt);
      p.mod = damp(p.mod, p.modGoal, 5, dt);
      p.pressure = damp(p.pressure, p.pressureGoal, 6, dt);
      p.storm = damp(p.storm, Math.min(1.3, tension(mine.map(n => n.note)) * 0.8 + p.mod * 0.6), 1.6, dt);
      p.show = damp(p.show, p.gone ? 0 : 1, 3, dt);
      for (const k of ['c', 's']) p.window[k] = damp(p.window[k], p.windowGoal[k], 1.8, dt);
      if (p.box && p.goal) for (const k in p.goal) p.box[k] = damp(p.box[k], p.goal[k], 3.2, dt);
    }
    if (this.areas.some(p => p.gone && p.show < 0.02)) this.arrange();
    this.bend = top('bend'); this.mod = top('mod');
    this.storm = damp(this.storm, Math.min(1.3, tension(held.map(n => n.note)) * 0.8 + this.mod * 0.6), 1.6, dt);

    this.scene.update(dt);
    if (this.scene !== this.lake) this.lake.sleep(dt);
  }

  render() {
    const { gl, scene } = this, { film, bloom } = scene.constructor.grade;
    gl.bindVertexArray(this.vao);
    scene.draw();

    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);
    let src = this.main.tex[0];
    if (bloom) {
      gl.useProgram(this.down.p);
      this.mips.forEach((m, i) => { into(gl, m); gl.uniform1f(this.down.u.first, i ? 0 : 1); bind(gl, 0, src, this.down.u.S); fill(gl); src = m.tex[0]; });
      gl.useProgram(this.ups.p);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = this.mips.length - 1; i > 0; i--) { into(gl, this.mips[i - 1]); gl.uniform1f(this.ups.u.k, 0.82); bind(gl, 0, this.mips[i].tex[0], this.ups.u.S); fill(gl); }
      gl.disable(gl.BLEND);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.final.p);
    const u = this.final.u;
    bind(gl, 0, this.main.tex[0], u.S); bind(gl, 1, this.mips[0].tex[0], u.B);
    gl.uniform1f(u.T, this.T); gl.uniform1f(u.bloom, bloom); gl.uniform1f(u.film, film);
    gl.uniform1f(u.veil, this.veil * this.veil * (3 - 2 * this.veil));
    gl.uniform3f(u.night, 0.043, 0.078, 0.125);
    fill(gl);
  }

  /**
   * Trade resolution, then detail, for a steady frame rate. A slow frame can also mean
   * a throttled tab, so time the graphics card itself before giving anything up.
   */
  adapt(ms) {
    this.slow = ms > 23 && ms < 400 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow < 45) return;
    this.slow = -240;
    const { gl } = this, px = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    wait();
    const t = performance.now();
    this.render(); wait();
    if (performance.now() - t < 13) return;
    this.slow = 0;
    if (this.quality > 0.62) { this.quality *= 0.84; this.resize(); } else this.scene.lighten?.();
  }

  photograph() { this.veil = 1; this.render(); return new Promise(done => this.canvas.toBlob(done, 'image/png')); }
}

// ---- helpers for scenes ----

/** n equal cells filling the screen, as square as they can be. Centers and sizes in 0…1 of the screen. */
export function grid(n, aspect, shape = 1) {
  let best = null;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), size = Math.min(aspect / cols / shape, 1 / rows) * (1 - 0.02 * (cols * rows - n));
    if (!best || size > best.size) best = { cols, rows, size };
  }
  const { cols, rows } = best;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols), m = r === rows - 1 ? n - cols * (rows - 1) : cols;
    return { x: ((i % cols) + 0.5 + (cols - m) / 2) / cols, y: (r + 0.5) / rows, w: 1 / cols, h: 1 / rows };
  });
}

/** The cell under a point, or the nearest one. */
export function under(sx, sy, areas) {
  let best = null;
  for (const p of areas) {
    const d = Math.max(Math.abs(sx - p.box.x) / p.box.w, Math.abs(sy - p.box.y) / p.box.h);
    if (!best || d < best.d) best = { d, p };
  }
  return best?.p ?? null;
}
