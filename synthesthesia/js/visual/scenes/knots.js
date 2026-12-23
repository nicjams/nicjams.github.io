// Torus Knots. Two notes whose frequencies stand in the ratio p : q trace a
// closed curve on a torus, winding p times one way and q times the other. A
// fifth (3 : 2) is a trefoil. A chord is several strands on nested tori, linked.
// The bass is the plain ring that runs through the middle of the torus.
// Tempered intervals are slightly off, so each strand creeps along its torus
// at a speed set by how far off it is.

import { FULL, program, hdr, into, bind, fill } from '../gl.js';
import { grid, under } from '../world.js';

const SIDES = 14;

const TUBE = `#version 300 es
precision highp float; precision highp int;
uniform vec4 K;             // p, q, R, r
uniform vec4 S;             // tube radius, start, end, phase
uniform vec4 V;             // wobble, wobble count, beads, segments
uniform mat3 rot; uniform vec4 view; uniform float dist, T;   // view: center x, y and scale x, y in clip space
out vec3 N, P; out float along; out float tip;
const float TAU = 6.28318531;
vec3 curve(float t){
  float a = K.y * t, b = K.x * t + S.w, w = K.w * (1. + V.x * .30 * sin(V.y * t + T * 9.)), R = K.z * (1. + V.x * .06 * sin(V.y * t - T * 13.));
  return vec3((R + w * cos(b)) * cos(a), (R + w * cos(b)) * sin(a), w * sin(b));
}
void main(){
  int seg = gl_VertexID / ${SIDES * 6}, v = gl_VertexID % ${SIDES * 6}, side = v / 6, k = v % 6;
  float u = float(seg + int(k == 1 || k == 2 || k == 4)) / V.w, s = float(side + int(k == 2 || k == 4 || k == 5)) / ${SIDES}.;
  float x = mix(S.y, S.z, u), t = x * TAU, e = .0015;
  vec3 c = curve(t), d = normalize(curve(t + e) - curve(t - e));
  float a = K.y * t; vec3 out_ = K.w > 0. ? c - K.z * vec3(cos(a), sin(a), 0) : vec3(cos(a), sin(a), 0);
  vec3 n = normalize(out_ - d * dot(out_, d)), b = cross(d, n);
  // Round the ends off while the strand is still growing or slipping away.
  float open_ = 1. - step(.999, S.z - S.y), end = min(x - S.y, S.z - x) / .012;
  float r = S.x * mix(1., sqrt(clamp(1. - pow(1. - clamp(end, 0., 1.), 2.), 0., 1.)), open_);
  if (V.z > 0.) r *= .34 + .95 * sqrt(abs(sin(x * V.z * 3.14159)));
  float f = s * TAU; N = rot * (cos(f) * n + sin(f) * b); P = rot * c + N * r; along = x; tip = S.z - x;
  float w = dist - P.z;
  gl_Position = vec4(P.xy * view.zw * dist + view.xy * w, (-.18 * P.z) * w, w);
}`;
const PAINT = `#version 300 es
precision highp float; in vec3 N, P; in float along, tip; out vec4 o;
uniform vec3 col; uniform float glow, dist, show; uniform int style;
void main(){
  vec3 n = normalize(N), v = normalize(vec3(0, 0, dist) - P), l = normalize(vec3(-.45, .75, .60)), h = normalize(l + v);
  float d = dot(n, l), wrap = clamp(d * .5 + .5, 0., 1.), fres = pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  vec3 r = reflect(-v, n);
  // The room: a big window up left, a strip light on the right, a pale floor.
  float win = smoothstep(.25, .32, r.x * -.7 + r.y * .55 + r.z * .1) * smoothstep(.93, .86, length(r.xy - vec2(-.55, .55)) + .35);
  float strip = smoothstep(.08, .03, abs(r.x - .72)) * smoothstep(.7, .4, abs(r.y));
  vec3 room = vec3(.80, .86, .92) * mix(.35, .95, smoothstep(-.6, .7, r.y)) + vec3(1.5) * win + vec3(1.1) * strip;
  vec3 c;
  if (style == 1) c = col * mix(.16, 1.12, wrap * wrap) + col * .35 * pow(1. - clamp(dot(n, v), 0., 1.), 2.);   // chalk
  else if (style == 2) { vec3 m = mix(col, vec3(1), .12); c = m * room * (.60 + .45 * wrap) + vec3(.7) * pow(clamp(dot(n, h), 0., 1.), 60.); }   // metal
  else c = col * (mix(.10, .98, wrap * wrap) + .22 * smoothstep(.2, -.9, n.y)) + room * (.045 + .62 * fres) + vec3(.38) * win + vec3(.25) * strip;   // glaze
  // A brighter head runs along the strand as it is drawn.
  c += (col * .8 + .25) * glow * (exp(-tip * 9.) * 1.2 + .12);
  c = mix(vec3(.93, .945, .96), c, show);
  o = vec4(c, 1);
}`;
const FLAT = `#version 300 es
precision highp float; in vec3 N, P; in float along, tip; out vec4 o; uniform vec3 col; uniform float show;
void main(){ o = vec4(mix(vec3(1), col * .62 + .24, .62 * show), 1); }`;
const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D S; uniform vec2 dir;
void main(){ vec3 c = vec3(0); float w = 0.; for (int i = -9; i <= 9; i++) { float k = exp(-float(i * i) / 32.); c += texture(S, uv + dir * float(i)).rgb * k; w += k; } o = vec4(c / w, 1); }`;
const ROOM = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D S;
void main(){ vec3 c = mix(vec3(.86, .885, .915), vec3(.965, .972, .980), smoothstep(0., .9, uv.y)); o = vec4(c * texture(S, uv).rgb, 1); }`;

// Each instrument has its own torus and its own material.
const LOOKS = [
  { R: 1.0, r: 0.42, tilt: 0.95, material: 0, beads: 0 },     // glazed ceramic
  { R: 0.92, r: 0.52, tilt: 0.35, material: 1, beads: 0 },    // chalk, facing you
  { R: 1.1, r: 0.34, tilt: 1.2, material: 2, beads: 0 },      // metal
  { R: 1.0, r: 0.44, tilt: 0.7, material: 0, beads: 1 },      // strings of beads
];
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export class Knots {
  static grade = { film: 0, bloom: 0 };
  drumArea = true;
  linger = 1.1;

  constructor(world) {
    const { gl } = this.world = world;
    this.gl = gl;
    this.paint = program(gl, TUBE, PAINT);
    this.flat = program(gl, TUBE, FLAT);
    this.blur = program(gl, FULL, BLUR);
    this.room = program(gl, FULL, ROOM);
    this.detail = 1;
    this.turn = 0;
  }

  resize() {
    const { gl, world: { main } } = this;
    this.shade?.dispose(); this.soft?.dispose();
    if (this.fb) { gl.deleteFramebuffer(this.fb); this.rb.forEach(r => gl.deleteRenderbuffer(r)); }
    const w = Math.ceil(main.w / 4), h = Math.ceil(main.h / 4);
    this.shade = hdr(gl, w, h); this.soft = hdr(gl, w, h);
    const samples = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.[0] ?? 0);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    this.rb = [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, at]) => {
      const r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, main.w, main.h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
      return r;
    });
  }

  layout(n, aspect) { return grid(n, aspect / 0.9).map(b => ({ ...b, y: 0.01 + b.y * 0.92, h: b.h * 0.92 })); }
  size(b) { return 0.5 * Math.min(b.w * this.world.aspect, b.h); }

  /** Notes sit on the ring in pitch order, low at the left, so they can be found by hand. */
  spot(part, note) { const b = part.box; return [b.x + part.across(note) * b.w * 0.42, b.y + b.h * 0.40]; }
  caption(part) { return [part.box.x, Math.min(0.92, part.box.y + part.box.h * 0.45)]; }
  hit(sx, sy, areas) {
    const part = under(sx, sy, areas), b = part.box;
    return { part, note: part.noteAt((sx - b.x) / b.w / 0.42), force: Math.max(0, Math.min(1, (sy - b.y) / b.h + 0.5)) };
  }

  noteOn(n) {
    const { rose, part } = n;
    // Strands of one chord lie on nested tori so they link instead of colliding.
    const used = new Set(this.world.notes.filter(x => x !== n && x.part === part && x.held && x.knot?.p).map(x => x.knot.lane));
    let lane = 0; while (used.has(lane)) lane++;
    const cents = (n.note - n.ground) * 100 - 1200 * Math.log2(rose.k || 1);
    n.knot = { p: rose.k ? rose.p : 0, q: rose.k ? rose.q : 1, lane: lane % 5, phase: n.note * 0.7, drift: rose.k ? ((cents + 600) % 1200 - 600) * 0.022 : 0 };
    n.paint = this.world.palette.of(n.note).map(v => 0.02 + 0.92 * v ** 1.12);
    if (n.drum) n.paint = { low: [0.05, 0.10, 0.22], mid: [0.75, 0.38, 0.06], bright: [0.42, 0.52, 0.60] }[n.drum];
  }
  noteOff() {}

  update(dt) { this.turn += dt * (0.16 + 0.8 * Math.abs(this.world.bend)); for (const n of this.world.notes) if (n.knot) n.knot.phase += dt * n.knot.drift; }

  /** Everything needed to draw one area: its frame, and its strands. */
  strands(p) {
    const { world } = this, { T, look, calm } = world, L = LOOKS[p.slot % 4], out = [];
    const spin = this.turn * (p.slot % 2 ? -1 : 1) * (calm || 0.15) + p.slot * 1.3, tilt = -L.tilt + 0.16 * Math.sin(T * 0.31 + p.slot) + look[1] * 0.25 + p.bend * 0.7;
    const cy = Math.cos(look[0] * 0.35 + 0.25 * Math.sin(T * 0.23 + p.slot * 2)), sy = Math.sin(look[0] * 0.35 + 0.25 * Math.sin(T * 0.23 + p.slot * 2)), ct = Math.cos(tilt), st = Math.sin(tilt), cs = Math.cos(spin), ss = Math.sin(spin);
    // Spin about the axis of the torus, lean it back, then sway.
    const rot = [cy * cs + sy * st * ss, ct * ss, -sy * cs + cy * st * ss, -cy * ss + sy * st * cs, ct * cs, sy * ss + cy * st * cs, sy * ct, -st, cy * ct];
    const s = this.size(p.box) * 2 * 0.63, view = [(p.box.x - 0.5) * 2, (0.5 - p.box.y) * 2, s / world.aspect, s];
    if (p.drums) {
      for (const n of world.notes) if (n.part === p && n.knot) {
        const u = n.age / 1.1, big = n.drum === 'low' ? 1.5 : n.drum === 'mid' ? 1.1 : 0.75;
        out.push({ p: 0, q: 1, R: big * (0.35 + 0.95 * (1 - Math.exp(-u * 4))), r: 0, tube: (n.drum === 'low' ? 0.13 : 0.06) * (0.4 + n.vel) * (1 - ease(u)), from: 0, to: 1, phase: 0, wobble: 0, waves: 1, col: n.paint, glow: 0.5 * (1 - u), beads: 0 });
      }
    } else {
      for (const n of world.notes) {
        if (n.part !== p || !n.knot) continue;
        const { p: P, q: Q, lane, phase } = n.knot, low = Math.max(0, Math.min(1, (84 - n.note) / 48)), leave = n.held ? 0 : ease(n.age2 / this.linger);
        const crowd = Math.min(1, 7 / (P + 2)), tube = (P ? 0.052 + 0.045 * low : 0.10) * (0.75 + 0.45 * n.vel) * (0.65 + 0.35 * crowd) * (1 + 0.35 * p.pressure);
        out.push({
          p: P, q: Q, R: L.R, r: P ? L.r * (0.72 + 0.17 * lane) * (1 + 0.5 * leave) : 0,
          tube: tube * (0.82 + 0.3 * n.energy) * (1 - 0.6 * leave), from: leave, to: ease(n.age / (0.32 + 0.05 * Math.max(P, Q))),
          phase, wobble: Math.min(1, 0.55 * n.vel * Math.exp(-n.age * 3.2) + p.mod * 0.6 + p.storm * 0.12), waves: 3 * Math.max(P, Q, 2),
          col: n.paint, glow: n.held ? 0.25 + 0.9 * Math.exp(-n.age * 2.5) : 0.1, beads: L.beads ? Math.round(9 * Math.max(Q, 1) + 4 * P) : 0,
        });
      }
    }
    // A fine wire ring keeps the place of the bass.
    out.push({ p: 0, q: 1, R: p.drums ? 0.62 : L.R, r: 0, tube: 0.010, from: 0, to: 1, phase: 0, wobble: 0, waves: 1, col: [0.30, 0.35, 0.40], glow: 0, beads: 0 });
    return { rot, view, material: L.material, show: p.show, list: out };
  }

  tubes(prog, scenes, shift = [0, 0], coarse = 1) {
    const { gl, world } = this, { u } = prog;
    gl.useProgram(prog.p);
    gl.uniform1f(u.dist, 6.5); gl.uniform1f(u.T, world.T);
    for (const a of scenes) {
      gl.uniformMatrix3fv(u.rot, false, a.rot);
      gl.uniform4f(u.view, a.view[0] + shift[0] * a.view[2], a.view[1] + shift[1] * a.view[3], a.view[2], a.view[3]);
      gl.uniform1f(u.show, a.show);
      if (u.style) gl.uniform1i(u.style, a.material);
      for (const s of a.list) {
        if (s.to - s.from < 0.002 || s.tube < 0.001) continue;
        const segs = Math.round(Math.min(900, Math.max(90 + 62 * Math.max(s.p, s.q), s.beads * 12)) * this.detail * coarse);
        gl.uniform4f(u.K, s.p, s.q, s.R, s.r); gl.uniform4f(u.S, s.tube, s.from, s.to, s.phase); gl.uniform4f(u.V, s.wobble, s.waves, s.beads, segs);
        gl.uniform3fv(u.col, s.col);
        if (u.glow) gl.uniform1f(u.glow, s.glow);
        gl.drawArrays(gl.TRIANGLES, 0, segs * SIDES * 6);
      }
    }
  }

  draw() {
    const { gl, world } = this, { main, areas, vao } = world, scenes = areas.map(p => this.strands(p));
    // Tinted shadows on the wall behind, as if the strands were colored glass.
    into(gl, this.shade);
    gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    gl.enable(gl.CULL_FACE);
    this.tubes(this.flat, scenes, [0.20, -0.30], 0.5);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.useProgram(this.blur.p);
    for (const [k, dst, src] of [[1, this.soft, this.shade], [0, this.shade, this.soft]]) {
      into(gl, dst);
      bind(gl, 0, src.tex[0], this.blur.u.S);
      gl.uniform2f(this.blur.u.dir, k * 1.3 / dst.w, (1 - k) * 1.3 / dst.h);
      fill(gl);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.viewport(0, 0, main.w, main.h);
    gl.useProgram(this.room.p);
    bind(gl, 0, this.shade.tex[0], this.room.u.S);
    fill(gl);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    this.tubes(this.paint, scenes);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, main.fb);
    gl.blitFramebuffer(0, 0, main.w, main.h, 0, 0, main.w, main.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  lighten() { this.detail = Math.max(0.4, this.detail * 0.75); }
}
