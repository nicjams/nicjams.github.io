// Dusk over the lake, and the aurora. The aurora is the last few seconds of
// music: each curtain is colored by the notes that were sounding below it.

import { FULL, program, texture, hdr, into, bind, fill } from './gl.js';

const HW = 96, HH = 48;                      // aurora memory: pitch across, time up
export const SKY = { az: 1.45, el: 1.25 };   // half-width in azimuth, full elevation (radians)

export const NOISE = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }`;

const SKY_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D H; uniform float T, row, span, calm, shimmer; uniform vec3 tint, mood;
${NOISE}
vec3 memory(float az, float ago){
  float x = az / span * .5 + .5;
  vec3 c = texture(H, vec2(clamp(x, .01, .99), fract((row - ago) / ${HH}.))).rgb;
  return c * smoothstep(1.25, .8, abs(az / span));
}
void main(){
  float az = (uv.x * 2. - 1.) * ${SKY.az}, el = uv.y * ${SKY.el};
  // Dusk: a warm band on the hills, sinking through green-blue to deep blue.
  float e = el / ${SKY.el};
  vec3 zen = vec3(.007, .014, .040), midc = vec3(.014, .040, .078), low = mix(vec3(.42, .150, .070), vec3(.20, .080, .24), mood.x);
  vec3 c = mix(midc, zen, smoothstep(.0, .55, e));
  c += low * exp(-el * 13.) * (.62 + .38 * cos(az * 1.5 - .5)) + vec3(.012, .046, .060) * exp(-el * 5.);
  c += tint * .035 * exp(-el * 2.6);
  float cloud = fbm(vec2(az * 2.2 + T * .006, el * 13. - T * .004));
  c *= 1. - .34 * smoothstep(.42, .8, cloud) * exp(-el * 4.);
  // Curtains: sharp lower hem, long rays above, folded by slow noise.
  vec3 A = vec3(0);
  for (int i = 0; i < 4; i++) {
    float f = float(i), wind = T * (.02 + .008 * f);
    float fold = (vn(vec2(az * 1.7 + f * 9.1, wind)) - .5) * .62 + (vn(vec2(az * 5.3 - f * 3.7, wind * 2.6)) - .5) * .17;
    float hem = .17 + .085 * f + .15 * (vn(vec2(az * 1.25 + f * 5.3 + wind, 3.7 * f + wind * .7)) - .4) + .035 * sin(az * 9. + fold * 14. + T * .23);
    float h = el - hem;
    float tall = .10 + .16 * vn(vec2(az * 3. + fold * 5., f + wind));
    float body = smoothstep(-.014, .012, h) * exp(-max(h, 0.) / tall);
    float rays = .45 + .9 * pow(vn(vec2((az + fold * .8) * 34. + f * 11., T * (.35 + shimmer) + f)), 2.) + .35 * vn(vec2((az + fold) * 120., T * .8));
    vec3 m = memory(az + fold * .5, 1.5 + f * 5. + max(h, 0.) * 26.);
    A += (m * .42 + tint * .009 * calm + vec3(.002, .012, .009) * calm) * body * rays * (1.15 - .17 * f);
  }
  c += A;
  o = vec4(c, dot(A, vec3(.34)));
}`;

export const LANDSCAPE = `
uniform sampler2D SKYT; uniform float T;
${NOISE}
float ridge(float a){ return .024 + .105 * pow(fbm(vec2(a * 2.3 + 4., 1.)), 1.6) * (1.2 - .5 * cos(a * 1.1)) ; }
float trees(float a){ float n = vn(vec2(a * 60., 8.)); return .008 + .013 * fbm(vec2(a * 9., 3.)) + .010 * pow(n, 2.) * vn(vec2(a * 260., 2.)); }
vec3 skyColor(vec3 d){
  float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.));
  vec2 q = vec2(az / ${SKY.az} * .5 + .5, clamp(el, 0., ${SKY.el}) / ${SKY.el});
  vec4 s = texture(SKYT, q);
  vec3 c = s.rgb;
  // Fixed background stars, thinned near the hills and behind the aurora.
  vec2 g = vec2(az * 62., el * 62.), id = floor(g); float h = hash(id);
  vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) * .8 + .1; float r = length(fract(g) - off);
  float tw = .7 + .3 * sin(T * (1. + 3. * hash(id + 1.3)) + h * 40.);
  c += vec3(.75, .86, 1.) * step(.86, h) * smoothstep(.085, .0, r) * pow(hash(id + 9.), 3.) * 1.1 * tw * smoothstep(.03, .22, el);
  // Two ranks of hills with mist between them.
  float r1 = ridge(az), r2 = trees(az + 2.);
  vec3 mist = texture(SKYT, vec2(q.x, .03)).rgb;
  c = mix(c, mist * .34 + vec3(.004, .008, .014), smoothstep(.0012, -.0012, el - r1) * .94);
  c = mix(c, mist * .10 + vec3(.002, .004, .007), smoothstep(.0009, -.0009, el - r2));
  c += mist * .20 * exp(-el * 75.);
  return c;
}`;

export class Sky {
  constructor(gl) {
    this.gl = gl;
    this.prog = program(gl, FULL, SKY_F);
    this.rt = hdr(gl, 960, 320);
    this.mem = texture(gl, HW, HH, gl.RGBA16F, gl.RGBA, gl.FLOAT, { wrap: gl.REPEAT });
    this.now = new Float32Array(HW * 4);
    this.row = 0; this.clock = 0;
  }

  /** glow(x, color, amount): light falling into the aurora at x in −1…1. */
  glow(x, color, amount) {
    const cx = (x * 0.5 + 0.5) * HW;
    for (let i = Math.max(0, Math.floor(cx - 12)); i < Math.min(HW, cx + 12); i++) {
      const g = Math.exp(-(((i - cx) / 4.6) ** 2)) * amount;
      for (let k = 0; k < 3; k++) this.now[i * 4 + k] += color[k] * g;
    }
  }

  draw(dt, T, { span, tint, mood, calm, shimmer }) {
    const { gl } = this, u = this.prog.u, rate = 12;
    this.clock += dt * rate;
    const fade = Math.exp(-dt * 1.15);
    for (let i = 0; i < this.now.length; i++) this.now[i] = Math.min(this.now[i] * fade, 1.6);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mem);
    const next = Math.floor(this.clock) + 1;
    for (let r = Math.max(this.row, next - 4); r <= next; r++) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r % HH, HW, 1, gl.RGBA, gl.FLOAT, this.now);
    this.row = next;
    into(gl, this.rt);
    gl.useProgram(this.prog.p);
    bind(gl, 0, this.mem, u.H);
    gl.uniform1f(u.T, T); gl.uniform1f(u.row, this.clock % HH + HH); gl.uniform1f(u.span, span);
    gl.uniform1f(u.calm, calm); gl.uniform1f(u.shimmer, shimmer);
    gl.uniform3fv(u.tint, tint); gl.uniform3f(u.mood, mood, 0, 0);
    fill(gl);
  }
  get tex() { return this.rt.tex[0]; }
}
