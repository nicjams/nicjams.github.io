#!/usr/bin/env python3
"""Build a single self-contained offline HTML file (theBag-offline.html).

Inlines styles.css, all song/lyrics/setlist/Songsterr JS data, and app.js into
one HTML file that works directly from iPad Files, Dropbox, or AirDrop with
zero server and zero network requests.

Usage:
    python3 scripts/build_offline.py
    python3 scripts/build_offline.py --out path/to/theBag-offline.html
"""
import argparse
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.dirname(HERE)
DEFAULT_OUT = os.path.join(APP_DIR, "theBag-offline.html")
DEFAULT_BACKUP_OUT = os.path.join(APP_DIR, "thebag-backup.json")

DATA_SCRIPTS = [
    "songs.js",
    "songs-dead-archive.js",
    "songs-phish.js",
    "songs-discobiscuits.js",
    "songs-spafford.js",
    "songs-goose.js",
    "songs-umphreys.js",
    "songs-custom.js",
    "lyrics.js",
    "setlists.js",
    "songsterr-index.js",
]

BACKUP_DATA_SCRIPTS = [
    "songs.js",
    "songs-dead-archive.js",
    "songs-phish.js",
    "songs-discobiscuits.js",
    "songs-spafford.js",
    "songs-goose.js",
    "songs-umphreys.js",
    "songs-custom.js",
    "lyrics.js",
    "setlists.js",
]

_BACKUP_NODE_JS = r"""
const fs = require("fs");
const path = require("path");
const appDir = process.argv[1];
const files = JSON.parse(process.argv[2]);
global.window = {};
for (const f of files) {
  const p = path.join(appDir, f);
  if (fs.existsSync(p)) require(p);
}
const rawBase = (window.THEBAG_SONGS || []).slice();
const hasPeggy = rawBase.some(s => s.id === "peggy-o");
const seen = new Set();
const baseSongs = [];
for (const s of rawBase) {
  if (seen.has(s.id)) continue;
  if (hasPeggy && s.id === "fennerio") continue;
  seen.add(s.id);
  baseSongs.push(s);
}
const repoLyrics = window.THEBAG_LYRICS || {};
function withRepoLyrics(s) {
  const L = repoLyrics[s.id];
  if (!L || !s.sections) return s;
  const missing = s.sections.some(sec => !sec.lyrics && L[sec.label]);
  const extraLyrics = !s.sections.length && L.Lyrics;
  if (!missing && !extraLyrics) return s;
  const secs = s.sections.map(sec =>
    !sec.lyrics && L[sec.label] ? Object.assign({}, sec, { lyrics: L[sec.label] }) : sec);
  if (extraLyrics) secs.push({ label: "Lyrics", chords: "", lyrics: L.Lyrics });
  return Object.assign({}, s, { sections: secs });
}
const overrides = {};
for (const s of (window.THEBAG_CUSTOM_SONGS || [])) {
  overrides[s.id] = withRepoLyrics(s);
}
for (const s of baseSongs) {
  if (repoLyrics[s.id] && !overrides[s.id]) {
    overrides[s.id] = withRepoLyrics(s);
  }
}
const payload = {
  overrides,
  setlists: window.THEBAG_SETLISTS || []
};
process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
"""


def build_backup_json(out_path=DEFAULT_BACKUP_OUT):
    import json
    res = subprocess.run(
        ["node", "-e", _BACKUP_NODE_JS, APP_DIR, json.dumps(BACKUP_DATA_SCRIPTS)],
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(res.stdout)
    os.replace(tmp, out_path)
    return out_path, os.path.getsize(out_path)


def safe_inline_js(code):
    """Prevent embedded JS strings from prematurely closing a <script> tag."""
    return code.replace("</script", "<\\/script").replace("</SCRIPT", "<\\/SCRIPT")


def build_offline(out_path=DEFAULT_OUT):
    index_html = open(os.path.join(APP_DIR, "index.html"), encoding="utf-8").read()
    styles_css = open(os.path.join(APP_DIR, "styles.css"), encoding="utf-8").read()

    # Inline stylesheet and drop external icon/manifest links
    html = index_html.replace(
        '<link rel="stylesheet" href="styles.css">',
        f"<style>\n{styles_css}\n</style>",
    )
    html = re.sub(r'<link rel="apple-touch-icon"[^>]*>\n?', "", html)
    html = re.sub(r'<link rel="manifest"[^>]*>\n?', "", html)

    # Strip alphaTab + external score scripts and data script tags before </body>
    bundled_parts = ["<script>window.THEBAG_OFFLINE = true;</script>"]
    for fname in DATA_SCRIPTS + ["app.js"]:
        fpath = os.path.join(APP_DIR, fname)
        if not os.path.exists(fpath):
            continue
        js_code = safe_inline_js(open(fpath, encoding="utf-8").read())
        bundled_parts.append(f"<!-- {fname} -->\n<script>\n{js_code}\n</script>")

    bundle_block = "\n".join(bundled_parts)
    # Remove all external <script src="..."> tags (alphaTab, scores, data, app.js)
    html = re.sub(r'<script src="[^"]+"></script>\n?', "", html)
    html = html.replace("</body>", bundle_block + "\n</body>")

    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(html)
    os.replace(tmp, out_path)
    try:
        build_backup_json()
    except Exception as exc:
        sys.stderr.write("warning: build_backup_json failed: %s\n" % exc)
    return out_path, os.path.getsize(out_path)


def main():
    ap = argparse.ArgumentParser(description="Build single-file offline theBag HTML.")
    ap.add_argument("--out", default=DEFAULT_OUT, help="Output HTML path")
    args = ap.parse_args()
    out, size = build_offline(args.out)
    print(f"Wrote {out} ({size / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
