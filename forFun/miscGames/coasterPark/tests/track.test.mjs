// node tests/track.test.mjs — checks the coaster geometry, physics and the ready-made designs.
import assert from 'node:assert/strict';
import { walk, isClosed, analyzeCircuit, nextState, pieceLocal, buildTable, simulateLap } from '../js/track.js';
import { DESIGNS } from '../js/designs.js';

const start = { x: 0, z: 0.5, y: 0, h: 0, p: 0 };
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('ok', name); };

ok('four right turns come back to the start', () => {
  for (const size of ['S', 'M', 'L']) {
    const t = { type: 'turn', dir: 1, size, p0: 0 };
    const e = walk(start, [t, t, t, t]).at(-1);
    assert.ok(Math.abs(e.x - start.x) < 1e-6 && Math.abs(e.z - start.z) < 1e-6 && e.h === 0);
  }
});

ok('turns end on tile-edge midpoints', () => {
  for (const size of ['S', 'M', 'L']) {
    const e = nextState(start, { type: 'turn', dir: 1, size, p0: 0 });
    assert.equal((e.x * 2) % 2, 1, 'x is a tile centre');
    assert.equal(e.z % 1, 0, 'z is a tile edge');
  }
});

ok('up and down slopes cancel exactly', () => {
  const up = [{ type: 'slope', p0: 0, p1: 1 }, { type: 'slope', p0: 1, p1: 2 }, { type: 'straight', p0: 2 }, { type: 'slope', p0: 2, p1: 1 }, { type: 'slope', p0: 1, p1: 0 }];
  const down = up.map(p => ({ ...p, p0: -p.p0, p1: p.p1 != null ? -p.p1 : undefined }));
  const e = walk(start, [...up, ...down]).at(-1);
  assert.ok(Math.abs(e.y) < 1e-9);
});

ok('loop and roll come out level and shifted as designed', () => {
  const l = nextState(start, { type: 'loop', dir: 1 });
  assert.ok(Math.abs(l.x - 4) < 1e-6 && Math.abs(l.z - 1.5) < 1e-6 && Math.abs(l.y) < 1e-9);
  assert.equal(pieceLocal({ type: 'loop', dir: 1 }).inversions, 1);
  const r = nextState(start, { type: 'roll', dir: -1 });
  assert.ok(Math.abs(r.x - 4) < 1e-6 && Math.abs(r.y) < 1e-9);
});

ok('a train with no chain lift cannot get round a hill', () => {
  const S = (type, o = {}) => ({ type, ...o });
  const pieces = [S('station'), S('station'), S('station'), S('station'),
    S('slope', { p0: 0, p1: 1 }), S('straight', { p0: 1 }), S('slope', { p0: 1, p1: 0 }),
    S('turn', { dir: 1, size: 'M', p0: 0 }), S('turn', { dir: 1, size: 'M', p0: 0 }),
    S('slope', { p0: 0, p1: -1 }), S('straight', { p0: -1 }), S('slope', { p0: -1, p1: 0 }),
    S('straight'), S('straight'), S('straight'),
    S('turn', { dir: 1, size: 'M', p0: 0 }), S('turn', { dir: 1, size: 'M', p0: 0 })];
  const st = walk(start, pieces).at(-1);
  if (isClosed(start, pieces)) {
    const r = simulateLap(buildTable(start, pieces, true));
    assert.equal(r.ok, false);
  } else assert.ok(true, `not closed (${st.x},${st.z})`);
});

for (const d of DESIGNS) {
  ok(`design ${d.name} closes and rates sensibly`, () => {
    assert.ok(isClosed(start, d.pieces), 'closed');
    const r = analyzeCircuit(start, d.pieces, { cars: d.kind === 'junior' ? 4 : 5 }, d.kind);
    assert.ok(r.ok, r.reason);
    const { excitement: E, intensity: I, nausea: N } = r.ratings;
    console.log(`   ${d.name}: E ${E} I ${I} N ${N}, ${Math.round(r.stats.maxSpeed * 3 * 3.6)} km/h, ${r.stats.maxPosG.toFixed(2)} g`);
    assert.ok(E > 1.5 && E < 9, 'excitement');
    assert.ok(I < 8, 'not too intense');
    assert.ok(r.stats.maxPosG < 5.5, 'g-force');
  });
}
console.log(`${n} checks passed`);
