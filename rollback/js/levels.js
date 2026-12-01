// levels.js — the eight boards and the scenery they sit in.
//
// Per level: env (scenery), shooter position, colours, chain speed, and any of
//   tracks    one or two chains (see paths.js); tunnels/jumps as track fractions
//   cushions  board edges that bounce shots: 'left' | 'right' | 'top' | 'bottom'
//   walls     fixed reflectors [[x1, y1], [x2, y2]]
//   spinners  rotating reflectors {x, y, len, speed}
//   portals   pairs [{x, y, a}, {x, y, a}]: a shot entering one end leaves the
//             other, turned by the difference of their facings (degrees)

export const ENVS = {
  paper: {
    bg: ['#fbf8f2', '#efe8db'], tex: 'grid', texInk: '#7a6a52', vig: 0.10,
    rim: '#fffdf8', edge: '#cbbfa9', groove: '#e5dccb', grooveLight: '#f4eee3', shadow: 'rgba(80,60,30,0.28)',
    roof: ['#d8ccb7', '#ab9d84'], chasm: '#4a3b2a', ink: '#2b2620', hole: '#1b1712', holeRim: '#9b8a6f',
    wall: '#5d6672', accent: '#2f6fde', motes: 'dust',
  },
  slate: {
    bg: ['#eef2f7', '#d9e0ea'], tex: 'tiles', texInk: '#51607a', vig: 0.12,
    rim: '#f9fbfd', edge: '#a6b2c4', groove: '#cfd7e2', grooveLight: '#e6ecf3', shadow: 'rgba(30,45,70,0.28)',
    roof: ['#c3ccd9', '#8e9bb0'], chasm: '#26303f', ink: '#18202c', hole: '#10151d', holeRim: '#7f8ea6',
    wall: '#2f3a4c', accent: '#2f6fde', motes: 'dust',
  },
  crypt: {
    bg: ['#35323a', '#1c1a1f'], tex: 'flags', texInk: '#000000', vig: 0.45,
    rim: '#56525c', edge: '#121114', groove: '#2c2a30', grooveLight: '#3e3b44', shadow: 'rgba(0,0,0,0.6)',
    roof: ['#6b645b', '#3c3833'], chasm: '#000000', ink: '#f3ece2', hole: '#000000', holeRim: '#d0642f',
    wall: '#a9a39a', accent: '#ff8a3d', motes: 'embers',
  },
  lagoon: {
    bg: ['#d8f2f0', '#9fd6d6'], tex: 'caustics', texInk: '#ffffff', vig: 0.14,
    rim: '#f2fbfb', edge: '#5fa8ab', groove: '#bde2e1', grooveLight: '#dcf2f1', shadow: 'rgba(10,70,75,0.3)',
    roof: ['#a9d5d4', '#5e9fa1'], chasm: '#0d4a52', ink: '#0b3537', hole: '#062427', holeRim: '#3b9ea3',
    wall: '#1f5f63', accent: '#0a8f96', motes: 'bubbles',
  },
  dunes: {
    bg: ['#f8e9cb', '#e6c993'], tex: 'ripples', texInk: '#8a5f25', vig: 0.16,
    rim: '#fff7e6', edge: '#c49b5c', groove: '#ecd6ab', grooveLight: '#f8e8c8', shadow: 'rgba(110,70,20,0.3)',
    roof: ['#e1c48f', '#ad8549'], chasm: '#3b250d', ink: '#3a2810', hole: '#21150a', holeRim: '#b9864a',
    wall: '#6b4a24', accent: '#d9572b', motes: 'dust',
  },
  meadow: {
    bg: ['#eff7e6', '#cfe5bb'], tex: 'grass', texInk: '#4f7f35', vig: 0.12,
    rim: '#fbfff6', edge: '#93b77a', groove: '#d8e9c9', grooveLight: '#ebf5e1', shadow: 'rgba(40,70,20,0.28)',
    roof: ['#c9b893', '#8e7a55'], chasm: '#2a3a18', ink: '#203018', hole: '#131b0c', holeRim: '#7da35f',
    wall: '#4b5a3a', accent: '#2f8f4e', motes: 'fireflies',
  },
  brass: {
    bg: ['#30253b', '#18121f'], tex: 'gears', texInk: '#d6a85a', vig: 0.42,
    rim: '#4f405e', edge: '#0f0b14', groove: '#2e2539', grooveLight: '#41344f', shadow: 'rgba(0,0,0,0.6)',
    roof: ['#8a6a3c', '#4f3b20'], chasm: '#000000', ink: '#f6ead5', hole: '#000000', holeRim: '#d6a85a',
    wall: '#d6a85a', accent: '#f0b44c', motes: 'sparks',
  },
  night: {
    bg: ['#1a2442', '#0a0f1f'], tex: 'stars', texInk: '#ffffff', vig: 0.40,
    rim: '#34426d', edge: '#060912', groove: '#1d2645', grooveLight: '#2a375e', shadow: 'rgba(0,0,0,0.6)',
    roof: ['#3d4a73', '#232b47'], chasm: '#000000', ink: '#e9efff', hole: '#000000', holeRim: '#7b8cff',
    wall: '#9fb0e8', accent: '#7b8cff', motes: 'fireflies',
  },
};

const CX = 500, CY = 350;
const sgnPow = (v, p) => Math.sign(v) * Math.abs(v) ** p;

export const LEVELS = [
  {
    id: 'first-light', name: 'First Light', env: 'paper',
    tags: ['Tunnel'],
    blurb: 'A gentle spiral to learn the roll-back.',
    shooter: { x: CX, y: CY }, colors: 4, speed: 30,
    tracks: [{
      count: 50, tunnels: [[0, 0.07], [0.52, 0.6]],
      fn(t) {
        const th = -Math.PI / 2 + t * 2.3 * 2 * Math.PI;
        const r = 312 - t * 178;
        return [CX + 1.38 * r * Math.cos(th), CY + r * Math.sin(th)];
      },
    }],
  },
  {
    id: 'ricochet', name: 'Ricochet', env: 'slate',
    tags: ['Bank shots', 'Cushions'],
    blurb: 'The walls bounce. Bank around the blocker to reach the back rows.',
    shooter: { x: CX, y: 622 }, colors: 4, speed: 25,
    cushions: ['left', 'right', 'top'],
    walls: [[[426, 468], [574, 468]], [[120, 610], [236, 512]], [[764, 512], [880, 610]]],
    tracks: [{
      count: 48, tunnels: [[0, 0.06]],
      turtle: [[60, 72], 0, [['L', 800], ['A', 60, 180], ['L', 720], ['A', 60, -180], ['L', 560]]],
    }],
  },
  {
    id: 'undercroft', name: 'Undercroft', env: 'crypt',
    tags: ['Tunnels', 'Bridge'],
    blurb: 'The chain dives under its own bridge. You cannot hit what you cannot see.',
    shooter: { x: CX, y: CY }, colors: 5, speed: 31,
    tracks: [{
      count: 62, tunnels: [[0.86, 0.93]],
      turtle: [[500, 8], 90, [
        ['L', 142], ['A', 50, -90], ['L', 110], ['A', 150, 180, 166], ['L', 320],
        ['A', 172, 180, 210], ['L', 320], ['A', 212, 180, 240], ['L', 320], ['A', 240, 90, 272], ['L', 110],
      ]],
    }],
  },
  {
    id: 'wormholes', name: 'Wormholes', env: 'lagoon',
    tags: ['Portals', 'Shield'],
    blurb: 'A shield guards the back rows. Fire into a portal and come out above them.',
    shooter: { x: CX, y: 606 }, colors: 4, speed: 27,
    walls: [[[290, 322], [710, 322]]],
    portals: [
      [{ x: 112, y: 560, a: 0 }, { x: 500, y: 160, a: 90 }],
      [{ x: 888, y: 560, a: 180 }, { x: 500, y: 26, a: 90 }],
    ],
    tracks: [{
      count: 50, tunnels: [[0, 0.05]],
      turtle: [[60, 80], 0, [['L', 700], ['A', 80, 180], ['L', 520], ['A', 80, -180], ['L', 520]]],
    }],
  },
  {
    id: 'leap', name: 'Leap', env: 'dunes',
    tags: ['Jumps', 'Chasms'],
    blurb: 'The chain jumps three chasms. At the top of a jump it is out of reach; clip it low for a bonus.',
    shooter: { x: CX, y: CY }, colors: 5, speed: 32,
    tracks: [{
      count: 64, tunnels: [[0, 0.06]], jumps: [[0.29, 0.345], [0.47, 0.525], [0.71, 0.765]],
      fn(t) {
        const th = Math.PI + t * 1.55 * 2 * Math.PI;
        const a = 445 - t * 215, b = 300 - t * 150;
        return [CX + a * sgnPow(Math.cos(th), 0.55), CY + b * sgnPow(Math.sin(th), 0.55)];
      },
    }],
  },
  {
    id: 'twin-rivers', name: 'Twin Rivers', env: 'meadow',
    tags: ['Two chains', 'Jumps'],
    blurb: 'Two chains, two holes. Keep both of them back.',
    shooter: { x: CX, y: 362 }, colors: 4, speed: 26,
    tracks: [0, 1].map((side) => ({
      count: 36, delay: side * 4, mirrorX: side === 1, tunnels: [[0, 0.08]], jumps: [[0.33, 0.4]],
      turtle: [[462, 45], 180, [
        ['L', 302], ['A', 100, -90], ['L', 400], ['A', 100, -90], ['L', 200], ['A', 90, -180],
        ['L', 150], ['A', 70, 90], ['L', 150], ['A', 80, 90], ['L', 150],
      ]],
    })),
  },
  {
    id: 'clockwork', name: 'Clockwork', env: 'brass',
    tags: ['Spinners', 'Tunnels'],
    blurb: 'Two rotating mirrors turn around the shooter. Time your shots, or use them.',
    shooter: { x: CX, y: CY }, colors: 5, speed: 33,
    spinners: [{ x: 362, y: 350, len: 54, speed: 0.9 }, { x: 638, y: 350, len: 54, speed: -0.9 }],
    tracks: [{
      count: 66, tunnels: [[0, 0.07], [0.42, 0.5]],
      fn(t) {
        const th = -Math.PI / 2 + t * 1.6 * 2 * Math.PI;
        const base = 316 - t * 128;
        const r = base * (1 + 0.065 * Math.cos(8 * th));
        return [CX + 1.36 * r * Math.cos(th), CY + 0.95 * r * Math.sin(th)];
      },
    }],
  },
  {
    id: 'gauntlet', name: 'Gauntlet', env: 'night',
    tags: ['Everything'],
    blurb: 'Two chains, portals, spinners, a jump and a tunnel.',
    shooter: { x: CX, y: CY }, colors: 5, speed: 29,
    cushions: ['left', 'right'],
    spinners: [{ x: 230, y: 350, len: 50, speed: 1.1 }, { x: 770, y: 350, len: 50, speed: -1.1 }],
    portals: [
      [{ x: 64, y: 350, a: 0 }, { x: 500, y: 118, a: 270 }],
      [{ x: 936, y: 350, a: 180 }, { x: 500, y: 582, a: 90 }],
    ],
    tracks: [0, 1].map((side) => ({
      count: 42, delay: side * 3, flip: side === 1,
      tunnels: side ? [[0, 0.06], [0.3, 0.44]] : [[0, 0.06]],
      jumps: side ? [] : [[0.74, 0.8]],
      turtle: [[60, 52], 0, [['L', 760], ['A', 66, 180], ['L', 520]]],
    })),
  },
];
