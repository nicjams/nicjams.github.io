#!/usr/bin/env python3
"""Turn note lists extracted from public-domain Mutopia scores into pieces/*.json.

    python3 tools/convert_scores.py <folder with the extracted .json scores>

The scores carry no dynamics, so this adds gentle phrasing: melody above
accompaniment, a slow swell, and a little ritardando at the end.
"""
import json, math, pathlib, sys

SRC = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parent.parent / "pieces"
PIECES = [
    # file, output, tempo stretch, bars per pedal (0 = none), first pedalled bar
    ("chopin-prelude-7.json", "chopin-prelude-7.json", 1.55, 2, 1),
    ("beethoven-fur-elise.json", "fur-elise.json", 1.12, 1, 1),
    ("tchaikovsky-morning-prayer.json", "morning-prayer.json", 1.05, 0, 1),
]

for src, out, stretch, pedal_bars, first in PIECES:
    d = json.loads((SRC / src).read_text())
    notes = sorted(d["notes"], key=lambda n: (n["t"], n["m"]))
    end = max(n["t"] + n["d"] for n in notes)

    def warp(t):
        late = max(0.0, t - (end - 4)) / 4
        return stretch * (t + 1.1 * late * late)

    rows = []
    for n in notes:
        top = max(x["m"] for x in notes if abs(x["t"] - n["t"]) < 0.01)
        swell = 0.07 * math.sin(2 * math.pi * n["t"] / 11.0) + 0.03 * math.sin(n["t"] * 5.3)
        v = (0.62 if n["m"] == top and n["h"] == "R" else 0.42) + swell + (n["m"] - 60) * 0.002
        t0, t1 = warp(n["t"]), warp(n["t"] + n["d"])
        rows.append([round(t0, 3), round(t1 - t0, 3), n["m"], round(min(0.9, max(0.2, v)), 2)])

    pedals = []
    if pedal_bars:
        downs = [b["t"] for b in d["bars"] if b["n"] >= first][::pedal_bars] + [end]
        for a, b in zip(downs, downs[1:]):
            if b - a > 0.3:
                pedals.append([round(warp(a) + 0.04, 3), round(warp(b) - 0.03, 3)])
    (OUT / out).write_text(json.dumps({"notes": rows, "pedals": pedals}, separators=(",", ":")))
    print(out, len(rows), "notes", round(warp(end), 1), "s")
