// render.js — flat 2D painting, in board units (1000 × 700): the board's
// surface texture for the 3D view, and the little level pictures in the menu.

import { BW, BH, D, R } from './paths.js';

export const PALETTE = [
  { hex: '#2f6fde', glyph: 'ring' },     // cobalt
  { hex: '#e5484d', glyph: 'dot' },      // red
  { hex: '#f2b22e', glyph: 'tri' },      // gold
  { hex: '#22a06b', glyph: 'square' },   // green
  { hex: '#8e5bd8', glyph: 'diamond' },  // violet
  { hex: '#16b3c9', glyph: 'plus' },     // cyan
];
export const PORTAL_COLORS = ['#ff8a3d', '#a66bff'];

const TAU = Math.PI * 2;

// a small seeded random, so scenery is the same every time a level is drawn
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return `rgb(${r},${g},${b})`;
}
export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
const devScale = (ctx) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; };

// ---- background -------------------------------------------------------------

export function paintBackground(ctx, env, seed = 7) {
  const rand = rng(seed);
  const g = ctx.createLinearGradient(0, 0, 0, BH);
  g.addColorStop(0, env.bg[0]);
  g.addColorStop(1, env.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(-20, -20, BW + 40, BH + 40);

  ctx.save();
  const ink = env.texInk;
  ctx.lineCap = 'round';
  switch (env.tex) {
    case 'grid':
      for (let x = 0; x <= BW; x += 25) {
        ctx.strokeStyle = rgba(ink, x % 100 ? 0.05 : 0.1);
        ctx.lineWidth = x % 100 ? 0.6 : 1;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, BH); ctx.stroke();
      }
      for (let y = 0; y <= BH; y += 25) {
        ctx.strokeStyle = rgba(ink, y % 100 ? 0.05 : 0.1);
        ctx.lineWidth = y % 100 ? 0.6 : 1;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(BW, y); ctx.stroke();
      }
      break;
    case 'tiles':
      for (let row = 0, y = 0; y < BH; row++, y += 100) {
        for (let x = row % 2 ? -62 : 0; x < BW; x += 125) {
          ctx.fillStyle = rgba(ink, 0.02 + rand() * 0.05);
          ctx.fillRect(x + 2, y + 2, 121, 96);
          ctx.strokeStyle = rgba('#ffffff', 0.5);
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 2.5, y + 2.5, 120, 95);
        }
      }
      break;
    case 'flags': {
      for (let y = -10; y < BH; y += 78) {
        let x = -rand() * 60;
        while (x < BW) {
          const w = 70 + rand() * 70;
          const jit = () => (rand() - 0.5) * 8;
          ctx.beginPath();
          ctx.moveTo(x + 3 + jit(), y + 3 + jit());
          ctx.lineTo(x + w - 3 + jit(), y + 3 + jit());
          ctx.lineTo(x + w - 3 + jit(), y + 75 + jit());
          ctx.lineTo(x + 3 + jit(), y + 75 + jit());
          ctx.closePath();
          ctx.fillStyle = rand() < 0.5 ? rgba('#ffffff', 0.025 + rand() * 0.04) : rgba('#000000', 0.06 + rand() * 0.1);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.lineWidth = 3;
          ctx.stroke();
          x += w;
        }
      }
      break;
    }
    case 'caustics':
      for (let i = 0; i < 46; i++) {
        const y0 = rand() * BH, a = 10 + rand() * 30, f = 0.004 + rand() * 0.01, ph = rand() * TAU, tilt = (rand() - 0.5) * 0.4;
        ctx.strokeStyle = rgba(ink, 0.08 + rand() * 0.12);
        ctx.lineWidth = 1 + rand() * 2.5;
        ctx.beginPath();
        for (let x = -20; x <= BW + 20; x += 10) {
          const y = y0 + Math.sin(x * f + ph) * a + Math.sin(x * f * 2.7 + ph * 2) * a * 0.3 + x * tilt;
          x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    case 'ripples':
      for (let y = -20; y < BH + 30; y += 16) {
        const ph = rand() * TAU;
        for (const [dy, col, a] of [[0, '#000000', 0.06], [2.5, '#ffffff', 0.22]]) {
          ctx.strokeStyle = col === '#000000' ? rgba(ink, a) : rgba(col, a);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (let x = -20; x <= BW + 20; x += 10) {
            const yy = y + dy + Math.sin(x * 0.011 + ph) * 9 + Math.sin(x * 0.033 + y * 0.05) * 3;
            x < 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }
      }
      break;
    case 'grass':
      for (let i = 0; i < 1400; i++) {
        const x = rand() * BW, y = rand() * BH, l = 4 + rand() * 7, a = -Math.PI / 2 + (rand() - 0.5) * 0.9;
        ctx.strokeStyle = rgba(ink, 0.1 + rand() * 0.14);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
      }
      for (let i = 0; i < 70; i++) {
        const x = rand() * BW, y = rand() * BH;
        ctx.fillStyle = ['#ffffff', '#f6d24a', '#e98bb0'][i % 3];
        ctx.globalAlpha = 0.7;
        for (let p = 0; p < 5; p++) { ctx.beginPath(); ctx.arc(x + Math.cos(p * 1.26) * 2.6, y + Math.sin(p * 1.26) * 2.6, 1.8, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      break;
    case 'gears':
      for (let i = 0; i < 9; i++) {
        const x = rand() * BW, y = rand() * BH, r = 40 + rand() * 90, teeth = 10 + Math.floor(r / 9);
        ctx.strokeStyle = rgba(ink, 0.07 + rand() * 0.06);
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let k = 0; k <= teeth * 4; k++) {
          const a = (k / (teeth * 4)) * TAU, rr = k % 4 < 2 ? r : r * 0.88;
          k ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, TAU); ctx.stroke();
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * TAU;
          ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3); ctx.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86); ctx.stroke();
        }
      }
      break;
    case 'stars':
      for (const [x, y, r, c] of [[220, 180, 260, '#6b4cff'], [800, 520, 300, '#1fb6c9'], [620, 120, 200, '#ff5fa2']]) {
        const n = ctx.createRadialGradient(x, y, 0, x, y, r);
        n.addColorStop(0, rgba(c, 0.13));
        n.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = n;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 320; i++) {
        const x = rand() * BW, y = rand() * BH, r = rand() ** 3 * 1.8 + 0.4;
        ctx.fillStyle = rgba('#ffffff', 0.25 + rand() * 0.6);
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
      break;
  }
  ctx.restore();

  // speckle and vignette
  ctx.save();
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.07)';
    ctx.fillRect(rand() * BW, rand() * BH, 1.2, 1.2);
  }
  const v = ctx.createRadialGradient(BW / 2, BH / 2, 200, BW / 2, BH / 2, 680);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${env.vig})`);
  ctx.fillStyle = v;
  ctx.fillRect(-20, -20, BW + 40, BH + 40);
  ctx.restore();
}

// ---- track ------------------------------------------------------------------

function tracePath(ctx, path, s0, s1) {
  const { X, Y, step } = path;
  const a = Math.max(0, Math.floor(s0 / step)), b = Math.min(X.length - 1, Math.ceil(s1 / step));
  ctx.moveTo(X[a], Y[a]);
  for (let i = a + 1; i < b; i += 2) ctx.lineTo(X[i], Y[i]);
  ctx.lineTo(X[b], Y[b]);
}

function strokeRanges(ctx, path, ranges, width, style, alpha = 1) {
  ctx.beginPath();
  for (const [a, b] of ranges) tracePath(ctx, path, a, b);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.globalAlpha = alpha;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// the carved channel, drawn over the given ranges
function channel(ctx, path, env, ranges, k) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = env.shadow;
  ctx.shadowBlur = 16 * k;
  ctx.shadowOffsetY = 5 * k;
  strokeRanges(ctx, path, ranges, D + 18, env.rim);
  ctx.restore();
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.translate(-0.8, -1.4);
  strokeRanges(ctx, path, ranges, D + 14, '#ffffff', 0.45);
  ctx.translate(0.8, 1.4);
  strokeRanges(ctx, path, ranges, D + 9, env.edge);
  strokeRanges(ctx, path, ranges, D + 5, env.groove);
  ctx.translate(1.2, 2.6);
  strokeRanges(ctx, path, ranges, D - 6, env.grooveLight, 0.8);
  ctx.translate(-1.2, -2.6);
  ctx.setLineDash([2, 10]);
  strokeRanges(ctx, path, ranges, 1.2, env.edge, 0.7);
  ctx.setLineDash([]);
  ctx.restore();
}

function frameAt(path, s) {
  const p = path.at(s), t = path.tan(s);
  return { x: p.x, y: p.y, a: Math.atan2(t.y, t.x) };
}

// background, channel, chasms and ramps: everything under the marbles
export function paintTrackBase(ctx, path, env) {
  const k = devScale(ctx);
  const open = [];
  let from = 0;
  for (const jp of path.jumps) { open.push([from, jp.s0]); from = jp.s1; }
  open.push([from, path.L]);

  // chasms under the jumps
  for (const jp of path.jumps) {
    ctx.save();
    ctx.lineCap = 'round';
    strokeRanges(ctx, path, [[jp.s0 + 8, jp.s1 - 8]], D + 40, rgba(env.chasm, 0.35));
    strokeRanges(ctx, path, [[jp.s0 + 10, jp.s1 - 10]], D + 26, rgba(env.chasm, 0.75));
    strokeRanges(ctx, path, [[jp.s0 + 14, jp.s1 - 14]], D + 6, env.chasm);
    ctx.restore();
  }

  channel(ctx, path, env, open, k);

  // launch and landing ramps
  for (const jp of path.jumps) {
    for (const [s, dir] of [[jp.s0, 1], [jp.s1, -1]]) {
      const f = frameAt(path, s);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.a + (dir < 0 ? Math.PI : 0));
      const w = D / 2 + 9;
      const g = ctx.createLinearGradient(-30, 0, 4, 0);
      g.addColorStop(0, env.rim);
      g.addColorStop(1, shade(env.edge.startsWith('#') ? env.edge : '#888888', 0.2));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-30, -w); ctx.lineTo(4, -w + 2); ctx.lineTo(4, w - 2); ctx.lineTo(-30, w);
      ctx.closePath();
      ctx.fill();
      // hazard stripes
      ctx.save();
      ctx.clip();
      ctx.fillStyle = rgba(env.accent, 0.55);
      for (let x = -40; x < 10; x += 10) { ctx.beginPath(); ctx.moveTo(x, -w); ctx.lineTo(x + 5, -w); ctx.lineTo(x + 5 + 2 * w * 0.3, w); ctx.lineTo(x + 2 * w * 0.3, w); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = env.edge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
    // flight line
    ctx.save();
    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = rgba(env.ink, 0.25);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let s = jp.s0; s <= jp.s1; s += 6) {
      const p = path.at(s), h = path.lift(s);
      s === jp.s0 ? ctx.moveTo(p.x, p.y - h) : ctx.lineTo(p.x, p.y - h);
    }
    ctx.stroke();
    ctx.restore();
  }

  // entry mouth if the chain does not start in a tunnel
  if (!path.tunnels.some(([a]) => a <= 1)) mouth(ctx, path, 0, 1, env);
}

function mouth(ctx, path, s, dir, env) {
  const f = frameAt(path, s);
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(f.a + (dir < 0 ? Math.PI : 0));
  const g = ctx.createLinearGradient(-8, 0, 14, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, D / 2 + 4, 0, -Math.PI / 2, Math.PI / 2);
  ctx.ellipse(0, 0, 4, D / 2 + 4, 0, Math.PI / 2, -Math.PI / 2, true);
  ctx.fill();
  ctx.restore();
}

// tunnel roofs and bridges: everything drawn over the marbles
export function paintTrackTop(ctx, path, env) {
  const k = devScale(ctx);
  for (const [a, b] of path.tunnels) {
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.shadowColor = env.shadow;
    ctx.shadowBlur = 14 * k;
    ctx.shadowOffsetY = 6 * k;
    strokeRanges(ctx, path, [[a, b]], D + 26, env.roof[1]);
    ctx.restore();
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    strokeRanges(ctx, path, [[a, b]], D + 18, env.roof[0]);
    ctx.translate(-1, -2.5);
    strokeRanges(ctx, path, [[a + 2, b - 2]], D - 2, '#ffffff', 0.22);
    ctx.translate(1, 2.5);
    // ribs
    ctx.strokeStyle = env.roof[1];
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.55;
    for (let s = a + 13; s < b - 8; s += 26) {
      const f = frameAt(path, s), nx = -Math.sin(f.a), ny = Math.cos(f.a), w = D / 2 + 10;
      ctx.beginPath(); ctx.moveTo(f.x - nx * w, f.y - ny * w); ctx.lineTo(f.x + nx * w, f.y + ny * w); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (a > 1) mouth(ctx, path, a, 1, env);
    else mouth(ctx, path, 2, 1, env);
    if (b < path.L - 1) mouth(ctx, path, b, -1, env);
  }

  if (path.bridges.length) {
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.shadowColor = env.shadow;
    ctx.shadowBlur = 18 * k;
    ctx.shadowOffsetY = 8 * k;
    strokeRanges(ctx, path, path.bridges, D + 30, env.roof[1]);
    ctx.restore();
    ctx.save();
    ctx.lineCap = 'butt';
    strokeRanges(ctx, path, path.bridges, D + 24, env.roof[0]);
    ctx.restore();
    channel(ctx, path, env, path.bridges, k);
  }
}

// ---- hole -------------------------------------------------------------------

export function paintHole(ctx, path, env, t, warn) {
  const e = path.at(path.L);
  const r = R + 12;
  ctx.save();
  ctx.translate(e.x, e.y);
  if (warn > 0) {
    const gl = ctx.createRadialGradient(0, 0, r, 0, 0, r + 40 * warn);
    gl.addColorStop(0, `rgba(229,72,77,${0.5 * warn * (0.6 + 0.4 * Math.sin(t * 9))})`);
    gl.addColorStop(1, 'rgba(229,72,77,0)');
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(0, 0, r + 40 * warn, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = env.rim;
  ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, TAU); ctx.fill();
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r + 2);
  g.addColorStop(0, '#000000');
  g.addColorStop(0.7, env.hole);
  g.addColorStop(1, env.holeRim);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r + 2, 0, TAU); ctx.fill();
  ctx.rotate(t * 2.2);
  ctx.strokeStyle = rgba(env.holeRim.startsWith('#') ? env.holeRim : '#888888', 0.55);
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    ctx.rotate(TAU / 5);
    ctx.beginPath();
    for (let u = 0; u <= 1; u += 0.1) {
      const rr = r * (1 - u * 0.9), a = u * 2.4;
      u ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = warn > 0 ? `rgba(229,72,77,${0.6 + 0.4 * warn})` : env.edge;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(e.x, e.y, r + 6, 0, TAU); ctx.stroke();
}

// ---- reflectors, spinners, portals -------------------------------------

function bar(ctx, x1, y1, x2, y2, env, flash, k) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 8 * k;
  ctx.shadowOffsetY = 4 * k;
  ctx.strokeStyle = shade(env.wall, -0.35);
  ctx.lineWidth = 12;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = env.wall;
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x1 - 0.6, y1 - 1.8); ctx.lineTo(x2 - 0.6, y2 - 1.8); ctx.stroke();
  if (flash > 0) {
    ctx.strokeStyle = `rgba(255,255,255,${flash})`;
    ctx.lineWidth = 14;
    ctx.globalAlpha = flash * 0.8;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const [x, y] of [[x1, y1], [x2, y2]]) {
    ctx.fillStyle = shade(env.wall, 0.35);
    ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

export function paintWalls(ctx, walls, env) {
  const k = devScale(ctx);
  for (const w of walls) {
    if (w.edge) {
      const horiz = w.y1 === w.y2;
      const inset = 9;
      const g = horiz
        ? ctx.createLinearGradient(0, w.y1, 0, w.y1 + (w.y1 ? -inset : inset))
        : ctx.createLinearGradient(w.x1, 0, w.x1 + (w.x1 ? -inset : inset), 0);
      g.addColorStop(0, rgba(env.accent, 0.55 + 0.45 * w.flash));
      g.addColorStop(1, rgba(env.accent, 0));
      ctx.fillStyle = g;
      if (horiz) ctx.fillRect(0, w.y1 ? w.y1 - inset : 0, BW, inset);
      else ctx.fillRect(w.x1 ? w.x1 - inset : 0, 0, inset, BH);
      continue;
    }
    bar(ctx, w.x1, w.y1, w.x2, w.y2, env, w.flash, k);
  }
}

export function paintSpinner(ctx, sp, ang, env) {
  const k = devScale(ctx);
  const c = Math.cos(ang) * sp.len, s = Math.sin(ang) * sp.len;
  ctx.save();
  ctx.strokeStyle = rgba(env.wall, 0.18);
  ctx.setLineDash([2, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.len, 0, TAU); ctx.stroke();
  ctx.restore();
  bar(ctx, sp.x - c, sp.y - s, sp.x + c, sp.y + s, env, sp.flash || 0, k);
  ctx.fillStyle = shade(env.wall, -0.4);
  ctx.beginPath(); ctx.arc(sp.x, sp.y, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = shade(env.wall, 0.3);
  ctx.beginPath(); ctx.arc(sp.x, sp.y, 4, 0, TAU); ctx.fill();
}

export function paintPortals(ctx, portals, t) {
  portals.forEach((pair, pi) => {
    const col = PORTAL_COLORS[pi % PORTAL_COLORS.length];
    for (const p of pair) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 52);
      glow.addColorStop(0, rgba(col, 0.55));
      glow.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.fill();
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 27);
      core.addColorStop(0, '#05030a');
      core.addColorStop(0.65, shade(col, -0.6));
      core.addColorStop(1, col);
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill();
      // swirl
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(t * (1.6 + i * 0.7) * (i % 2 ? -1 : 1) + i);
        ctx.strokeStyle = rgba('#ffffff', 0.35 + 0.2 * i);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 10 + i * 6, 0, Math.PI * (0.6 + 0.3 * i)); ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = shade(col, 0.45);
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.arc(0, 0, 29, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      // facing: shots leave this way
      ctx.rotate((p.a * Math.PI) / 180);
      ctx.fillStyle = rgba('#ffffff', 0.8);
      ctx.beginPath(); ctx.moveTo(38, 0); ctx.lineTo(32, -5); ctx.lineTo(32, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  });
}

// ---- shared with the 3D view --------------------------------------------------

// the small symbol each colour carries, for telling colours apart without colour
export function drawGlyph(ctx, kind, s) {
  ctx.beginPath();
  switch (kind) {
    case 'ring': ctx.arc(0, 0, s, 0, TAU); ctx.stroke(); return;
    case 'dot': ctx.arc(0, 0, s * 0.7, 0, TAU); ctx.fill(); return;
    case 'tri': ctx.moveTo(0, -s); ctx.lineTo(s * 0.9, s * 0.6); ctx.lineTo(-s * 0.9, s * 0.6); ctx.closePath(); ctx.stroke(); return;
    case 'square': ctx.rect(-s * 0.75, -s * 0.75, s * 1.5, s * 1.5); ctx.stroke(); return;
    case 'diamond': ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath(); ctx.fill(); return;
    case 'plus': ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke(); return;
  }
}

// the pits the chain jumps over, painted onto the board
export function paintChasms(ctx, path, env) {
  for (const jp of path.jumps) {
    ctx.save();
    ctx.lineCap = 'round';
    strokeRanges(ctx, path, [[jp.s0 + 6, jp.s1 - 6]], D + 46, rgba(env.chasm, 0.3));
    strokeRanges(ctx, path, [[jp.s0 + 8, jp.s1 - 8]], D + 32, rgba(env.chasm, 0.7));
    strokeRanges(ctx, path, [[jp.s0 + 12, jp.s1 - 12]], D + 14, env.chasm);
    ctx.restore();
  }
}
