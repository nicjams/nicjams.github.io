#!/usr/bin/env python3
"""Rebuild songsterr-index.js: every Songsterr tab listed for theBag's bands.

Pages through Songsterr's public song search for each band, keeps the entries
credited to that band (plus a few known variant credits), and writes
window.THEBAG_SONGSTERR. Only titles, track info and links are stored; the
tabs themselves stay on songsterr.com.

    python3 scripts/songsterr_index.py        # from theBag/

Uses curl rather than urllib because the python.org macOS build ships without
a CA bundle, so urllib fails certificate checks out of the box.
"""
import datetime, json, os, re, subprocess, time, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "songsterr-index.js")

# band name as theBag spells it -> (search patterns, Songsterr artist ids)
# Extra ids are variant credits for the same band ("Phish with Billy Strings",
# "Umphreys McGee", ...). Unrelated same-name acts (Goose house, Silly Goose,
# "Goose (GTS)") are left out on purpose. Search the API and eyeball new
# artist ids before adding them here.
BANDS = {
    "Goose": (["Goose"], [7798, 957123]),
    "Disco Biscuits": (["Disco Biscuits"], [438609, 776580]),
    "Grateful Dead": (["Grateful Dead"], [2694, 1051779, 753036, 685187, 709494, 729425, 741473]),
    "Phish": (["Phish"], [4427, 734113, 758216, 503917, 439909]),
    "Spafford": (["Spafford"], [108953]),
    "Umphrey's McGee": (["Umphrey's McGee", "Umphreys McGee"],
                        [145952, 809121, 846354, 904069, 738291, 694224, 1016130, 903999]),
}
PAGE = 250
NOTES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"]
STANDARD = {6: [64, 59, 55, 50, 45, 40], 7: [64, 59, 55, 50, 45, 40, 35],
            4: [43, 38, 33, 28], 5: [43, 38, 33, 28, 23]}
SHIFTS = {-1: "E♭ standard", -2: "D standard", -3: "C♯ standard", -4: "C standard",
          -5: "B standard", 1: "F standard"}


def search(pattern, start):
    url = "https://www.songsterr.com/api/songs?" + urllib.parse.urlencode(
        {"pattern": pattern, "size": PAGE, "from": start})
    out = subprocess.run(["curl", "-sf", "-A", "Mozilla/5.0", url],
                         check=True, capture_output=True).stdout
    return json.loads(out)


def tuning_name(t, kind):
    """'' for standard tuning, else a name or the notes low string to high."""
    if not t:
        return ""
    ref = STANDARD.get(len(t))
    if kind == "guitar" and len(t) == 4:
        ref = None
    if ref:
        d = [a - b for a, b in zip(t, ref)]
        if not any(d):
            return ""
        if len(set(d)) == 1 and d[0] in SHIFTS:
            return SHIFTS[d[0]]
        if not any(d[:-1]) and d[-1] == -2:
            return "Drop D"
        if len(set(d[:-1])) == 1 and d[-1] == d[0] - 2:
            return "Drop " + NOTES[t[-1] % 12]
    return " ".join(NOTES[n % 12] for n in reversed(t))


def kind(track):
    h = track.get("hash", "").split("_")[0]
    if h in ("guitar", "bass", "drums", "vocals"):
        return h
    return "keys" if 0 <= track.get("instrumentId", -1) <= 23 else "other"


def slug(x):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", x.lower())).strip("-")


def main():
    songs = {}
    for band, (patterns, _) in BANDS.items():
        for pat in patterns:
            start = 0
            while True:
                page = search(pat, start)
                for s in page:
                    songs[s["songId"]] = s
                print(f"{pat}: {start + len(page)} results")
                if len(page) < PAGE:
                    break
                start += PAGE
                time.sleep(1)
            time.sleep(1)

    out = []
    for band, (_, ids) in BANDS.items():
        for s in songs.values():
            if s["artistId"] not in ids:
                continue
            tracks = []
            for tr in s["tracks"]:
                k = kind(tr)
                rec = {"k": k, "i": tr.get("instrument", ""), "v": tr.get("views", 0)}
                if tr.get("name", "").strip():
                    rec["n"] = tr["name"].strip()
                tn = tuning_name(tr.get("tuning"), k) if k in ("guitar", "bass") else ""
                if tn:
                    rec["t"] = tn
                tracks.append(rec)
            title = s["title"].strip()
            rec = {"id": s["songId"], "band": band, "title": title, "tracks": tracks,
                   "views": sum(t["v"] for t in tracks),
                   "url": f"https://www.songsterr.com/a/wsa/{slug(band)}-{slug(title) or 'tab'}-tab-s{s['songId']}"}
            if s["artist"] not in (band, "The " + band):
                rec["credit"] = s["artist"]
            if s.get("isJunk"):
                rec["junk"] = True
            out.append(rec)
    out.sort(key=lambda r: -r["views"])

    today = datetime.date.today().isoformat()
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* ============================================================\n"
                "   theBag — Songsterr tab index\n"
                "   Generated by scripts/songsterr_index.py; don't hand-edit.\n"
                "   Titles, track info and links only — the tabs stay on\n"
                "   songsterr.com.\n"
                "   ============================================================ */\n")
        f.write("window.THEBAG_SONGSTERR = ")
        json.dump({"fetched": today, "songs": out}, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    counts = {b: sum(1 for r in out if r["band"] == b) for b in BANDS}
    print(f"wrote {len(out)} tabs to songsterr-index.js:", counts)


if __name__ == "__main__":
    main()
