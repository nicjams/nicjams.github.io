// The lake. A real wave equation on a grid: every held note is an oscillating
// source whose wavelength follows its pitch, so chords make true interference.

import { FULL, program, texture, target, into, bind, fill } from './gl.js';

export const LAKE = { x0: -10, z0: -13, size: 20 };   // world square covered by the grid
export const WAVE_SPEED = 2.1;
const N = 512, D = 192, DT = 1 / 120;

const STEP = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D T; uniform float C, damp;
void main(){
  vec2 e = 1. / vec2(textureSize(T, 0));
  vec2 s = texture(T, uv).xy;
  float n = texture(T, uv + vec2(0, e.y)).x + texture(T, uv - vec2(0, e.y)).x + texture(T, uv + vec2(e.x, 0)).x + texture(T, uv - vec2(e.x, 0)).x;
  float d = texture(T, uv + e).x + texture(T, uv - e).x + texture(T, uv + vec2(e.x, -e.y)).x + texture(T, uv + vec2(-e.x, e.y)).x;
  float lap = (4. * n + d - 20. * s.x) / 6.;          // isotropic stencil: round ripples
  vec2 b = min(uv, 1. - uv);
  float shore = 1. - .09 * (1. - smoothstep(0., .09, min(b.x, b.y)));
  float v = (s.y + C * lap) * damp * shore;
  o = vec4((s.x + v) * shore, v, 0, 0);
}`;

const DROP_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec4 c; out vec4 col; uniform float px;
void main(){ col = c; gl_Position = vec4(a.xy * 2. - 1., 0, 1); gl_PointSize = max(2., a.z * px); }`;
const DROP_F = `#version 300 es
precision highp float; in vec4 col; out vec4 o; uniform float dye;
void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard;
  float g = exp(-3.5 * r) * (1. - r);
  o = dye > .5 ? vec4(col.rgb * g, 0) : vec4(col.x * g, col.y * g, 0, 0); }`;

const SPREAD = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D T; uniform float keep;
void main(){ vec2 e = 1.5 / vec2(textureSize(T, 0));
  vec3 c = texture(T, uv).rgb * 2. + texture(T, uv + vec2(e.x, 0)).rgb + texture(T, uv - vec2(e.x, 0)).rgb + texture(T, uv + vec2(0, e.y)).rgb + texture(T, uv - vec2(0, e.y)).rgb;
  o = vec4(c / 6. * keep, 1); }`;

export class Water {
  constructor(gl) {
    this.gl = gl;
    this.step = program(gl, FULL, STEP);
    this.drop = program(gl, DROP_V, DROP_F);
    this.spread = program(gl, FULL, SPREAD);
    const wave = () => target(gl, N, N, [texture(gl, N, N, gl.RG16F, gl.RG, gl.HALF_FLOAT)]);
    const dye = () => target(gl, D, D, [texture(gl, D, D, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT)]);
    this.a = wave(); this.b = wave();
    this.da = dye(); this.db = dye();
    this.vao = gl.createVertexArray();
    this.buf = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, 64 * 32, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);
    this.t = 0; this.debt = 0;
    this.pending = [];
  }

  /** A single splash: strength in world units of height. */
  splash(x, z, radius, strength, color) { this.pending.push({ x, z, radius, strength, color }); }

  points(list, dst, isDye) {
    if (!list.length) return;
    const { gl } = this, d = new Float32Array(Math.min(64, list.length) * 8);
    list.slice(0, 64).forEach((p, i) => d.set([(p.x - LAKE.x0) / LAKE.size, (p.z - LAKE.z0) / LAKE.size, p.radius * 2 / LAKE.size, 0, ...(p.c ?? [0, 0, 0]), 0], i * 8));
    into(gl, dst);
    gl.useProgram(this.drop.p);
    gl.uniform1f(this.drop.u.px, dst.w);
    gl.uniform1f(this.drop.u.dye, isDye ? 1 : 0);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, d.length / 8);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  /** sources: [{x, z, wavelength, amp, color}] */
  update(dt, sources) {
    const { gl } = this;
    const splashes = this.pending; this.pending = [];
    this.points(splashes.map(s => ({ ...s, c: [-s.strength, 0, 0] })), this.a, false);

    this.debt = Math.min(this.debt + dt, DT * 5);
    const C = (WAVE_SPEED * DT / (LAKE.size / N)) ** 2;
    while (this.debt >= DT) {
      this.debt -= DT; this.t += DT;
      into(gl, this.b);
      gl.useProgram(this.step.p);
      gl.uniform1f(this.step.u.C, C);
      gl.uniform1f(this.step.u.damp, 0.9962);
      bind(gl, 0, this.a.tex[0], this.step.u.T);
      fill(gl);
      [this.a, this.b] = [this.b, this.a];
      this.points(sources.map(s => {
        const w = 2 * Math.PI * WAVE_SPEED / s.wavelength;
        return { x: s.x, z: s.z, radius: Math.max(0.14, s.wavelength * 0.42), c: [0, s.amp * w * w * DT * DT * Math.sin(w * this.t), 0] };
      }), this.a, false);
    }

    into(gl, this.db);
    gl.useProgram(this.spread.p);
    gl.uniform1f(this.spread.u.keep, Math.exp(-dt * 0.55));
    bind(gl, 0, this.da.tex[0], this.spread.u.T);
    fill(gl);
    [this.da, this.db] = [this.db, this.da];
    const ink = sources.map(s => ({ x: s.x, z: s.z, radius: 1.5, c: s.color.map(v => v * s.glow * dt) }));
    for (const s of splashes) if (s.color) ink.push({ x: s.x, z: s.z, radius: 1.3, c: s.color.map(v => v * 0.22) });
    this.points(ink, this.da, true);
  }

  get height() { return this.a.tex[0]; }
  get dye() { return this.da.tex[0]; }
}
