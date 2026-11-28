#!/usr/bin/env python3
"""Ultimate Guitar URL importer (public Chords/Tabs + Official/Pro fallback search).

Fetches a public Ultimate Guitar tab page, extracts the embedded js-store JSON,
and converts UG's [ch]...[/ch] and [tab]...[/tab] markup into column-accurate
inline ChordPro ([Chord]lyric) text.

If the user passes a paywalled Official/Pro URL (e.g. *-official-*), UG does not
expose tab content publicly; instead this queries UG's public search for public
Chords/Tab versions of the same song so the user can pick one in a single click.
"""
import html as html_mod
import json
import re
import subprocess
import urllib.parse

ALLOWED_HOSTS = ("ultimate-guitar.com",)

CH_TAG_RE = re.compile(r"\[ch\](.*?)\[/ch\]", re.IGNORECASE)
CHORD_TOK_RE = re.compile(
    r"^[A-G](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|o|°|\+)?[0-9]*"
    r"(?:(?:#|b|\+|-)[0-9]+)*(?:sus[24]|add[0-9]+|maj[0-9]*)?"
    r"(?:/[A-G](?:#|b)?)?$"
)
SECTION_LINE_RE = re.compile(r"^\[([^\]]+)\]\s*$")
TAB_LINE_RE = re.compile(r"^(?:[eBGDAE1-6]\|)?[|0-9hHpPbBrRsS/\\~^xX().\- ]+\|?\s*$")


def is_allowed_ug_url(url):
    """Allow only http(s) URLs on ultimate-guitar.com or its subdomains."""
    try:
        parsed = urllib.parse.urlparse(str(url or "").strip())
    except Exception:
        return False
    if parsed.scheme not in ("http", "https"):
        return False
    host = (parsed.hostname or "").lower()
    return host == "ultimate-guitar.com" or host.endswith(".ultimate-guitar.com")


def _curl_get(url):
    proc = subprocess.run(
        ["curl", "-sL", "--max-time", "15", "-A", "Mozilla/5.0", url],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"curl failed (exit {proc.returncode})")
    return proc.stdout


def _extract_js_store(page_html):
    m = re.search(r'class="js-store"[^>]*data-content="([^"]+)"', page_html)
    if not m:
        return None
    return json.loads(html_mod.unescape(m.group(1)))


def _is_tab_line(line):
    s = line.strip()
    if len(s) < 6:
        return False
    if "|" not in s and "-" not in s:
        return False
    if "--" not in s and "-|" not in s and "|-" not in s:
        return False
    return bool(TAB_LINE_RE.match(line))


def _strip_ch_with_columns(raw_line):
    """Strip [ch]...[/ch] tags and record each chord's exact visual column.

    Example:
        "[ch]Bm[/ch]  [ch]A[/ch] | [ch]E[/ch]" -> ("Bm  A | E", [(0, "Bm"), (4, "A"), (8, "E")])
    """
    chords = []
    out = []
    pos = 0
    vis_col = 0
    for m in CH_TAG_RE.finditer(raw_line):
        between = raw_line[pos:m.start()]
        out.append(between)
        vis_col += len(between)
        chord_name = m.group(1).strip()
        if chord_name:
            chords.append((vis_col, chord_name))
        out.append(chord_name)
        vis_col += len(chord_name)
        pos = m.end()
    tail = raw_line[pos:]
    out.append(tail)
    return "".join(out), chords


def _merge_columns_into_lyric(chords, lyric_line):
    if not chords:
        return lyric_line.rstrip()
    out = lyric_line.rstrip("\r\n")
    max_col = chords[-1][0]
    if len(out) < max_col:
        out = out.ljust(max_col)
    for col, ch in reversed(chords):
        out = out[:col] + f"[{ch}]" + out[col:]
    return out.rstrip()


def _is_chord_only_plain_line(line):
    stripped = line.strip()
    if not stripped:
        return False
    tokens = [t for t in re.split(r"\s+", stripped) if t not in {"|", "/", "-", "–"}]
    if not tokens:
        return False
    hits = sum(1 for t in tokens if CHORD_TOK_RE.match(t.strip("()[]|.,;:")))
    if len(tokens) == 1:
        tok = tokens[0].strip("()[]|.,;:")
        if tok == "A" and "|" not in line and not line.endswith("  "):
            return False
        return hits == 1
    return hits / len(tokens) >= 0.7


def ug_to_chordpro(raw_content):
    """Convert Ultimate Guitar wiki_tab content to column-accurate ChordPro."""
    text = str(raw_content or "").replace("\r\n", "\n").replace("\r", "\n")
    # Remove [tab] / [/tab] wrappers while keeping lines inside them
    text = re.sub(r"\[/?tab\]", "", text, flags=re.IGNORECASE)
    lines = text.split("\n")

    out_lines = []
    i = 0
    while i < len(lines):
        raw_line = lines[i]
        has_ch = bool(CH_TAG_RE.search(raw_line))

        if has_ch:
            plain_line, chords = _strip_ch_with_columns(raw_line)
            # Check if this [ch] line is strictly chords (or connectors) positioned above a lyric line
            non_chord_remainder = CH_TAG_RE.sub("", raw_line)
            is_ch_header_line = not re.search(r"[a-z]{2,}", non_chord_remainder)
            next_line = lines[i + 1] if i + 1 < len(lines) else ""
            next_stripped = next_line.strip()
            if (
                is_ch_header_line
                and chords
                and next_stripped
                and not CH_TAG_RE.search(next_line)
                and not SECTION_LINE_RE.match(next_stripped)
                and not _is_tab_line(next_line)
                and not _is_chord_only_plain_line(next_line)
            ):
                out_lines.append(_merge_columns_into_lyric(chords, next_line))
                i += 2
                continue
            out_lines.append(plain_line.rstrip())
            i += 1
            continue

        # Fallback: plain chord-over-lyric line without [ch] tags
        if _is_chord_only_plain_line(raw_line):
            next_line = lines[i + 1] if i + 1 < len(lines) else ""
            next_stripped = next_line.strip()
            if (
                next_stripped
                and not CH_TAG_RE.search(next_line)
                and not SECTION_LINE_RE.match(next_stripped)
                and not _is_tab_line(next_line)
                and not _is_chord_only_plain_line(next_line)
            ):
                chords = [
                    (m.start(), m.group(0).strip("()[]"))
                    for m in re.finditer(r"\S+", raw_line)
                    if m.group(0) not in {"|", "/"} and CHORD_TOK_RE.match(m.group(0).strip("()[]|.,;:"))
                ]
                out_lines.append(_merge_columns_into_lyric(chords, next_line))
                i += 2
                continue

        out_lines.append(raw_line.rstrip())
        i += 1

    # Collapse runs of >2 blank lines
    cleaned = []
    blanks = 0
    for ln in out_lines:
        if not ln.strip():
            blanks += 1
            if blanks <= 1:
                cleaned.append("")
        else:
            blanks = 0
            cleaned.append(ln)
    return "\n".join(cleaned).strip()


def _query_from_ug_url(url):
    path = urllib.parse.urlparse(url).path.strip("/")
    parts = [p for p in path.split("/") if p]
    if len(parts) >= 3 and parts[0] == "tab":
        artist = parts[1].replace("-", " ")
        slug = re.sub(r"-(?:official|chords|tabs|bass|ukulele|pro|guitar-pro)-\d+$", "", parts[2])
        song = slug.replace("-", " ")
        return f"{artist} {song}".strip()
    if parts:
        slug = re.sub(r"-\d+$", "", parts[-1])
        return slug.replace("-", " ").strip()
    return ""


def search_public_ug_versions(query, limit=6):
    if not query:
        return []
    search_url = "https://www.ultimate-guitar.com/search.php?" + urllib.parse.urlencode(
        {"search_type": "title", "value": query}
    )
    page_html = _curl_get(search_url)
    store = _extract_js_store(page_html)
    if not store:
        return []
    results = store.get("store", {}).get("page", {}).get("data", {}).get("results", []) or []
    public = []
    for r in results:
        t = r.get("type")
        if t not in ("Chords", "Tab", "Tabs"):
            continue
        tab_url = r.get("tab_url")
        if not tab_url or not is_allowed_ug_url(tab_url):
            continue
        public.append({
            "title": r.get("song_name") or "",
            "artist": r.get("artist_name") or "",
            "type": t,
            "version": r.get("version") or 1,
            "rating": round(float(r.get("rating") or 0), 2),
            "votes": int(r.get("votes") or 0),
            "url": tab_url,
        })
    # Prefer Chords first, then higher rating and votes
    public.sort(key=lambda x: (x["type"] != "Chords", -x["rating"], -x["votes"]))
    return public[:limit]


def fetch_ug_url(url):
    url = str(url or "").strip()
    if not is_allowed_ug_url(url):
        return {"ok": False, "error": "URL must be an ultimate-guitar.com link."}

    try:
        page_html = _curl_get(url)
    except Exception as exc:
        return {"ok": False, "error": f"Could not fetch URL: {exc}"}

    store = _extract_js_store(page_html)
    if not store:
        return {"ok": False, "error": "Could not find tab data on that Ultimate Guitar page."}

    page = store.get("store", {}).get("page", {})
    pdata = page.get("data", {})
    tmpl = page.get("template", {}) or {}
    tab_view = pdata.get("tab_view") or {}
    wiki_tab = tab_view.get("wiki_tab") if isinstance(tab_view, dict) else None
    raw_content = wiki_tab.get("content") if isinstance(wiki_tab, dict) else None

    if raw_content:
        tab = pdata.get("tab") or {}
        chordpro = ug_to_chordpro(raw_content)
        capo = tab.get("capo")
        return {
            "ok": True,
            "mode": "imported",
            "url": url,
            "meta": {
                "title": tab.get("song_name") or "",
                "artist": tab.get("artist_name") or "",
                "key": tab.get("tonality_name") or "",
                "capo": capo if capo else None,
                "type": tab.get("type") or "",
                "rating": round(float(tab.get("rating") or 0), 2) if tab.get("rating") else None,
            },
            "chordpro": chordpro,
        }

    is_official_or_pro = (
        tmpl.get("module") == "pro"
        or bool(pdata.get("has_official_version"))
        or bool(pdata.get("official_version"))
        or "-official-" in url.lower()
        or "-pro-" in url.lower()
    )
    if is_official_or_pro:
        query = _query_from_ug_url(url)
        alts = []
        try:
            alts = search_public_ug_versions(query)
        except Exception:
            alts = []
        return {
            "ok": True,
            "mode": "paywalled_official",
            "url": url,
            "message": "Ultimate Guitar Official/Pro tabs require a UG Pro login and can't be fetched directly. Choose a public Chords version below, or copy-paste from your logged-in UG tab.",
            "alternatives": alts,
        }

    return {"ok": False, "error": "No importable chords or tab content found on this page."}


if __name__ == "__main__":
    import sys
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/ug_import.py <ug-url>", file=sys.stderr)
        sys.exit(1)
    print(json.dumps(fetch_ug_url(sys.argv[1]), indent=2, ensure_ascii=False))
