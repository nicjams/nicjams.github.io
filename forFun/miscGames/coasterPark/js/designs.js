// Ready-made coaster designs (piece lists from the station start, heading +x).
// Each one closes back on its station; tests/track.test.mjs checks they run.

const S = (type, o = {}) => ({ type, ...o });
const st = (p = 0, chain = false) => S('straight', { p0: p, chain });
const sl = (a, b, chain = false) => S('slope', { p0: a, p1: b, chain });
const tr = (dir, size = 'S', p = 0, banked = true) => S('turn', { dir, size, p0: p, banked });
const rep = (n, f) => Array.from({ length: n }, f);

export const DESIGNS = [
  {
    id: 'comet', name: 'Comet', kind: 'steel',
    blurb: 'A 21 m lift, a vertical loop and an airtime hill.',
    footprint: [32, 15],
    pieces: [
      ...rep(4, () => S('station')), st(0),
      sl(0, 1, true), sl(1, 2, true), st(2, true), sl(2, 1, true), sl(1, 0, true),
      st(0),
      tr(1, 'L'), tr(1, 'L'),
      sl(0, -1), sl(-1, -2), st(-2), sl(-2, -1), sl(-1, 0),
      S('loop', { dir: 1 }),
      sl(0, 1), sl(1, 0), sl(0, -1), sl(-1, 0),
      S('brakes'),
      tr(1, 'L'), st(0), tr(1, 'M'),
      ...rep(9, () => st(0)),
    ],
  },
  {
    id: 'timberwolf', name: 'Timber Wolf', kind: 'wooden',
    blurb: 'An out-and-back woodie with two big airtime hills.',
    footprint: [27, 14],
    pieces: [
      ...rep(4, () => S('station')), st(0),
      sl(0, 1, true), sl(1, 2, true), st(2, true), sl(2, 1, true), sl(1, 0, true),
      tr(1, 'L'), tr(1, 'L'),
      sl(0, -1), sl(-1, -2), st(-2), sl(-2, -1), sl(-1, 0),
      sl(0, 1), st(1), sl(1, 0), sl(0, -1), st(-1), sl(-1, 0),
      tr(1, 'L'), tr(1, 'L'),
      st(0), st(0), S('brakes'), st(0), st(0),
    ],
  },
  {
    id: 'hopper', name: 'Bunny Hopper', kind: 'junior',
    blurb: 'A gentle family coaster with little dips.',
    footprint: [17, 8],
    pieces: [
      ...rep(4, () => S('station')), st(0),
      sl(0, 1, true), st(1, true), st(1, true), sl(1, 0, true),
      tr(1, 'M'), tr(1, 'M'),
      sl(0, -1), sl(-1, 0), st(0), sl(0, -1), sl(-1, 0),
      S('brakes'), st(0),
      tr(1, 'M'), tr(1, 'M'),
    ],
  },
];
