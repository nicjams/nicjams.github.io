// The sky remembers. Every note that is let go sends a spark up to become a
// star; every phrase becomes a constellation that can be played again.

import { program, project } from './gl.js';

const RAD = Math.PI / 180, FAR = 70;
const MAX_KEPT = 14;
const MAX_POINTS = 4096, MAX_LINES = 2048;

const POINT_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec4 c; uniform mat4 M; uniform float flip, px; out vec4 col;
void main(){ gl_Position = M * vec4(a.x, a.y * flip, a.z, 1); gl_PointSize = max(2.5, a.w * px / gl_Position.w); col = c; }`;
const POINT_F = `#version 300 es
precision highp float; in vec4 col; out vec4 o;
void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard;
  float core = exp(-26. * r), halo = exp(-5. * r) * .16;
  float rays = col.a * .5 * (exp(-abs(p.x) * 34.) * exp(-abs(p.y) * 4.) + exp(-abs(p.y) * 34.) * exp(-abs(p.x) * 4.));
  o = vec4((col.rgb * (core + halo + rays) + vec3(core * .5) * dot(col.rgb, vec3(.4))) * (1. - r), 0); }`;
const LINE_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec4 c; uniform mat4 M; uniform float flip; out vec4 col;
void main(){ gl_Position = M * vec4(a.x, a.y * flip, a.z, 1); col = c; }`;
const LINE_F = `#version 300 es
precision highp float; in vec4 col; out vec4 o; void main(){ float e = 1. - abs(col.a); o = vec4(col.rgb * e * e, 0); }`;

const ease = x => x * x * (3 - 2 * x);
const dirOf = (az, el) => [Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD)];

export class Heavens {
  constructor(gl) {
    this.gl = gl;
    this.pp = program(gl, POINT_V, POINT_F);
    this.lp = program(gl, LINE_V, LINE_F);
    this.points = new Float32Array(MAX_POINTS * 8); this.np = 0;
    this.lines = new Float32Array(MAX_LINES * 6 * 8); this.nl = 0;
    const mk = data => {
      const vao = gl.createVertexArray(), buf = gl.createBuffer();
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }
      gl.bindVertexArray(null);
      return { vao, buf };
    };
    this.pv = mk(this.points); this.lv = mk(this.lines);
    this.all = [];         // constellations, oldest first
    this.motes = [];
    this.falling = [];
    this.flies = Array.from({ length: 34 }, () => ({
      x: (Math.random() * 2 - 1) * 9, z: -9 + Math.random() * 9, y: 0.2 + Math.random() * 1.1, s: Math.random() * 100, flash: 0, color: [0.9, 0.85, 0.45],
    }));
    this.view = { az: 34, lo: 11, hi: 28 };
  }

  // ---- building constellations ----

  /** zone: { mid, half } in degrees, the stretch of sky this phrase should stay in; null for all of it. */
  begin(phrase, zone = null) {
    const c = { zone, phrase, stars: [], az: 0, el: 0, scale: 1, born: 0, done: false, place: null, hover: 0, w: 0, h: 0, mid: 0 };
    phrase.sky = c;
    this.all.push(c);
    return c;
  }

  /** Add a note to the constellation being drawn; it stays dark until its spark arrives. */
  addStar(phrase, note, onset, color) {
    const c = phrase.sky;
    if (!c) return null;
    const { line } = phrase.onsets[onset], top = line && phrase.onsets[onset].top === note;
    let x = 0;
    if (onset > 0) {
      const prev = phrase.onsets[onset - 1];
      const first = phrase.onsets[onset].notes[0];
      x = first !== note && first.star ? first.star.x : (prev.x ?? 0) + 1.15 + Math.min(1.6, (phrase.onsets[onset].t - prev.t) * 1.9);
    }
    phrase.onsets[onset].x = x;
    const y = (note.note - 66) * 0.30 + Math.sin(note.note * 12.9 + onset * 4.1) * 0.35;
    const star = { x: x + Math.sin(onset * 7.3 + note.note) * 0.3, y, color, onset, top, lit: 0, pulse: 0, vel: note.vel, seed: Math.random() * 100, size: 0.6 + note.vel * 0.9 };
    note.star = star; star.note = note;
    for (const n of phrase.onsets[onset].notes) n.star && (n.star.top = line && phrase.onsets[onset].top === n);
    c.stars.push(star);
    c.w = Math.max(c.w, star.x);
    // Grow around the first note instead of jumping, so stars never leap as the range widens.
    const ys = c.stars.map(s => s.y);
    c.h = Math.max(...ys) - Math.min(...ys);
    c.midGoal = (Math.max(...ys) + Math.min(...ys)) / 2;
    if (c.stars.length === 1) c.mid = c.midGoal;
    return star;
  }

  /** Send a spark from the flower up to its star. */
  launch(from, star, sky, color) {
    if (this.motes.length > 90) { star.lit = 1; return; }
    this.motes.push({ from, star, sky, color, t: 0, life: 1.5 + Math.random() * 0.7, bow: (Math.random() - 0.5) * 7 });
  }

  end(phrase) {
    const c = phrase.sky;
    if (!c) return;
    c.done = true;
    if (phrase.onsets.length < 3) { c.leaving = true; return; }
    const kept = this.all.filter(x => x.done && !x.leaving);
    if (kept.length > MAX_KEPT) this.drop(kept[0]);
    c.place = this.findPlace(c);
  }

  /** The spot, out of many random ones, that crowds the other constellations least. */
  findPlace(c) {
    const { az, lo, hi } = this.view, box = o => [o.w * this.restScale(o) / 2 + 1, o.h * this.restScale(o) / 2 + 0.8];
    const mid = c.zone?.mid ?? 0, half = c.zone?.half ?? az * 0.95;
    const [w, h] = box(c), others = this.all.filter(o => o !== c && o.place && !o.leaving).map(o => [o.place, ...box(o)]);
    let best = null;
    for (let i = 0; i < 160; i++) {
      const p = { az: Math.max(w - az, Math.min(az - w, mid + (Math.random() * 2 - 1) * Math.max(0, half - w))), el: 0 };
      // The view is a rectangle, so its top edge dips toward the sides.
      p.el = lo + h + Math.random() * Math.max(0, hi - 5 * (p.az / 38) ** 2 - lo - 2 * h);
      let score = Math.random() * 2 - (c.zone ? 0 : 9) * Math.exp(-((p.az / 11) ** 2) - ((p.el - (lo + hi) / 2) / 5) ** 2);
      for (const [q, w2, h2] of others) {
        const ox = w + w2 - Math.abs(q.az - p.az), oy = h + h2 - Math.abs(q.el - p.el);
        score += ox > 0 && oy > 0 ? -4 * ox * oy : Math.min(2, Math.max(-ox, -oy) * 0.4);
      }
      if (!best || score > best.score) best = { ...p, score };
    }
    return best;
  }

  /** The oldest constellation falls into the lake as shooting stars. */
  drop(c) {
    c.leaving = true;
    c.stars.filter(s => s.top && s.lit > 0.5).slice(0, 7).forEach((s, i) => {
      const [az, el] = this.where(c, s);
      this.falling.push({ az, el, t: -i * 0.12, color: s.color, dir: az > 0 ? -1 : 1 });
    });
  }

  clear(which = () => true) { for (const c of this.all) if (c.done && !c.leaving && which(c)) this.drop(c); }

  where(c, s) { return [c.az + (s.x - c.w / 2) * c.scale, c.el + (s.y - c.mid) * c.scale]; }
  restScale(c) { return Math.min(0.46, (c.zone ? Math.min(13, c.zone.half * 1.7) : 13) / Math.max(10, c.w), this.view.az * 0.8 / Math.max(10, c.w)); }

  // ---- interaction ----

  /** The finished constellation under a point in normalized device coordinates. */
  pick(M, nx, ny, aspect) {
    let best = null;
    for (const c of this.all) {
      if (!c.done || c.leaving) continue;
      for (const s of c.stars) {
        if (!s.top || !s.pos) continue;
        const [x, y, w] = project(M, s.pos);
        if (w < 0) continue;
        const d = Math.hypot((x - nx) * aspect, y - ny);
        if (d < 0.075 && (!best || d < best.d)) best = { d, c };
      }
    }
    return best?.c ?? null;
  }

  labelAt(M, c) {
    let lo = 1e9, sx = 0, n = 0;
    for (const s of c.stars) { const [x, y] = project(M, s.pos); lo = Math.min(lo, y); sx += x; n++; }
    return [sx / n, lo];
  }

  // ---- drawing ----

  point(p, size, col, k, rays = 0) {
    if (this.np >= MAX_POINTS) return;
    this.points.set([p[0], p[1], p[2], size, col[0] * k, col[1] * k, col[2] * k, rays], this.np++ * 8);
  }

  line(a, b, width, ca, cb, k) {
    if (this.nl >= MAX_LINES) return;
    // A quad facing the viewer, soft across its width.
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const n = [d[1] * m[2] - d[2] * m[1], d[2] * m[0] - d[0] * m[2], d[0] * m[1] - d[1] * m[0]], l = Math.hypot(...n) || 1;
    const q = n.map(v => v / l * width), out = [];
    for (const [p, c, s] of [[a, ca, 1], [a, ca, -1], [b, cb, 1], [b, cb, 1], [a, ca, -1], [b, cb, -1]]) out.push(p[0] + q[0] * s, p[1] + q[1] * s, p[2] + q[2] * s, 1, c[0] * k, c[1] * k, c[2] * k, s);
    this.lines.set(out, this.nl++ * 48);
  }

  update(dt, T, eye, M, onSplash) {
    this.np = this.nl = 0;
    const { az, lo, hi } = this.view, ez = 1 - Math.exp(-dt * 0.9);
    const at = d => [eye[0] + d[0] * FAR, eye[1] + d[1] * FAR, eye[2] + d[2] * FAR];

    for (const c of this.all) {
      c.born += dt;
      const wide = c.zone ? c.zone.half * 1.8 : az * 1.35, mid = c.zone ? Math.max(-az + wide / 2, Math.min(az - wide / 2, c.zone.mid)) : 0;
      const fit = Math.min(1, wide / Math.max(8, c.w), (hi - lo) / Math.max(6, c.h));
      const goal = c.place ? { az: c.place.az, el: c.place.el, s: this.restScale(c) } : { az: mid, el: (lo + hi) / 2 + 0.5, s: fit };
      if (c.born <= dt * 1.5) { c.az = goal.az; c.el = goal.el; c.scale = goal.s; }
      if (c.place || c.done) c.settled = Math.min(1, (c.settled ?? -0.25) + dt * 0.22);
      if (!c.place || c.settled > 0) { c.az += (goal.az - c.az) * ez; c.el += (goal.el - c.el) * ez; c.scale += (goal.s - c.scale) * ez; }
      c.mid += (c.midGoal - c.mid) * ez;
      c.fade = c.leaving ? Math.max(0, (c.fade ?? 1) - dt * 0.55) : 1;
      const rest = c.place ? 1 - 0.38 * ease(Math.max(0, c.settled)) : 1;
      const bright = c.fade * (rest + c.hover * 0.9);
      let prev = null;
      for (const s of c.stars) {
        s.pulse *= Math.exp(-dt * 2.2);
        const pos = at(dirOf(...this.where(c, s)));
        s.pos = pos;
        if (s.lit <= 0) continue;
        s.age = (s.age ?? 0) + dt;
        const flare = Math.exp(-s.age * 2.4) * 2.2 + s.pulse * 3, tw = 0.82 + 0.18 * Math.sin(T * 2.3 + s.seed);
        const k = (s.top ? 1.25 : 0.5) * tw * bright * (1 + flare);
        this.point(pos, (s.top ? 1.05 : 0.6) * s.size * (0.62 + 0.38 * c.scale) * (1 + 0.5 * Math.min(1, flare)), s.color, k, s.top ? 0.5 + flare * 0.4 : 0);
      }
      for (const o of c.phrase.onsets) {
        if (!o.line) continue;
        const s = o.top.star;
        if (!s || s.lit <= 0) { prev = null; continue; }
        if (prev) {
          const grow = ease(Math.min(1, Math.min(s.age, prev.age) / 0.7));
          const end = prev.pos.map((v, i) => v + (s.pos[i] - v) * grow);
          this.line(prev.pos, end, 0.075, prev.color, s.color, (0.34 + 0.8 * Math.max(prev.pulse, s.pulse) + 0.34 * c.hover) * bright);
        }
        prev = s;
      }
    }
    this.all = this.all.filter(c => c.fade > 0.001);

    for (const m of this.motes) {
      m.t += dt / m.life;
      const end = m.star.pos;
      if (!end) continue;
      const path = u => {
        const e = u * u * (2.2 - 1.2 * u), a = m.from, up = [a[0] + m.bow * 0.4, a[1] + 3.2, a[2] - 2];
        const far = [eye[0] + (end[0] - eye[0]) * 0.55 + m.bow, eye[1] + (end[1] - eye[1]) * 0.5, eye[2] + (end[2] - eye[2]) * 0.55];
        const i = 1 - e, w = [i * i * i, 3 * i * i * e, 3 * i * e * e, e * e * e];
        return [0, 1, 2].map(k => w[0] * a[k] + w[1] * up[k] + w[2] * far[k] + w[3] * end[k]);
      };
      // A fine thread of light with a bright head.
      const head = path(Math.min(1, m.t)), near = p => Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      let a = head;
      for (let j = 1; j <= 12; j++) {
        const u = Math.min(1, m.t) - j * 0.013;
        if (u < 0) break;
        const b = path(u), k = (1 - (j - 1) / 12) ** 2;
        this.line(a, b, near(a) * 0.0021 * (0.4 + 0.6 * k), m.color, m.color, k * 0.9);
        a = b;
      }
      this.point(head, near(head) * 0.013, m.color, 1.3, 0.3);
      if (m.t >= 1) m.star.lit = 1;
    }
    this.motes = this.motes.filter(m => m.t < 1);

    for (const f of this.falling) {
      f.t += dt * 0.75;
      if (f.t < 0) continue;
      let a = null;
      for (let j = 0; j < 14; j++) {
        const u = Math.max(0, f.t - j * 0.016), b = at(dirOf(f.az + f.dir * 9 * u, f.el * (1 - u * u))), k = (1 - j / 14) ** 2;
        if (a) this.line(a, b, 0.13 * (0.3 + 0.7 * k), f.color, f.color, k * 1.2); else this.point(b, 0.9, f.color, 1.5, 0.4);
        a = b;
      }
      if (f.t >= 1) onSplash?.(Math.sin((f.az + f.dir * 9) * RAD) * 11, f.color);
    }
    this.falling = this.falling.filter(f => f.t < 1);

    for (const f of this.flies) {
      f.flash *= Math.exp(-dt * 4);
      const s = f.s, on = Math.max(0, Math.sin(T * 0.55 + s * 3)) ** 6;
      const p = [f.x + Math.sin(T * 0.21 + s) * 0.7, f.y + Math.sin(T * 0.5 + s * 2) * 0.2, f.z + Math.cos(T * 0.17 + s) * 0.6];
      this.point(p, 0.085 + f.flash * 0.2, f.color, on * 0.5 + f.flash * 3);
    }
  }

  /** Percussion lights a handful of fireflies. */
  flash(color, vel) {
    for (let i = 0; i < 9; i++) { const f = this.flies[Math.floor(Math.random() * this.flies.length)]; f.flash = vel; f.color = color; }
  }

  upload() {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pv.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.points, 0, this.np * 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lv.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lines, 0, this.nl * 48);
  }

  draw(M, { flip = 1, px }) {
    const { gl } = this;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.lp.p);
    gl.uniformMatrix4fv(this.lp.u.M, false, M); gl.uniform1f(this.lp.u.flip, flip);
    gl.bindVertexArray(this.lv.vao); gl.drawArrays(gl.TRIANGLES, 0, this.nl * 6);
    gl.useProgram(this.pp.p);
    gl.uniformMatrix4fv(this.pp.u.M, false, M); gl.uniform1f(this.pp.u.flip, flip); gl.uniform1f(this.pp.u.px, px);
    gl.bindVertexArray(this.pv.vao); gl.drawArrays(gl.POINTS, 0, this.np);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }
}
