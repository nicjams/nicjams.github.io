// The light itself: a few hundred thousand particles on the GPU.
// While a note is held its share of the dust is drawn onto a shape built from
// k, the note's just ratio to the bass. The first instrument makes flowers whose
// petals trace r = cos(kθ); the others make fountains, lanterns and reeds.
// When the note is let go the flower forgets its shape and drifts away.

import { FULL, program, texture, target, into, bind, fill } from './gl.js';

export const SLOTS = 32;

const HASH = `
uvec4 pcg(uvec4 v){ v = v * 1664525u + 1013904223u; v.x += v.y*v.w; v.y += v.z*v.x; v.z += v.x*v.y; v.w += v.y*v.z; v ^= v >> 16u;
  v.x += v.y*v.w; v.y += v.z*v.x; v.z += v.x*v.y; v.w += v.y*v.z; return v; }
vec4 rnd(uvec4 v){ return vec4(pcg(v)) / 4294967296.; }`;

const UPDATE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oV; layout(location=2) out vec4 oC;
uniform sampler2D P, V, C;
uniform vec4 sP[${SLOTS}], sC[${SLOTS}], sK[${SLOTS}], sQ[${SLOTS}], sB[${SLOTS}];
// sP: flower center, radius   sC: color, held   sK: k, turns, age, generation   sQ: cumulative weight, yaw, spin, burst
// sB: form, bend, shake
uniform float dt, T, spawn, storm; uniform vec2 wind; uniform uint frame;
${HASH}
vec3 curl(vec3 p){
  vec3 a = p * .55 + vec3(0, T * .11, T * .07), b = p * 1.37 + vec3(T * .19, 1.7, -T * .13);
  return vec3(sin(a.z) + cos(a.y), sin(a.x) + cos(a.z), sin(a.y) + cos(a.x)) * .6
       + vec3(sin(b.z) + cos(b.y), sin(b.x) + cos(b.z), sin(b.y) + cos(b.x)) * .4;
}
void main(){
  ivec2 ij = ivec2(gl_FragCoord.xy);
  vec4 p = texelFetch(P, ij, 0), v = texelFetch(V, ij, 0), c = texelFetch(C, ij, 0);
  vec4 h = rnd(uvec4(ij, 7u, 11u)), h2 = rnd(uvec4(ij, 23u, 5u));
  bool stem = h.z < .13, pollen = h.z >= .13 && h.z < .22, spark = h.z > .955;

  if (p.w <= 0.) {
    vec4 r = rnd(uvec4(ij, frame, 3u));
    if (r.x < spawn) {
      int s = 0;
      for (int i = 0; i < ${SLOTS}; i++) { s = i; if (r.y <= sQ[i].x) break; }
      vec4 q = rnd(uvec4(ij, frame, 9u));
      vec3 dir = normalize(q.xyz - .5 + 1e-4);
      float burst = sQ[s].w;
      p.xyz = stem ? vec3(sP[s].x, .03, sP[s].z) + dir * vec3(.05, 0, .05) : sP[s].xyz + dir * .05;
      v.xyz = stem ? vec3(0, .5 + q.w, 0) : dir * (pollen ? .5 : .3) * (1. + burst);
      if (spark) v.xyz = vec3(dir.x, abs(dir.y) * 1.3 + .3, dir.z) * (1. + 3.4 * burst * q.w);
      p.w = 1.;
      v.w = float(s) + ${SLOTS}. * sK[s].w;
      float rim = sqrt(sqrt(h2.y));
      c.rgb = mix(sC[s].rgb, vec3(1), spark ? .45 : .5 * (1. - rim) + .06) * (.65 + .7 * h.w);
      c.a = spark ? .7 + q.w : mix(1.9, 4.4, h2.z * h2.z) * (pollen ? 1.3 : 1.);
    } else { p.w = 0.; }
    oP = p; oV = v; oC = c; return;
  }

  int code = int(v.w + .5), s = code % ${SLOTS};
  bool mine = float(code / ${SLOTS}) == sK[s].w && sC[s].w > .5;
  vec3 acc = vec3(0); float drag = 1.1;
  if (spark) { acc.y -= 2.6; drag = .7; }
  else if (mine && !pollen) {
    float age = sK[s].z, k = sK[s].x;
    float open = 1. - exp(-age * 4.6) * cos(age * 8.);
    vec3 goal; int form = int(sB[s].x + .5); vec3 c0 = sP[s].xyz; float R = sP[s].w, sp = sQ[s].z * age;
    float lobes = floor(k * sK[s].y + .5);
    if (form == 1) {
      // Fountain: one jet per petal, rising and falling back to the water.
      float J = k == 0. ? 26. : clamp(lobes, 3., 12.), u = fract(h.y + age * (.42 + .1 * h2.x) + h2.w * .1);
      float a = 6.2831853 * (floor(h.x * J) + .5) / J + sp * 1.4, H = c0.y * (k == 0. ? .55 : 1.) * open;
      float w = .035 + .10 * u;
      goal = vec3(c0.x, .03, c0.z) + vec3(cos(a), 0, sin(a)) * R * (k == 0. ? 1.5 : 1.25) * u + vec3(0, 4. * u * (1. - u) * H, 0) + (h2.xzw - .5) * w;
    } else if (form == 2) {
      // Paper lantern: a floating globe with one rib per petal.
      float th = 6.2831853 * h.x, v = (h2.y * 2. - 1.) * .94, rr = sqrt(1. - v * v);
      float rib = k == 0. ? 1. : .80 + .20 * cos(lobes * th);
      if (stem) goal = vec3(c0.x, mix(c0.y - R, .03, fract(h.y + age * .12)), c0.z) + (h2.xzw - .5) * .02;
      else goal = c0 + vec3(rr * cos(th + sp * 2.) * rib, v * 1.12, rr * sin(th + sp * 2.) * rib) * R * .95 * open + vec3(0, .05 * sin(T * .9 + c0.x * 3.), 0);
    } else if (form == 3) {
      // Reed: strands climbing out of the water, k twists from root to tip.
      float S = clamp(sK[s].y + 1., 2., 5.), u = fract(h.y + age * .10), g = min(1., age * 3.5);
      float a = 6.2831853 * (floor(h.x * S) / S + (k == 0. ? .5 : k) * u) + sp * 2.;
      float w = R * .55 * sin(3.14159 * pow(u, .7)) + .02;
      goal = vec3(c0.x, .02, c0.z) + vec3(cos(a) * w, u * c0.y * 1.55 * g, sin(a) * w) + (h2.xzw - .5) * .05;
      goal.x += .16 * sin(T * .8 + c0.x) * u * u;
    } else if (stem) {
      float y = fract(h.x + age * .16);
      float sway = .16 * sin(y * 7. + age * 1.4 + h.y * 6.283) * y * (1. - y) * 2.;
      goal = vec3(sP[s].x + sway, sP[s].y * y, sP[s].z + sway * .6);
    } else {
      float th = 6.2831853 * sK[s].y * h.x, rim = sqrt(sqrt(h2.y));
      float r = cos(k * th) * rim, a = th + sQ[s].z * age;
      vec2 q = r * vec2(cos(a), sin(a)) * sP[s].w * open;
      float cup = .34 * r * r * sP[s].w * (1. + .12 * sin(T * 1.7 + th));
      float yaw = sQ[s].y, tilt = k == 0. ? 1.32 : .5;
      vec3 n = vec3(sin(yaw) * cos(tilt), sin(tilt), cos(yaw) * cos(tilt));
      vec3 ax = normalize(vec3(cos(yaw), 0, -sin(yaw))), ay = cross(n, ax);
      goal = sP[s].xyz + ax * q.x + ay * q.y + n * cup + (h2.xzw - .5) * .035 * sP[s].w;
      if (k == 0.) goal.y = max(.05, goal.y);
    }
    goal.xz += vec2(wind.x + sB[s].y * 1.6, wind.y) * goal.y * .25;
    acc = (goal - p.xyz) * 58.; drag = 11.;
    acc += curl(p.xyz * 2.2) * (.5 + 7. * sB[s].z);
  } else {
    acc = curl(p.xyz) * (1.0 + 2.2 * storm) + vec3(wind.x, .32, wind.y);
  }
  v.xyz = (v.xyz + acc * dt) / (1. + drag * dt);
  p.xyz += v.xyz * dt;
  if (p.y < .015) { p.y = .015; v.xyz *= vec3(.4, -.2, .4); if (spark) p.w = min(p.w, .12); }
  p.w -= dt / c.a * (mine && !pollen && !spark ? .42 : spark || pollen ? 1. : 1.5);
  oP = p; oV = v; oC = c;
}`;

const DRAW_V = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D P, C; uniform mat4 M; uniform float flip, px, gain, T; uniform int stride;
out vec3 col; ${HASH}
void main(){
  int w = textureSize(P, 0).x, id = gl_VertexID * stride; ivec2 ij = ivec2(id % w, id / w);
  vec4 p = texelFetch(P, ij, 0), c = texelFetch(C, ij, 0);
  if (p.w <= 0.) { gl_Position = vec4(2, 2, 2, 1); gl_PointSize = 0.; col = vec3(0); return; }
  vec4 h = rnd(uvec4(ij, 41u, 2u));
  gl_Position = M * vec4(p.x, p.y * flip, p.z, 1);
  float size = px * (.010 + .020 * h.x * h.x * h.x) / gl_Position.w;
  float twinkle = .75 + .5 * sin(T * (2. + 7. * h.y) + h.z * 6.283);
  float a = smoothstep(0., .6, p.w) * smoothstep(1., .96, p.w) * twinkle * gain;
  float s = max(size, 1.4);                    // never thinner than a pixel; dim instead
  a *= (size * size) / (s * s);
  gl_PointSize = s * 2.2; col = c.rgb * a;
}`;
const DRAW_F = `#version 300 es
precision highp float; in vec3 col; out vec4 o;
void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; o = vec4(col * exp(-3.2 * r) * (1. - r), 0); }`;

export class Dust {
  constructor(gl, side) {
    this.gl = gl;
    this.up = program(gl, FULL, UPDATE);
    this.dr = program(gl, DRAW_V, DRAW_F);
    this.vao = gl.createVertexArray();
    this.uP = new Float32Array(SLOTS * 4); this.uC = new Float32Array(SLOTS * 4);
    this.uK = new Float32Array(SLOTS * 4); this.uQ = new Float32Array(SLOTS * 4); this.uB = new Float32Array(SLOTS * 4);
    this.frame = 1;
    this.resize(side);
  }

  resize(side) {
    if (side === this.side) return;
    this.a?.dispose(); this.b?.dispose();
    const { gl } = this, mk = () => target(gl, side, side, [0, 1, 2].map(() => texture(gl, side, side, gl.RGBA32F, gl.RGBA, gl.FLOAT, { filter: gl.NEAREST })));
    this.a = mk(); this.b = mk();
    this.side = side; this.count = side * side;
    this.alive = 0;
  }

  /** slots: fixed-length array of voices (see scenes/lake.js), some null. */
  update(dt, T, slots, { wind, storm }) {
    const { gl, uP, uC, uK, uQ, uB } = this;
    let total = 0;
    const want = slots.map(s => (s ? s.emit : 0));
    want.forEach(w => { total += w; });
    let run = 0;
    slots.forEach((s, i) => {
      run += total ? want[i] / total : 0;
      if (s) {
        uP.set([s.x, s.y, s.z, s.radius], i * 4);
        uC.set([...s.color, s.held ? 1 : 0], i * 4);
        uK.set([s.rose.k, s.rose.turns, s.age, s.gen], i * 4);
        uQ.set([run, s.yaw, s.spin, s.burst], i * 4);
        uB.set([s.form, s.bend ?? 0, s.shake ?? 0, 0], i * 4);
      } else { uC[i * 4 + 3] = 0; uQ[i * 4] = run; }
    });
    // Share the pool: ask for a number of births, not a rate per sleeping particle.
    const births = Math.min(total * dt * this.count, this.count * 0.05);
    const asleep = Math.max(this.count * 0.08, this.count - this.alive);
    this.alive += Math.min(births, asleep) - this.alive * dt / 2.6;
    const u = this.up.u;
    into(gl, this.b);
    gl.useProgram(this.up.p);
    this.a.tex.forEach((t, i) => bind(gl, i, t, u['PVC'[i]]));
    gl.uniform4fv(u.sP, uP); gl.uniform4fv(u.sC, uC); gl.uniform4fv(u.sK, uK); gl.uniform4fv(u.sQ, uQ); gl.uniform4fv(u.sB, uB);
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.T, T); gl.uniform1f(u.storm, storm);
    gl.uniform1f(u.spawn, total ? Math.min(1, births / asleep) : 0);
    gl.uniform2f(u.wind, wind[0], wind[1]);
    gl.uniform1ui(u.frame, this.frame++);
    fill(gl);
    [this.a, this.b] = [this.b, this.a];
  }

  draw(M, { flip = 1, px, gain, T, stride = 1 }) {
    const { gl } = this, u = this.dr.u;
    gl.useProgram(this.dr.p);
    bind(gl, 0, this.a.tex[0], u.P); bind(gl, 1, this.a.tex[2], u.C);
    gl.uniformMatrix4fv(u.M, false, M);
    gl.uniform1f(u.flip, flip); gl.uniform1f(u.px, px); gl.uniform1f(u.T, T);
    // Fewer particles when the pool is small or strided: make each one brighter.
    gl.uniform1f(u.gain, gain * stride * (262144 / this.count));
    gl.uniform1i(u.stride, stride);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, Math.floor(this.count / stride));
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
