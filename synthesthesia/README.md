# Synthesthesia

**<https://nicjams.github.io/synthesthesia/>**

Plug in a synth and play, and the music becomes a place. There are five of them; press `1`–`5` or
open *Scene* to change, or link straight to one with `#window`, `#knots`, `#paper` or `#loom`.

| Scene | A note is… |
|---|---|
| **Evening Lake** | A drop in the water. Ripples come from a real wave equation whose wavelength follows the pitch, so chords make true interference patterns. While it is held, a flower traces the rose curve `r = cos(kθ)`, where `k` is the note's just ratio to the note beneath it. Let go and a spark becomes a star; finish a phrase and its stars join into a constellation you can click to hear again. |
| **Rose Window** | A pane of stained glass. The twelve directions are the circle of fifths, each ring is an octave, and the medallion draws the chord as a polygon on that circle, so every major chord is the same triangle, turned. |
| **Torus Knots** | A strand wound around a torus `p` times one way and `q` times the other, where `p : q` is its ratio to the bass. A fifth, 3 : 2, is a trefoil. Tempered intervals creep, at a speed set by how far they are from pure. |
| **Marbled Paper** | A drop of ink on still water. Every drop pushes the others aside with the exact area-preserving map of suminagashi marbling, and each phrase ends with a comb or a swirl. |
| **The Loom** | A string that sings, and a colored thread in the cloth being woven above it: pitch across, time along. |

Pedal holds notes open; pitch bend, mod wheel, aftertouch and dissonance move each scene in its own way.

## Several instruments

Every MIDI device, and every channel of a device, is its own instrument with its own area of the
picture, its own pedal and wheels, and its own look: a stretch of lake with its own kind of light
(flowers, fountains, lanterns, reeds), a window with its own tracery, a torus of its own material, a
sheet with its own comb, a band with its own weave. Up to eight areas; after that they are shared.
Channel 10 is drums. Expressive (MPE) keyboards, which use one channel per finger, are recognized and
kept as one instrument; the *Keyboard* panel has a switch if the guess is wrong. MIDI files are split
the same way, by channel, and named after their tracks.

## Playing

- **Synth:** click *Connect a synth* (Chrome, Edge or Firefox; Safari has no Web MIDI). Your synth
  makes its own sound. For a silent controller, turn on *Also play the built-in sound*.
- **Computer keyboard:** `A`–`'` are white keys, with black keys on the row above. `Z` `X` octave,
  `C` `V` softer/louder, `Space` sustain, `←` `→` bend, `↑` stir. `1`–`5` change the scene.
- **Touch or mouse:** press or drag on the picture. Notes snap to the current key.
- **Listen:** eight pieces play themselves, or drop any `.mid` file on the page.

## Colors

*Circle of fifths* gives neighboring keys neighboring colors, so a change of key is a change of
light. *Scriabin* and *Castel* follow the tables collected at
[RhythmicLight](https://rhythmiclight.com/1998/archives/ideas/colorscales.html) (after Jones and
Peacock); the exact shades are my reading of the color names. Or set all twelve notes yourself.

## Code

Plain ES modules and WebGL 2. No build step and no dependencies.

```
js/main.js            wires inputs, sound and picture together
js/input/             Web MIDI, computer keyboard
js/audio/synth.js     built-in instruments (modal synthesis, computed in the browser)
js/music/             harmony, phrases, pieces, player, MIDI file reader
js/music/parts.js     who is playing: instruments, channels, areas
js/visual/world.js    the stage: areas, sounding notes, bloom and tone
          scenes/     one file per scene; scenes/index.js lists them and says what a scene needs
          water.js    the lake's wave equation
          dust.js     260,000 particles: flowers, fountains, lanterns, reeds
          sky.js      dusk, hills, aurora
          heavens.js  sparks, stars, constellations
```

Run it with any static server, for example `python3 -m http.server`, and test with `npm test`.
To look ahead without waiting, run
`await import('./tests/fastforward.js'); await show('knots', 'shores', 40)` in the console.

## Music

*First Light*, *Four Shores* and *Drift* were written for this page. The Bach prelude (BWV 846) and the canon after
Pachelbel are entered by hand. The Chopin (Op. 28 No. 7), Tchaikovsky (Op. 39 No. 1) and Beethoven
(WoO 59) come from public-domain [Mutopia Project](https://www.mutopiaproject.org) scores, with
phrasing added by `tools/convert_scores.py`.
