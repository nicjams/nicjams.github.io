// The visualizers. A scene is a class with:
//   static grade = { film: 0…1 tone curve, bloom }     drumArea, linger
//   resize()  layout(n, aspect)  noteOn(n)  noteOff(n)  update(dt)  draw()
//   spot(part, note) → [x, y]   hit(x, y, areas) → { part, note, force }   caption(part) → [x, y]
// Positions on screen run 0…1 from the top left. See world.js for the notes and parts.

import { Lake } from './lake.js';
import { RoseWindow } from './window.js';
import { Knots } from './knots.js';
import { Paper } from './paper.js';
import { Loom } from './loom.js';

export const SCENES = [
  { id: 'lake', name: 'Evening Lake', make: Lake, line: 'Play something. The lake answers, and the sky remembers.', touch: 'Or touch the water.', keys: 'Or press the letters on the water.',
    about: 'Ripples, flowers of light, and stars.' },
  { id: 'window', name: 'Rose Window', make: RoseWindow, line: 'Every note is a pane of colored glass.', touch: 'Or touch the glass.', keys: 'Or press the letters on the glass.',
    about: 'One pane per note, around the circle of fifths.' },
  { id: 'knots', name: 'Torus Knots', make: Knots, light: true, line: 'Every interval is a knot. A fifth is a trefoil.', touch: 'Or touch the screen.', keys: 'Or press the letters.',
    about: 'Each interval’s ratio, wound around a torus.' },
  { id: 'paper', name: 'Marbled Paper', make: Paper, light: true, line: 'Every note is a drop of ink on still water.', touch: 'Or touch the paper.', keys: 'Or press the letters on the paper.',
    about: 'Ink on water, combed at the end of each phrase.' },
  { id: 'loom', name: 'The Loom', make: Loom, line: 'Every key is a string, and the music becomes cloth.', touch: 'Or touch the strings.', keys: 'Or press the letters on the strings.',
    about: 'Singing strings, woven into cloth as you play.' },
];
