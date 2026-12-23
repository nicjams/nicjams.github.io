// Marbled Paper. Ink dropped on still water, as in Japanese suminagashi: each
// drop pushes everything around it outward without changing any area,
//     P → C + (P − C) √(1 + r² / |P − C|²),
// so earlier drops are squeezed into rings and veins but never mixed. Combs and
// swirls are exact maps too. The picture is not simulated: every pixel is
// followed backward through every drop, so the edges stay perfectly sharp.

import { FULL, program, texture, hdr, into, bind, fill } from '../gl.js';
import { NOISE } from '../sky.js';
import { grid, under } from '../world.js';

const MAX = 128, KEEP = 40, BAKE = 26;     // room for steps; how many to follow live; how many to bake at once
const DROP = 0, COMB = 1, SWIRL = 2, WAVE = 3;

const SHEET = `#version 300 es
precision highp float; precision highp int; in vec2 uv; out vec4 o;
uniform sampler2D OPS, BASE; uniform int n; uniform vec2 half_; uniform float px, grow, bake, show, seed; uniform vec4 live;
${NOISE}
const vec3 PAPER = vec3(.925, .905, .855);
vec3 trace(vec2 p, out float near){
  float s = 1.; near = 1e3; vec2 q = p;
  // What the wheels are doing right now comes last, so it is undone first.
  p.x -= live.x * .30 * sin(p.y * 2.2 + 1.); p.y -= live.y * .10 * sin(p.x * 5. + live.z * 5.);
  for (int i = n - 1; i >= 0; i--) {
    vec4 a = texelFetch(OPS, ivec2(i, 0), 0); int kind = int(a.w + .5);
    if (kind == ${DROP}) {
      vec2 d = p - a.xy; float l2 = dot(d, d), r2 = a.z * a.z;
      if (r2 < 1e-7) continue;
      near = min(near, abs(sqrt(l2) - a.z) / s);
      if (l2 < r2) { vec4 c = texelFetch(OPS, ivec2(i, 1), 0); if (c.a < .5) return PAPER; 
        // Pigment gathers toward the rim, and settles in grains that flow with the ink.
        float edge = sqrt(l2 / r2); return c.rgb * (1.06 - .30 * smoothstep(.55, 1., edge)) * (.74 + .52 * fbm(p * 13. + a.xy * 9.)); }
      float k = sqrt(1. - r2 / l2); p = a.xy + d * k; s = min(s / k, 60.);
    } else {
      vec4 b = texelFetch(OPS, ivec2(i, 1), 0);
      if (kind == ${COMB}) {       // tines a.y apart, dragged a.x along y (or along x)
        bool side = b.x > .5; float x = side ? p.y : p.x, f = abs(fract((x + a.z) / a.y) - .5) * a.y;
        float dir = b.y > .5 && mod(floor((x + a.z) / a.y), 2.) > .5 ? -1. : 1., m = a.x * dir * .035 / (f + .035);
        if (side) p.x -= m; else p.y -= m; s *= 1. + abs(a.x) * 4.;
      } else if (kind == ${SWIRL}) {
        vec2 d = p - a.xy; float w = -b.x * exp(-dot(d, d) / (a.z * a.z)), cs = cos(w), sn = sin(w); p = a.xy + mat2(cs, sn, -sn, cs) * d; s *= 1. + abs(b.x) * .5;
      } else { if (b.x > .5) p.x -= a.x * sin(p.y * a.y + a.z); else p.y -= a.x * sin(p.x * a.y + a.z); s *= 1. + abs(a.x * a.y) * .5; }
    }
  }
  vec2 t = p / (half_ * 1.25) * .5 + .5;
  return any(lessThan(t, vec2(0))) || any(greaterThan(t, vec2(1))) ? PAPER : texture(BASE, t).rgb;
}
void main(){
  vec2 p = (uv * 2. - 1.) * half_ * grow; float e = 2. * half_.y * grow / px, near;
  vec3 c = trace(p, near);
  // Only pixels near an edge need more than one look.
  if (near < e * .8) { float z; c = (c + trace(p + e * vec2(.36, .20), z) + trace(p + e * vec2(-.36, .20), z) + trace(p + e * vec2(0., -.40), z)) * .25; }
  if (bake > .5) { o = vec4(c, 1); return; }
  float fiber = vn(p * vec2(240., 60.) + seed) + vn(p * vec2(50., 260.) - seed); c *= .985 + .022 * fiber;
  o = vec4(c, 1) * show;
}`;

const TABLE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform vec4 B[8]; uniform float shown[8]; uniform int n; uniform float aspect;
void main(){ vec3 c = vec3(.50, .565, .63); vec2 p = vec2(uv.x * aspect, uv.y);
  for (int i = 0; i < n; i++) { vec2 d = abs(p - B[i].xy - vec2(.004, -.007)) - B[i].zw; float l = length(max(d, 0.)) + min(max(d.x, d.y), 0.); c *= 1. - .42 * shown[i] * smoothstep(.022, -.006, l); }
  o = vec4(c, 1); }`;

/** Light → pigment: the same hue, deeper and drier. */
const inkOf = c => { const y = 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2], k = 0.50 + 0.10 * y; return c.map(v => 0.010 + k * (0.90 * v ** 1.18 + 0.10 * y)); };
const lowness = n => Math.max(0, Math.min(1, (92 - n) / 56));
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export class Paper {
  static grade = { film: 0, bloom: 0 };
  drumArea = true;
  linger = 0.4;

  constructor(world) {
    const { gl } = this.world = world;
    this.gl = gl;
    this.sheet = program(gl, FULL, SHEET);
    this.table = program(gl, FULL, TABLE);
    this.ops = texture(gl, MAX, 2, gl.RGBA32F, gl.RGBA, gl.FLOAT, { filter: gl.NEAREST });
    this.data = new Float32Array(MAX * 8);
    this.sheets = new Map();
  }

  resize() { for (const s of this.sheets.values()) s.stale = true; }

  layout(n, aspect) { return n === 1 ? [{ x: 0.5, y: 0.5, w: 1, h: 1 }] : grid(n, aspect / 0.92, 1.25).map(b => ({ ...b, y: 0.012 + b.y * 0.90, h: b.h * 0.90 })); }

  /** The visible sheet inside its cell, leaving a strip of table around it. */
  face(p) {
    const { aspect } = this.world, b = p.box, gap = p.of > 1 ? 0.016 : 0, foot = p.of > 1 ? 0.034 : 0;
    return { x: b.x, y: b.y - foot / 2, w: Math.max(0.02, b.w - 2 * gap / aspect), h: Math.max(0.02, b.h - 2 * gap - foot) };
  }

  half(p) { const f = this.face(p); return [f.w * this.world.aspect / f.h, 1]; }

  state(p) {
    if (!this.sheets.has(p)) this.sheets.set(p, { list: [], base: null, count: 0, side: 1, seed: Math.random() * 90 });
    return this.sheets.get(p);
  }

  /** Where on its sheet a note lands: pitch across, and a slowly wandering hand up and down. */
  aim(p, note) {
    const st = this.state(p), [hx] = this.half(p), T = this.world.T;
    return [p.across(note) * hx * 0.80, 0.58 * Math.sin(T * 0.23 + p.slot * 2.1) + 0.26 * Math.sin(note * 1.9 + Math.floor(st.count / 5) * 2.4)];
  }
  spot(p, note) { const f = this.face(p), [hx] = this.half(p); return [f.x + p.across(note) * hx * 0.80 / hx * f.w / 2, f.y + f.h * (p.of > 1 ? 0.36 : 0.31)]; }
  caption(p) { const f = this.face(p); return [f.x, f.y + f.h / 2 + 0.006]; }
  hit(sx, sy, areas) {
    const part = under(sx, sy, areas), f = this.face(part), x = (sx - f.x) / f.w * 2, y = (sy - f.y) / f.h * 2;
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return null;
    this.finger = { part, at: [x * this.half(part)[0], -y], t: this.world.T };
    return { part, note: part.noteAt(x / 0.80), force: 0.35 + 0.4 * (1 - Math.abs(y)) };
  }

  noteOn(n) {
    const { part: p, vel, note } = n, st = this.state(p), k = Math.min(1, 0.55 + 0.45 * this.half(p)[0]);
    st.count++;
    if (n.drum) {
      // A flick of the brush: a spray of small drops.
      const [hx] = this.half(p), at = [(Math.random() * 2 - 1) * hx * 0.8, (Math.random() * 2 - 1) * 0.8], ink = { low: [0.035, 0.065, 0.15], mid: [0.62, 0.17, 0.06], bright: [0.20, 0.33, 0.42] }[n.drum];
      const many = n.drum === 'low' ? 1 : n.drum === 'mid' ? 5 : 2;
      for (let i = 0; i < many; i++) st.list.push({ kind: DROP, x: at[0] + (many > 1 ? (Math.random() - 0.5) * 0.7 : 0), y: at[1] + (many > 1 ? (Math.random() - 0.5) * 0.7 : 0), R: (n.drum === 'low' ? 0.24 : 0.045 + 0.05 * Math.random()) * (0.5 + vel) * k, age: 0, ink, a: 1, rate: 9 });
      if (n.drum === 'low') st.list.push({ kind: DROP, x: at[0], y: at[1], R: 0.17 * (0.5 + vel) * k, age: -0.1, ink, a: 0, rate: 7 });
      return;
    }
    const touch = this.finger && this.finger.part === p && this.world.T - this.finger.t < 0.05 ? this.finger.at : null;
    const [x, y] = touch ?? this.aim(p, note), ink = inkOf(this.world.palette.of(note));
    n.drop = { kind: DROP, x, y, R: (0.10 + 0.20 * lowness(note)) * (0.55 + 0.75 * vel) * k, age: 0, ink, a: 1, rate: 5, held: true };
    n.ring = { R: n.drop.R, at: 0.38, clear: true };
    st.list.push(n.drop);
  }

  /** Letting go leaves a drop of clear water in the middle, which turns the ink into a ring. */
  noteOff(n) {
    if (!n.drop) return;
    n.drop.held = false;
    if (n.ring.clear) this.ripple(n);
  }

  /** While a note is held, ink and clear water take turns at its center, ring inside ring. */
  ripple(n) {
    const { drop, ring } = n;
    ring.R *= ring.clear ? 0.80 : 0.74;
    this.state(n.part).list.push({ kind: DROP, x: drop.x, y: drop.y, R: ring.R, age: 0, a: ring.clear ? 0 : 1, ink: ring.clear ? [0, 0, 0] : drop.ink, rate: 3.6 });
    ring.clear = !ring.clear;
    ring.at = n.age + 0.34;
  }

  /** At the end of a phrase the paper is combed, each instrument in its own way. */
  phraseEnd(p) {
    if (p.drums) return;
    const st = this.state(p), [hx] = this.half(p), r = () => Math.random() * 2 - 1, op = (kind, o) => st.list.push({ kind, age: 0, slow: 1.8, ...o });
    st.side *= -1;
    if (p.slot % 4 === 0) for (const k of [-1, 1]) op(SWIRL, { x: k * hx * (0.3 + 0.25 * Math.random()), y: r() * 0.5, R: 0.42 + 0.2 * Math.random(), amount: k * st.side * 2.2 });
    if (p.slot % 4 === 1) op(COMB, { amount: st.side * 0.30, gap: 0.24, phase: Math.random(), across: 0, alternate: 1 });
    if (p.slot % 4 === 2) op(WAVE, { amount: 0.13 * st.side, k: 5.2, phase: Math.random() * 6, across: st.side > 0 ? 1 : 0 });
    if (p.slot % 4 === 3) op(COMB, { amount: st.side * 0.34, gap: 0.30, phase: Math.random(), across: 1, alternate: 0 });
  }

  radius(d) { return d.age <= 0 ? 0 : d.R * Math.sqrt(1 - Math.exp(-d.age * d.rate)) * (1 + (d.swell ?? 0)); }

  update(dt) {
    const { world } = this;
    for (const n of world.notes) if (n.held && n.ring && n.age > n.ring.at && n.ring.R > 0.035) this.ripple(n);
    for (const [p, st] of this.sheets) {
      if (!world.areas.includes(p)) { st.base?.dispose(); this.sheets.delete(p); continue; }
      for (const d of st.list) {
        d.age += dt;
        if (d.held) d.swell = Math.min(0.55, (d.swell ?? 0) + dt * (0.09 + 0.25 * p.pressure));
      }
    }
  }

  write(list) {
    const { gl, data } = this;
    list.forEach((d, i) => {
      const e = d.slow ? ease(d.age / d.slow) : 0;
      if (d.kind === DROP) { data.set([d.x, d.y, this.radius(d), DROP], i * 4); data.set([...d.ink, d.a], (MAX + i) * 4); }
      else if (d.kind === COMB) { data.set([d.amount * e, d.gap, d.phase, COMB], i * 4); data.set([d.across, d.alternate, 0, 0], (MAX + i) * 4); }
      else if (d.kind === SWIRL) { data.set([d.x, d.y, d.R, SWIRL], i * 4); data.set([d.amount * e, 0, 0, 0], (MAX + i) * 4); }
      else { data.set([d.amount * e, d.k, d.phase, WAVE], i * 4); data.set([d.across, 0, 0, 0], (MAX + i) * 4); }
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.ops);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAX, 2, gl.RGBA, gl.FLOAT, data);
    return list.length;
  }

  /** Turn the oldest drops into a picture, so the list never grows without end. */
  bake(p, st, count) {
    const { gl, world: { main } } = this, f = this.face(p), old = st.base;
    const next = hdr(gl, Math.min(4096, Math.max(64, Math.round(f.w * main.w * 1.75))), Math.min(4096, Math.max(64, Math.round(f.h * main.h * 1.75))));
    if (!old) { gl.clearColor(0.925, 0.905, 0.855, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 0); }
    const n = this.write(st.list.slice(0, count));
    into(gl, next);
    this.pass(p, st, n, { grow: 1.25, px: next.h, bake: 1 });
    old?.dispose();
    st.base = next;
    st.list.splice(0, count);
  }

  pass(p, st, n, { grow = 1, px, bake = 0 }) {
    const { gl } = this, u = this.sheet.u, [hx, hy] = this.half(p);
    gl.useProgram(this.sheet.p);
    bind(gl, 0, this.ops, u.OPS); bind(gl, 1, st.base?.tex[0] ?? this.blank, u.BASE);
    gl.uniform1i(u.n, n); gl.uniform2f(u.half_, hx, hy); gl.uniform1f(u.px, px); gl.uniform1f(u.grow, grow); gl.uniform1f(u.bake, bake);
    gl.uniform1f(u.show, p.show); gl.uniform1f(u.seed, st.seed);
    if (bake) gl.uniform4f(u.live, 0, 0, 0, 0); else gl.uniform4f(u.live, p.bend, p.mod + p.storm * 0.25, this.world.T, 0);
    fill(gl);
  }

  draw() {
    const { gl, world } = this, { main, aspect } = world;
    this.blank ??= texture(gl, 1, 1, gl.RGBA32F, gl.RGBA, gl.FLOAT, { filter: gl.NEAREST, data: new Float32Array([0.925, 0.905, 0.855, 1]) });
    for (const p of world.areas) {
      const st = this.state(p);
      if (st.list.length <= KEEP) continue;
      // Only what has stopped moving can be baked, and only from the bottom up.
      let k = 0;
      while (k < st.list.length - 12 && k < BAKE && !st.list[k].held && st.list[k].age > (st.list[k].slow ?? 1.6)) k++;
      if (k >= 12) this.bake(p, st, k);
      while (st.list.length > MAX - 2) { for (const d of st.list.slice(0, BAKE)) { d.held = false; d.age = Math.max(d.age, 3); } this.bake(p, st, BAKE); }
    }

    into(gl, main);
    const few = world.areas.slice(0, 8);
    gl.useProgram(this.table.p);
    const B = new Float32Array(32), S = new Float32Array(8);
    few.forEach((p, i) => { const f = this.face(p); B.set([f.x * aspect, 1 - f.y, f.w * aspect / 2, f.h / 2], i * 4); S[i] = p.of > 1 || few.length > 1 ? p.show : 0; });
    gl.uniform4fv(this.table.u.B, B); gl.uniform1fv(this.table.u.shown, S); gl.uniform1i(this.table.u.n, few.length); gl.uniform1f(this.table.u.aspect, aspect);
    fill(gl);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const p of few) {
      const st = this.state(p), f = this.face(p), n = this.write(st.list), w = Math.round(f.w * main.w), h = Math.round(f.h * main.h);
      gl.viewport(Math.round(f.x * main.w - w / 2), Math.round((1 - f.y) * main.h - h / 2), w, h);
      this.pass(p, st, n, { px: h });
    }
    gl.disable(gl.BLEND);
  }
}
