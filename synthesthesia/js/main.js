import { Palette, PALETTES } from './palettes.js';
import { World, vivid } from './visual/world.js';
import { SCENES } from './visual/scenes/index.js';
import { Synth, VOICES } from './audio/synth.js';
import { MidiInput } from './input/midi.js';
import { KeyboardInput, KEYMAP, LABELS } from './input/keyboard.js';
import { Player } from './music/player.js';
import { PIECES } from './music/pieces.js';
import { PhraseTracker } from './music/phrases.js';
import { KeyTracker, chordName, noteName } from './music/theory.js';
import { parseMidi } from './music/midifile.js';
import { Ensemble } from './music/parts.js';

const $ = id => document.getElementById(id);
const now = () => performance.now() / 1000;
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('synthesthesia.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('synthesthesia.' + k, JSON.stringify(v)); } catch { /* fine */ } } };

const palette = new Palette();
const ensemble = new Ensemble();
ensemble.join('keys', { name: 'Keyboard', kind: 'keys' });
let world;
try { world = new World($('stage'), palette, ensemble); } catch (e) {
  console.error(e);
  $('tagline').textContent = 'This needs WebGL 2 with floating-point textures, which this browser or graphics card does not offer.';
  document.querySelector('#welcome .row').hidden = $('orline').hidden = true;
  $('dock').hidden = true;
  throw e;
}

let preview = false, current = PIECES[0];
const synth = new Synth();
synth.voice = VOICES[store.get('voice')] ? store.get('voice') : 'felt';
synth.level = store.get('volume', 0.8);
const key = new KeyTracker();

// ------------------------------------------------------------------ performing
// Everything that makes music ends up here: synth, keyboard, touch, pieces, echoes.

const sounding = new Map();   // source:note → { note, part, record, phrase, lifted, … }
const pedals = new Map();
let lastNoteAt = -99, started = false;

/** Which instrument a source is playing. Sources look like keys, touch3, midi0/2, piece:1, echo7f. */
const sourceParts = new Map();
function partOf(source) {
  if (preview && source.startsWith('piece:')) return ensemble.get('keys') ?? ensemble.list[0];
  const known = ensemble.get(source) ?? sourceParts.get(source);
  if (known && !known.gone) return known;
  const [kind, i] = source.split(':');
  if (kind === 'piece' && current?.parts?.[i]) return ensemble.join(source, { ...current.parts[i], kind: 'piece' });
  if (kind === 'piece') return ensemble.join(source, { name: current.name, kind: 'piece' });
  if (kind.startsWith('midi')) return ensemble.join(source, midiName(source));
  return source === 'keys' || !ensemble.list.length ? ensemble.join('keys', { name: 'Keyboard', kind: 'keys' }) : ensemble.list[0];
}

/** Someone new starts playing: anyone who has finished gives up their area. */
function makeRoom(part) {
  const t = now(), busy = new Set([...sounding.values()].map(s => s.part));
  ensemble.leave(p => p !== part && !busy.has(p) && (p.kind === 'piece' ? !player.playing || preview : p.kind === 'keys' && t - p.lastAt > 6));
}

function newPhrases(part) {
  return new PhraseTracker({
    start: p => { p.part = part.id; p.source = part.kind; world.heavens.begin(p, world.lake.zone(part)); },
    star: (p, n, onset) => world.heavens.addStar(p, n, onset, vivid(palette.of(n.note))),
    end: p => { p.key = key.name; p.by = ensemble.list.length > 1 ? part.name : ''; world.heavens.end(p); if (p.onsets.length > 2) world.scene.phraseEnd?.(part); refreshSky(); },
  });
}

function perform(e, source) {
  const t = now();
  if (e.type === 'on') {
    const part = partOf(source);
    if (part.lastAt < 0 || part.idle) { part.idle = false; if (!preview) makeRoom(part); }
    if (!preview) part.hear(e.note, t);
    part.unplugged = false;
    lastNoteAt = t;
    if (part.drums || e.ch === 9) { world.drum(part, e.note, e.vel); return; }
    const id = source + ':' + e.note;
    if (sounding.has(id)) { lift(id, t); letGo(id); }
    const shown = world.noteOn(id, part, e.note, e.vel, key.key?.tonic);
    key.hear(e.note, e.vel, t);
    part.phrases ??= newPhrases(part);
    const record = source.startsWith('echo') || preview ? null : part.phrases.noteOn(e.note, e.vel, t);
    sounding.set(id, { note: e.note, part, shown, record, phrase: record && part.phrases.phrase, t, source });
    harmony();
  } else if (e.type === 'off') {
    const id = source + ':' + e.note;
    lift(id, t);
    if (!pedals.get(source)) letGo(id);
  } else if (e.type === 'pedal') {
    const down = e.value >= 0.5;
    pedals.set(source, down);
    if (!down) for (const [id, s] of sounding) if (s.source === source && s.lifted) letGo(id);
  } else if (e.type === 'panic') hush(source);
  else {
    // Wheels move only the instrument they belong to, and do not bring in a new one.
    const part = ensemble.get(source) ?? sourceParts.get(source);
    if (part && e.type in { bend: 1, mod: 1, pressure: 1 }) part[e.type + 'Goal'] = e.value;
  }
}

/** Let go of everything a source is holding. */
function hush(source) {
  const t = now();
  pedals.set(source, false);
  for (const [id, s] of sounding) if (s.source === source) { lift(id, t); letGo(id); }
}

/** The finger leaves the key: the note's spark sets off for the sky. */
function lift(id, t) {
  const s = sounding.get(id);
  if (!s || s.lifted) return;
  s.lifted = true;
  if (!s.record) return;
  s.record.dur = t - s.t;
  if (s.record.star) world.lake.launch(s.shown, s.record.star, s.phrase.sky);
}

/** The sound itself ends: the picture lets go of the note. */
function letGo(id) {
  world.noteOff(id);
  sounding.delete(id);
  harmony();
}

let shownChord = '';
function harmony() {
  const notes = [...sounding.values()].map(s => s.note);
  world.moodGoal = key.key?.minor ? 1 : 0;
  // While a piece plays, wait for whole chords; names of passing single notes only flicker.
  const enough = new Set(notes.map(n => n % 12)).size >= (player.playing ? 3 : 1);
  const name = enough ? chordName(notes, pc => key.spell(pc)) : null;
  if (name && name !== shownChord) {
    shownChord = name;
    // The serif has no sharp or flat sign, so borrow them from the sans.
    $('chord').replaceChildren(...name.split(/([♯♭])/).map(x => (/[♯♭]/.test(x) ? Object.assign(document.createElement('i'), { textContent: x }) : x)));
    $('key').textContent = key.name ? 'in ' + key.name : '';
  }
}

/** Zoom each area to the pitches being used, and clear away instruments that have gone quiet. */
function frameRange() {
  const t = now(), busy = new Set([...sounding.values()].map(s => s.part));
  for (const p of ensemble.list) {
    if (p.id === 'keys') p.focus(keyboard.base + 8.5, started ? 34 : 46);
    else if (p.kind !== 'piece' || !player.playing) p.frame(t);
  }
  if (!started || ensemble.list.length < 2) return;
  const wait = { unplugged: 4, keys: 25, piece: player.playing ? Infinity : 8, live: 240 };
  const stale = ensemble.list.filter(p => !busy.has(p) && t - Math.max(p.lastAt, p.since ??= t) > wait[p.unplugged ? 'unplugged' : p.kind]);
  if (stale.length < ensemble.list.length) ensemble.leave(p => stale.includes(p));
}

// ---------------------------------------------------------------------- inputs

let inputMode = 'keys';

function begin(mode) {
  if (mode) inputMode = mode;
  if (started) return;
  started = true;
  document.body.classList.add('playing');
  if (preview) { player.stop(); preview = false; }
}

function live(e, source) {
  const fromMidi = source.startsWith('midi');
  if (e.type === 'on') {
    synth.unlock();
    begin(fromMidi ? 'midi' : 'keys');
    inputMode = fromMidi ? 'midi' : 'keys';
  }
  if (!fromMidi || $('thru').checked) synth.play(e, source);
  perform(e, source);
  if (e.type === 'panic') synth.releaseSource(source);
  if (e.type === 'on') frameRange();
}

/** One MIDI message from one device: work out which instrument it is, then play it. */
function fromDevice(e, device) {
  const was = device.channels.merged, ch = device.channels.hear(e), base = device.key + ':';
  if (e.type === 'panic' && e.all) { for (const p of ensemble.list) if (p.id.startsWith(base)) { live(e, p.id); p.unplugged = true; } return; }
  if (was !== device.channels.merged) regroup(device);
  if (e.type === 'on' && !device.heard?.has(ch)) { (device.heard ??= new Set()).add(ch); if (device.heard.size > 1) midi.changed(); }
  if (e.type !== 'cc' && e.type !== 'timbre') live(e, base + ch);
}
/** A device turned out to be one instrument, not many (or the other way around): start its areas afresh. */
function regroup(device) {
  const mine = p => p.id.startsWith(device.key + ':');
  for (const p of ensemble.list.filter(mine)) { hush(p.id); synth.releaseSource(p.id); }
  if (ensemble.list.every(mine)) ensemble.join('keys', { name: 'Keyboard', kind: 'keys' });
  ensemble.leave(mine);
}
function midiName(source) {
  const [k, ch] = source.split(':'), d = [...midi.known.values()].find(x => x.key === k), name = d?.name ?? 'Synth';
  if (ch === '9') return { name: 'Drums', drums: true };
  // Number the channels only once there is more than one to tell apart.
  const siblings = ensemble.list.filter(p => p.id.startsWith(k + ':') && !p.drums);
  for (const p of siblings) p.name = `${name} ${+p.id.split(':')[1] + 1}`;
  return { name: siblings.length ? `${name} ${+ch + 1}` : name };
}

const midi = new MidiInput(fromDevice);
const keyboard = new KeyboardInput(e => live(e, 'keys'), () => { frameRange(); drawLetters(); });
const player = new Player({ perform, synth, now });
synth.voiceOf = source => (preview ? null : ensemble.get(source)?.voice ?? null);

$('thru').checked = store.get('thru', false);
$('thru').onchange = () => { store.set('thru', $('thru').checked); if ($('thru').checked) synth.unlock(); else for (const p of ensemble.list) if (p.id.startsWith('midi')) synth.releaseSource(p.id); };

let knownDevices = new Set();
midi.addEventListener('change', () => {
  const box = $('midi');
  box.replaceChildren();
  const p = text => box.append(Object.assign(document.createElement('p'), { textContent: text }));
  if (midi.state === 'unsupported') p('This browser cannot read MIDI. Chrome, Edge and Firefox can.');
  else if (midi.state === 'denied') p('The browser blocked MIDI for this page. Allow it in the site settings, then reload.');
  else if (midi.state !== 'ready') {
    p('Plug in with USB, then let the browser listen.');
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Connect a synth', disabled: midi.state === 'asking' });
    b.onclick = () => midi.connect();
    box.append(b);
  } else if (!midi.devices.length) p('Listening. Plug in a synth and it will appear here.');
  else for (const d of midi.devices) {
    const row = document.createElement('label'), on = document.createElement('input');
    row.className = 'switch';
    Object.assign(on, { type: 'checkbox', checked: !midi.off.has(d.id) });
    on.setAttribute('role', 'switch');
    on.onchange = () => midi.toggle(d.id);
    row.append(Object.assign(document.createElement('span'), { textContent: d.name || 'MIDI input' }), on);
    box.append(row);
    const k = midi.known.get(d.id);
    if (k?.heard?.size > 1) {
      const row = document.createElement('label'), one = document.createElement('input');
      row.className = 'switch sub';
      Object.assign(one, { type: 'checkbox', checked: !k.channels.merged });
      one.setAttribute('role', 'switch');
      one.onchange = () => { k.channels.choice = !one.checked; regroup(k); };
      row.append(Object.assign(document.createElement('span'), { textContent: 'Each channel gets its own area' }), one);
      box.append(row);
    }
  }
  const active = midi.active;
  $('lamp').classList.toggle('on', active.length > 0);
  $('inputname').textContent = active.length > 1 ? `${active.length} synths` : active.length ? active[0].name || 'Synth' : 'Keyboard';
  $('thru-row').hidden = midi.state !== 'ready';
  const names = new Set(active.map(d => d.id));
  for (const d of active) if (!knownDevices.has(d.id)) toast(`${d.name || 'Synth'} connected. Play something.`);
  knownDevices = names;
});
midi.changed();
midi.resumeIfAllowed();

// Playing the picture by hand. Notes snap to the current key, so nothing sounds wrong,
// and belong to whichever instrument's area is being touched.
const touches = new Map();
const stage = $('stage');
function touchNote(ev) {
  const h = world.hit(ev.clientX / innerWidth, ev.clientY / innerHeight);
  return h && { ...h, note: Math.max(28, Math.min(100, key.snap(h.note))) };
}
stage.addEventListener('pointerdown', ev => {
  closePanels();
  const h = touchNote(ev), source = 'touch' + ev.pointerId;
  if (!h) { const c = starsUnder(ev); if (c) replay(c); return; }
  stage.setPointerCapture(ev.pointerId);
  const t = { note: h.note, vel: 0.35 + 0.5 * h.force, part: h.part };
  touches.set(ev.pointerId, t);
  sourceParts.set(source, h.part.kind === 'piece' && !player.playing ? partOf('keys') : h.part);
  live({ type: 'on', note: t.note, vel: t.vel }, source);
});
stage.addEventListener('pointermove', ev => {
  const t = touches.get(ev.pointerId), h = t && touchNote(ev);
  if (!h || h.note === t.note || h.part !== t.part) return;
  live({ type: 'off', note: t.note }, 'touch' + ev.pointerId);
  live({ type: 'on', note: h.note, vel: t.vel * 0.85 }, 'touch' + ev.pointerId);
  t.note = h.note;
});
for (const k of ['pointerup', 'pointercancel']) stage.addEventListener(k, ev => {
  const t = touches.get(ev.pointerId);
  if (t) live({ type: 'off', note: t.note }, 'touch' + ev.pointerId);
  touches.delete(ev.pointerId);
});

// ---------------------------------------------------------------------- pieces

let loading = 0;

async function play(piece, { silent = false } = {}) {
  const ticket = ++loading;
  if (!silent) synth.unlock();
  try {
    const data = piece.data ?? await piece.load({ key: key.key });
    if (ticket !== loading) return;
    player.stop();
    current = { ...piece, parts: data.parts };
    if (!silent) begin('piece');
    preview = silent;
    // A new piece gets a clear sky; what you played yourself stays.
    if (!silent && (piece !== player.piece || !player.data)) { for (const p of ensemble.list) p.phrases?.finish(); world.heavens.clear(c => c.phrase.source === 'piece'); refreshSky(); }
    if (!silent) seat(data);
    player.start(piece, data);
  } catch (e) { console.error(e); toast(`${piece.name} could not be loaded.`); }
}

/** Give every instrument of a piece its area before the first note, framed to its own range. */
function seat(data) {
  const parts = data.parts ?? [{ name: current.name }], t = now();
  for (let i = 0; i < parts.length; i++) {
    const p = partOf('piece:' + i);
    Object.assign(p, { ...parts[i], since: t, lastAt: Math.max(0, p.lastAt), phrases: null });
    const ns = (data.events ?? []).filter(e => e.type === 'on' && (e.part ?? 0) === i).map(e => e.note).sort((a, b) => a - b);
    if (!ns.length) continue;
    const lo = ns[Math.floor(ns.length * 0.03)], hi = ns[Math.floor(ns.length * 0.97)];
    p.focus((lo + hi) / 2, Math.max(p.drums ? 14 : parts.length > 1 ? 28 : 38, hi - lo + 10));
  }
  ensemble.leave(p => (p.kind === 'piece' && +p.id.split(':')[1] >= parts.length) || (p.kind === 'keys' && t - p.lastAt > 6));
  synth.warm(parts.map(p => p.voice));
}

player.addEventListener('change', () => {
  document.body.classList.toggle('running', player.playing && !preview);
  $('playpause').setAttribute('aria-label', player.playing && !preview ? 'Pause' : 'Play');
  $('piecename').textContent = started && (player.data || player.piece) && !preview ? current.name : 'Pieces';
  for (const b of $('piecelist').querySelectorAll('button')) b.setAttribute('aria-current', String(!preview && !!player.data && b.dataset.id === current.id));
});
player.addEventListener('ended', () => {
  if (preview) { play(PIECES[0], { silent: true }); return; }
  const ticket = loading, i = PIECES.findIndex(p => p.id === current.id), next = PIECES[(i + 1) % PIECES.length];
  // Leave the sky alone for a moment, then go on, unless someone has started playing.
  for (const p of ensemble.list) p.phrases?.finish();
  setTimeout(() => { if (ticket === loading && !player.playing && now() - lastNoteAt > 4) play(next); }, 5500);
});

for (const p of PIECES) {
  const b = Object.assign(document.createElement('button'), { type: 'button' });
  b.dataset.id = p.id;
  b.append(p.name, Object.assign(document.createElement('small'), { textContent: p.by }));
  b.onclick = () => { play(p); closePanels(); };
  const li = document.createElement('li');
  li.append(b);
  $('piecelist').append(li);
}

$('listen').onclick = () => play(PIECES[0]);
$('plug').onclick = async () => {
  await midi.connect();
  if (midi.active.length) return;
  openPanel('input');
};
$('playpause').onclick = () => {
  synth.unlock();
  if (player.playing && !preview) { player.pause(); loading++; } else if (player.data && !preview) player.resume(); else play(current);
};

async function openFile(file) {
  try {
    const data = parseMidi(await file.arrayBuffer());
    play({ id: 'file', name: data.name || file.name.replace(/\.midi?$/i, ''), data });
    closePanels();
  } catch (e) { toast(e instanceof RangeError ? 'That MIDI file is damaged.' : e.message); }
}
$('file').onchange = ev => { if (ev.target.files[0]) openFile(ev.target.files[0]); ev.target.value = ''; };
let dragDepth = 0;
addEventListener('dragenter', e => { e.preventDefault(); dragDepth++; $('drop').hidden = false; });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop').hidden = true; } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; $('drop').hidden = true; if (e.dataTransfer.files[0]) openFile(e.dataTransfer.files[0]); });

// ------------------------------------------------------------------------- sky

const starsUnder = ev => world.scene !== world.lake ? null : world.heavens.pick(world.lake.M, ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2, world.aspect);
let hovered = null;
stage.addEventListener('pointermove', ev => {
  world.pointer = [ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2];
  if (ev.pointerType !== 'touch' && !touches.size) setHover(starsUnder(ev) && !world.hit(ev.clientX / innerWidth, ev.clientY / innerHeight) ? starsUnder(ev) : null);
});
stage.addEventListener('pointerleave', () => { world.pointer = [0, 0]; setHover(null); });

function setHover(c) {
  if (c === hovered) return;
  hovered = c;
  stage.classList.toggle('overstar', !!c);
  $('skylabel').classList.toggle('on', !!c && world.scene === world.lake);
  if (c) $('skylabel').replaceChildren(c.phrase.name, Object.assign(document.createElement('small'), { textContent: [c.phrase.by, c.phrase.key].filter(Boolean).join(', ') }));
}

function replay(c) {
  synth.unlock();
  begin();
  player.echo(c.phrase, id => sourceParts.set(id, ensemble.get(c.phrase.part) ?? ensemble.list[0]), n => { if (n.star) n.star.pulse = 1; });
}

function refreshSky() {
  const list = world.heavens.all.filter(c => c.done && !c.leaving).reverse();
  $('skylist').replaceChildren(...list.map(c => {
    const li = document.createElement('li'), b = Object.assign(document.createElement('button'), { type: 'button' });
    b.append(c.phrase.name, Object.assign(document.createElement('small'), { textContent: [c.phrase.by, c.phrase.key].filter(Boolean).join(', ') }));
    b.onclick = () => replay(c);
    b.onpointerenter = b.onfocus = () => setHover(c);
    b.onpointerleave = b.onblur = () => setHover(null);
    li.append(b);
    return li;
  }));
  $('skyempty').hidden = list.length > 0;
  $('clear').disabled = !list.length;
}
refreshSky();
$('clear').onclick = () => { world.heavens.clear(); setHover(null); refreshSky(); };
$('save').onclick = async () => {
  const blob = await world.photograph();
  if (!blob) { toast('The picture could not be saved.'); return; }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `synthesthesia ${new Date().toLocaleString('sv').replace(/:/g, '.')}.png` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

// ------------------------------------------------------------- sound and colors

function choices(box, entries, get, set) {
  const draw = () => { for (const b of box.children) b.setAttribute('aria-checked', String(b.dataset.id === get())); };
  for (const [id, { name }] of entries) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    b.dataset.id = id;
    b.setAttribute('role', 'radio');
    b.onclick = () => { set(id); draw(); };
    box.append(b);
  }
  draw();
  return draw;
}
choices($('voices'), Object.entries(VOICES), () => synth.voice, id => {
  synth.unlock(); synth.setVoice(id); store.set('voice', id);
  if (!player.playing || preview) for (const [i, n] of [62, 69, 78].entries()) { const e = { type: 'on', note: n, vel: 0.5 }; synth.play(e, 'taste', i * 0.12); synth.play({ type: 'off', note: n }, 'taste', 0.9 + i * 0.12); }
});
$('volume').value = synth.level;
$('volume').oninput = e => { synth.setLevel(+e.target.value); store.set('volume', +e.target.value); };

const drawPalettes = choices($('palettes'), [...Object.entries(PALETTES), ['custom', { name: 'Your own' }]], () => palette.id, id => palette.use(id));
for (let pc = 0; pc < 12; pc++) {
  const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'color' });
  i.oninput = () => palette.setNote(pc, i.value);
  l.append(i, noteName(pc));
  $('swatches').append(l);
}
function drawColors() {
  drawPalettes();
  $('palettenote').textContent = PALETTES[palette.id]?.note ?? 'Your colors are kept in this browser.';
  document.querySelectorAll('#swatches input').forEach((i, pc) => { i.value = palette.hex[pc]; });
  drawLetters();
}
palette.addEventListener('change', drawColors);

// -------------------------------------------------------------- letters on the lake

const letters = Object.entries(KEYMAP).map(([code, off]) => {
  const s = Object.assign(document.createElement('span'), { textContent: LABELS[code] ?? code.slice(3) });
  if ([1, 3, 6, 8, 10, 13, 15].includes(off)) s.className = 'black';
  $('letters').append(s);
  return { s, off, code };
});
function drawLetters() { for (const l of letters) l.s.style.color = palette.hex[(keyboard.base + l.off) % 12]; }
drawColors();
function placeLetters() {
  const part = ensemble.get('keys') ?? (started ? null : ensemble.list[0]);
  const show = part && (!started || (inputMode === 'keys' && !player.playing && now() - lastNoteAt < 20));
  $('letters').classList.toggle('on', !!show);
  if (!show) return;
  // In a narrow area the letters would run together: keep the ones that fit.
  const put = [];
  for (const l of letters) {
    const [sx, sy] = world.spot(part, keyboard.base + l.off) ?? [-1, -1], lift = keyboard.down.has(l.code) ? -8 : 0;
    // Keep clear of the title.
    const x = sx * innerWidth, y = sy * innerHeight;
    const title = !started && sy > 0.12 && sy < 0.49 && Math.abs(sx - 0.5) * innerWidth < 300;
    const hide = title || put.some(q => Math.hypot(q[0] - x, q[1] - y) < 13);
    if (!hide) put.push([x, y]);
    l.s.style.visibility = hide ? 'hidden' : '';
    l.s.style.transform = `translate(${(sx * innerWidth).toFixed(1)}px, ${(sy * innerHeight + 6 + lift).toFixed(1)}px)`;
  }
}

// ------------------------------------------------------------- names of the instruments

const names = new Map();
let namesUntil = 0;
ensemble.addEventListener('change', () => { namesUntil = now() + 6; });
function placeNames() {
  const list = ensemble.list.filter(p => p.box && world.stages(p));
  const show = started && list.length > 1 && (now() < namesUntil || !document.body.classList.contains('idle'));
  $('names').classList.toggle('on', show);
  document.body.classList.toggle('many', world.areas.length > 1);
  for (const [p, el] of names) if (!list.includes(p)) { el.remove(); names.delete(p); }
  if (!show) return;
  for (const p of list) {
    if (!names.has(p)) { const el = document.createElement('span'); $('names').append(el); names.set(p, el); }
    const el = names.get(p), [x, y] = world.scene.caption(p);
    if (el.textContent !== p.name) el.textContent = p.name;
    el.style.maxWidth = `${Math.floor(innerWidth / Math.min(list.length, innerWidth < 700 ? 3 : 8)) - 8}px`;
    el.style.transform = `translate(${(x * innerWidth).toFixed(1)}px, ${(y * innerHeight).toFixed(1)}px) translate(-50%, 0)`;
  }
}

// ------------------------------------------------------------------------- scenes

function setScene(id, now = false) {
  const s = SCENES.find(x => x.id === id) ?? SCENES[0];
  world.show(s.id, now);
  store.set('scene', s.id);
  if (location.hash.slice(1) !== s.id) history.replaceState(null, '', s.id === 'lake' ? location.pathname : '#' + s.id);
  document.body.classList.toggle('light', !!s.light);
  $('tagline').textContent = s.line;
  $('orline').textContent = matchMedia('(pointer: coarse)').matches ? s.touch : s.keys;
  setHover(null);
  for (const b of $('scenes').children) b.setAttribute('aria-checked', String(b.dataset.id === s.id));
}
for (const [i, s] of SCENES.entries()) {
  const b = Object.assign(document.createElement('button'), { type: 'button' });
  b.dataset.id = s.id;
  b.setAttribute('role', 'radio');
  const img = Object.assign(document.createElement('img'), { src: `scenes/${s.id}.jpg`, alt: '', width: 96, height: 60 });
  const text = document.createElement('span');
  text.append(s.name, Object.assign(document.createElement('small'), { textContent: s.about }));
  b.append(img, text, Object.assign(document.createElement('kbd'), { textContent: i + 1 }));
  b.onclick = () => setScene(s.id);
  $('scenes').append(b);
}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input:not([type=range])')) return;
  const s = /^Digit[1-9]$/.test(e.code) && SCENES[+e.code.slice(5) - 1];
  if (s) { setScene(s.id); if (started) toast(s.name); }
});
addEventListener('hashchange', () => setScene(location.hash.slice(1)));

// ----------------------------------------------------------------------- panels

function closePanels() { for (const p of document.querySelectorAll('.panel')) p.hidden = true; for (const b of document.querySelectorAll('[data-panel]')) b.setAttribute('aria-expanded', 'false'); }
function openPanel(name) {
  const was = $('panel-' + name).hidden;
  closePanels();
  if (!was) return;
  $('panel-' + name).hidden = false;
  document.body.classList.remove('idle');
  document.querySelector(`[data-panel="${name}"]`).setAttribute('aria-expanded', 'true');
}
for (const b of document.querySelectorAll('[data-panel]')) b.onclick = () => openPanel(b.dataset.panel);
addEventListener('keydown', e => { if (e.key === 'Escape') closePanels(); });
// After a mouse click, hand the keyboard back to the music.
document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && !b.matches(':focus-visible')) b.blur(); });
document.addEventListener('pointerup', () => { if (document.activeElement?.type === 'range') document.activeElement.blur(); });
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
$('full').hidden = !document.fullscreenEnabled;

let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4200); }

let movedAt = now();
for (const k of ['pointermove', 'pointerdown', 'focusin']) addEventListener(k, () => { movedAt = now(); document.body.classList.remove('idle'); });

// ------------------------------------------------------------------------- loop

addEventListener('resize', () => world.resize());
let last = now(), slowTick = 0;
function step(dt) {
  player.frame();
  for (const p of ensemble.list) p.phrases?.tick(now(), [...sounding.values()].some(s => s.part === p));
  for (const c of world.heavens.all) c.hover += ((c === hovered ? 1 : 0) - c.hover) * Math.min(1, dt * 9);
  world.update(dt);
  world.render();
  placeLetters();
  placeNames();
  if (hovered && world.scene === world.lake) {
    const [x, y] = world.heavens.labelAt(world.lake.M, hovered);
    $('skylabel').style.transform = `translate(${(x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - y * 0.5) * innerHeight + 12}px) translateX(-50%)`;
  }
  if (now() - slowTick > 0.5) {
    slowTick = now();
    frameRange();
    $('harmony').classList.toggle('on', started && now() - lastNoteAt < 3);
    if (started && now() - movedAt > 3.5 && !document.querySelector('.panel:not([hidden])')) document.body.classList.add('idle');
  }
  const pr = preview ? null : player.progress;
  $('progress').firstElementChild.style.transform = `scaleX(${pr ?? 0})`;
}
function loop() {
  requestAnimationFrame(loop);
  const t = now(), dt = t - last;
  last = t;
  world.adapt(dt * 1000);
  step(Math.min(dt, 0.05));
}
stage.addEventListener('webglcontextlost', e => { e.preventDefault(); toast('The graphics card was interrupted. Reload to continue.'); });

world.resize();
setScene(SCENES.some(x => x.id === location.hash.slice(1)) ? location.hash.slice(1) : store.get('scene', 'lake'), true);
frameRange();
for (const p of ensemble.list) p.window = { ...p.windowGoal };
play(PIECES[0], { silent: true });
requestAnimationFrame(loop);

// Handy from the console, and used for testing.
window.synthesthesia = { world, synth, player, midi, keyboard, ensemble, key, palette, play, PIECES, SCENES, setScene, step, live, fromDevice };
