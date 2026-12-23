// The Loom. Every key is a warp string that sings when it is played, and the
// music is woven upward into cloth: pitch across, time along. Each instrument
// weaves its own band, in its own weave and its own dye.

import { FULL, program, texture, into, bind, fill } from '../gl.js';
import { NOISE } from '../sky.js';
import { vivid } from '../world.js';

const KEYS = 96, LOW = 18, ROWS = 640, RATE = 13;    // strings from MIDI 18; rows of memory; weft threads per second
const FELL = 0.765;                                  // where cloth begins, measured from the top

const CLOTH = `#version 300 es
precision highp float; precision highp int; in vec2 uv; out vec4 o;
uniform sampler2D H; uniform vec2 size, win; uniform float clock, T, threads, thread, fell, show, bend, mod_; uniform int style; uniform vec3 warp, weft, trim;
${NOISE}
int m(int a, int b){ return ((a % b) + b) % b; }
vec4 past(float key, float row){ int k = int(floor(key)) - ${LOW}; if (k < 0 || k >= ${KEYS}) return vec4(0); return texelFetch(H, ivec2(k, m(int(row), ${ROWS})), 0); }
/** Screen position → pitch, undoing the gentle squeeze at the edges. */
float key(float x){ float a = abs(x); if (a > .75) a = .75 + .3 * atanh(min(.985, (a - .75) / .27)); return win.x + sign(x) * a * win.y * .5; }
/** Does the warp lie on top at this crossing? */
bool weave(int i, int j){
  if (style == 1) return m(i + j, 4) < 2;                       // twill
  if (style == 2) return m(i / 2 + j / 2, 2) == 0;               // basket
  if (style == 3) return m(i * 3 + j, 5) != 0 && m(i + j, 2) == 0 || m(i * 3 + j, 5) == 1;   // broken satin
  return m(i + j, 2) == 0;                                       // plain
}
void main(){
  vec2 px = uv * size; float x = uv.x * 2. - 1., side = 1. - abs(x), y = px.y;   // y up from the bottom
  float fy = (1. - fell) * size.y;
  vec3 c; float a = 1.;
  float in_ = x / .93;
  if (abs(in_) > 1.) {
    // Selvage: a trim that tells the bands apart.
    if (y < fy) { o = vec4(0); return; }
    float t = (y - fy) / thread, j = floor(clock) - floor(t - fract(clock)), z = (abs(in_) - 1.) / (1. / .93 - 1.); 
    float pat = style == 0 ? step(.5, fract(j / 16.)) : style == 1 ? step(.5, fract(j / 12. + z * .8)) : style == 2 ? step(.5, fract(j / 20.)) * step(.35, z) : step(.62, fract(abs(fract(j / 24.) - .5) * 2. + z * .5));
    float cyl = sqrt(1. - pow(fract(t - fract(clock)) * 2. - 1., 2.) * .8);
    c = mix(warp * 1.3, trim, pat) * cyl * (.7 + .5 * vn(vec2(px.x * .8, j * 3.)));
    c *= smoothstep(0., 2.5, side * size.x * .5);
  } else {
    float k = key(in_), i = floor(k * threads), fx = fract(k * threads), dens = 1. / max(1e-4, fwidth(k * threads));
    if (y >= fy) {
      float t = (y - fy) / thread + 0., v = t - fract(clock), row = floor(clock) - ceil(v), fr = fract(v);
      vec4 h = past(k, row); float lit = h.a, age = max(0., v);
      bool top = lit > .02 ? m(int(i) * 3 + int(row), 7) != 0 : weave(int(i), int(row));
      // Threads are little cylinders that dive under each other.
      float nx = fx * 2. - 1., ny = fr * 2. - 1., across_ = top ? nx : ny, along_ = top ? ny : nx;
      float cyl = sqrt(max(0., 1. - across_ * across_ * .84)), dive = 1. - .34 * along_ * along_, twist = .88 + .24 * vn(top ? vec2(px.x * 1.3 + row * .7, row * 2.1 + fr * 3.) : vec2(px.x * .35, row * 3. + fr * 4.));
      float lamp = (.62 + .38 * (top ? -nx : ny)) * (.75 + .5 * smoothstep(1.1, 0., distance(uv, vec2(.35, .72))));
      vec3 dye = top ? (lit > .02 ? h.rgb * .30 : warp) : weft;
      dye *= .82 + .36 * hash(top ? vec2(i, 3.) : vec2(row, 9.));
      c = dye * cyl * dive * twist * lamp * 2.3;
      // Fresh cloth still glows, and cools as it moves away.
      float warm = exp(-age / 46.);
      c += (top ? 1. : .62) * h.rgb * lit * cyl * dive * (.16 + 1.25 * warm) * (.8 + .3 * twist);
      vec4 l = past(k - 1. / 1., row), r = past(k + 1., row); float f = fract(k);
      c += (l.rgb * l.a * exp(-f * 3.) + r.rgb * r.a * exp(-(1. - f) * 3.)) * .10 * (warm + .1) * cyl;
      // The top of the cloth turns away over the beam.
      float over = smoothstep(.0, .085, 1. - uv.y); c *= mix(.12, 1., over);
      c *= mix(1., .55, smoothstep(5. * thread, 0., y - fy));
    } else {
      // Open strings, one per key.
      float s = 1. - y / fy, n = floor(k); vec4 h = past(k, floor(clock) + 1.);
      float wide = dens * threads, amp = h.a * min(.30, .10 + 3. / wide) * (1. + mod_), sh = sin(3.14159 * clamp(y / fy, 0., 1.)); 
      float phase = T * (46. + n * 1.7), off = bend * .5 * sh, d = (fract(k) - .5 - off) * wide, w = 1.1 + .35 * wide / 14.;
      float env = amp * sh * wide, str = exp(-pow(max(0., abs(d) - env) / w, 2.)) * (h.a > .02 ? mix(1., .40 + .6 * exp(-pow((d - env * sin(phase)) / (w * 1.4), 2.)), clamp(env / 3., 0., 1.)) : 1.);
      bool black = m(int(n), 12) == 1 || m(int(n), 12) == 3 || m(int(n), 12) == 6 || m(int(n), 12) == 8 || m(int(n), 12) == 10;
      c = (black ? vec3(.085, .08, .072) : vec3(.26, .235, .19)) * str * (1. - .5 * s) * (1. - smoothstep(0., .3, h.a));
      c += h.rgb * h.a * (str * 1.5 + .10 * exp(-abs(d) / (wide * .8)));
      a = 1.;
    }
  }
  // The beater: a wooden bar that packs each new thread into place.
  float beat = abs(y - fy + 3.) / max(5., size.y * .0085);
  if (beat < 1.) { vec4 h = past(key(clamp(in_, -1., 1.)), floor(clock) + 1.); float cy = sqrt(1. - beat * beat);
    c = mix(vec3(.105, .056, .028), vec3(.19, .11, .055), vn(vec2(px.x * .03, y * .9 + fy))) * cy * (1.2 + .5 * (y - fy + 3.) / 6.) + h.rgb * h.a * .8 * cy; }
  o = vec4(c, a) * show;
}`;
const BACK = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; void main(){ o = vec4(mix(vec3(.030, .024, .021), vec3(.012, .013, .017), distance(uv, vec2(.35, .6)) * 1.1), 1); }`;

// Undyed ground and trim: indigo, madder, weld and oak gall, woad, walnut…
const DYES = [
  { warp: [0.016, 0.026, 0.062], weft: [0.024, 0.040, 0.088], trim: [0.62, 0.50, 0.30] },
  { warp: [0.060, 0.014, 0.012], weft: [0.088, 0.024, 0.018], trim: [0.55, 0.52, 0.46] },
  { warp: [0.014, 0.040, 0.034], weft: [0.022, 0.060, 0.048], trim: [0.62, 0.30, 0.12] },
  { warp: [0.045, 0.032, 0.020], weft: [0.070, 0.050, 0.030], trim: [0.16, 0.34, 0.52] },
  { warp: [0.028, 0.030, 0.034], weft: [0.046, 0.048, 0.054], trim: [0.60, 0.14, 0.10] },
];

export class Loom {
  static grade = { film: 1, bloom: 0.15 };
  drumArea = true;
  linger = 0.3;

  constructor(world) {
    const { gl } = this.world = world;
    this.gl = gl;
    this.cloth = program(gl, FULL, CLOTH);
    this.back = program(gl, FULL, BACK);
    this.bands = new Map();
    this.clock = ROWS;
    this.row = ROWS;
  }
  resize() {}

  layout(n, aspect) {
    // Bands stand side by side; a tall narrow screen gets two rows of them.
    const rows = aspect / n < 0.21 ? 2 : 1, front = Math.ceil(n / rows);
    return Array.from({ length: n }, (_, i) => { const r = Math.floor(i / front), m = r ? n - front : front; return { x: ((i % front) + 0.5) / m, y: (r + 0.5) / rows, w: 1 / m, h: 1 / rows }; });
  }
  face(p) { const gap = p.of > 1 ? 0.010 / this.world.aspect : 0; return { x: p.box.x, y: p.box.y, w: Math.max(0.02, p.box.w - gap * 2), h: p.box.h - (p.box.h < 0.9 ? 0.012 : 0) }; }

  spot(p, note) { const f = this.face(p); return [f.x + p.across(note) * 0.93 * f.w / 2, f.y + f.h * (0.86 - 0.5)]; }
  caption(p) { const f = this.face(p); return [f.x, f.y + f.h * (FELL - 0.5) + 0.02]; }
  hit(sx, sy, areas) {
    let best = null;
    for (const p of areas) { const d = Math.abs(sx - p.box.x) / p.box.w + 2 * Math.max(0, Math.abs(sy - p.box.y) / p.box.h - 0.5); if (!best || d < best.d) best = { d, p }; }
    const p = best.p, f = this.face(p), x = (sx - f.x) / f.w * 2 / 0.93;
    return { part: p, note: Math.round(p.noteAt(x) - 0.5 + 0.5), force: Math.max(0.2, Math.min(1, (sy - f.y) / f.h + 0.5)) };
  }

  band(p) {
    if (!this.bands.has(p)) this.bands.set(p, { tex: texture(this.gl, KEYS, ROWS, this.gl.RGBA16F, this.gl.RGBA, this.gl.FLOAT, { filter: this.gl.NEAREST }), now: new Float32Array(KEYS * 4) });
    return this.bands.get(p);
  }

  noteOn(n) { n.light = n.drum ? n.color.map(v => v * 0.6) : vivid(this.world.palette.of(n.note)); }
  noteOff() {}

  update(dt) {
    const { gl, world } = this;
    this.clock += dt * RATE;
    const next = Math.floor(this.clock) + 1;
    for (const [p, b] of this.bands) if (!world.areas.includes(p)) { gl.deleteTexture(b.tex); this.bands.delete(p); }
    for (const p of world.areas) {
      const { tex, now } = this.band(p);
      now.fill(0);
      for (const n of world.notes) {
        if (n.part !== p || !n.light || n.note < LOW || n.note >= LOW + KEYS) continue;
        const a = n.drum ? n.vel * Math.max(0, 1 - n.age / 0.28) : n.held ? Math.min(1.3, 0.35 + 0.75 * n.energy + 0.5 * n.vel * Math.exp(-n.age * 6)) : 0;
        if (a > now[(n.note - LOW) * 4 + 3]) now.set([...n.light, a], (n.note - LOW) * 4);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // Finished rows are written once; the row being woven is refreshed every frame.
      for (let r = Math.max(this.row, next - 6); r <= next; r++) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r % ROWS, KEYS, 1, gl.RGBA, gl.FLOAT, now);
    }
    this.row = next;
  }

  draw() {
    const { gl, world } = this, { main, areas, css } = world, u = this.cloth.u, scale = main.h / css[1];
    into(gl, main);
    gl.useProgram(this.back.p);
    fill(gl);
    gl.useProgram(this.cloth.p);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(u.clock, this.clock); gl.uniform1f(u.T, world.T); gl.uniform1f(u.fell, FELL);
    for (const p of areas) {
      const f = this.face(p), w = Math.round(f.w * main.w), h = Math.round(f.h * main.h), D = DYES[p.slot % 5];
      gl.viewport(Math.round(f.x * main.w - w / 2), Math.round((1 - f.y) * main.h - h / 2), w, h);
      const perKey = w * 0.93 / p.window.s / scale, threads = Math.max(1, Math.min(8, Math.round(perKey / 5.5)));
      bind(gl, 0, this.band(p).tex, u.H);
      gl.uniform2f(u.size, w, h); gl.uniform2f(u.win, p.window.c + 0.5, p.window.s);
      gl.uniform1f(u.threads, threads); gl.uniform1f(u.thread, 5.5 * scale); gl.uniform1i(u.style, p.slot % 4);
      gl.uniform3fv(u.warp, D.warp); gl.uniform3fv(u.weft, D.weft); gl.uniform3fv(u.trim, D.trim);
      gl.uniform1f(u.show, p.show); gl.uniform1f(u.bend, p.bend); gl.uniform1f(u.mod_, p.mod + p.storm * 0.3);
      fill(gl);
    }
    gl.disable(gl.BLEND);
  }
}
