// Twelve colors, one per pitch class (C first). All stored as sRGB hex.
// Sources for the historical sets are listed in README.md.

export const PALETTES = {
  fifths: {
    name: 'Circle of fifths',
    note: 'Notes that sound close together look close together.',
    colors: fifths(),
  },
  scriabin: {
    name: 'Scriabin, 1911',
    note: 'The color organ part in Prometheus, as usually reconstructed.',
    colors: ['#ff2a1a', '#a044ff', '#ffe22e', '#6f7fa6', '#8fd0ff', '#b01c22',
      '#3f6bff', '#ff8a1f', '#c07bff', '#2fd65a', '#93879f', '#4fb0ff'],
  },
  castel: {
    name: 'Castel, 1734',
    note: 'Louis-Bertrand Castel’s plan for a harpsichord that plays light.',
    colors: ['#2f63ff', '#18b7b0', '#27c24c', '#94a32a', '#ffe02e', '#ffb62a',
      '#ff7f22', '#ff2e26', '#d3123f', '#9a3cff', '#7a5aa8', '#4a35d8'],
  },
};

function fifths() {
  // Walk the circle of fifths once around the hue wheel, starting C at gold.
  const out = [];
  for (let pc = 0; pc < 12; pc++) {
    const step = (pc * 7) % 12;
    out.push(oklch(0.76, 0.17, 80 - step * 30));
  }
  return out;
}

export function oklch(L, C, hDeg) {
  // Reduce chroma until the color fits inside sRGB, so hue stays true.
  for (let c = C; c >= 0; c -= 0.01) {
    const rgb = oklabToLinear(L, c * Math.cos(hDeg * Math.PI / 180), c * Math.sin(hDeg * Math.PI / 180));
    if (c < 0.01 || rgb.every(v => v >= -0.001 && v <= 1.001)) return linearToHex(rgb);
  }
}

function oklabToLinear(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

function linearToHex(rgb) {
  return '#' + rgb.map(v => {
    v = Math.min(1, Math.max(0, v));
    v = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(v * 255).toString(16).padStart(2, '0');
  }).join('');
}

export function hexToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
}

const KEY = 'synthesthesia.palette';

export class Palette extends EventTarget {
  constructor() {
    super();
    this.id = 'fifths';
    this.custom = [...PALETTES.fifths.colors];
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      const okCustom = Array.isArray(saved?.custom) && saved.custom.length === 12 && saved.custom.every(c => /^#[0-9a-f]{6}$/i.test(c));
      if (okCustom) this.custom = saved.custom;
      if (PALETTES[saved?.id] || (saved?.id === 'custom' && okCustom)) this.id = saved.id;
    } catch { /* first visit, or storage is blocked */ }
    this.refresh();
  }
  get hex() { return this.id === 'custom' ? this.custom : PALETTES[this.id].colors; }
  refresh() { this.linear = this.hex.map(hexToLinear); }
  save() {
    this.refresh();
    try { localStorage.setItem(KEY, JSON.stringify({ id: this.id, custom: this.custom })); } catch { /* fine */ }
    this.dispatchEvent(new Event('change'));
  }
  use(id) { this.id = id; this.save(); }
  setNote(pc, hex) {
    if (this.id !== 'custom') { this.custom = [...this.hex]; this.id = 'custom'; }
    this.custom[pc] = hex;
    this.save();
  }
  of(note) { return this.linear[((note % 12) + 12) % 12]; }
}
