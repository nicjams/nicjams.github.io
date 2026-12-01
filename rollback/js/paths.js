// paths.js — the tracks the marble chains roll along.
//
// A track is given one of three ways, in a 1000 × 700 board:
//   fn(t)   a parametric curve, t ∈ [0, 1]
//   poly    a polyline whose corners get rounded
//   turtle  a start point, a heading and a list of moves:
//           ['L', length] straight, ['A', radius, degrees, endRadius?] arc
//           (positive degrees turn clockwise on screen; endRadius makes a spiral)
// buildPath resamples the curve at equal arc length, finds where it crosses
// itself (the earlier pass climbs over a bridge, the later one runs beneath),
// and turns tunnel and jump fractions into distances along the track.
// Heights: alt(s) is how high the track itself is (bridges, jump ramps) and
// lift(s) how far a marble is above the track while it flies a jump.

export const BW = 1000;
export const BH = 700;
export const D = 32;          // marble diameter
export const R = D / 2;
export const BRIDGE_H = 48;   // deck height where a track crosses over itself
const BRIDGE_RAMP = 95;       // run-up either side of the deck
const RAMP_H = 12;            // lip either side of a jump
export const REACH = 22;      // shots travel along the ground: marbles higher than this are out of reach

function chaikin(pts, rounds, step = 45) {
  let p = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) p.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  for (let r = 0; r < rounds; r++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1];
      q.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by], [0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

export function turtle(start, heading, cmds) {
  let [x, y] = start;
  let h = (heading * Math.PI) / 180;
  const pts = [[x, y]];
  for (const c of cmds) {
    if (c[0] === 'L') {
      const n = Math.max(1, Math.round(c[1] / 2));
      for (let i = 0; i < n; i++) { x += (Math.cos(h) * c[1]) / n; y += (Math.sin(h) * c[1]) / n; pts.push([x, y]); }
    } else {
      const [, r0, deg, r1 = r0] = c;
      const turn = (deg * Math.PI) / 180;
      const n = Math.max(2, Math.ceil((Math.abs(turn) * (r0 + r1)) / 2 / 2));
      for (let i = 0; i < n; i++) {
        const r = r0 + ((r1 - r0) * (i + 0.5)) / n;
        const dth = turn / n;
        h += dth / 2;
        x += Math.cos(h) * Math.abs(dth) * r;
        y += Math.sin(h) * Math.abs(dth) * r;
        h += dth / 2;
        pts.push([x, y]);
      }
    }
  }
  return pts;
}

function mergeRanges(list, gap) {
  list.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const r of list) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1] + gap) last[1] = Math.max(last[1], r[1]);
    else out.push([...r]);
  }
  return out;
}

export function buildPath(def, step = 2) {
  let raw = def.turtle ? turtle(...def.turtle)
    : def.poly ? chaikin(def.poly, 6)
    : Array.from({ length: 4001 }, (_, i) => def.fn(i / 4000));
  if (def.mirrorX) raw = raw.map(([x, y]) => [BW - x, y]);
  if (def.flip) raw = raw.map(([x, y]) => [BW - x, BH - y]);

  const cum = [0];
  for (let i = 1; i < raw.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  }
  const total = cum[cum.length - 1];
  const n = Math.floor(total / step) + 1;
  const X = new Float32Array(n), Y = new Float32Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * step;
    while (j < raw.length - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j] || 1;
    const u = Math.min(1, Math.max(0, (s - cum[j]) / seg));
    X[i] = raw[j][0] + u * (raw[j + 1][0] - raw[j][0]);
    Y[i] = raw[j][1] + u * (raw[j + 1][1] - raw[j][1]);
  }
  const L = (n - 1) * step;
  const idx = (s) => Math.min(n - 1.001, Math.max(0, s / step));

  // self-crossings: the earlier pass goes over a bridge
  const over = [];
  const every = 4;
  for (let a = 0; a < n; a += every) {
    for (let b = a + Math.ceil(160 / step); b < n; b += every) {
      if (Math.abs(X[a] - X[b]) < 44 && Math.abs(Y[a] - Y[b]) < 44 && Math.hypot(X[a] - X[b], Y[a] - Y[b]) < 44) {
        over.push([a * step - 48, a * step + 48]);
      }
    }
  }
  const tunnels = mergeRanges((def.tunnels || []).map(([a, b]) => [a * L, b * L]), 30)
    .map(([a, b]) => [Math.max(0, a), Math.min(L, b)]);
  const bridges = mergeRanges(over, 20);
  const jumps = (def.jumps || []).map(([a, b]) => ({ s0: a * L, s1: b * L, h: Math.min(62, (b - a) * L * 0.36) }));
  const smooth = (u) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };

  const path = {
    L, X, Y, n, step, tunnels, bridges, jumps,
    at(s) {
      const f = idx(s), i = f | 0, u = f - i;
      return { x: X[i] + u * (X[i + 1] - X[i]), y: Y[i] + u * (Y[i + 1] - Y[i]) };
    },
    tan(s) {
      const i = Math.min(n - 2, Math.max(0, Math.round(s / step)));
      const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
      const dx = X[b] - X[a], dy = Y[b] - Y[a], m = Math.hypot(dx, dy) || 1;
      return { x: dx / m, y: dy / m };
    },
    // marbles hidden under a tunnel roof (a little slack at the mouths)
    hidden(s) {
      for (const [a, b] of tunnels) if (s > a + R * 0.6 && s < b - R * 0.6) return true;
      return false;
    },
    // height of the track surface: bridges rise over what they cross,
    // and the track tips up into a little ramp either side of a jump
    alt(s) {
      let h = 0;
      for (const [a, b] of bridges) {
        if (s > a - BRIDGE_RAMP && s < b + BRIDGE_RAMP) h = Math.max(h, BRIDGE_H * smooth(s < a ? (s - a + BRIDGE_RAMP) / BRIDGE_RAMP : s > b ? (b + BRIDGE_RAMP - s) / BRIDGE_RAMP : 1));
      }
      for (const jp of jumps) {
        if (s > jp.s0 - 60 && s < jp.s1 + 60) h = Math.max(h, RAMP_H * (s < jp.s0 ? smooth((s - jp.s0 + 60) / 60) : s > jp.s1 ? smooth((jp.s1 + 60 - s) / 60) : 1));
      }
      return h;
    },
    lift(s) {
      for (const jp of jumps) if (s > jp.s0 && s < jp.s1) { const u = (s - jp.s0) / (jp.s1 - jp.s0); return jp.h * 4 * u * (1 - u); }
      return 0;
    },
  };
  // points along tunnel roofs, for blocking shots
  path.roof = [];
  for (const [a, b] of tunnels) {
    for (let s = a + 10; s < b - 10; s += 10) path.roof.push(path.at(s));
  }
  // coarse samples, for keeping scenery off the track
  path.coarse = [];
  for (let s = 0; s <= L; s += 14) path.coarse.push(path.at(s));
  return path;
}
