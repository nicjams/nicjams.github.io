// The computer keyboard as a small piano, laid out like most music software:
// the home row is the white keys, the row above it the black ones.

export const KEYMAP = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11,
  KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17,
};
export const LABELS = { Semicolon: ';', Quote: '’' };

export class KeyboardInput {
  constructor(onEvent, onOctave) {
    this.onEvent = onEvent;
    this.onOctave = onOctave;
    this.base = 60;
    this.vel = 0.68;
    this.down = new Map();
    this.arrows = { ArrowLeft: false, ArrowRight: false, ArrowUp: false };
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.letGo());
  }

  letGo() {
    for (const n of this.down.values()) this.onEvent({ type: 'off', note: n });
    this.down.clear();
    this.onEvent({ type: 'pedal', value: 0 });
    for (const k in this.arrows) this.arrows[k] = false;
    this.wheels();
  }

  wheels() {
    this.onEvent({ type: 'bend', value: (this.arrows.ArrowRight ? 1 : 0) - (this.arrows.ArrowLeft ? 1 : 0) });
    this.onEvent({ type: 'mod', value: this.arrows.ArrowUp ? 1 : 0 });
  }

  key(e, isDown) {
    const { code } = e;
    if (!isDown) {
      // Always let go, whatever has focus now, so nothing sticks.
      if (this.down.has(code)) { this.onEvent({ type: 'off', note: this.down.get(code) }); this.down.delete(code); }
      if (code === 'Space' && this.pedal) { this.pedal = false; this.onEvent({ type: 'pedal', value: 0 }); }
      if (this.arrows[code]) { this.arrows[code] = false; this.wheels(); }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target;
    if (el.closest?.('input, select, textarea, [role="menu"], [role="listbox"]')) { if (!(code in KEYMAP) || el.type === 'text') return; }
    if (code in KEYMAP) {
      e.preventDefault();
      if (e.repeat || this.down.has(code)) return;
      const note = this.base + KEYMAP[code];
      this.down.set(code, note);
      this.onEvent({ type: 'on', note, vel: this.vel * (0.93 + Math.random() * 0.14) });
    } else if (code === 'Space') {
      if (el.closest?.('button') && el.matches(':focus-visible')) return;  // Space should still press a focused button
      e.preventDefault();
      if (!e.repeat) { this.pedal = true; this.onEvent({ type: 'pedal', value: 1 }); }
    } else if (code === 'KeyZ' || code === 'KeyX') {
      this.base = Math.max(24, Math.min(84, this.base + (code === 'KeyX' ? 12 : -12)));
      this.onOctave?.(this.base);
    } else if (code === 'KeyC' || code === 'KeyV') {
      this.vel = Math.max(0.25, Math.min(0.95, this.vel + (code === 'KeyV' ? 0.14 : -0.14)));
    } else if (code in this.arrows && !e.repeat) {
      e.preventDefault();
      this.arrows[code] = true;
      this.wheels();
    }
  }
}
