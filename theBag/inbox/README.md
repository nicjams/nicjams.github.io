# theBag Import Inbox

Drop your personal `.txt`, `.cho`, `.chordpro`, or `.md` files here and run:

```bash
python3 scripts/import_content.py
```

Preview without writing first with `--dry-run`, or replace existing entries with `--overwrite`.

## Supported Formats

### 1. Plain Lyrics (matched by filename or `{title: ...}`)
Save as `inbox/Bertha.txt` (or `bertha.txt`). Blank lines separate sections; instrumental sections like `Intro`, `Solo`, `Jam`, and `Outro` are automatically skipped when filling verses/choruses:

```text
First verse lines...

Bridge lines...
```

Or use explicit section headers like `[Verse 1]`, `Chorus:`, or `Bridge:`:

```text
[Verse]
Verse lines...

[Bridge]
Bridge lines...
```

### 2. Chords Over Lyrics
Automatically converts chord lines above lyric lines into inline ChordPro `[Chord]` brackets so chords stay aligned at any font size or transposition:

```text
{title: Peggy-O}
{key: A}

[Verse]
A              D       A
First line of lyrics here
A        F#m       C#m
Second line of lyrics here
```

### 3. ChordPro
Supports `{title:}`, `{artist:}`, `{key:}`, `{tempo:}`, `{comment:}`, `{soc}`/`{eoc}`, and inline `[G]chords`.

### 4. 6-Line ASCII Guitar Tabs
Any contiguous 4–6 line tab block (`e|...|` down to `E|...|`) is preserved in its own monospace tab block.
