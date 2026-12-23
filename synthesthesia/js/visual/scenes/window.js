// Rose Window. A dark church wall with one stained-glass window per instrument.
// Each pane is one note: the twelve directions are the circle of fifths, with C
// at the top, and each ring is an octave, low notes in the big outer panes.
// The medallion in the middle draws the chord as a polygon on that circle.

import { FULL, program, hdr, into, bind, fill } from '../gl.js';
import { NOISE } from '../sky.js';
import { grid, under, vivid, damp } from '../world.js';

const RINGS = 4;
const EDGE = [0.25, 0.385, 0.55, 0.745, 0.975];      // ring boundaries; ring 0 is the innermost, highest octave
const mod12 = n => ((n % 12) + 12) % 12;

const WALL = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform vec4 W[8]; uniform vec3 G[8]; uniform int n; uniform float aspect, T;
${NOISE}
void main(){
  vec2 p = vec2((uv.x - .5) * aspect, uv.y - .5);
  // Courses of cut stone, every block a little different.
  vec2 b = p * vec2(5.2, 9.5); b.x += .5 * mod(floor(b.y), 2.) + .23 * sin(floor(b.y) * 7.3);
  vec2 id = floor(b), f = fract(b); vec2 e = min(f, 1. - f) / vec2(5.2, 9.5);
  float mortar = smoothstep(.0015, .006, min(e.x, e.y));
  float grit = fbm(p * 38. + id * 3.1), tone = .75 + .5 * hash(id);
  float up = smoothstep(.006, .0, f.y / 9.5) - smoothstep(.006, .0, (1. - f.y) / 9.5);
  float stone = tone * (.55 + .8 * grit) * mix(.45, 1., mortar);
  vec3 c = vec3(.0230, .0240, .0290) * stone * (1.1 - .5 * uv.y);
  for (int i = 0; i < n; i++) {
    float d = max(0., length(p - W[i].xy) - W[i].z);
    c += G[i] * stone * (.016 * exp(-d * 16.) + .0036 * exp(-d * 4.)) * W[i].w;
  }
  o = vec4(c, 1);
}`;

const GLASS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform vec4 L[12], A[12]; uniform vec3 C[12]; uniform float H[12];
uniform int style; uniform float px, show, T, breath, shake; uniform vec3 dusk;
const float PI = 3.14159265;
${NOISE}
float circle(vec2 p, float r){ return length(p) - r; }
float vesica(vec2 p, float w, float h){ // a pointed petal, w wide and h tall (half sizes)
  p = abs(p); float d = .5 * (h * h - w * w) / w; return length(p - vec2(-d, 0)) - (d + w); }
float foil(vec2 p, float r, float n, float turn){ // n round lobes
  float a = atan(p.x, p.y) + turn, s = 2. * PI / n; a = mod(a + s * .5, s) - s * .5; float l = length(p);
  vec2 q = l * vec2(sin(a), cos(a)); return min(length(q - vec2(0, r * .52)) - r * .47, l - r * .42); }
float arch(vec2 p, float w, float h){ vec2 q = abs(p) - vec2(w, h) + .028; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .028; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return length(p - a - d * t); }

/** Voronoi cut of a pane: x = distance to the nearest lead line, y = a number for the piece. */
vec2 cut(vec2 p, float s){
  vec2 q = p / s, i = floor(q); float a = 9., b = 9., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = i + vec2(x, y), c = g + .5 + .36 * (vec2(hash(g), hash(g + 7.7)) - .5) * 2.; float d = length(q - c);
    if (d < a) { b = a; a = d; id = hash(g + 3.3); } else if (d < b) b = d;
  }
  return vec2((b - a) * s * .5, id);
}
vec3 glass(vec3 col, vec2 p, float cutSize, float level, float age, float seed, float aa){
  vec2 v = cut(p + seed, cutSize);
  // Light reaches the pieces one after another, like something passing behind.
  float lit = level * smoothstep(v.y * .16, v.y * .16 + .07, age);
  float streak = .72 + .56 * vn(vec2(p.x * 60. + seed * 9., p.y * 17.)) , pieceTone = .55 + .75 * v.y;
  vec3 hue = mix(col, vec3(dot(col, vec3(.33))) + .25, .16 * fract(v.y * 7.));
  float sparkle = 1. + .10 * sin(T * (1.3 + 2. * v.y) + v.y * 40.) + shake * .5 * sin(T * 19. + v.y * 60.);
  vec3 c = hue * pieceTone * streak * (.085 * dusk * breath + lit * 1.9 * sparkle);
  return c * smoothstep(.0008, .0008 + aa * 1.6, v.x);
}
void main(){
  vec2 p = (uv - .5) * 2. * 1.10; float r = length(p), aa = 2.2 / px;
  if (r > 1.09) { o = vec4(0); return; }
  float a = atan(p.x, p.y) / (2. * PI) * 12.;
  int s = int(mod(floor(a + .5), 12.)); float f = a - floor(a + .5);
  const float E[5] = float[5](${EDGE.map(x => x.toFixed(3)).join(', ')});
  float fine = clamp(620. / px, 1., 1.9);   // fewer, larger pieces when the window is small
  int ring = r < E[1] ? 0 : r < E[2] ? 1 : r < E[3] ? 2 : 3;
  float d = 1., lev = 0., hold = 0.; vec3 g = vec3(0), near = vec3(0);
  if (r > E[0] && r < E[4]) {
    float rc = .5 * (E[ring] + E[ring + 1]), hh = .5 * (E[ring + 1] - E[ring]) - .0065, w = r * PI / 12. - .0065, hw = rc * PI / 12. - .0065;
    vec2 q = vec2(f * PI / 6. * r, r - rc);
    int kind = int[16](5, 1, 1, 2,   0, 4, 0, 4,   1, 0, 4, 1,   5, 2, 5, 0)[style * 4 + ring];
    float m = min(hw, hh), in1 = m * .93;
    d = arch(q, w, hh);
    // Inside every opening, a figure in clear color on a ground of deeper glass.
    float fig = kind == 0 ? circle(q, in1) : kind == 1 ? vesica(q, min(hw * .86, hh * .78), hh * .97)
      : kind == 2 ? foil(q, in1 * 1.02, 4., PI / 4.) : kind == 4 ? foil(q, in1 * 1.02, 3., 0.) : arch(q, w - .016, hh - .016);
    lev = L[s][ring]; float age = A[s][ring];
    vec3 col = C[s]; near = col * lev;
    if (d < 0.) {
      float sd = float(s * 7 + ring) * 1.37;
      vec3 deep = mix(col, vec3(.05, .12, .55), .62) * .55;
      g = fig < 0. ? glass(col, q, (.036 + .012 * float(ring)) * fine, lev, age, sd, aa) : glass(deep, q, (.026 + .006 * float(ring)) * fine, lev * .62 + .10 * H[s], age, sd + 3., aa);
      g *= smoothstep(.0006, .0022 + aa, abs(fig));
      // A thin pale border just inside the figure, as glaziers do.
      if (fig < -.004 && fig > -.0125) g = mix(g, (vec3(.9, .8, .62) * .4 + col) * (.05 * dusk + lev * .9), .8);
    }
    // Little lights where four panes meet.
    for (int k = 0; k < 2; k++) {
      float rb = E[ring + k]; if (rb < .3 || rb > .95) continue;
      vec2 z = vec2((abs(f) - .5) * PI / 6. * r, r - rb); float dz = circle(z, .016 * (.55 + rb));
      if (dz < 0.) g = vec3(.16, .34, .9) * (.12 + .5 * H[s] + .5 * H[(s + (f > 0. ? 1 : 11)) % 12]) * smoothstep(0., -aa * 1.5, dz) * (.7 + .6 * vn(z * 160.));
      d = min(d, dz);
    }
  }
  // The medallion: the notes sounding now, joined on the circle of fifths.
  if (r <= E[0]) {
    d = r - (E[0] - .014);
    if (d < 0.) {
      float tot = 0.; vec3 mixc = vec3(0); for (int i = 0; i < 12; i++) { tot += H[i]; mixc += C[i] * H[i]; }
      vec2 v = cut(p + 5., .06);
      g = (vec3(.05, .10, .30) * .12 * breath * dusk + mixc / max(1., tot) * .10) * (.5 + v.y) * smoothstep(.0006, .0006 + aa, v.x);
      float R = E[0] * .74;
      for (int i = 0; i < 12; i++) {
        float ai = float(i) * PI / 6.; vec2 pi = R * vec2(sin(ai), cos(ai)); float di = length(p - pi);
        g += C[i] * (H[i] * 1.6 + .03) * smoothstep(.0125 + aa, .0125 - aa, di) + C[i] * H[i] * .22 * exp(-di * 42.);
        if (H[i] < .02) continue;
        for (int j = i + 1; j < 12; j++) { if (H[j] < .02) continue;
          float aj = float(j) * PI / 6.; vec2 pj = R * vec2(sin(aj), cos(aj)); float t = clamp(dot(p - pi, pj - pi) / dot(pj - pi, pj - pi), 0., 1.);
          float ds = seg(p, pi, pj), k = min(H[i], H[j]);
          g += mix(C[i], C[j], t) * k * (1.5 * smoothstep(.0035 + aa, .0035 - aa, ds) + .22 * exp(-ds * 70.)); }
      }
      g *= smoothstep(0., -aa * 2., d);
    }
  }
  // Tracery: stone seen against the light, with a lit edge around every bright pane.
  float rim = min(abs(r - 1.03), abs(r - .985)); vec2 gd = vec2(dFdx(d), dFdy(d)); float gl = length(gd) + 1e-6;
  float bevel = dot(gd / gl, vec2(-.4, .9)) * exp(-max(d, 0.) * 90.);
  vec3 stone = vec3(.020, .021, .026) * (.6 + .8 * fbm(p * 30.)) * (1. + .9 * bevel + .5 * exp(-rim * 160.));
  stone += near * .30 * exp(-max(d, 0.) * 130.);
  float in_ = smoothstep(aa * .5, -aa * .5, d);
  vec3 c = mix(stone, g, in_);
  o = vec4(c, 1) * smoothstep(1.085, 1.085 - aa * 2., r) * show;
}`;

// Shafts of colored light falling from the windows into the dusty air.
const SHAFTS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D S; uniform vec2 sun; uniform float T, seed;
${NOISE}
void main(){
  vec2 st = (sun - uv) / 30. * .62; vec2 q = uv; float j = hash(gl_FragCoord.xy * .37 + fract(T) * 7.), w = 1.; vec3 c = vec3(0);
  q += st * j;
  for (int i = 0; i < 30; i++) { if (q.y > 1. || q.x < 0. || q.x > 1.) break; vec3 s = textureLod(S, q, 0.).rgb; c += min(max(s - .02, 0.), vec3(2.5)) * w; w *= .955; q += st; }
  float dust = .55 + .9 * fbm(uv * vec2(7., 5.) + vec2(T * .02, -T * .035));
  o = vec4(c / 30. * dust, 1);
}`;
const COPY = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D S; uniform float k;
void main(){ vec2 e = 1. / vec2(textureSize(S, 0)); vec3 c = vec3(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(S, uv + e * vec2(x, y)).rgb; o = vec4(c / 9. * k, 0); }`;

export class RoseWindow {
  static grade = { film: 1, bloom: 0.16 };
  drumArea = true;
  linger = 2.5;

  constructor(world) {
    const { gl } = this.world = world;
    this.gl = gl;
    this.wall = program(gl, FULL, WALL);
    this.glass = program(gl, FULL, GLASS);
    this.shafts = program(gl, FULL, SHAFTS);
    this.copy = program(gl, FULL, COPY);
    this.panes = new WeakMap();
    this.sun = 0.5;
  }

  resize() {
    const { gl, world: { main } } = this;
    this.air?.dispose();
    this.air = hdr(gl, Math.ceil(main.w / 4), Math.ceil(main.h / 4));
  }

  layout(n, aspect) {
    // Leave a little wall below for the controls and names.
    return grid(n, aspect / 0.9).map(b => ({ ...b, y: 0.012 + b.y * 0.93, h: b.h * 0.93 }));
  }
  /** Radius of a window, as a fraction of the screen's height. */
  radius(b) { const { aspect } = this.world; return 0.5 * Math.min(b.w * aspect, b.h) * (aspect < 0.8 && b.w > 0.9 ? 0.92 : 0.86); }

  /** Which pane a note is: direction on the circle of fifths, and ring. */
  pane(part, note) {
    if (part.drums) return { s: mod12(note * 5), ring: note <= 37 || note === 41 || note === 43 ? 3 : note === 38 || note === 40 ? 2 : note % 2 };
    const middle = Math.round((part.windowGoal.c - 6) / 12) * 12;   // the C that splits this part's range
    return { s: mod12(note * 7), ring: Math.max(0, Math.min(3, 1 - Math.floor((note - middle) / 12))) };
  }

  spot(part, note) {
    const { s, ring } = this.pane(part, note), r = (EDGE[ring] + EDGE[ring + 1]) / 2 * this.radius(part.box) / 1.10 * 1.0, a = s * Math.PI / 6;
    return [part.box.x + Math.sin(a) * r / this.world.aspect, part.box.y - Math.cos(a) * r - 0.022];
  }
  caption(part) { return [part.box.x, Math.min(0.93, part.box.y + this.radius(part.box) + 0.008)]; }

  hit(sx, sy, areas) {
    const part = under(sx, sy, areas), R = this.radius(part.box) / 1.10, x = (sx - part.box.x) * this.world.aspect / R, y = (part.box.y - sy) / R, r = Math.hypot(x, y);
    if (r > 1.05) return null;
    const s = mod12(Math.round(Math.atan2(x, y) / Math.PI * 6)), ring = r < EDGE[1] ? 0 : r < EDGE[2] ? 1 : r < EDGE[3] ? 2 : 3;
    const middle = Math.round((part.windowGoal.c - 6) / 12) * 12;
    return { part, note: middle + (1 - ring) * 12 + mod12(s * 7), force: 0.6 };
  }

  state(part) {
    if (!this.panes.has(part)) this.panes.set(part, { level: new Float32Array(48), age: new Float32Array(48).fill(9), hold: new Float32Array(12), color: new Float32Array(36), glow: [0, 0, 0] });
    return this.panes.get(part);
  }

  noteOn(n) {
    const st = this.state(n.part), { s, ring } = this.pane(n.part, n.note);
    n.pane = s * 4 + ring;
    if (st.level[n.pane] < 0.3) st.age[n.pane] = 0;
    st.level[n.pane] = Math.max(st.level[n.pane], 0.5 + 0.9 * n.vel);
  }
  noteOff() {}

  update(dt) {
    const { world } = this;
    this.sun = damp(this.sun, 0.5 + world.bend * 0.35 + 0.10 * Math.sin(world.T * 0.05) + world.look[0] * 0.08, 2, dt);
    for (const p of world.areas) {
      const st = this.state(p), want = new Float32Array(48), hold = new Float32Array(12);
      for (const n of world.notes) if (n.part === p && n.held && n.pane !== undefined) {
        want[n.pane] = Math.max(want[n.pane], 0.30 + 0.75 * n.energy);
        hold[n.pane >> 2] = 1;
      }
      const glow = [0, 0, 0];
      for (let i = 0; i < 12; i++) {
        const c = p.drums ? [[1, 0.72, 0.36], [0.75, 0.85, 1], [1, 0.9, 0.7]][i % 3] : vivid(world.palette.linear[(i * 7) % 12]);
        st.color.set(c, i * 3);
        st.hold[i] = damp(st.hold[i], hold[i], hold[i] ? 14 : 3.5, dt);
        for (let r = 0; r < RINGS; r++) {
          const k = i * 4 + r;
          st.age[k] += dt;
          st.level[k] = damp(st.level[k], want[k], want[k] > st.level[k] ? 18 : want[k] ? 1.6 : p.drums ? 5 : 2.1, dt);
          for (let j = 0; j < 3; j++) glow[j] += c[j] * st.level[k] * (0.4 + 0.25 * r);
        }
      }
      st.glow = st.glow.map((v, j) => damp(v, glow[j], 6, dt));
    }
  }

  draw() {
    const { gl, world } = this, { main, areas, aspect, T, vao } = world;
    into(gl, main);
    gl.useProgram(this.wall.p);
    let u = this.wall.u;
    const W = new Float32Array(32), G = new Float32Array(24), few = areas.slice(0, 8);
    few.forEach((p, i) => { W.set([(p.box.x - 0.5) * aspect, 0.5 - p.box.y, this.radius(p.box), p.show], i * 4); G.set(this.state(p).glow, i * 3); });
    gl.uniform4fv(u.W, W); gl.uniform3fv(u.G, G); gl.uniform1i(u.n, few.length);
    gl.uniform1f(u.aspect, aspect); gl.uniform1f(u.T, T);
    fill(gl);

    gl.useProgram(this.glass.p);
    u = this.glass.u;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(u.T, T);
    gl.uniform1f(u.breath, 1 + 0.25 * Math.sin(T * 0.4));
    gl.uniform3f(u.dusk, 0.85 + 0.3 * world.mood, 0.95, 1.25 - 0.1 * world.mood);
    for (const p of few) {
      const st = this.state(p), R = this.radius(p.box) * main.h, s = Math.round(2 * R);
      gl.viewport(Math.round(p.box.x * main.w - R), Math.round((1 - p.box.y) * main.h - R), s, s);
      gl.uniform4fv(u.L, st.level); gl.uniform4fv(u.A, st.age); gl.uniform3fv(u.C, st.color); gl.uniform1fv(u.H, st.hold);
      gl.uniform1i(u.style, p.slot % 4); gl.uniform1f(u.px, s); gl.uniform1f(u.show, p.show); gl.uniform1f(u.shake, p.storm);
      fill(gl);
    }
    gl.disable(gl.BLEND);

    into(gl, this.air);
    gl.bindVertexArray(vao);
    gl.useProgram(this.shafts.p);
    bind(gl, 0, main.tex[0], this.shafts.u.S);
    gl.uniform2f(this.shafts.u.sun, this.sun, 1.5); gl.uniform1f(this.shafts.u.T, T);
    fill(gl);
    into(gl, main);
    gl.useProgram(this.copy.p);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    bind(gl, 0, this.air.tex[0], this.copy.u.S);
    gl.uniform1f(this.copy.u.k, 0.8);
    fill(gl);
    gl.disable(gl.BLEND);
  }
}
