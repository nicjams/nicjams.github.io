// Evening Lake. Notes drop into the water, open as shapes of light, and leave
// for the sky. Several instruments share one lake: each has its own stretch of
// water, its own kind of light, and its own part of the sky.

import { FULL, program, hdr, into, bind, fill, perspective, lookFrom, mul, project } from '../gl.js';
import { Water, LAKE } from '../water.js';
import { Dust, SLOTS } from '../dust.js';
import { Sky, LANDSCAPE } from '../sky.js';
import { Heavens } from '../heavens.js';
import { damp } from '../world.js';

const RAY = `uniform vec3 eye, R, U, F; uniform vec2 tanv;
vec3 ray(vec2 uv){ vec2 p = uv * 2. - 1.; return normalize(F + R * p.x * tanv.x + U * p.y * tanv.y); }`;

const BACK = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
${RAY}
uniform float mirror;
${LANDSCAPE}
void main(){ vec3 d = ray(uv); if (mirror > .5) d.y = -d.y; o = vec4(skyColor(normalize(vec3(d.x, max(d.y, .0005), d.z))), 1); }`;

const LAKE_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
${RAY}
uniform sampler2D REF, W, DYE; uniform float chop;
${LANDSCAPE}
vec2 breeze(vec2 p, float dist){
  vec2 s = vec2(0);
  float fade = 1. / (1. + dist * .05);
  for (int i = 0; i < 4; i++) { float f = float(i), a = 1.9 + f * 2.4 + .35 * f * f; vec2 k = vec2(cos(a), sin(a)) * (1.7 + f * 2.1);
    s += k * cos(dot(k, p) + T * (.9 + .55 * f) + 3. * vn(p * .35 + f)) * (.0065 / (1. + f * .8)); }
  s += (vec2(vn(p * 6. + T * .9), vn(p * 6. - T * .8 + 9.)) - .5) * .022;
  return s * fade * (.55 + 1.9 * chop);
}
void main(){
  vec3 d = ray(uv);
  if (d.y >= -.0004) { o = vec4(skyColor(normalize(vec3(d.x, max(d.y, .0005), d.z))), 1); return; }
  float t = -eye.y / d.y; vec3 p = eye + d * t;
  vec2 q = (p.xz - vec2(${LAKE.x0}., ${LAKE.z0}.)) / ${LAKE.size}.;
  vec2 slope = breeze(p.xz, t); float ht = 0.; vec3 ink = vec3(0);
  vec2 b = min(q, 1. - q); float inside = smoothstep(0., .07, min(b.x, b.y));
  if (inside > 0.) {
    vec2 e = 1. / vec2(textureSize(W, 0)); float cell = ${LAKE.size}. * e.x;
    float l = texture(W, q - vec2(e.x, 0)).x, r = texture(W, q + vec2(e.x, 0)).x, n = texture(W, q - vec2(0, e.y)).x, f = texture(W, q + vec2(0, e.y)).x;
    slope += vec2(r - l, f - n) / (2. * cell) * inside;
    ht = texture(W, q).x * inside;
    ink = texture(DYE, q).rgb * inside;
  }
  float graze = -d.y;
  vec2 bend = vec2(-slope.x * graze / tanv.x, -abs(slope.y) * .25 / tanv.y - slope.y * .45 / tanv.y);
  bend = bend / (1. + 5. * length(bend));
  vec2 ruv = clamp(uv + bend, vec2(.002), vec2(.998));
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  float fres = .05 + .95 * pow(1. - clamp(dot(-d, n), 0., 1.), 4.2);
  vec3 refl = texture(REF, ruv).rgb;
  vec3 deep = vec3(.004, .016, .024) + ink * .014;
  vec3 c = deep + refl * mix(.34, 1., fres) * .92;
  // Living light: disturbed water glows in the color of the note that moved it.
  float s2 = dot(slope, slope);
  float crest = smoothstep(.0, .022, ht) + .55 * smoothstep(.004, .09, s2);
  float grain = .55 + .9 * vn(p.xz * 26. + T * .4);
  c += ink * crest * grain * .85;
  // The far shore dissolves into mist.
  vec3 mist = texture(SKYT, vec2(atan(d.x, -d.z) / 2.9 + .5, .03)).rgb;
  c = mix(c, mist * .55, 1. - exp(-max(0., t - 22.) * .010));
  o = vec4(c, 1);
}`;

const isBlack = n => [1, 3, 6, 8, 10].includes(((Math.round(n) % 12) + 12) % 12);
const lowness = n => Math.max(0, Math.min(1, (96 - n) / 66));

export class Lake {
  static grade = { film: 1, bloom: 0.2 };
  drumArea = false;                    // drums wake the fireflies instead
  linger = 0.5;                        // seconds a note is kept after it ends

  constructor(world) {
    const { gl } = this.world = world;
    this.gl = gl;
    this.back = program(gl, FULL, BACK);
    this.lake = program(gl, FULL, LAKE_F);
    this.water = new Water(gl);
    this.dust = new Dust(gl, 512);
    this.sky = new Sky(gl);
    this.heavens = new Heavens(gl);
    this.slots = new Array(SLOTS).fill(null);
    this.gen = 0;
    this.gaze = 0;
    this.tint = [0.1, 0.1, 0.12]; this.tintGoal = [0.1, 0.1, 0.12];
  }

  resize() {
    const { gl, world: { main, aspect } } = this;
    this.ref?.dispose();
    this.ref = hdr(gl, Math.ceil(main.w / 2), Math.ceil(main.h / 2));
    this.tanY = aspect < 0.8 ? 0.56 : 0.466;
    this.tanX = this.tanY * aspect;
    this.span = Math.min(8, 12.4 * this.tanX * 0.86);
    this.heavens.view = { az: Math.min(38, Math.atan(this.tanX) * 57.3), lo: 9.5, hi: Math.atan(this.tanY) * 57.3 + 3.5 };
    this.camera(0);
  }

  camera(dt) {
    const { T, look, calm, quiet } = this.world;
    this.gaze = damp(this.gaze, quiet > 9 && this.heavens.all.some(c => c.done && !c.leaving) ? calm : 0, quiet > 9 ? 0.35 : 2.2, dt);
    this.eye = [look[0] * 0.55 + Math.sin(T * 0.07) * 0.18 * calm, 2.6 + look[1] * 0.25 + Math.sin(T * 0.11) * 0.06 * calm, 9.4];
    const { r, u, f, view } = lookFrom(this.eye, look[0] * 0.02, 0.102 + this.gaze * 0.085 + look[1] * 0.012);
    Object.assign(this, { r, u, f });
    this.M = mul(perspective(this.tanY, this.world.aspect, 0.1, 400), view);
  }

  // ---- the shape of the water: one stretch per instrument ----

  /** Areas in lake coordinates: x, half-width and distance. Narrow lakes use two rows. */
  layout(n) {
    if (n === 1) return [{ x: 0, y: -3.3, w: this.span, h: 1 }];
    const rows = 2 * this.span / n < 2.1 ? 2 : 1, front = Math.ceil(n / rows);
    return Array.from({ length: n }, (_, i) => {
      const back = i >= front, m = back ? n - front : front, j = back ? i - front : i;
      const wide = this.span * (back ? 1.3 : 1), each = 2 * wide / m;
      return { x: -wide + each * (j + 0.5), y: back ? -7.4 : -3.1 - (rows === 1 ? 0.9 * (j % 2) : 0), w: each * 0.41, h: 1 };
    });
  }

  place(note, part) {
    const b = part.box, x = part.across(note) * b.w;
    // Black keys sit a little farther out, as they do on a keyboard.
    return { x: b.x + x, z: b.y + 0.026 * x * x - (isBlack(note) ? 0.75 * Math.min(1, b.w / 4) : 0) };
  }

  screen(p) { const [x, y] = project(this.M, p); return [x * 0.5 + 0.5, 0.5 - y * 0.5]; }
  spot(part, note) { const { x, z } = this.place(note, part); return this.screen([x, 0, z]); }
  caption(part) { return this.screen([part.box.x, 0, part.box.y < -5 ? -6.1 : -1.6]); }
  get horizon() { return this.screen([0, 0, -300])[1]; }

  /** What is under a point of the screen: a place on the water, or null for the sky. */
  hit(sx, sy, areas) {
    const d = [0, 1, 2].map(k => this.f[k] + this.r[k] * (sx * 2 - 1) * this.tanX + this.u[k] * (1 - sy * 2) * this.tanY);
    if (sy < this.horizon + 0.01 || d[1] > -0.001) return null;
    const t = -this.eye[1] / d[1], x = this.eye[0] + d[0] * t, z = this.eye[2] + d[2] * t;
    let best = null;
    for (const p of areas) {
      const e = Math.abs(x - p.box.x) / p.box.w + Math.abs(z - p.box.y) * 0.12;
      if (!best || e < best.e) best = { e, part: p };
    }
    const { part } = best;
    // A single lake is as wide as the screen, however far away you touch it.
    const at = areas.length === 1 ? (sx * 2 - 1) * 12.4 * this.tanX / part.box.w : (x - part.box.x) / part.box.w;
    return { part, note: part.noteAt(at), force: Math.min(1, (sy - this.horizon) / (1 - this.horizon)) };
  }

  // ---- events ----

  noteOn(n) {
    const { note, vel, color, part, rose } = n, { x, z } = this.place(note, part), low = lowness(note), form = part.slot % 4;
    let i = this.slots.findIndex(s => !s);
    if (i < 0) i = this.slots.reduce((b, s, j) => (s.held - this.slots[b].held || this.slots[b].age - s.age) < 0 ? j : b, 0);
    this.gen = (this.gen + 1) % 4000;
    const room = Math.min(1, 0.3 + part.box.w / 3.2);     // smaller, dimmer shapes in a narrow stretch
    const radius = (0.40 + 0.40 * low) * (0.75 + 0.5 * vel) * (rose.k === 0 ? 1.5 : 1) * room;
    const high = (0.95 + 1.9 * (1 - low) + 0.55 * Math.sin(note * 2.3) * (0.4 + low) + 0.35 * vel) * (0.5 + 0.5 * room);
    n.lake = this.slots[i] = {
      n, form, x, z, color, rose, held: true, age: 0, age2: 0, gen: this.gen + 1, radius, room,
      y: form === 2 ? Math.max(radius + 0.2, high * 0.9) : form ? high : rose.k === 0 ? 0.22 : high,
      yaw: -x * 0.05 + Math.sin(note * 3.1) * 0.35,
      spin: (0.16 + 0.25 * (1 - low)) * (note % 2 ? 1 : -1) / Math.max(1, rose.turns * 0.6),
      emit: 0, burst: 0, energy: vel,
    };
    this.water.splash(x, z, (0.24 + 0.36 * low) * room, 0.05 + 0.13 * vel * (0.5 + low), color);
    this.sky.glow(this.skyX(x), color, 0.10 + 0.32 * vel);
    const f = 0.22;
    this.tintGoal = this.tintGoal.map((v, k) => v * (1 - f) + color[k] * f);
  }

  noteOff(n) { if (n.lake) n.lake.held = false; }

  skyX(x) { return Math.max(-0.95, Math.min(0.95, x / this.span * 0.9)); }

  drum(note, vel, color, low) {
    this.heavens.flash(color, vel);
    if (low) this.water.splash(0, -2.5, 1.1, 0.22 * vel, [0.10, 0.16, 0.3]);
    else this.water.splash((Math.random() * 2 - 1) * this.span, -3 + Math.random() * 2, 0.16, 0.05 * vel, color.map(v => v * 0.3));
  }

  /** The stretch of sky above an instrument, for its constellations: middle and half-width in degrees. */
  zone(part) {
    if (!(part.of > 1)) return null;
    const b = this.layout(part.of)[part.slot], d = this.eye[2] - b.y, a = x => Math.atan(x / d) * 57.3;
    return { mid: a(b.x), half: Math.max(7, (a(b.x + b.w) - a(b.x - b.w)) / 2 * 1.1) };
  }

  /** A note let go sends a spark up to its star. */
  launch(n, star, sky) { const s = n.lake; if (s && this.world.scene === this) this.heavens.launch([s.x, s.y, s.z], star, sky, s.color); else star.lit = 1; }

  // ---- each frame ----

  update(dt) {
    const { world } = this, { T, notes } = world, held = notes.filter(n => n.held);
    this.tint = this.tint.map((v, k) => damp(v, this.tintGoal[k], 0.5, dt));
    this.camera(dt);
    const sources = [];
    this.slots.forEach((s, i) => {
      if (!s) return;
      const { n } = s, { pressure } = n.part;
      s.age += dt;
      s.bend = n.part.bend; s.shake = n.part.storm;
      if (!s.held) {
        s.age2 += dt; s.emit = 0; s.burst = 0;
        // The slot can be reused as soon as its water has settled; dust carries its own color.
        if (s.age2 > 0.5) { this.slots[i] = null; return; }
      } else {
        // Stay over the right stretch of water while the areas rearrange themselves.
        const p = this.place(n.note, n.part);
        s.x = p.x; s.z = p.z;
        s.burst = Math.exp(-s.age * 9) * (0.4 + n.vel);
        s.energy = n.vel * (0.42 + 0.58 * Math.exp(-s.age * 0.5)) * (1 + pressure * 0.8);
        // Units: fraction of all dust per second.
        s.emit = (0.30 * Math.exp(-s.age * 7) + 0.007) * (0.4 + n.vel) * (0.55 + 0.45 * s.radius / 0.6) * (1 + pressure) * s.room / (1 + 0.05 * held.length);
        this.sky.glow(this.skyX(s.x), s.color, s.energy * dt * 0.9);
      }
      const low = lowness(n.note);
      const env = s.held ? s.energy * Math.min(1, s.age * 5) : s.energy * Math.max(0, 1 - s.age2 * 2);
      sources.push({ x: s.x, z: s.z, wavelength: 0.42 * 2 ** (low * 2.1), amp: env * (0.05 + 0.10 * low), color: s.color, glow: 1.5 * env });
    });
    this.water.update(dt, sources);
    this.dust.update(dt, T, this.slots, { wind: [0.10 * Math.sin(T * 0.13) + world.bend * 2.4, 0.06 * Math.cos(T * 0.09)], storm: world.storm });
    this.heavens.update(dt, T, this.eye, this.M, (x, color) => this.water.splash(x, -11, 0.4, 0.12, color));
    this.sky.draw(dt, T, { span: Math.min(0.75, Math.atan(this.tanX) * 1.05), tint: this.tint, mood: world.mood, calm: 1, shimmer: world.mod * 1.6 + world.storm * 0.3 });
  }

  /** While another scene is showing, only the constellations keep growing. */
  sleep(dt) { this.heavens.update(dt, this.world.T, this.eye, this.M); }

  rays(u) {
    const { gl } = this;
    gl.uniform3fv(u.eye, this.eye); gl.uniform3fv(u.R, this.r); gl.uniform3fv(u.U, this.u); gl.uniform3fv(u.F, this.f);
    gl.uniform2f(u.tanv, this.tanX, this.tanY); gl.uniform1f(u.T, this.world.T);
  }

  draw() {
    const { gl, world: { main, vao, T, storm } } = this;
    this.heavens.upload();
    // What the lake sees: everything above the water, upside down.
    into(gl, this.ref);
    gl.bindVertexArray(vao);
    gl.useProgram(this.back.p);
    this.rays(this.back.u);
    gl.uniform1f(this.back.u.mirror, 1);
    bind(gl, 0, this.sky.tex, this.back.u.SKYT);
    fill(gl);
    this.heavens.draw(this.M, { flip: -1, px: this.ref.h / this.tanY });
    this.dust.draw(this.M, { flip: -1, px: this.ref.h / this.tanY, gain: 0.15, T, stride: 3 });

    into(gl, main);
    gl.bindVertexArray(vao);
    gl.useProgram(this.lake.p);
    const u = this.lake.u;
    this.rays(u);
    gl.uniform1f(u.chop, storm);
    bind(gl, 0, this.sky.tex, u.SKYT); bind(gl, 1, this.ref.tex[0], u.REF); bind(gl, 2, this.water.height, u.W); bind(gl, 3, this.water.dye, u.DYE);
    fill(gl);
    this.heavens.draw(this.M, { px: main.h / this.tanY });
    this.dust.draw(this.M, { px: main.h / this.tanY, gain: 0.15, T });
  }

  /** Give up some dust for speed. */
  lighten() { if (this.dust.side > 256) this.dust.resize(this.dust.side === 512 ? 384 : 256); }
}
