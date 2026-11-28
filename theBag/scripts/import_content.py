#!/usr/bin/env python3
"""Import user-supplied lyrics, ChordPro charts, chords-over-lyrics, or ASCII tabs.

Drop .txt, .cho, .chordpro, or .md files into theBag/inbox/ (or pass file/dir
paths on the command line) and run:

    python3 scripts/import_content.py
    python3 scripts/import_content.py path/to/song.cho --dry-run
    python3 scripts/import_content.py --overwrite

Behavior:
- Matches each file by {title:...} or filename against existing songs in theBag.
- For existing songs: maps section headers (Verse, Chorus, Bridge, ...) to matching
  section labels, and maps unnamed lyric stanzas across vocal sections in order
  (skipping instrumental sections like Intro, Solo, Jam, Outro, Riff, Walk, SEGUE).
- Writes lyric text to lyrics.js (never modifying songs.js or songs-dead-archive.js).
- Writes newly created songs (or newly parsed chord/tab additions) to songs-custom.js.
"""
import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.dirname(HERE)
INBOX_DIR = os.path.join(APP_DIR, "inbox")
LYRICS_PATH = os.path.join(APP_DIR, "lyrics.js")
CUSTOM_SONGS_PATH = os.path.join(APP_DIR, "songs-custom.js")

SUPPORTED_EXTS = {".txt", ".cho", ".chordpro", ".chopro", ".crd", ".md"}

LYRICS_HEADER = """/* ============================================================
   theBag — lyrics

   Lyric text lives here rather than in songs.js, and never in the
   generated import files: songs-dead-archive.js is machine-parsed
   from archived tab pages, so a re-import would wipe anything typed
   into it. This file is hand-owned and safe.

   Shape:  song-id -> section label -> lyric text

   Written by the "Save lyrics to repo" button in the app (via the
   dev server's /api/lyrics endpoint), or by scripts/import_content.py.
   A section label here must match the section's label in the chart;
   text is applied to any section whose own lyrics are empty.
   ============================================================ */
"""

CUSTOM_HEADER = """/* ============================================================
   theBag — user-owned custom & edited songs

   Charts created or modified in the app (or imported via
   scripts/import_content.py) can be synced here using the local
   dev server (/api/custom-songs) so shipped files stay clean.
   ============================================================ */
"""

CHORD_RE = re.compile(
    r"^[A-G](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|o|°|\+)?[0-9]*"
    r"(?:(?:#|b|\+|-)[0-9]+)*(?:sus[24]|add[0-9]+|maj[0-9]*)?"
    r"(?:/[A-G](?:#|b)?)?$"
)
CHORDPRO_TAG_RE = re.compile(r"\[([A-G][^\]]*)\]")
SECTION_HDR_RE = re.compile(
    r"^(?:\[([^\]]+)\](?:\s*(\([^)]{1,16}\)))?|((?:intro|verse|pre-?chorus|chorus|bridge|solo|jam|outro|interlude|"
    r"refrain|coda|tag|vamp|hook|turnaround|ending|part|section|riff|main theme|prologue)"
    r"(?:\s+[a-z0-9#():.-]+){0,4}):?)\s*$",
    re.IGNORECASE,
)
COLON_HDR_RE = re.compile(r"^([A-Za-z][A-Za-z0-9 /'()-]{1,36}):\s*$")
TAB_LINE_RE = re.compile(r"^(?:[eBGDAE1-6]\|)?[|0-9hHpPbBrRsS/\\~^xX().\- ]+\|?\s*$")
INST_LABEL_RE = re.compile(
    r"\b(?:intro|solo|jam|interlude|outro|riff|walk|transition|segue|bass intro|"
    r"main riff|ending|ending figure|lead-in)\b",
    re.IGNORECASE,
)


def norm_text(s):
    s = s.lower()
    s = re.sub(r"\(.*?\)|\[.*?\]", " ", s)
    s = s.replace("&", " and ")
    s = re.sub(r"['’\"“”]", "", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    s = re.sub(r"^(the|a|an)\s+", "", s)
    return s


def slugify(s):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", s.lower())).strip("-")


def is_instrumental_label(label):
    return bool(INST_LABEL_RE.search(label or ""))


def is_chord_token(tok):
    clean = tok.strip("()[]|.,;:")
    if not clean:
        return False
    if clean in {"|", "/", "-", "–", "—", ">", "->", "x2", "x3", "x4", "N.C.", "NC"}:
        return False
    return bool(CHORD_RE.match(clean))


def is_chord_line(line):
    stripped = line.strip()
    if not stripped:
        return False
    tokens = [t for t in re.split(r"\s+", stripped) if not re.match(r"^(\||\/|-|–|—|>|->|\(?x\d+\)?)$", t, re.I)]
    if not tokens:
        return False
    chord_hits = sum(1 for t in tokens if is_chord_token(t))
    if len(tokens) == 1:
        # Avoid mistaking the lyric "I" or "A" alone on a line? "A" can be a chord,
        # so require either >1 char or barlines/trailing spaces if single token.
        tok = tokens[0].strip("()[]|.,;:")
        if tok == "A" and "|" not in line and not line.endswith("  "):
            return False
        return chord_hits == 1
    return chord_hits / len(tokens) >= 0.7


def is_tab_line(line):
    s = line.strip()
    if len(s) < 6:
        return False
    if "|" not in s and "-" not in s:
        return False
    if "--" not in s and "-|" not in s and "|-" not in s:
        return False
    return bool(TAB_LINE_RE.match(line))


def merge_chords_over_lyrics(chord_line, lyric_line):
    """Merge a chord line positioned above a lyric line into ChordPro [Chord]lyric."""
    matches = list(re.finditer(r"\S+", chord_line))
    chords = []
    for m in matches:
        tok = m.group(0)
        if tok in {"|", "/"}:
            continue
        if is_chord_token(tok):
            chords.append((m.start(), tok.strip("()[]")))
    if not chords:
        return lyric_line
    out = lyric_line
    if len(out) < chords[-1][0]:
        out = out.ljust(chords[-1][0])
    # Insert right-to-left so offsets stay valid
    for pos, ch in reversed(chords):
        out = out[:pos] + f"[{ch}]" + out[pos:]
    return out.rstrip()


def load_existing_catalog():
    """Load songs, custom songs, and existing lyrics.js using node (with regex fallback)."""
    node_bin = shutil.which("node")
    if node_bin:
        js = r"""
        global.window = {};
        const files = ["songs.js", "songs-dead-archive.js", "songs-phish.js",
          "songs-discobiscuits.js", "songs-spafford.js", "songs-goose.js",
          "songs-umphreys.js", "songs-custom.js", "lyrics.js"];
        for (const f of files) {
          try { require("./" + f); } catch (e) {}
        }
        const seen = new Set();
        const songs = [];
        for (const s of (window.THEBAG_SONGS || [])) {
          if (seen.has(s.id)) continue;
          seen.add(s.id);
          songs.push(s);
        }
        console.log(JSON.stringify({
          songs,
          custom: window.THEBAG_CUSTOM_SONGS || [],
          lyrics: window.THEBAG_LYRICS || {}
        }));
        """
        res = subprocess.run(
            [node_bin, "-e", js],
            cwd=APP_DIR,
            capture_output=True,
            text=True,
        )
        if res.returncode == 0 and res.stdout.strip():
            return json.loads(res.stdout)

    # Pure-Python fallback if node is unavailable
    lyrics = {}
    if os.path.exists(LYRICS_PATH):
        txt = open(LYRICS_PATH, encoding="utf-8").read()
        m = re.search(r"window\.THEBAG_LYRICS\s*=\s*(\{.*\})\s*;?", txt, re.S)
        if m:
            lyrics = json.loads(m.group(1))
    custom = []
    if os.path.exists(CUSTOM_SONGS_PATH):
        txt = open(CUSTOM_SONGS_PATH, encoding="utf-8").read()
        m = re.search(r"window\.THEBAG_CUSTOM_SONGS\s*=\s*(\[.*\])\s*;?", txt, re.S)
        if m:
            custom = json.loads(m.group(1))
    songs = []
    for path in sorted(glob.glob(os.path.join(APP_DIR, "songs*.js"))):
        txt = open(path, encoding="utf-8").read()
        for m in re.finditer(r'id:\s*"([^"]+)"\s*,\s*title:\s*"([^"]+)"', txt):
            songs.append({"id": m.group(1), "title": m.group(2), "sections": []})
    return {"songs": songs, "custom": custom, "lyrics": lyrics}


def parse_chart_text(raw_text, fallback_title=""):
    """Parse ChordPro, chords-over-lyrics, ASCII tabs, or plain lyrics into structured sections."""
    lines = raw_text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    meta = {
        "title": fallback_title,
        "band": "Grateful Dead",
        "key": "",
        "tempo": None,
        "feel": "",
        "notes": "",
    }
    sections = []
    cur = None

    def ensure_section(label="Verse"):
        nonlocal cur
        if cur is None:
            cur = {"label": label, "chords": [], "tab": [], "lyrics": [], "notes": []}
            sections.append(cur)
        return cur

    def finish_empty_or_new(label):
        nonlocal cur
        if cur and not (cur["chords"] or cur["tab"] or cur["lyrics"] or cur["notes"]):
            cur["label"] = label
        else:
            cur = {"label": label, "chords": [], "tab": [], "lyrics": [], "notes": []}
            sections.append(cur)

    i = 0
    in_chorus = False
    has_explicit_sections = any(
        (re.match(r"^\{\s*(?:soc|start_of_chorus|sov|start_of_verse|sob|start_of_bridge)\b", l.strip(), re.I))
        or (SECTION_HDR_RE.match(l.strip()) and not is_chord_line(l.strip()))
        or (COLON_HDR_RE.match(l.strip()) and not is_chord_line(l.strip()))
        for l in lines if l.strip()
    )
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        # ChordPro directives {key: value}
        dir_m = re.match(r"^\{\s*([a-zA-Z_]+)(?:\s*:\s*(.*?))?\s*\}$", stripped)
        if dir_m:
            dname = dir_m.group(1).lower()
            dval = (dir_m.group(2) or "").strip()
            if dname in ("title", "t") and dval:
                meta["title"] = dval
            elif dname in ("artist", "subtitle", "st", "band") and dval and not meta.get("_band_set"):
                meta["band"] = dval
                meta["_band_set"] = True
            elif dname == "key" and dval:
                meta["key"] = dval
            elif dname == "tempo" and dval:
                num = re.search(r"\d+", dval)
                if num:
                    meta["tempo"] = int(num.group(0))
            elif dname in ("start_of_chorus", "soc"):
                in_chorus = True
                finish_empty_or_new(dval or "Chorus")
            elif dname in ("end_of_chorus", "eoc"):
                in_chorus = False
                cur = None
            elif dname in ("start_of_verse", "sov"):
                finish_empty_or_new(dval or "Verse")
            elif dname in ("end_of_verse", "eov", "end_of_tab", "eot"):
                cur = None
            elif dname in ("start_of_bridge", "sob"):
                finish_empty_or_new(dval or "Bridge")
            elif dname in ("comment", "c", "comment_italic", "ci") and dval:
                if re.match(r"^(verse|chorus|bridge|intro|solo|jam|outro|pre-?chorus|refrain|interlude)", dval, re.I):
                    finish_empty_or_new(dval.rstrip(":"))
                else:
                    ensure_section().get("notes").append(dval)
            i += 1
            continue

        # Blank line: splits unnamed plain-lyric stanzas unless inside explicit section with content
        if not stripped:
            if cur and (cur["lyrics"] or cur["tab"] or cur["chords"]):
                if has_explicit_sections:
                    if cur["lyrics"] and cur["lyrics"][-1] != "":
                        cur["lyrics"].append("")
                else:
                    cur = None
            i += 1
            continue

        # Section header: [Verse 1], [Intro] (x2), Chorus:, Bridge
        hdr_m = SECTION_HDR_RE.match(stripped)
        if hdr_m and not is_chord_line(stripped):
            base_lbl = (hdr_m.group(1) or hdr_m.group(3)).strip().rstrip(":")
            suffix = f" {hdr_m.group(2).strip()}" if hdr_m.group(2) else ""
            if not CHORD_RE.match(base_lbl):
                finish_empty_or_new(base_lbl + suffix)
                i += 1
                continue
        colon_m = COLON_HDR_RE.match(stripped)
        if colon_m and not is_chord_line(stripped):
            finish_empty_or_new(colon_m.group(1).strip())
            i += 1
            continue

        # 6-line (or 4-line bass) ASCII tab block
        if is_tab_line(line):
            tab_lines = []
            while i < len(lines) and is_tab_line(lines[i]):
                tab_lines.append(lines[i].rstrip())
                i += 1
            if len(tab_lines) >= 4:
                sec = ensure_section("Riff / Tab" if cur is None else cur["label"])
                sec["tab"].append("\n".join(tab_lines))
                continue
            else:
                i -= len(tab_lines)

        # Chords-over-lyrics pair or standalone chord progression line
        if is_chord_line(line):
            next_line = lines[i + 1] if i + 1 < len(lines) else ""
            if next_line.strip() and not is_chord_line(next_line) and not SECTION_HDR_RE.match(next_line.strip()) and not is_tab_line(next_line):
                sec = ensure_section("Chorus" if in_chorus else "Verse")
                merged = merge_chords_over_lyrics(line, next_line)
                sec["lyrics"].append(merged)
                # Keep condensed chord summary
                clean_ch = " | ".join(t for t in re.split(r"\s+", stripped) if t not in {"|", "/"})
                if clean_ch:
                    sec["chords"].append(clean_ch)
                i += 2
                continue
            else:
                sec = ensure_section("Chords")
                sec["chords"].append(stripped)
                i += 1
                continue

        # Regular lyric or ChordPro inline line
        sec = ensure_section("Chorus" if in_chorus else "Verse")
        sec["lyrics"].append(line.rstrip())
        # Extract inline ChordPro chords as a summary if section has no chord block yet
        inline_chords = CHORDPRO_TAG_RE.findall(line)
        if inline_chords:
            sec["chords"].append(" | ".join(inline_chords))
        i += 1

    meta.pop("_band_set", None)
    clean_sections = []
    for idx, sec in enumerate(sections):
        chords = "\n".join(sec["chords"]).strip()
        tab = "\n\n".join(sec["tab"]).strip()
        lyrics = "\n".join(sec["lyrics"]).strip()
        note = " ".join(sec["notes"]).strip()
        if not (chords or tab or lyrics or note):
            continue
        label = sec["label"]
        if label == "Verse" and sum(1 for s in clean_sections if s["label"].startswith("Verse")) > 0 and len(sections) > 1:
            # Keep distinct labels when multiple unnamed verses occur
            pass
        clean_sections.append({
            "label": label,
            "chords": chords,
            "tab": tab,
            "lyrics": lyrics,
            "note": note,
        })
    return meta, clean_sections


def find_song(catalog_songs, title_or_stem):
    want_id = slugify(title_or_stem)
    want_norm = norm_text(title_or_stem)
    for s in catalog_songs:
        if s["id"] == want_id or norm_text(s["title"]) == want_norm:
            return s
        for al in s.get("aliases") or []:
            if norm_text(al) == want_norm or slugify(al) == want_id:
                return s
    return None


def map_parsed_to_existing_song(song, parsed_sections):
    """Map parsed chunks to an existing song's section labels intelligently."""
    chart_secs = song.get("sections") or []
    chart_labels = [sec["label"] for sec in chart_secs]
    vocal_labels = [lbl for lbl in chart_labels if not is_instrumental_label(lbl)]
    if not vocal_labels:
        vocal_labels = chart_labels[:]

    assignments = {}
    used_labels = set()
    unmatched = []

    # First pass: exact or stem label match (e.g. "Verse 1" -> "Verse" or "Verse 1")
    for psec in parsed_sections:
        if not psec["lyrics"] and not psec["tab"] and not psec["chords"]:
            continue
        pl = psec["label"].lower()
        pl_base = re.sub(r"\s+\d+$", "", pl).strip()
        target = None
        for lbl in chart_labels:
            if lbl.lower() == pl and lbl not in used_labels:
                target = lbl
                break
        if not target:
            for lbl in vocal_labels:
                lbl_base = re.sub(r"\s+\d+$", "", lbl.lower()).strip()
                if (lbl_base == pl_base or pl_base in lbl.lower() or lbl_base in pl) and lbl not in used_labels:
                    target = lbl
                    break
        if target:
            used_labels.add(target)
            assignments[target] = psec
        else:
            unmatched.append(psec)

    # Second pass: assign remaining chunks to remaining vocal sections in order;
    # if there are more chunks than vocal sections (e.g. Verse 1, Verse 2 -> single "Verse"),
    # join consecutive verse chunks under that section with blank lines.
    remaining_vocal = [lbl for lbl in vocal_labels if lbl not in used_labels]
    if unmatched:
        if remaining_vocal:
            if len(unmatched) <= len(remaining_vocal):
                for psec, lbl in zip(unmatched, remaining_vocal):
                    assignments[lbl] = psec
            else:
                # More parsed chunks than chart vocal slots: distribute extras into the
                # matching Verse/Chorus slot or last vocal slot.
                for idx, psec in enumerate(unmatched):
                    if idx < len(remaining_vocal):
                        assignments[remaining_vocal[idx]] = psec
                    else:
                        target_lbl = remaining_vocal[0] if any("verse" in l.lower() for l in remaining_vocal[:1]) else remaining_vocal[-1]
                        prev = assignments[target_lbl]
                        if psec["lyrics"]:
                            prev["lyrics"] = (prev["lyrics"] + "\n\n" + psec["lyrics"]).strip()
        elif vocal_labels:
            target_lbl = vocal_labels[0]
            for psec in unmatched:
                if target_lbl in assignments and psec["lyrics"]:
                    assignments[target_lbl]["lyrics"] = (assignments[target_lbl]["lyrics"] + "\n\n" + psec["lyrics"]).strip()
                else:
                    assignments[target_lbl] = psec
    return assignments


def collect_input_items(paths):
    if not paths:
        if not os.path.isdir(INBOX_DIR):
            return []
        paths = [INBOX_DIR]
    items = []
    for p in paths:
        if re.match(r"^https?://", p, re.I):
            items.append(("url", p))
        elif os.path.isdir(p):
            for root, _, names in os.walk(p):
                for name in sorted(names):
                    if name.lower() == "readme.md":
                        continue
                    ext = os.path.splitext(name)[1].lower()
                    if ext in SUPPORTED_EXTS:
                        items.append(("file", os.path.join(root, name)))
        elif os.path.isfile(p):
            items.append(("file", p))
    return items


def write_atomic(path, content):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(content)
    os.replace(tmp, path)


def main():
    ap = argparse.ArgumentParser(description="Import lyrics, ChordPro, tabs, or UG URLs into theBag.")
    ap.add_argument("paths", nargs="*", help="Files, directories, or Ultimate Guitar URLs (default: inbox/)")
    ap.add_argument("--dry-run", action="store_true", help="Preview matches without writing files")
    ap.add_argument("--overwrite", action="store_true", help="Overwrite existing lyrics/custom entries")
    args = ap.parse_args()

    items = collect_input_items(args.paths)
    if not items:
        print("No importable files or URLs found in", args.paths or [INBOX_DIR])
        print("Supported extensions:", ", ".join(sorted(SUPPORTED_EXTS)))
        return 0

    cat = load_existing_catalog()
    songs = cat["songs"]
    custom_songs = {s["id"]: s for s in cat["custom"]}
    lyrics_map = cat["lyrics"]

    lyrics_changed = False
    custom_changed = False

    for kind, src in items:
        if kind == "url":
            if HERE not in sys.path:
                sys.path.insert(0, HERE)
            from ug_import import fetch_ug_url
            res = fetch_ug_url(src)
            if not res.get("ok"):
                print(f"[error] {src}: {res.get('error')}")
                continue
            if res.get("mode") == "paywalled_official":
                print(f"[official/paywalled] {src}: {res.get('message')}")
                for alt in res.get("alternatives") or []:
                    print(f"  - {alt['title']} ({alt['type']} v{alt['version']}, {alt['rating']}★ / {alt['votes']} votes): {alt['url']}")
                continue
            umeta = res.get("meta") or {}
            stem = umeta.get("title") or "Ultimate Guitar Chart"
            label_name = src
            raw = res.get("chordpro") or ""
            meta, parsed = parse_chart_text(raw, fallback_title=stem)
            if umeta.get("title"):
                meta["title"] = umeta["title"]
            if umeta.get("artist"):
                meta["band"] = umeta["artist"]
            if umeta.get("key") and not meta.get("key"):
                meta["key"] = umeta["key"]
        else:
            label_name = os.path.basename(src)
            stem = os.path.splitext(label_name)[0].replace("_", " ").replace("-", " ")
            raw = open(src, encoding="utf-8").read()
            meta, parsed = parse_chart_text(raw, fallback_title=stem.title())

        if not parsed:
            print(f"[skip] {label_name}: nothing parsed")
            continue

        existing = find_song(songs, meta["title"] or stem)
        if existing:
            sid = existing["id"]
            if existing.get("sections"):
                mapped = map_parsed_to_existing_song(existing, parsed)
                song_lyrics = lyrics_map.setdefault(sid, {})
                updated = []
                for lbl, psec in mapped.items():
                    if not psec["lyrics"]:
                        continue
                    if args.overwrite or not song_lyrics.get(lbl):
                        song_lyrics[lbl] = psec["lyrics"]
                        updated.append(lbl)
                if updated:
                    lyrics_changed = True
                    print(f"[matched] {label_name} -> {sid} (updated lyrics: {', '.join(updated)})")
                else:
                    print(f"[unchanged] {label_name} -> {sid} (lyrics already present; pass --overwrite)")
            else:
                # Existing song without section breakdown
                song_lyrics = lyrics_map.setdefault(sid, {})
                combined = "\n\n".join(p["lyrics"] for p in parsed if p["lyrics"]).strip()
                if combined and (args.overwrite or not song_lyrics.get("Lyrics")):
                    song_lyrics["Lyrics"] = combined
                    lyrics_changed = True
                    print(f"[matched] {label_name} -> {sid} (saved under 'Lyrics')")
        else:
            title = meta["title"] or stem.title()
            sid = "custom-" + slugify(title)
            if sid in custom_songs and not args.overwrite:
                print(f"[unchanged] {label_name} -> {sid} already in songs-custom.js (pass --overwrite)")
                continue
            new_song = {
                "id": sid,
                "title": title,
                "band": meta["band"] or "Grateful Dead",
                "key": meta["key"] or "",
                "tempo": meta["tempo"],
                "feel": meta["feel"] or "",
                "notes": meta["notes"] or "",
                "sections": [
                    {
                        "label": p["label"],
                        "chords": p["chords"],
                        "tab": p["tab"],
                        "lyrics": "",
                        "note": p["note"],
                    }
                    for p in parsed
                ],
            }
            custom_songs[sid] = new_song
            custom_changed = True
            song_lyrics = lyrics_map.setdefault(sid, {})
            for p in parsed:
                if p["lyrics"]:
                    song_lyrics[p["label"]] = p["lyrics"]
                    lyrics_changed = True
            print(f"[new song] {label_name} -> {sid} ({len(parsed)} sections)")

    if args.dry_run:
        print("\nDry run complete — no files written.")
        return 0

    if lyrics_changed:
        body = LYRICS_HEADER + "window.THEBAG_LYRICS = " + json.dumps(lyrics_map, indent=2, ensure_ascii=False) + ";\n"
        write_atomic(LYRICS_PATH, body)
        print("Wrote", os.path.relpath(LYRICS_PATH, APP_DIR))

    if custom_changed:
        body = CUSTOM_HEADER + "window.THEBAG_CUSTOM_SONGS = " + json.dumps(list(custom_songs.values()), indent=2, ensure_ascii=False) + ";\n"
        write_atomic(CUSTOM_SONGS_PATH, body)
        print("Wrote", os.path.relpath(CUSTOM_SONGS_PATH, APP_DIR))

    if not lyrics_changed and not custom_changed:
        print("No changes to write.")
    else:
        try:
            if HERE not in sys.path:
                sys.path.insert(0, HERE)
            from build_offline import build_offline
            out_path, size = build_offline()
            print(f"Rebuilt {os.path.relpath(out_path, APP_DIR)} ({size / 1024:.1f} KB)")
        except Exception as exc:
            print("Warning: could not rebuild offline bundle:", exc, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
