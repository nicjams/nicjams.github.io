"""Convert a MIDI file into a theBag score asset (alphaTex).

Usage:
  python mid2tex.py --midi FILE.mid --song-id SLUG --title "Title" --out OUT.score.js

Why alphaTex and not MusicXML: alphaTab imports MusicXML fine, but MusicXML
notes carry pitch only. alphaTab does not derive string/fret from pitch, so a
tablature staff ends up empty. alphaTex lets us write notes as fret.string
directly, which is what actually makes guitar tab render.

Instrument kind is detected per track from the track name and GM program, so
this works on arbitrary MIDI (hand-sequenced or model-transcribed).
"""
import argparse, json, sys, warnings
from music21 import converter, chord, note, instrument
warnings.filterwarnings("ignore")

TUNINGS = {                       # high string -> low string, MIDI numbers
    "guitar": [64, 59, 55, 50, 45, 40],
    "bass":   [43, 38, 33, 28],
}
TUNING_TEX = {"guitar": "e4 b3 g3 d3 a2 e2", "bass": "g2 d2 a1 e1"}
MAX_FRET = 22

def kind_for(part, idx):
    """Classify a part as guitar / bass / drums / voice / other."""
    name = (part.partName or "").lower()
    prog = None
    try:
        inst = part.getInstrument(returnDefault=False)
        prog = getattr(inst, "midiProgram", None)
        if not name and inst is not None:
            name = (inst.instrumentName or "").lower()
    except Exception:
        pass
    # unpitched content => percussion
    has_unpitched = any(not hasattr(n, "pitch") and not isinstance(n, chord.Chord)
                        for n in part.flatten().notes)
    if has_unpitched or "drum" in name or "perc" in name:
        return "drums"
    if "bass" in name:
        return "bass"
    # Non-fretted instruments must NOT become tab — forcing a piano or horn
    # part onto six strings yields meaningless fret numbers. Check these
    # BEFORE any fallback that would guess "guitar".
    KEYS = ("piano", "keys", "keyboard", "organ", "rhodes", "clav", "synth",
            "sax", "horn", "trumpet", "trombone", "flute", "trombone",
            "violin", "strings", "trumpet", "harmonica", "trombone")
    if any(k in name for k in KEYS):
        return "keys"
    if any(k in name for k in ("guitar", "gtr")):
        return "guitar"
    if any(k in name for k in ("voc", "voice", "sing", "melod")):
        return "voice"
    if prog is not None:
        if 32 <= prog <= 39:   return "bass"
        if 24 <= prog <= 31:   return "guitar"
        if 0  <= prog <= 23:   return "keys"     # piano/organ family
        if 40 <= prog <= 79:   return "keys"     # strings/brass/reed/pipe
    # register fallback only when the name told us nothing
    ps = [p.midi for n in part.flatten().notes
          for p in (n.pitches if hasattr(n, "pitches") else [n.pitch])]
    if ps and sum(ps) / len(ps) < 52:
        return "bass"
    return "keys" if ps else "other"

def assign(pitches, tuning, prev_pos):
    """Map pitches -> [(string_1based, fret)], preferring low frets near the
    previous hand position."""
    out, used = [], set()
    for p in sorted(pitches, reverse=True):
        best, best_cost = None, None
        for si, open_p in enumerate(tuning):
            if si in used:
                continue
            fret = p - open_p
            if fret < 0 or fret > MAX_FRET:
                continue
            cost = abs(fret - prev_pos) + (0 if fret else -1.5)
            if best_cost is None or cost < best_cost:
                best, best_cost = (si, fret), cost
        if best:
            used.add(best[0])
            out.append((best[0] + 1, best[1]))
    if out:
        fr = [f for _, f in out if f > 0]
        if fr:
            prev_pos = sum(fr) / len(fr)
    return out, prev_pos

DUR = {4.0:"1", 3.0:"2", 2.0:"2", 1.5:"4", 1.0:"4", 0.75:"8",
       0.5:"8", 0.375:"16", 0.25:"16", 0.125:"32", 0.0625:"64"}
DOTTED = {3.0, 1.5, 0.75, 0.375}
TRIPLET = {4/3, 2/3, 1/3, 1/6}

def dur_for(ql):
    if ql in DUR:
        return DUR[ql], (ql in DOTTED), False
    for t in TRIPLET:
        if abs(ql - t) < 1e-6:
            return {4/3:"2", 2/3:"4", 1/3:"8", 1/6:"16"}[t], False, True
    best = min(DUR, key=lambda k: abs(k - ql))
    return DUR[best], (best in DOTTED), False

def convert_part(part, kind, max_measures=None):
    tuning = TUNINGS.get(kind)
    bars, prev_pos = [], 5.0
    measures = list(part.getElementsByClass('Measure'))
    if max_measures:
        measures = measures[:max_measures]
    for m in measures:
        beats, cur = [], None
        for el in m.notesAndRests:
            ql = float(el.quarterLength)
            if ql <= 0:
                continue
            d, dot, trip = dur_for(ql)
            if d != cur:
                beats.append(":" + d); cur = d
            sfx = ("{d}" if dot else "") + ("{tu 3}" if trip else "")
            if isinstance(el, note.Rest):
                beats.append("r" + sfx); continue
            if isinstance(el, chord.Chord):
                ps = [p.midi for p in el.pitches]
            elif hasattr(el, "pitch"):
                ps = [el.pitch.midi]
            else:
                ps = []                       # unpitched percussion
            if tuning and ps:
                pos, prev_pos = assign(ps, tuning, prev_pos)
                if not pos:
                    beats.append("r" + sfx)
                elif len(pos) == 1:
                    beats.append(f"{pos[0][1]}.{pos[0][0]}{sfx}")
                else:
                    beats.append("(" + " ".join(f"{f}.{s}" for s, f in pos) + ")" + sfx)
            elif not ps:
                beats.append("c4" + sfx)      # drum hit -> rhythm line
            else:
                names = []
                for p in (el.pitches if isinstance(el, chord.Chord) else [el.pitch]):
                    names.append(f"{p.name.replace('-','b').lower()}{p.octave}")
                beats.append((names[0] if len(names) == 1
                              else "(" + " ".join(names) + ")") + sfx)
        bars.append(" ".join(beats) if beats else "r.1")
    return " |\n".join(bars)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--midi", required=True)
    ap.add_argument("--song-id", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--source", default="")
    ap.add_argument("--max-measures", type=int, default=None)
    a = ap.parse_args()

    sc = converter.parse(a.midi, quantizePost=True, quarterLengthDivisors=(4, 3))
    tracks = []
    for i, part in enumerate(sc.parts):
        kind = kind_for(part, i)
        name = part.partName or f"Track {i+1}"
        has_v = any(len(m.getElementsByClass('Voice')) > 0
                    for m in part.getElementsByClass('Measure'))
        p = part.chordify(removeRedundantPitches=True) if has_v else part
        body = convert_part(p, kind, a.max_measures)
        if not body.strip() or set(body.replace("|", "").split()) <= {"r.1"}:
            print(f"  skip {name!r} ({kind}) - empty", file=sys.stderr)
            continue
        head = (f'\\track "{name}"\n\\staff{{tabs}} \\tuning {TUNING_TEX[kind]}\n'
                if kind in TUNINGS else f'\\track "{name}"\n\\staff{{score}}\n')
        tracks.append({"name": name, "kind": kind, "tex": head + body})
        print(f"  {name!r}: kind={kind} bars={body.count('|')+1} texLen={len(body)}",
              file=sys.stderr)

    data = {"title": a.title, "source": a.source, "tracks": tracks}
    js = (f"/* theBag - {a.title} score, generated by scripts/mid2tex.py.\n"
          f"   alphaTex: notes written as fret.string so tablature renders.\n"
          f"   Regenerate rather than hand-editing. */\n"
          "window.THEBAG_SCORES = window.THEBAG_SCORES || {};\n"
          f"window.THEBAG_SCORES['{a.song_id}'] = "
          + json.dumps(data, ensure_ascii=False) + ";\n")
    open(a.out, "w", encoding="utf-8").write(js)
    print(f"wrote {a.out} ({len(js)} bytes, {len(tracks)} tracks)", file=sys.stderr)

if __name__ == "__main__":
    main()
