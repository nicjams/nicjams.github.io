// Live MIDI from anything plugged in. Handles hot-plugging.

import { Channels } from '../music/parts.js';

/** One raw MIDI message → an event, or null for things we do not use. */
export function decode([status, a = 0, b = 0]) {
  const kind = status & 0xf0, ch = status & 0x0f;
  if (kind === 0x90 && b > 0) return { type: 'on', note: a, vel: b / 127, ch };
  if (kind === 0x80 || kind === 0x90) return { type: 'off', note: a, ch };
  if (kind === 0xe0) return { type: 'bend', value: Math.max(-1, Math.min(1, ((b << 7 | a) - 8192) / 8191)), ch };
  if (kind === 0xd0) return { type: 'pressure', value: a / 127, ch };
  if (kind === 0xa0) return { type: 'pressure', value: b / 127, ch };
  if (kind === 0xb0) {
    if (a === 64) return { type: 'pedal', value: b / 127, ch };
    if (a === 1) return { type: 'mod', value: b / 127, ch };
    if (a === 120 || a === 123) return { type: 'panic', ch };
    if (a === 74) return { type: 'timbre', value: b / 127, ch };
    if (a === 6 || a === 100 || a === 101) return { type: 'cc', num: a, raw: b, ch };
  }
  return null;
}

export class MidiInput extends EventTarget {
  /** onEvent(event, device): device is { key, name, channels } and lasts as long as the page. */
  constructor(onEvent) {
    super();
    this.known = new Map();
    this.onEvent = onEvent;
    this.supported = 'requestMIDIAccess' in navigator;
    this.state = this.supported ? 'idle' : 'unsupported';   // idle | asking | ready | denied | unsupported
    this.off = new Set();   // ids of devices the player has switched off
  }

  get devices() {
    return this.access ? [...this.access.inputs.values()].filter(i => i.state === 'connected') : [];
  }
  get active() { return this.devices.filter(d => !this.off.has(d.id)); }

  /** Connect without a prompt if permission was given on an earlier visit. */
  async resumeIfAllowed() {
    if (!this.supported) return;
    try {
      const p = await navigator.permissions.query({ name: 'midi' });
      if (p.state === 'granted') await this.connect();
    } catch { /* this browser cannot say; wait for the button */ }
  }

  async connect() {
    if (!this.supported || this.access) { this.changed(); return; }
    this.state = 'asking'; this.changed();
    try {
      this.access = await navigator.requestMIDIAccess();
      this.state = 'ready';
      this.access.onstatechange = e => {
        if (e.port.type !== 'input') return;
        if (e.port.state === 'disconnected') this.quiet(e.port.id);
        this.listen();
      };
      this.listen();
    } catch {
      this.state = 'denied'; this.changed();
    }
  }

  listen() {
    for (const input of this.access.inputs.values()) {
      input.onmidimessage = m => {
        if (this.off.has(input.id)) return;
        const e = decode(m.data);
        if (e) this.onEvent(e, this.device(input));
      };
    }
    this.changed();
  }

  device({ id, name }) {
    if (!this.known.has(id)) this.known.set(id, { id, key: 'midi' + this.known.size, name: name || 'Synth', channels: new Channels() });
    return this.known.get(id);
  }

  /** Let go of everything a device was holding. */
  quiet(id) { const d = this.known.get(id); if (d) this.onEvent({ type: 'panic', all: true }, d); }

  toggle(id) {
    if (this.off.has(id)) this.off.delete(id);
    else { this.off.add(id); this.quiet(id); }
    this.changed();
  }

  changed() { this.dispatchEvent(new Event('change')); }
}
