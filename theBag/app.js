"use strict";
/* ============================================================
   theBag — songbook, content pipeline & stage show mode
   ============================================================ */
(function () {
  const IS_BROWSER = typeof window !== "undefined" && typeof document !== "undefined";

  /* ---------- Pure Helpers & Music Theory ---------- */
  const SHARP_SCALE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLAT_SCALE  = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const NOTE_TO_SEMI = {
    C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5,
    F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11
  };
  const FLAT_KEYS = new Set(["F", "Bb", "Eb", "Ab", "Db", "Gb", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm"]);
  const CHORD_RE = /^[A-G](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|o|°|\+)?[0-9]*(?:(?:#|b|\+|-)[0-9]+)*(?:sus[24]|add[0-9]+|maj[0-9]*)?(?:\/[A-G](?:#|b)?)?$/;
  const INST_LABEL_RE = /\b(?:intro|solo|jam|interlude|outro|riff|walk|transition|segue|bass intro|main riff|ending|ending figure|lead-in)\b/i;
  const SECTION_HDR_RE = /^(?:\[([^\]]+)\](?:\s*(\([^)]{1,16}\)))?|((?:intro|verse|pre-?chorus|chorus|bridge|solo|jam|outro|interlude|refrain|coda|tag|vamp|hook|turnaround|ending|part|section|riff|main theme|prologue)(?:\s+[a-z0-9#():.-]+){0,4}):?)\s*$/i;
  const COLON_HDR_RE = /^([A-Za-z][A-Za-z0-9 /'()-]{1,36}):\s*$/;
  const TAB_LINE_RE = /^(?:[eBGDAE1-6]\|)?[|0-9hHpPbBrRsS/\\~^xX().\- ]+\|?\s*$/;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function ico(name, size) {
    const sz = size || 18;
    return `<svg class="ico" aria-hidden="true" width="${sz}" height="${sz}"><use href="#ico-${name}"/></svg>`;
  }

  function normTitle(title) {
    return String(title || "")
      .toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, " ")
      .split(" - ")[0]
      .replace(/,\s*(the|a|an)\s*$/, "")
      .replace(/\s+live\s+(at|from|in)\b.*$/, "")
      .replace(/&/g, " and ")
      .replace(/['’"“”]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/^(the|a|an) /, "");
  }

  function slugify(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  function isInstrumentalLabel(label) {
    return INST_LABEL_RE.test(label || "");
  }

  function isChordToken(tok) {
    const clean = String(tok || "").replace(/^[([|.,;:]+|[)\]|.,;:]+$/g, "");
    if (!clean || clean === "|" || clean === "/" || clean === "-" || clean === "–" || clean === "—" || clean === ">" || clean === "->" || /^x\d+$/i.test(clean) || /^N\.?C\.?$/i.test(clean)) {
      return false;
    }
    return CHORD_RE.test(clean);
  }

  function isChordLine(line) {
    const stripped = String(line || "").trim();
    if (!stripped) return false;
    const tokens = stripped.split(/\s+/).filter(t => !/^(\||\/|-|–|—|>|->|\(?x\d+\)?)$/i.test(t));
    if (!tokens.length) return false;
    const hits = tokens.filter(isChordToken).length;
    if (tokens.length === 1) {
      const tok = tokens[0].replace(/^[([|.,;:]+|[)\]|.,;:]+$/g, "");
      if (tok === "A" && !line.includes("|") && !line.endsWith("  ")) return false;
      return hits === 1;
    }
    return hits / tokens.length >= 0.7;
  }

  function isTabLine(line) {
    const s = String(line || "").trim();
    if (s.length < 6) return false;
    if (!s.includes("|") && !s.includes("-")) return false;
    if (!s.includes("--") && !s.includes("-|") && !s.includes("|-")) return false;
    return TAB_LINE_RE.test(line);
  }

  function transposeNote(note, semitones, preferFlats) {
    const n = note.charAt(0).toUpperCase() + note.slice(1);
    const semi = NOTE_TO_SEMI[n];
    if (semi == null) return note;
    const idx = ((semi + semitones) % 12 + 12) % 12;
    return (preferFlats ? FLAT_SCALE : SHARP_SCALE)[idx];
  }

  function transposeChord(chord, semitones, preferFlats) {
    if (!semitones) return chord;
    const m = /^([A-G](?:#|b)?)(.*?)(?:\/([A-G](?:#|b)?))?$/.exec(String(chord || "").trim());
    if (!m) return chord;
    const useFlats = preferFlats != null ? preferFlats : (m[1].includes("b") || (m[3] && m[3].includes("b")));
    const rootNote = transposeNote(m[1], semitones, useFlats);
    const suffix = m[2] || "";
    const bassNote = m[3] ? "/" + transposeNote(m[3], semitones, useFlats) : "";
    return rootNote + suffix + bassNote;
  }

  function transposeChordBlock(text, semitones, preferFlats) {
    if (!semitones || !text) return text || "";
    return String(text).replace(
      /(^|[\s|(/])([A-G](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|o|°|\+)?[0-9]*(?:(?:#|b|\+|-)[0-9]+)*(?:sus[24]|add[0-9]+|maj[0-9]*)?(?:\/[A-G](?:#|b)?)?)(?=$|[\s|),.;:/])/g,
      (full, pre, ch) => (isChordToken(ch) ? pre + transposeChord(ch, semitones, preferFlats) : full)
    );
  }

  function transposeInlineLyrics(text, semitones, preferFlats) {
    if (!semitones || !text) return text || "";
    return String(text).replace(/\[([A-G][^\]]*)\]/g, (full, ch) =>
      isChordToken(ch) ? "[" + transposeChord(ch, semitones, preferFlats) + "]" : full
    );
  }

  /* Concise playable key label (e.g. "Am (sources disagree...)" -> "Am", "G > D" -> "G > D") */
  function shortKey(keyStr, semitones) {
    const raw = String(keyStr || "").trim();
    if (!raw) return semitones ? (semitones > 0 ? "+" + semitones : String(semitones)) : "";
    const stripped = raw.replace(/\s*\(.*?\)/g, "").trim();
    const parts = stripped.split(/\s*(?:>|;|\/)\s*/).map(p => {
      const m = /(?:^|:\s*)([A-G](?:#|b)?m?(?:7|maj7|m7)?)\b/.exec(p);
      return m ? m[1] : null;
    }).filter(Boolean);
    let out = "";
    if (parts.length >= 2 && (stripped.includes(">") || stripped.includes(";"))) {
      out = parts[0] + " > " + parts[1];
    } else if (parts.length >= 1) {
      out = parts[0];
    } else {
      out = stripped.split(/\s+/)[0];
    }
    if (!semitones) return out;
    return out.replace(/\b([A-G](?:#|b)?m?)\b/g, tok => {
      const rootOnly = tok.replace(/m$/, "");
      const minor = tok.endsWith("m") ? "m" : "";
      const useFlats = FLAT_KEYS.has(tok) || tok.includes("b");
      return transposeNote(rootOnly, semitones, useFlats) + minor;
    });
  }

  function formatKeyLabel(keyStr, semitones) {
    if (!keyStr) return semitones ? (semitones > 0 ? "+" + semitones : String(semitones)) : "?";
    if (!semitones) return keyStr;
    const m = /^([A-G](?:#|b)?m?)(.*)$/.exec(keyStr.trim());
    if (!m) return keyStr + " (" + (semitones > 0 ? "+" + semitones : semitones) + ")";
    const rootOnly = m[1].replace(/m$/, "");
    const minor = m[1].endsWith("m") ? "m" : "";
    const useFlats = FLAT_KEYS.has(m[1]) || m[1].includes("b");
    return transposeNote(rootOnly, semitones, useFlats) + minor + m[2];
  }

  function mergeChordsOverLyrics(chordLine, lyricLine) {
    const matches = [...chordLine.matchAll(/\S+/g)];
    const chords = [];
    for (const m of matches) {
      const tok = m[0];
      if (tok === "|" || tok === "/") continue;
      if (isChordToken(tok)) chords.push([m.index, tok.replace(/^[([|.,;:]+|[)\]|.,;:]+$/g, "")]);
    }
    if (!chords.length) return lyricLine;
    let out = lyricLine;
    if (out.length < chords[chords.length - 1][0]) out = out.padEnd(chords[chords.length - 1][0], " ");
    for (let i = chords.length - 1; i >= 0; i--) {
      const [pos, ch] = chords[i];
      out = out.slice(0, pos) + "[" + ch + "]" + out.slice(pos);
    }
    return out.trimEnd();
  }

  function parseChartText(rawText, fallbackTitle) {
    const preCleaned = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\[\/?tab\]/gi, "");
    const rawLines = preCleaned.split("\n");
    const lines = [];
    for (let k = 0; k < rawLines.length; k++) {
      const rl = rawLines[k];
      if (/\[ch\]/i.test(rl)) {
        const chMatches = [];
        let plain = "", last = 0, vis = 0;
        const chRe = /\[ch\](.*?)\[\/ch\]/gi;
        let cm;
        while ((cm = chRe.exec(rl)) !== null) {
          const between = rl.slice(last, cm.index);
          plain += between; vis += between.length;
          const cname = cm[1].trim();
          if (cname) chMatches.push([vis, cname]);
          plain += cname; vis += cname.length;
          last = cm.index + cm[0].length;
        }
        plain += rl.slice(last);
        const nonCh = rl.replace(/\[ch\].*?\[\/ch\]/gi, "");
        const nextL = k + 1 < rawLines.length ? rawLines[k + 1] : "";
        if (!/[a-z]{2,}/.test(nonCh) && chMatches.length && nextL.trim() && !/\[ch\]/i.test(nextL) && !SECTION_HDR_RE.test(nextL.trim()) && !isTabLine(nextL) && !isChordLine(nextL)) {
          let merged = nextL.replace(/\s+$/, "");
          const maxCol = chMatches[chMatches.length - 1][0];
          if (merged.length < maxCol) merged = merged.padEnd(maxCol, " ");
          for (let ci = chMatches.length - 1; ci >= 0; ci--) {
            const [col, ch] = chMatches[ci];
            merged = merged.slice(0, col) + "[" + ch + "]" + merged.slice(col);
          }
          lines.push(merged.trimEnd());
          k++;
        } else {
          lines.push(plain.replace(/\s+$/, ""));
        }
      } else {
        lines.push(rl);
      }
    }
    const meta = { title: fallbackTitle || "", band: "", key: "", tempo: null, feel: "", notes: "" };
    const sections = [];
    let cur = null;
    let inChorus = false;
    const hasExplicitSections = lines.some(l => {
      const st = l.trim();
      if (!st) return false;
      if (/^\{\s*(?:soc|start_of_chorus|sov|start_of_verse|sob|start_of_bridge)\b/i.test(st)) return true;
      if (SECTION_HDR_RE.test(st) && !isChordLine(st)) return true;
      return COLON_HDR_RE.test(st) && !isChordLine(st);
    });

    function ensureSec(label) {
      if (!cur) {
        cur = { label: label || "Verse", chords: [], tab: [], lyrics: [], notes: [] };
        sections.push(cur);
      }
      return cur;
    }
    function startNamedSec(label) {
      if (cur && !cur.chords.length && !cur.tab.length && !cur.lyrics.length && !cur.notes.length) {
        cur.label = label;
      } else {
        cur = { label, chords: [], tab: [], lyrics: [], notes: [] };
        sections.push(cur);
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const stripped = line.trim();

      const dirM = /^\{\s*([a-zA-Z_]+)(?:\s*:\s*(.*?))?\s*\}$/.exec(stripped);
      if (dirM) {
        const dname = dirM[1].toLowerCase();
        const dval = (dirM[2] || "").trim();
        if ((dname === "title" || dname === "t") && dval) meta.title = dval;
        else if ((dname === "artist" || dname === "subtitle" || dname === "st" || dname === "band") && dval && !meta.band) meta.band = dval;
        else if (dname === "key" && dval) meta.key = dval;
        else if (dname === "tempo" && dval) {
          const nm = /\d+/.exec(dval);
          if (nm) meta.tempo = parseInt(nm[0], 10);
        } else if (dname === "start_of_chorus" || dname === "soc") {
          inChorus = true;
          startNamedSec(dval || "Chorus");
        } else if (dname === "end_of_chorus" || dname === "eoc") {
          inChorus = false;
          cur = null;
        } else if (dname === "start_of_verse" || dname === "sov") {
          startNamedSec(dval || "Verse");
        } else if (dname === "end_of_verse" || dname === "eov" || dname === "end_of_tab" || dname === "eot") {
          cur = null;
        } else if (dname === "start_of_bridge" || dname === "sob") {
          startNamedSec(dval || "Bridge");
        } else if ((dname === "comment" || dname === "c" || dname === "comment_italic" || dname === "ci") && dval) {
          if (/^(verse|chorus|bridge|intro|solo|jam|outro|pre-?chorus|refrain|interlude)/i.test(dval)) {
            startNamedSec(dval.replace(/:$/, ""));
          } else {
            ensureSec("Verse").notes.push(dval);
          }
        }
        continue;
      }

      if (!stripped) {
        if (cur && (cur.lyrics.length || cur.tab.length || cur.chords.length)) {
          if (hasExplicitSections) {
            if (cur.lyrics.length && cur.lyrics[cur.lyrics.length - 1] !== "") cur.lyrics.push("");
          } else {
            cur = null;
          }
        }
        continue;
      }

      const hdrM = SECTION_HDR_RE.exec(stripped);
      if (hdrM && !isChordLine(stripped)) {
        const baseLbl = (hdrM[1] || hdrM[3]).trim().replace(/:$/, "");
        const suffix = hdrM[2] ? " " + hdrM[2].trim() : "";
        if (!CHORD_RE.test(baseLbl)) { startNamedSec(baseLbl + suffix); continue; }
      }
      const colM = COLON_HDR_RE.exec(stripped);
      if (colM && !isChordLine(stripped)) { startNamedSec(colM[1].trim()); continue; }

      if (isTabLine(line)) {
        const tabLines = [];
        let j = i;
        while (j < lines.length && isTabLine(lines[j])) {
          tabLines.push(lines[j].replace(/\s+$/, ""));
          j++;
        }
        if (tabLines.length >= 4) {
          const sec = ensureSec(cur ? cur.label : "Riff / Tab");
          sec.tab.push(tabLines.join("\n"));
          i = j - 1;
          continue;
        }
      }

      if (isChordLine(line)) {
        const nextLine = i + 1 < lines.length ? lines[i + 1] : "";
        if (nextLine.trim() && !isChordLine(nextLine) && !SECTION_HDR_RE.test(nextLine.trim()) && !isTabLine(nextLine)) {
          const sec = ensureSec(inChorus ? "Chorus" : "Verse");
          sec.lyrics.push(mergeChordsOverLyrics(line, nextLine));
          const chSum = stripped.split(/\s+/).filter(t => t !== "|" && t !== "/").join(" | ");
          if (chSum) sec.chords.push(chSum);
          i++;
          continue;
        } else {
          ensureSec("Chords").chords.push(stripped);
          continue;
        }
      }

      const sec = ensureSec(inChorus ? "Chorus" : "Verse");
      sec.lyrics.push(line.replace(/\s+$/, ""));
      const inlineCh = [...line.matchAll(/\[([A-G][^\]]*)\]/g)].map(m => m[1]).filter(isChordToken);
      if (inlineCh.length) sec.chords.push(inlineCh.join(" | "));
    }

    const cleanSections = [];
    for (const s of sections) {
      const chords = s.chords.join("\n").trim();
      const tab = s.tab.join("\n\n").trim();
      const lyrics = s.lyrics.join("\n").trim();
      const note = s.notes.join(" ").trim();
      if (!chords && !tab && !lyrics && !note) continue;
      cleanSections.push({ label: s.label, chords, tab, lyrics, note });
    }
    return { meta, sections: cleanSections };
  }

  function suggestSectionMappings(song, parsedSections) {
    const chartSecs = song.sections || [];
    const chartLabels = chartSecs.map(s => s.label);
    const vocalIndices = [];
    chartSecs.forEach((s, idx) => { if (!isInstrumentalLabel(s.label)) vocalIndices.push(idx); });
    const fallbackOrder = vocalIndices.length ? vocalIndices : chartSecs.map((_, i) => i);
    const used = new Set();

    return parsedSections.map(psec => {
      const pl = (psec.label || "").toLowerCase();
      const plBase = pl.replace(/\s+\d+$/, "").trim();
      let matchIdx = -1;

      for (let i = 0; i < chartLabels.length; i++) {
        if (!used.has(i) && chartLabels[i].toLowerCase() === pl) { matchIdx = i; break; }
      }
      if (matchIdx === -1 && plBase) {
        for (const i of fallbackOrder) {
          const lblBase = chartLabels[i].toLowerCase().replace(/\s+\d+$/, "").trim();
          if (!used.has(i) && (lblBase === plBase || plBase.includes(lblBase) || lblBase.includes(plBase))) {
            matchIdx = i;
            break;
          }
        }
      }
      if (matchIdx === -1) {
        for (const i of fallbackOrder) {
          if (!used.has(i)) { matchIdx = i; break; }
        }
      }
      if (matchIdx !== -1) {
        used.add(matchIdx);
        return { parsed: psec, target: String(matchIdx) };
      }
      if (fallbackOrder.length) return { parsed: psec, target: "append:" + fallbackOrder[0] };
      return { parsed: psec, target: "new" };
    });
  }

  function parseSetlistText(rawText, songs) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
    const items = [];
    const lookup = (title) => {
      const wantId = slugify(title);
      const wantN = normTitle(title);
      let hit = songs.find(s => s.id === wantId || normTitle(s.title) === wantN);
      if (hit) return hit;
      hit = songs.find(s => (s.aliases || []).some(a => normTitle(a) === wantN || slugify(a) === wantId));
      if (hit) return hit;
      return songs.find(s => normTitle(s.title).includes(wantN) || wantN.includes(normTitle(s.title)));
    };

    for (const line of lines) {
      let rest = line;
      const setM = /^(set\s*[iIvV0-9]+|encore|e)\s*:\s*(.*)$/i.exec(rest);
      if (setM) {
        let lbl = setM[1].trim();
        if (/^e$/i.test(lbl)) lbl = "Encore";
        else lbl = lbl.replace(/^set\s*/i, "Set ");
        items.push({ type: "header", label: lbl });
        rest = setM[2].trim();
      }
      if (!rest) continue;
      const commaGroups = rest.split(",").map(g => g.trim()).filter(Boolean);
      for (const grp of commaGroups) {
        const parts = grp.split(/\s*(?:->|>)\s*/).map(p => p.trim()).filter(Boolean);
        if (parts.length > 1) {
          const combined = parts.join(" > ");
          const medleyHit = songs.find(s => normTitle(s.title) === normTitle(combined) ||
            (s.id === "china-rider" && /china cat/i.test(parts[0]) && /rider/i.test(parts[1])));
          if (medleyHit && parts.length === 2) {
            items.push({ type: "song", rawTitle: combined, song: medleyHit, segue: false });
            continue;
          }
          for (let i = 0; i < parts.length; i++) {
            if (i + 1 < parts.length && /china cat/i.test(parts[i]) && /rider/i.test(parts[i + 1])) {
              const cr = songs.find(s => s.id === "china-rider");
              if (cr) {
                items.push({ type: "song", rawTitle: parts[i] + " > " + parts[i + 1], song: cr, segue: i + 1 < parts.length - 1 });
                i++;
                continue;
              }
            }
            const hit = lookup(parts[i]);
            items.push({ type: "song", rawTitle: parts[i], song: hit || null, segue: i < parts.length - 1 });
          }
        } else if (parts.length === 1) {
          const hit = lookup(parts[0]);
          items.push({ type: "song", rawTitle: parts[0], song: hit || null, segue: false });
        }
      }
    }
    return items;
  }

  const PureAPI = {
    esc, normTitle, slugify, isInstrumentalLabel, isChordToken, isChordLine, isTabLine,
    transposeNote, transposeChord, transposeChordBlock, transposeInlineLyrics, shortKey,
    formatKeyLabel, mergeChordsOverLyrics, parseChartText, suggestSectionMappings, parseSetlistText
  };

  if (typeof module !== "undefined" && module.exports) module.exports = PureAPI;
  if (!IS_BROWSER) return;

  /* ---------- Browser State & Persistence ---------- */
  const LS = {
    get(k, fallback) {
      try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
      catch (e) { return fallback; }
    },
    set(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    }
  };

  let overrides = LS.get("thebag.overrides", {});
  let setlists = LS.get("thebag.setlists", []);
  let fontSize = LS.get("thebag.fontsize", 22);
  let transposeMap = LS.get("thebag.transpose", {});
  let stagePrefs = Object.assign(
    { showChords: true, showLyrics: true, showTabs: true, showNotes: true, cols2: false, bpmPulse: false },
    LS.get("thebag.stagePrefs", {})
  );
  document.documentElement.style.setProperty("--fs", fontSize + "px");

  function itemInfo(raw) {
    if (raw.startsWith("hdr:")) return { type: "header", label: raw.slice(4) };
    const segue = raw.endsWith(">");
    return { type: "song", id: segue ? raw.slice(0, -1) : raw, segue };
  }
  function setSongs(sl) { return (sl.songIds || []).map(itemInfo).filter(x => x.type === "song"); }

  {
    const seeded = LS.get("thebag.seeded", []);
    let changed = false;
    for (const sl of (window.THEBAG_SETLISTS || [])) {
      if (seeded.includes(sl.id)) {
        const localSl = setlists.find(x => x.id === sl.id);
        if (localSl && sl.notes && !localSl.notes) {
          localSl.notes = sl.notes;
          if (sl.notesLabel) localSl.notesLabel = sl.notesLabel;
          changed = true;
        }
        continue;
      }
      if (sl.replaces) setlists = setlists.filter(x => x.id !== sl.replaces);
      if (!setlists.some(x => x.id === sl.id)) setlists.push(JSON.parse(JSON.stringify(sl)));
      seeded.push(sl.id);
      changed = true;
    }
    if (changed) { LS.set("thebag.seeded", seeded); LS.set("thebag.setlists", setlists); }
  }

  const baseSongs = [];
  {
    const raw = (window.THEBAG_SONGS || []).slice();
    const seen = new Set();
    const hasPeggy = raw.some(s => s.id === "peggy-o");
    for (const s of raw) {
      if (seen.has(s.id)) continue;
      if (hasPeggy && s.id === "fennerio") continue;
      seen.add(s.id);
      baseSongs.push(s);
    }
  }

  function customRepoSongs() { return window.THEBAG_CUSTOM_SONGS || []; }

  function withRepoLyrics(s) {
    const L = (window.THEBAG_LYRICS || {})[s.id];
    if (!L || !s.sections) return s;
    const missing = s.sections.some(sec => !sec.lyrics && L[sec.label]);
    const extraLyrics = !s.sections.length && L.Lyrics;
    if (!missing && !extraLyrics) return s;
    const secs = s.sections.map(sec =>
      !sec.lyrics && L[sec.label] ? Object.assign({}, sec, { lyrics: L[sec.label] }) : sec);
    if (extraLyrics) secs.push({ label: "Lyrics", chords: "", lyrics: L.Lyrics });
    return Object.assign({}, s, { sections: secs });
  }

  function allSongs() {
    const byId = new Map();
    for (const s of baseSongs) byId.set(s.id, s);
    for (const s of customRepoSongs()) byId.set(s.id, s);
    for (const id in overrides) byId.set(id, overrides[id]);
    return [...byId.values()].map(withRepoLyrics).sort((a, b) => a.title.localeCompare(b.title));
  }

  function getSong(id) { return allSongs().find(s => s.id === id); }
  function saveOverride(song) { overrides[song.id] = song; LS.set("thebag.overrides", overrides); }
  function saveSetlists() { LS.set("thebag.setlists", setlists); }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function bandName(s) { return s.band || "Grateful Dead"; }
  function allBands() { return [...new Set(allSongs().map(bandName))].sort(); }

  const BAND_NAMES = ["Grateful Dead", "Phish", "Disco Biscuits", "Goose", "Spafford", "Umphrey's McGee"];

  function songStats(s) {
    const secs = s.sections || [];
    const hasLyrics = secs.some(sec => sec.lyrics && sec.lyrics.trim());
    const hasTab = secs.some(sec => (sec.tab && sec.tab.trim()) || (sec.notation && sec.notation.trim()));
    const hasScore = !!s.score && !window.THEBAG_OFFLINE;
    const isCurated = !!(s.key || s.tempo || s.feel || (s.notes && !/chart via rukind\.org archive/i.test(s.notes)));
    const vocalTotal = secs.filter(sec => !isInstrumentalLabel(sec.label)).length;
    const vocalFilled = secs.filter(sec => !isInstrumentalLabel(sec.label) && sec.lyrics && sec.lyrics.trim()).length;
    const missingLyrics = vocalTotal > 0 ? vocalFilled === 0 : !hasLyrics;
    return { hasLyrics, hasTab, hasScore, isCurated, missingLyrics };
  }

  /* ---------- Announcements, Toasts & Server Status ---------- */
  const livePolite = document.getElementById("live-polite");
  const liveAssertive = document.getElementById("live-assertive");
  const toastRegion = document.getElementById("toast-region");
  let announceTimer = null;

  function announce(msg, urgent) {
    const target = urgent ? liveAssertive : livePolite;
    clearTimeout(announceTimer);
    target.textContent = "";
    announceTimer = setTimeout(() => { target.textContent = msg; }, 40);
  }
  function showToast(msg, urgent) {
    announce(msg, urgent);
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    toastRegion.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  let serverOnline = false;
  async function checkServer() {
    if (window.THEBAG_OFFLINE || location.protocol === "file:") { serverOnline = false; return; }
    try {
      const res = await fetch("api/status", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        serverOnline = !!(data && data.ok);
      }
    } catch (e) { serverOnline = false; }
  }
  checkServer();

  /* ---------- Color Scheme ---------- */
  const schemeMeta = document.querySelector('meta[name="color-scheme"]');
  function currentSystemScheme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function getSchemePref() {
    try {
      const v = localStorage.getItem("thebag.color-scheme");
      return v === "light" || v === "dark" ? v : "system";
    } catch (e) { return "system"; }
  }
  function setSchemePref(val) {
    try {
      if (val === "light" || val === "dark") {
        localStorage.setItem("thebag.color-scheme", val);
        schemeMeta.content = val;
      } else {
        localStorage.removeItem("thebag.color-scheme");
        schemeMeta.content = "light dark";
      }
    } catch (e) {}
  }
  window.addEventListener("storage", (e) => {
    if (e.key === "thebag.color-scheme") {
      schemeMeta.content = (e.newValue === "light" || e.newValue === "dark") ? e.newValue : "light dark";
    }
  });

  /* ---------- Native <dialog> Modals ---------- */
  const modal = document.getElementById("modal-dialog");
  modal.addEventListener("close", () => { modal.returnValue = ""; });

  if (!("closedBy" in HTMLDialogElement.prototype)) {
    let pressedOut = false;
    const outside = (e) => {
      const r = modal.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    modal.addEventListener("pointerdown", (e) => {
      if (modal.getAttribute("closedby") === "any") pressedOut = outside(e);
    });
    modal.addEventListener("pointerup", (e) => {
      if (modal.getAttribute("closedby") === "any" && pressedOut && outside(e)) modal.close();
      pressedOut = false;
    });
  }

  function openModal({ title, bodyHTML, footHTML, closedby = "any", onMount }) {
    modal.setAttribute("closedby", closedby);
    modal.innerHTML = `
      <div class="modal-head">
        <h1 id="modal-title">${esc(title)}</h1>
        <button type="button" class="iconbtn ghost" id="modal-x" aria-label="Close dialog">${ico("x", 18)}</button>
      </div>
      <div class="modal-body">${bodyHTML}</div>
      ${footHTML ? `<div class="modal-foot">${footHTML}</div>` : ""}`;
    modal.querySelector("#modal-x").onclick = () => modal.close("cancel");
    if (onMount) onMount(modal);
    if (!modal.open) modal.showModal();
  }

  function askConfirm({ title, message, confirmLabel = "Confirm", danger = false }) {
    return new Promise((resolve) => {
      openModal({
        title,
        closedby: "closerequest",
        bodyHTML: `<p style="margin:0;line-height:1.5">${esc(message)}</p>`,
        footHTML: `
          <button type="button" class="btn" id="dlg-cancel" autofocus>Cancel</button>
          <button type="button" class="btn ${danger ? "danger" : "primary"}" id="dlg-ok">${esc(confirmLabel)}</button>`,
        onMount(m) {
          let done = false;
          const finish = (v) => { if (done) return; done = true; m.close(); resolve(v); };
          m.querySelector("#dlg-cancel").onclick = () => finish(false);
          m.querySelector("#dlg-ok").onclick = () => finish(true);
          m.addEventListener("close", () => finish(false), { once: true });
        }
      });
    });
  }

  function askPrompt({ title, label, initial = "", placeholder = "", okLabel = "Save" }) {
    return new Promise((resolve) => {
      openModal({
        title,
        closedby: "closerequest",
        bodyHTML: `
          <label for="dlg-input" style="display:block;font-weight:600;margin-bottom:6px">${esc(label)}</label>
          <input type="text" id="dlg-input" value="${esc(initial)}" placeholder="${esc(placeholder)}" autofocus>`,
        footHTML: `
          <button type="button" class="btn" id="dlg-cancel">Cancel</button>
          <button type="button" class="btn primary" id="dlg-ok">${esc(okLabel)}</button>`,
        onMount(m) {
          let done = false;
          const inp = m.querySelector("#dlg-input");
          const finish = (v) => { if (done) return; done = true; m.close(); resolve(v); };
          m.querySelector("#dlg-cancel").onclick = () => finish(null);
          m.querySelector("#dlg-ok").onclick = () => finish(inp.value.trim());
          inp.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); finish(inp.value.trim()); }
          });
          m.addEventListener("close", () => finish(null), { once: true });
        }
      });
    });
  }

  /* ---------- Routing ---------- */
  const topbar = document.getElementById("topbar");
  const app = document.getElementById("main");
  const nav = document.getElementById("nav");
  let route = { view: "bag" };
  let midiApi = null;
  let bpmTimer = null;

  function stopBpmPulse() {
    if (bpmTimer) { clearInterval(bpmTimer); bpmTimer = null; }
  }
  function go(r) {
    route = r;
    render();
    app.scrollTop = 0;
  }

  function render() {
    document.body.classList.toggle("showmode", route.view === "show");
    if (route.view !== "song" && midiApi) {
      try { midiApi.destroy(); } catch (e) {}
      midiApi = null;
    }
    if (route.view !== "show" && route.view !== "song") stopBpmPulse();
    renderNav();
    if (route.view === "bag") renderBag();
    else if (route.view === "song") renderSong(route.id, route.edit);
    else if (route.view === "setlists") renderSetlists();
    else if (route.view === "setlist") renderSetlist(route.id);
    else if (route.view === "show") renderShow();
    else if (route.view === "songsterr") renderSongsterr();
  }

  function renderNav() {
    const isBag = route.view === "bag" || route.view === "song";
    const isSet = route.view === "setlists" || route.view === "setlist";
    const isSS = route.view === "songsterr";
    nav.innerHTML = `
      <button type="button" ${isBag ? 'aria-current="page"' : ""} data-nav="bag">
        ${ico("bag", 20)}<span>The Bag</span>
      </button>
      <button type="button" ${isSet ? 'aria-current="page"' : ""} data-nav="setlists">
        ${ico("setlists", 20)}<span>Setlists</span>
      </button>
      <button type="button" ${isSS ? 'aria-current="page"' : ""} data-nav="songsterr">
        ${ico("tabs", 20)}<span>Songsterr</span>
      </button>`;
    nav.querySelectorAll("[data-nav]").forEach(btn => {
      btn.onclick = () => go({ view: btn.dataset.nav });
    });
  }

  /* ---------- The Bag (Library) ---------- */
  let searchQ = "";
  let bandFilter = "All";
  let readyFilter = "all";
  let bagSort = "az";

  function renderBag() {
    document.title = "The Bag | theBag";
    const localCount = Object.keys(overrides).length;
    topbar.innerHTML = `
      <h1><span class="logo">the</span>Bag</h1>
      <div class="topbar-actions">
        <button type="button" class="btn small ghost" id="btn-import-song">${ico("plus", 15)} Song</button>
        <button type="button" class="iconbtn ghost" id="btn-settings" aria-label="Sync, theme, and backup settings">
          ${ico("sliders", 18)}${localCount ? '<span class="dot-ind" style="margin-left:3px" aria-hidden="true"></span>' : ""}
        </button>
      </div>`;
    topbar.querySelector("#btn-import-song").onclick = () => openImportSongModal();
    topbar.querySelector("#btn-settings").onclick = () => openSettingsModal();

    const bands = allBands();
    app.innerHTML = `
      <div class="container">
        <div class="filter-bar">
          <div class="search-box">
            <label class="visually-hidden" for="bag-search">Search songs in the bag</label>
            <input type="search" id="bag-search" placeholder="Search songs, keys…" value="${esc(searchQ)}">
          </div>
          <label class="visually-hidden" for="bag-band">Filter by band</label>
          <select id="bag-band">
            <option value="All" ${bandFilter === "All" ? "selected" : ""}>All bands</option>
            ${bands.map(b => `<option value="${esc(b)}" ${bandFilter === b ? "selected" : ""}>${esc(b)}</option>`).join("")}
          </select>
          <label class="visually-hidden" for="bag-ready">Filter by status</label>
          <select id="bag-ready">
            <option value="all" ${readyFilter === "all" ? "selected" : ""}>All charts</option>
            <option value="curated" ${readyFilter === "curated" ? "selected" : ""}>Curated</option>
            <option value="lyrics" ${readyFilter === "lyrics" ? "selected" : ""}>Has lyrics</option>
            <option value="needs-lyrics" ${readyFilter === "needs-lyrics" ? "selected" : ""}>Needs lyrics</option>
            <option value="tab" ${readyFilter === "tab" ? "selected" : ""}>Tab / Score</option>
          </select>
          <label class="visually-hidden" for="bag-sort">Sort songs</label>
          <select id="bag-sort">
            <option value="az" ${bagSort === "az" ? "selected" : ""}>A–Z</option>
            <option value="curated" ${bagSort === "curated" ? "selected" : ""}>Curated first</option>
            <option value="key" ${bagSort === "key" ? "selected" : ""}>By Key</option>
          </select>
        </div>
        <div class="list-meta" id="bag-status"></div>
        <ul class="song-rows" id="songlist" role="list"></ul>
      </div>`;

    const searchInp = app.querySelector("#bag-search");
    searchInp.oninput = () => { searchQ = searchInp.value; renderBagList(); };
    app.querySelector("#bag-band").onchange = (e) => { bandFilter = e.target.value; renderBagList(); };
    app.querySelector("#bag-ready").onchange = (e) => { readyFilter = e.target.value; renderBagList(); };
    app.querySelector("#bag-sort").onchange = (e) => { bagSort = e.target.value; renderBagList(); };
    renderBagList();
  }

  function bagFilteredSongs() {
    const q = searchQ.toLowerCase().trim();
    let list = allSongs().filter(s => {
      if (bandFilter !== "All" && bandName(s) !== bandFilter) return false;
      const st = songStats(s);
      if (readyFilter === "curated" && !st.isCurated) return false;
      if (readyFilter === "lyrics" && !st.hasLyrics) return false;
      if (readyFilter === "needs-lyrics" && !st.missingLyrics) return false;
      if (readyFilter === "tab" && !st.hasTab && !st.hasScore) return false;
      if (!q) return true;
      return s.title.toLowerCase().includes(q) ||
        bandName(s).toLowerCase().includes(q) ||
        (s.key || "").toLowerCase().includes(q) ||
        (s.aliases || []).some(a => a.toLowerCase().includes(q));
    });
    if (bagSort === "curated") {
      list = list.slice().sort((a, b) => Number(songStats(b).isCurated) - Number(songStats(a).isCurated) || a.title.localeCompare(b.title));
    } else if (bagSort === "key") {
      list = list.slice().sort((a, b) => (shortKey(a.key) || "ZZZ").localeCompare(shortKey(b.key) || "ZZZ") || a.title.localeCompare(b.title));
    }
    return list;
  }

  function renderBagList() {
    const songs = bagFilteredSongs();
    document.getElementById("bag-status").innerHTML =
      `<span>${songs.length} song${songs.length === 1 ? "" : "s"}</span><span>Key</span>`;
    const listEl = document.getElementById("songlist");
    if (!songs.length) {
      listEl.innerHTML = `<li class="empty">No matching songs.</li>`;
      return;
    }
    listEl.innerHTML = songs.map(s => {
      const st = songStats(s);
      const k = shortKey(s.key);
      const subParts = [bandName(s)];
      if (s.tempo) subParts.push(`${s.tempo} bpm`);
      if (s.feel) subParts.push(s.feel);
      return `
        <li>
          <button type="button" class="song-row-btn" data-song-id="${esc(s.id)}">
            <div class="song-row-main">
              <div class="song-row-title">${esc(s.title)}</div>
              <div class="song-row-sub">${esc(subParts.join(" · "))}</div>
            </div>
            <div class="song-row-right">
              ${st.hasLyrics ? `<span class="tag-quiet ok">Lyrics</span>` : ""}
              ${st.hasScore ? `<span class="tag-quiet">Score</span>` : st.hasTab ? `<span class="tag-quiet">Tab</span>` : ""}
              <span class="key-tag">${esc(k || "—")}</span>
            </div>
          </button>
        </li>`;
    }).join("");
    listEl.querySelectorAll("[data-song-id]").forEach(btn => {
      btn.onclick = () => go({ view: "song", id: btn.dataset.songId });
    });
  }

  /* ---------- Inline ChordPro & Song Read View ---------- */
  let notationSources = {};
  let mountedNotations = [];

  function renderLyricsHTML(text, semitones) {
    const transposed = transposeInlineLyrics(text, semitones);
    if (!stagePrefs.showChords) {
      const stripped = transposed.replace(/\[([A-G][^\]]*)\]/g, (full, ch) => (isChordToken(ch) ? "" : full));
      return `<div class="lyrics">${esc(stripped)}</div>`;
    }
    if (!/\[[A-G][^\]]*\]/.test(transposed)) {
      return `<div class="lyrics">${esc(transposed)}</div>`;
    }
    const lines = transposed.split("\n");
    const htmlLines = lines.map(line => {
      if (!line.trim()) return `<div class="cp-line blank"></div>`;
      const parts = [];
      let idx = 0;
      const re = /\[([^\]]+)\]/g;
      let m;
      let pendingChord = "";
      while ((m = re.exec(line)) !== null) {
        const textBefore = line.slice(idx, m.index);
        if (textBefore || pendingChord) { parts.push({ chord: pendingChord, text: textBefore }); pendingChord = ""; }
        pendingChord = m[1];
        idx = m.index + m[0].length;
      }
      const tail = line.slice(idx);
      if (tail || pendingChord) parts.push({ chord: pendingChord, text: tail });
      return `<div class="cp-line">${parts.map(p =>
        `<span class="cp-seg"><span class="cp-chord">${esc(p.chord)}</span><span class="cp-lyric">${esc(p.text || " ")}</span></span>`
      ).join("")}</div>`;
    }).join("");
    return `<div class="lyrics chordpro">${htmlLines}</div>`;
  }

  function songReadHTML(s, opts) {
    const withMidi = (!opts || opts.midi !== false) && !window.THEBAG_OFFLINE && !!window.alphaTab;
    const isShow = opts && opts.show === true;
    const semitones = transposeMap[s.id] || 0;
    const displayKey = formatKeyLabel(s.key, semitones);
    const links = (s.links || []).concat(songsterrLinks(s));
    const st = songStats(s);
    const sections = s.sections || [];

    const metaParts = [bandName(s)];
    if (s.key || semitones) metaParts.push("Key " + displayKey);
    if (s.tempo) metaParts.push(`${s.tempo} bpm`);
    if (s.feel) metaParts.push(s.feel);

    const secHTML = sections.map((sec, i) => {
      let notationHTML = "";
      if (stagePrefs.showTabs && sec.notation && !window.THEBAG_OFFLINE && window.alphaTab) {
        const key = s.id + "__" + i;
        notationSources[key] = sec.notation;
        notationHTML = `<div class="notationwrap"><span class="tablabel">Notation</span>
          <div class="notation-surface" data-notation-key="${esc(key)}"></div></div>`;
      }
      const hasInlineChords = stagePrefs.showLyrics && sec.lyrics && /\[[A-G][^\]]*\]/.test(sec.lyrics);
      const ch = (stagePrefs.showChords && sec.chords && !hasInlineChords) ? transposeChordBlock(sec.chords, semitones) : "";
      const lyr = stagePrefs.showLyrics && sec.lyrics ? renderLyricsHTML(sec.lyrics, semitones) : "";
      const tab = stagePrefs.showTabs && sec.tab
        ? `<div class="tabwrap"><span class="tablabel">Tab</span><div class="tab">${esc(sec.tab)}</div></div>` : "";
      const note = stagePrefs.showNotes && sec.note ? `<div class="secnote">${esc(sec.note)}</div>` : "";
      if (!ch && !notationHTML && !tab && !lyr && !note) return "";
      return `
        <section class="section" id="sec-${esc(s.id)}-${i}">
          <h2>${esc(sec.label)}</h2>
          ${ch ? `<div class="chords">${esc(ch)}</div>` : ""}
          ${notationHTML}
          ${tab}
          ${lyr}
          ${note}
        </section>`;
    }).join("");

    return `
      <div class="song-subbar">
        <div class="song-subbar-meta">
          <span>${esc(metaParts.join(" · "))}</span>
          ${stagePrefs.bpmPulse && s.tempo ? '<span class="bpm-dot" id="bpm-dot" aria-hidden="true"></span>' : ""}
        </div>
        ${!isShow ? `
          <div class="song-subbar-actions">
            <button type="button" class="btn small ${st.missingLyrics ? "" : "ghost"}" id="btn-quick-lyrics">
              ${st.missingLyrics ? `${ico("plus", 14)} Add lyrics / UG` : "Import / UG"}
            </button>
          </div>` : ""}
      </div>
      ${stagePrefs.showNotes && s.notes ? `
        <details class="chart-notes" ${isShow ? "" : "open"}>
          <summary>Notes</summary>
          <p>${esc(s.notes)}</p>
        </details>` : ""}
      ${!isShow && links.length ? `<div class="linkrow">${links.map(l =>
        `<a href="${esc(l.url)}" target="_blank" rel="noopener">${ico("external", 14)} ${esc(l.label)}</a>`
      ).join("")}</div>` : ""}
      ${withMidi ? midiViewerHTML(s) : ""}
      <div class="sections-flow">${secHTML}</div>`;
  }

  function wireSongViewControls(container, s, isShow) {
    const quickLyr = container.querySelector("#btn-quick-lyrics");
    if (quickLyr) quickLyr.onclick = () => openSmartLyricsModal(s.id, () => render());
    stopBpmPulse();
    if (stagePrefs.bpmPulse && s.tempo && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const ms = Math.max(220, Math.round(60000 / s.tempo));
      bpmTimer = setInterval(() => {
        const dot = document.getElementById("bpm-dot");
        if (!dot) return;
        dot.classList.add("beat");
        setTimeout(() => dot.classList.remove("beat"), Math.min(140, ms / 2));
      }, ms);
    }
    if (!isShow && !window.THEBAG_OFFLINE) {
      mountNotations();
      mountMidi(s);
    } else if (!window.THEBAG_OFFLINE) {
      mountNotations();
    }
  }

  function renderSong(id, edit) {
    const s = getSong(id);
    if (!s) return go({ view: "bag" });
    document.title = `${edit ? "Edit: " : ""}${s.title} | theBag`;
    const semi = transposeMap[s.id] || 0;
    const backRoute = route.fromSetlist ? { view: "setlist", id: route.fromSetlist } : { view: "bag" };

    if (edit) {
      if (midiApi) { try { midiApi.destroy(); } catch (e) {} midiApi = null; }
      stopBpmPulse();
      topbar.innerHTML = `
        <button type="button" class="btn small ghost" id="btn-edit-cancel">Cancel</button>
        <h1>Edit: ${esc(s.title)}</h1>
        <div class="topbar-actions">
          <button type="button" class="btn small primary" id="btn-edit-save">Save</button>
        </div>`;
      app.innerHTML = `<div class="song">${songEditHTML(s)}</div>`;
      wireSongEditor(s);
      return;
    }

    topbar.innerHTML = `
      <button type="button" class="iconbtn ghost" id="btn-song-back" aria-label="Back">${ico("back", 20)}</button>
      <h1>${esc(s.title)}</h1>
      <div class="topbar-actions">
        <div class="transpose-box" role="group" aria-label="Transpose key">
          <button type="button" class="iconbtn ghost" id="btn-tr-down" aria-label="Transpose down">${ico("minus", 14)}</button>
          <span class="transpose-val">${esc(shortKey(s.key, semi) || (semi > 0 ? "+" + semi : String(semi)))}</span>
          <button type="button" class="iconbtn ghost" id="btn-tr-up" aria-label="Transpose up">${ico("plus", 14)}</button>
        </div>
        <button type="button" class="iconbtn ghost" id="btn-fs-down" aria-label="Decrease font size">A&#8722;</button>
        <button type="button" class="iconbtn ghost" id="btn-fs-up" aria-label="Increase font size">A+</button>
        <button type="button" class="iconbtn ghost" id="btn-song-display" aria-label="Display options">${ico("sliders", 17)}</button>
        <button type="button" class="btn small" id="btn-song-edit">Edit</button>
      </div>`;

    topbar.querySelector("#btn-song-back").onclick = () => go(backRoute);
    topbar.querySelector("#btn-tr-down").onclick = () => bumpTranspose(s.id, -1);
    topbar.querySelector("#btn-tr-up").onclick = () => bumpTranspose(s.id, 1);
    topbar.querySelector("#btn-fs-down").onclick = () => bumpFont(-2);
    topbar.querySelector("#btn-fs-up").onclick = () => bumpFont(2);
    topbar.querySelector("#btn-song-display").onclick = () => openDisplayModal(s);
    topbar.querySelector("#btn-song-edit").onclick = () => go({ view: "song", id: s.id, edit: true, fromSetlist: route.fromSetlist });

    app.innerHTML = `<div class="song ${stagePrefs.cols2 ? "cols-2" : ""}">${songReadHTML(s)}</div>`;
    wireSongViewControls(app, s, false);
  }

  function bumpTranspose(songId, d) {
    const cur = transposeMap[songId] || 0;
    let next = cur + d;
    if (next > 11) next -= 12;
    if (next < -11) next += 12;
    if (next === 0) delete transposeMap[songId];
    else transposeMap[songId] = next;
    LS.set("thebag.transpose", transposeMap);
    render();
  }

  function bumpFont(d) {
    fontSize = Math.min(40, Math.max(14, fontSize + d));
    LS.set("thebag.fontsize", fontSize);
    document.documentElement.style.setProperty("--fs", fontSize + "px");
  }

  /* ---------- Song Editor ---------- */
  function songEditHTML(s) {
    const linksStr = (s.links || []).map(l => `${l.label} | ${l.url}`).join("\n");
    return `
      <div class="editgrid">
        <label for="e-title">Title</label>
        <input type="text" id="e-title" value="${esc(s.title)}">

        <label for="e-band">Band</label>
        <input type="text" id="e-band" list="band-options" value="${esc(bandName(s))}">
        <datalist id="band-options">
          ${BAND_NAMES.map(b => `<option value="${esc(b)}">`).join("")}
        </datalist>

        <div class="edit-row">
          <div><label for="e-key">Key</label><input type="text" id="e-key" value="${esc(s.key || "")}"></div>
          <div><label for="e-tempo">Tempo (bpm)</label><input type="number" id="e-tempo" value="${esc(s.tempo || "")}"></div>
          <div style="flex:2"><label for="e-feel">Feel</label><input type="text" id="e-feel" value="${esc(s.feel || "")}"></div>
        </div>

        <label for="e-notes">Performance notes</label>
        <textarea id="e-notes" rows="2">${esc(s.notes || "")}</textarea>

        <label for="e-links">External links (Label | URL)</label>
        <textarea id="e-links" rows="2" placeholder="Solo lesson | https://...">${esc(linksStr)}</textarea>

        <div class="editbar">
          <button type="button" class="btn primary" id="btn-smart-paste">Smart Paste Lyrics / ChordPro</button>
          <button type="button" class="btn" id="btn-add-sec-top">+ Add section</button>
        </div>

        ${(s.sections || []).map((sec, i) => `
          <div class="edit-sec" data-sec-idx="${i}">
            <label for="e-label-${i}">Section label</label>
            <input type="text" id="e-label-${i}" value="${esc(sec.label)}">
            <label for="e-chords-${i}">Chords</label>
            <textarea id="e-chords-${i}" rows="2">${esc(sec.chords || "")}</textarea>
            <label for="e-lyrics-${i}">Lyrics (supports [G]ChordPro brackets)</label>
            <textarea id="e-lyrics-${i}" rows="4" placeholder="Paste lyrics or [G]inline chords…">${esc(sec.lyrics || "")}</textarea>
            <label for="e-note-${i}">Section note</label>
            <input type="text" id="e-note-${i}" value="${esc(sec.note || "")}">
            <details ${(sec.tab || sec.notation) ? "open" : ""}>
              <summary>Guitar Tab &amp; AlphaTex</summary>
              <label for="e-tab-${i}">Tab (monospace)</label>
              <textarea id="e-tab-${i}" rows="5">${esc(sec.tab || "")}</textarea>
              <label for="e-notation-${i}">Notation (alphaTex)</label>
              <textarea id="e-notation-${i}" rows="2">${esc(sec.notation || "")}</textarea>
            </details>
            <div class="editbar" style="margin-bottom:0">
              <button type="button" class="btn small" data-sec-move="-1" data-sec="${i}">${ico("up", 14)} Up</button>
              <button type="button" class="btn small" data-sec-move="1" data-sec="${i}">${ico("down", 14)} Down</button>
              <button type="button" class="btn small" data-sec-dup="${i}">Duplicate</button>
              <button type="button" class="btn small danger" data-sec-del="${i}">Delete</button>
            </div>
          </div>`).join("")}

        <div class="editbar" style="margin-top:20px">
          <button type="button" class="btn" id="btn-add-sec">+ Add section</button>
          <button type="button" class="btn primary" id="btn-save-bottom">Save</button>
          ${window.THEBAG_OFFLINE ? "" : `<button type="button" class="btn" id="btn-sync-lyrics">Save lyrics to repo</button>`}
          <button type="button" class="btn danger" id="btn-reset-song">Reset to shipped</button>
        </div>
      </div>`;
  }

  function collectEdits(id) {
    const s = JSON.parse(JSON.stringify(getSong(id)));
    s.title = document.getElementById("e-title").value.trim() || s.title;
    s.band = document.getElementById("e-band").value.trim() || "Grateful Dead";
    s.key = document.getElementById("e-key").value.trim();
    const t = parseInt(document.getElementById("e-tempo").value, 10);
    s.tempo = isNaN(t) ? null : t;
    s.feel = document.getElementById("e-feel").value.trim();
    s.notes = document.getElementById("e-notes").value;
    const rawLinks = document.getElementById("e-links").value.split("\n").map(l => l.trim()).filter(Boolean);
    if (rawLinks.length) {
      s.links = rawLinks.map(line => {
        const parts = line.split("|");
        if (parts.length >= 2) return { label: parts[0].trim(), url: parts.slice(1).join("|").trim() };
        return { label: "Link", url: line };
      });
    } else {
      delete s.links;
    }
    s.sections = (s.sections || []).map((sec, i) => ({
      label: document.getElementById("e-label-" + i).value,
      chords: document.getElementById("e-chords-" + i).value,
      notation: document.getElementById("e-notation-" + i).value,
      tab: document.getElementById("e-tab-" + i).value,
      lyrics: document.getElementById("e-lyrics-" + i).value,
      note: document.getElementById("e-note-" + i).value
    }));
    return s;
  }

  function wireSongEditor(s) {
    let dirty = false;
    app.querySelectorAll("input, textarea").forEach(el => {
      el.addEventListener("input", () => { dirty = true; });
    });
    const saveAndClose = () => {
      saveOverride(collectEdits(s.id));
      showToast("Saved chart");
      go({ view: "song", id: s.id, fromSetlist: route.fromSetlist });
    };
    topbar.querySelector("#btn-edit-save").onclick = saveAndClose;
    app.querySelector("#btn-save-bottom").onclick = saveAndClose;
    topbar.querySelector("#btn-edit-cancel").onclick = async () => {
      if (dirty) {
        const ok = await askConfirm({ title: "Discard edits?", message: "You have unsaved changes to this chart.", confirmLabel: "Discard", danger: true });
        if (!ok) return;
      }
      go({ view: "song", id: s.id, fromSetlist: route.fromSetlist });
    };

    const addSec = () => {
      const ed = collectEdits(s.id);
      ed.sections.push({ label: "New section", chords: "", lyrics: "" });
      saveOverride(ed);
      go({ view: "song", id: s.id, edit: true, fromSetlist: route.fromSetlist });
    };
    app.querySelector("#btn-add-sec").onclick = addSec;
    app.querySelector("#btn-add-sec-top").onclick = addSec;

    app.querySelectorAll("[data-sec-move]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.sec, 10);
        const d = parseInt(btn.dataset.secMove, 10);
        const ed = collectEdits(s.id);
        const j = i + d;
        if (j < 0 || j >= ed.sections.length) return;
        [ed.sections[i], ed.sections[j]] = [ed.sections[j], ed.sections[i]];
        saveOverride(ed);
        go({ view: "song", id: s.id, edit: true, fromSetlist: route.fromSetlist });
      };
    });
    app.querySelectorAll("[data-sec-dup]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.secDup, 10);
        const ed = collectEdits(s.id);
        const copy = JSON.parse(JSON.stringify(ed.sections[i]));
        copy.label += " (copy)";
        ed.sections.splice(i + 1, 0, copy);
        saveOverride(ed);
        go({ view: "song", id: s.id, edit: true, fromSetlist: route.fromSetlist });
      };
    });
    app.querySelectorAll("[data-sec-del]").forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.secDel, 10);
        const ed = collectEdits(s.id);
        ed.sections.splice(i, 1);
        saveOverride(ed);
        go({ view: "song", id: s.id, edit: true, fromSetlist: route.fromSetlist });
      };
    });
    app.querySelector("#btn-smart-paste").onclick = () => {
      saveOverride(collectEdits(s.id));
      openSmartLyricsModal(s.id, () => go({ view: "song", id: s.id, edit: true, fromSetlist: route.fromSetlist }));
    };
    const syncBtn = app.querySelector("#btn-sync-lyrics");
    if (syncBtn) syncBtn.onclick = () => { saveOverride(collectEdits(s.id)); saveLyricsToRepo(); };
    app.querySelector("#btn-reset-song").onclick = async () => {
      const ok = await askConfirm({ title: "Reset chart?", message: "Discard local edits and restore the shipped chart?", confirmLabel: "Reset", danger: true });
      if (!ok) return;
      delete overrides[s.id];
      LS.set("thebag.overrides", overrides);
      showToast("Restored shipped chart");
      go({ view: "song", id: s.id, fromSetlist: route.fromSetlist });
    };
  }

  /* ---------- Smart Lyrics / ChordPro / UG URL Modal & Setlist Wizard ---------- */
  function renderUgStatusPanel(container, res, onPickAlt, onSaveOfficialLink) {
    if (!res) { container.innerHTML = ""; return; }
    if (!res.ok) {
      container.innerHTML = `<div class="ug-panel" style="border-color:var(--danger);color:var(--danger)">${esc(res.error || "Import failed")}</div>`;
      return;
    }
    if (res.mode === "imported") {
      const m = res.meta || {};
      const parts = [m.title, m.artist, m.type, m.key ? "Key " + m.key : "", m.capo ? "Capo " + m.capo : ""].filter(Boolean);
      container.innerHTML = `<div class="ug-panel" style="border-color:var(--ok)">
        <strong>Fetched from Ultimate Guitar:</strong> ${esc(parts.join(" · "))}
      </div>`;
      return;
    }
    if (res.mode === "paywalled_official") {
      const alts = res.alternatives || [];
      container.innerHTML = `<div class="ug-panel">
        <p style="margin:0 0 8px;line-height:1.45">${esc(res.message)}</p>
        ${onSaveOfficialLink ? `<div style="margin-bottom:8px"><button type="button" class="btn small" id="ug-save-official">Save Official link to song</button></div>` : ""}
        ${alts.length ? `<div>
          ${alts.map((a, idx) => `<div class="ug-alt-row">
            <div style="min-width:0">
              <div style="font-weight:600">${esc(a.title)} (${esc(a.type)} v${a.version})</div>
              <div style="color:var(--dim);font-size:12px">${esc(a.artist)} &middot; ${a.rating ? a.rating + "★" : "unrated"} &middot; ${a.votes} votes</div>
            </div>
            <button type="button" class="btn small primary" data-ug-alt="${idx}">Import</button>
          </div>`).join("")}
        </div>` : `<div style="color:var(--dim)">No public Chords alternatives found automatically.</div>`}
      </div>`;
      const saveOffBtn = container.querySelector("#ug-save-official");
      if (saveOffBtn && onSaveOfficialLink) saveOffBtn.onclick = () => onSaveOfficialLink(res.url);
      container.querySelectorAll("[data-ug-alt]").forEach(btn => {
        btn.onclick = () => onPickAlt(alts[parseInt(btn.dataset.ugAlt, 10)]);
      });
    }
  }

  async function fetchUgEndpoint(url) {
    const res = await fetch("api/import-ug", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url })
    });
    return await res.json();
  }

  function openSmartLyricsModal(songId, onDone, wizardQueue) {
    const s = getSong(songId);
    if (!s) return;
    let mappings = [];
    let parsedSections = [];
    let importMode = "map";
    let importedUgUrl = "";
    let officialLinkToAdd = "";
    const canFetchUg = !window.THEBAG_OFFLINE && location.protocol !== "file:";
    const wizardInfo = wizardQueue ? ` (${wizardQueue.pos + 1} of ${wizardQueue.ids.length})` : "";

    openModal({
      title: `Add lyrics: ${s.title}${wizardInfo}`,
      closedby: "closerequest",
      bodyHTML: `
        ${canFetchUg ? `
          <label for="ug-url" style="display:block;font-weight:600;margin-bottom:4px">Ultimate Guitar link (public Chords/Tab URL)</label>
          <div class="ug-bar">
            <input type="url" id="ug-url" placeholder="https://tabs.ultimate-guitar.com/tab/...">
            <button type="button" class="btn small" id="ug-fetch">Fetch</button>
          </div>
          <div id="ug-status"></div>` : ""}
        <div class="dropzone" id="lyr-drop">
          Drop a <code>.txt</code> / <code>.cho</code> file or
          <label for="lyr-file" style="color:var(--accent);cursor:pointer;text-decoration:underline">choose file</label>
          <input type="file" id="lyr-file" accept=".txt,.cho,.chordpro,.crd,.md" class="visually-hidden">
        </div>
        <label for="lyr-raw" style="display:block;font-weight:600;margin-bottom:4px">Paste text (plain lyrics, ChordPro, or chords-over-lyrics)</label>
        <textarea id="lyr-raw" rows="8" autofocus placeholder="[Verse]&#10;[G]First line..."></textarea>
        <div id="lyr-mode-wrap" style="margin-top:10px;display:none">
          <div class="radio-group" role="radiogroup" aria-label="Import mode">
            <label><input type="radio" name="lyr-mode" value="map" checked> Map onto existing sections</label>
            <label><input type="radio" name="lyr-mode" value="replace"> Use imported sections</label>
          </div>
        </div>
        <div id="lyr-preview" style="margin-top:12px"></div>`,
      footHTML: `
        ${wizardQueue ? `<button type="button" class="btn" id="lyr-skip">Skip</button>` : ""}
        <button type="button" class="btn" id="lyr-cancel">Cancel</button>
        <button type="button" class="btn primary" id="lyr-apply" disabled>Apply</button>
        ${canFetchUg ? `<button type="button" class="btn" id="lyr-apply-sync" disabled>Apply &amp; Sync Repo</button>` : ""}`,
      onMount(m) {
        const rawEl = m.querySelector("#lyr-raw");
        const prevEl = m.querySelector("#lyr-preview");
        const modeWrap = m.querySelector("#lyr-mode-wrap");
        const applyBtn = m.querySelector("#lyr-apply");
        const syncBtn = m.querySelector("#lyr-apply-sync");
        const dropEl = m.querySelector("#lyr-drop");
        const fileEl = m.querySelector("#lyr-file");
        const ugUrlEl = m.querySelector("#ug-url");
        const ugFetchBtn = m.querySelector("#ug-fetch");
        const ugStatusEl = m.querySelector("#ug-status");

        function updatePreview() {
          const val = rawEl.value.trim();
          if (!val) {
            mappings = [];
            parsedSections = [];
            modeWrap.style.display = "none";
            prevEl.innerHTML = "";
            applyBtn.disabled = true;
            if (syncBtn) syncBtn.disabled = true;
            return;
          }
          const parsed = parseChartText(val, s.title);
          parsedSections = parsed.sections;
          mappings = suggestSectionMappings(s, parsedSections);
          const hasAny = parsedSections.length > 0;
          modeWrap.style.display = hasAny ? "block" : "none";
          applyBtn.disabled = !hasAny;
          if (syncBtn) syncBtn.disabled = !hasAny;

          if (importMode === "replace") {
            prevEl.innerHTML = `
              <div style="font-weight:600;font-size:13px;margin-bottom:8px;color:var(--dim)">
                Will replace chart sections with ${parsedSections.length} imported section${parsedSections.length === 1 ? "" : "s"} (preserving title, key, tempo, notes, and MIDI score):
              </div>
              ${parsedSections.map(p => `
                <div class="map-chunk">
                  <strong>${esc(p.label)}</strong>
                  <pre>${esc(p.lyrics || p.chords || p.tab)}</pre>
                </div>`).join("")}`;
            return;
          }

          const secOpts = (s.sections || []).map((sec, idx) =>
            `<option value="${idx}">${esc(sec.label)}${isInstrumentalLabel(sec.label) ? " (inst.)" : ""}</option>`
          ).join("");
          const appendOpts = (s.sections || []).map((sec, idx) =>
            `<option value="append:${idx}">Append to ${esc(sec.label)}</option>`
          ).join("");

          prevEl.innerHTML = `
            <div style="font-weight:600;font-size:13px;margin-bottom:8px;color:var(--dim)">
              ${mappings.length} section${mappings.length === 1 ? "" : "s"} detected:
            </div>
            ${mappings.map((mp, idx) => `
              <div class="map-chunk">
                <div class="map-chunk-head">
                  <strong>${esc(mp.parsed.label)}</strong>
                  <select data-map-idx="${idx}" aria-label="Target section for ${esc(mp.parsed.label)}">
                    ${secOpts}
                    ${appendOpts}
                    <option value="new">+ New section (${esc(mp.parsed.label)})</option>
                    <option value="skip">Skip</option>
                  </select>
                </div>
                <pre>${esc(mp.parsed.lyrics || mp.parsed.chords || mp.parsed.tab)}</pre>
              </div>`).join("")}`;

          prevEl.querySelectorAll("[data-map-idx]").forEach(sel => {
            const i = parseInt(sel.dataset.mapIdx, 10);
            sel.value = mappings[i].target;
            sel.onchange = () => { mappings[i].target = sel.value; };
          });
        }

        m.querySelectorAll('input[name="lyr-mode"]').forEach(r => {
          r.onchange = () => { if (r.checked) { importMode = r.value; updatePreview(); } };
        });

        async function runUgFetch(targetUrl) {
          const u = (targetUrl || (ugUrlEl && ugUrlEl.value) || "").trim();
          if (!u) return;
          if (ugUrlEl) ugUrlEl.value = u;
          ugFetchBtn.disabled = true;
          ugStatusEl.innerHTML = `<div class="ug-panel">Fetching from Ultimate Guitar…</div>`;
          try {
            const data = await fetchUgEndpoint(u);
            renderUgStatusPanel(ugStatusEl, data, (alt) => runUgFetch(alt.url), (offUrl) => {
              officialLinkToAdd = offUrl;
              const updated = JSON.parse(JSON.stringify(getSong(s.id)));
              updated.links = updated.links || [];
              if (!updated.links.some(l => l.url === offUrl)) {
                updated.links.push({ label: "Ultimate Guitar (Official)", url: offUrl });
                saveOverride(updated);
              }
              showToast("Saved Official link to song");
            });
            if (data.ok && data.mode === "imported") {
              importedUgUrl = data.url;
              rawEl.value = data.chordpro || "";
              const p = parseChartText(rawEl.value, s.title);
              const hasInline = p.sections.some(sec => /\[[A-G][^\]]*\]/.test(sec.lyrics || ""));
              if (hasInline && p.sections.length >= 2) {
                importMode = "replace";
                const repRadio = m.querySelector('input[name="lyr-mode"][value="replace"]');
                if (repRadio) repRadio.checked = true;
              }
              updatePreview();
            }
          } catch (err) {
            ugStatusEl.innerHTML = `<div class="ug-panel" style="border-color:var(--danger);color:var(--danger)">Could not reach local sync server (scripts/serve.py).</div>`;
          } finally {
            ugFetchBtn.disabled = false;
          }
        }

        if (ugFetchBtn && ugUrlEl) {
          ugFetchBtn.onclick = () => runUgFetch();
          ugUrlEl.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); runUgFetch(); }
          });
        }

        rawEl.oninput = updatePreview;
        const readFile = (f) => {
          if (!f) return;
          const r = new FileReader();
          r.onload = () => { rawEl.value = String(r.result || ""); updatePreview(); };
          r.readAsText(f);
        };
        fileEl.onchange = () => readFile(fileEl.files[0]);
        dropEl.ondragover = (e) => { e.preventDefault(); dropEl.classList.add("over"); };
        dropEl.ondragleave = () => dropEl.classList.remove("over");
        dropEl.ondrop = (e) => { e.preventDefault(); dropEl.classList.remove("over"); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); };

        function commitChanges() {
          const updated = JSON.parse(JSON.stringify(getSong(s.id)));
          if (importedUgUrl) {
            updated.links = updated.links || [];
            if (!updated.links.some(l => l.url === importedUgUrl)) {
              updated.links.push({ label: "Ultimate Guitar", url: importedUgUrl });
            }
          }
          if (officialLinkToAdd) {
            updated.links = updated.links || [];
            if (!updated.links.some(l => l.url === officialLinkToAdd)) {
              updated.links.push({ label: "Ultimate Guitar (Official)", url: officialLinkToAdd });
            }
          }
          if (importMode === "replace") {
            updated.sections = parsedSections.map(p => ({
              label: p.label, chords: p.chords || "", tab: p.tab || "", lyrics: p.lyrics || "", note: p.note || ""
            }));
          } else {
            updated.sections = updated.sections || [];
            const touched = new Set();
            for (const mp of mappings) {
              if (mp.target === "skip") continue;
              const text = mp.parsed.lyrics || "";
              if (mp.target === "new") {
                updated.sections.push({
                  label: mp.parsed.label, chords: mp.parsed.chords || "", tab: mp.parsed.tab || "",
                  lyrics: text, note: mp.parsed.note || ""
                });
              } else if (mp.target.startsWith("append:")) {
                const idx = parseInt(mp.target.slice(7), 10);
                const sec = updated.sections[idx];
                if (sec && text) sec.lyrics = sec.lyrics ? (sec.lyrics + "\n\n" + text) : text;
              } else {
                const idx = parseInt(mp.target, 10);
                const sec = updated.sections[idx];
                if (!sec) continue;
                if (touched.has(idx)) {
                  if (text) sec.lyrics = sec.lyrics ? (sec.lyrics + "\n\n" + text) : text;
                } else {
                  if (text) sec.lyrics = text;
                  if (mp.parsed.tab && !sec.tab) sec.tab = mp.parsed.tab;
                  touched.add(idx);
                }
              }
            }
          }
          saveOverride(updated);
        }

        function nextStep() {
          if (wizardQueue && wizardQueue.pos + 1 < wizardQueue.ids.length) {
            wizardQueue.pos++;
            openSmartLyricsModal(wizardQueue.ids[wizardQueue.pos], onDone, wizardQueue);
          } else if (onDone) {
            onDone();
          }
        }

        m.querySelector("#lyr-cancel").onclick = () => m.close();
        if (wizardQueue) m.querySelector("#lyr-skip").onclick = () => { m.close(); nextStep(); };
        applyBtn.onclick = () => { commitChanges(); m.close(); showToast(`Updated ${s.title}`); nextStep(); };
        if (syncBtn) {
          syncBtn.onclick = async () => {
            commitChanges();
            m.close();
            if (importMode === "replace" || importedUgUrl || officialLinkToAdd) await saveCustomSongsToRepo();
            await saveLyricsToRepo();
            nextStep();
          };
        }
      }
    });
  }

  /* ---------- Import / New Song Modal ---------- */
  function openImportSongModal() {
    let parsedResult = null;
    let importedUgUrl = "";
    let importedUgKey = "";
    const canFetchUg = !window.THEBAG_OFFLINE && location.protocol !== "file:";

    openModal({
      title: "New / Import Song",
      closedby: "closerequest",
      bodyHTML: `
        ${canFetchUg ? `
          <label for="imp-ug-url" style="display:block;font-weight:600;margin-bottom:4px">Import from Ultimate Guitar URL</label>
          <div class="ug-bar">
            <input type="url" id="imp-ug-url" placeholder="https://tabs.ultimate-guitar.com/tab/...">
            <button type="button" class="btn small" id="imp-ug-fetch">Fetch</button>
          </div>
          <div id="imp-ug-status"></div>` : ""}
        <div class="edit-row" style="margin-bottom:10px">
          <div style="flex:2">
            <label for="imp-title" style="display:block;font-weight:600;margin-bottom:4px">Title</label>
            <input type="text" id="imp-title" autofocus placeholder="Song title">
          </div>
          <div>
            <label for="imp-band" style="display:block;font-weight:600;margin-bottom:4px">Band</label>
            <input type="text" id="imp-band" list="imp-bands" value="${esc(bandFilter !== "All" ? bandFilter : "Grateful Dead")}">
            <datalist id="imp-bands">${BAND_NAMES.map(b => `<option value="${esc(b)}">`).join("")}</datalist>
          </div>
        </div>
        <div class="dropzone" id="imp-drop">
          Drop a <code>.txt</code> / <code>.cho</code> chart or
          <label for="imp-file" style="color:var(--accent);cursor:pointer;text-decoration:underline">choose file</label>
          <input type="file" id="imp-file" accept=".txt,.cho,.chordpro,.crd,.md" class="visually-hidden">
        </div>
        <label for="imp-raw" style="display:block;font-weight:600;margin-bottom:4px">ChordPro, chords-over-lyrics, tab, or lyrics (optional)</label>
        <textarea id="imp-raw" rows="8" placeholder="{title: Song Name}&#10;{key: G}&#10;&#10;[Verse]&#10;[G]Line [C]here..."></textarea>
        <div id="imp-preview" class="help-hint"></div>`,
      footHTML: `
        <button type="button" class="btn" id="imp-cancel">Cancel</button>
        <button type="button" class="btn primary" id="imp-create">Create Song</button>`,
      onMount(m) {
        const titleEl = m.querySelector("#imp-title");
        const bandEl = m.querySelector("#imp-band");
        const rawEl = m.querySelector("#imp-raw");
        const prevEl = m.querySelector("#imp-preview");
        const dropEl = m.querySelector("#imp-drop");
        const fileEl = m.querySelector("#imp-file");
        const ugUrlEl = m.querySelector("#imp-ug-url");
        const ugFetchBtn = m.querySelector("#imp-ug-fetch");
        const ugStatusEl = m.querySelector("#imp-ug-status");

        function refresh() {
          const txt = rawEl.value.trim();
          if (!txt) { parsedResult = null; prevEl.textContent = "Creates a blank chart."; return; }
          parsedResult = parseChartText(txt, titleEl.value.trim());
          if (parsedResult.meta.title && !titleEl.value.trim()) titleEl.value = parsedResult.meta.title;
          if (parsedResult.meta.band) bandEl.value = parsedResult.meta.band;
          prevEl.textContent = `Detected ${parsedResult.sections.length} section(s)${(parsedResult.meta.key || importedUgKey) ? " · Key " + (parsedResult.meta.key || importedUgKey) : ""}${parsedResult.meta.tempo ? " · " + parsedResult.meta.tempo + " bpm" : ""}`;
        }

        async function runImpUgFetch(targetUrl) {
          const u = (targetUrl || (ugUrlEl && ugUrlEl.value) || "").trim();
          if (!u) return;
          if (ugUrlEl) ugUrlEl.value = u;
          ugFetchBtn.disabled = true;
          ugStatusEl.innerHTML = `<div class="ug-panel">Fetching from Ultimate Guitar…</div>`;
          try {
            const data = await fetchUgEndpoint(u);
            renderUgStatusPanel(ugStatusEl, data, (alt) => runImpUgFetch(alt.url), null);
            if (data.ok && data.mode === "imported") {
              importedUgUrl = data.url;
              const um = data.meta || {};
              if (um.title) titleEl.value = um.title;
              if (um.artist) bandEl.value = um.artist;
              if (um.key) importedUgKey = um.key;
              rawEl.value = data.chordpro || "";
              refresh();
            }
          } catch (err) {
            ugStatusEl.innerHTML = `<div class="ug-panel" style="border-color:var(--danger);color:var(--danger)">Could not reach local sync server (scripts/serve.py).</div>`;
          } finally {
            ugFetchBtn.disabled = false;
          }
        }
        if (ugFetchBtn && ugUrlEl) {
          ugFetchBtn.onclick = () => runImpUgFetch();
          ugUrlEl.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runImpUgFetch(); } });
        }

        rawEl.oninput = refresh;
        const readFile = (f) => {
          if (!f) return;
          if (!titleEl.value.trim()) titleEl.value = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
          const r = new FileReader();
          r.onload = () => { rawEl.value = String(r.result || ""); refresh(); };
          r.readAsText(f);
        };
        fileEl.onchange = () => readFile(fileEl.files[0]);
        dropEl.ondragover = (e) => { e.preventDefault(); dropEl.classList.add("over"); };
        dropEl.ondragleave = () => dropEl.classList.remove("over");
        dropEl.ondrop = (e) => { e.preventDefault(); dropEl.classList.remove("over"); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); };

        m.querySelector("#imp-cancel").onclick = () => m.close();
        m.querySelector("#imp-create").onclick = () => {
          const title = titleEl.value.trim() || (parsedResult && parsedResult.meta.title);
          if (!title) { titleEl.focus(); showToast("Enter a song title", true); return; }
          const song = {
            id: "custom-" + slugify(title) + "-" + uid().slice(0, 4),
            title,
            band: bandEl.value.trim() || "Grateful Dead",
            key: (parsedResult && parsedResult.meta.key) || importedUgKey || "",
            tempo: parsedResult ? parsedResult.meta.tempo : null,
            feel: "",
            notes: parsedResult ? (parsedResult.meta.notes || "") : "",
            sections: parsedResult && parsedResult.sections.length
              ? parsedResult.sections
              : [{ label: "Verse", chords: "", lyrics: "" }]
          };
          if (importedUgUrl) song.links = [{ label: "Ultimate Guitar", url: importedUgUrl }];
          saveOverride(song);
          m.close();
          showToast(`Added "${song.title}"`);
          go({ view: "song", id: song.id, edit: !parsedResult });
        };
      }
    });
  }

  /* ---------- AlphaTab Score & Notation ---------- */
  let midiState = { songId: null, trackIndex: 0, showTab: true, showScore: false };

  function midiViewerHTML(s) {
    if (!s.score || window.THEBAG_OFFLINE || !window.alphaTab) return "";
    return `
      <div class="midibox" id="midibox">
        <div class="midibar" id="miditracks"><span class="lbl">Score</span>
          <span class="midistatus" style="padding:0">loading “${esc(s.score.label || "score")}”…</span></div>
        <div class="notationwrap" style="margin:0;border-radius:0">
          <div id="midisurface" class="notation-surface"></div></div>
      </div>`;
  }

  function mountMidi(s) {
    if (!s || !s.score || !window.alphaTab || window.THEBAG_OFFLINE) return;
    const host = document.getElementById("midisurface");
    if (!host) return;
    const data = (window.THEBAG_SCORES || {})[s.id];
    if (!data) {
      const bar = document.getElementById("miditracks");
      if (bar) bar.innerHTML = `<span class="lbl">Score</span><span class="midistatus" style="padding:0">score not loaded</span>`;
      return;
    }
    if (midiState.songId !== s.id) midiState = { songId: s.id, trackIndex: 0, showTab: true, showScore: false };
    renderMidiTrackBar(data);
    renderMidiTrack(data);
  }

  function texForTrack(track) {
    const tabAvailable = track.kind === "guitar" || track.kind === "bass";
    let staves;
    if (tabAvailable) {
      const parts = [];
      if (midiState.showScore) parts.push("score");
      if (midiState.showTab) parts.push("tabs");
      staves = parts.length ? parts.join(" ") : "tabs";
    } else {
      staves = "score";
    }
    return track.tex.replace(/\\staff\{[^}]*\}/, "\\staff{" + staves + "}");
  }

  function renderMidiTrack(data) {
    const host = document.getElementById("midisurface");
    if (!host) return;
    const track = data.tracks[midiState.trackIndex];
    if (!track) return;
    if (midiApi) { try { midiApi.destroy(); } catch (e) {} midiApi = null; }
    host.innerHTML = "";
    try {
      midiApi = new alphaTab.AlphaTabApi(host, { core: { fontDirectory: "vendor/alphatab/font/" } });
      midiApi.error.on(err => {
        host.textContent = "(couldn't render this part)";
        console.error("alphaTab score error", err);
      });
      midiApi.tex(texForTrack(track));
      const relayout = () => { try { midiApi && midiApi.render(); } catch (e) {} };
      requestAnimationFrame(relayout);
      setTimeout(relayout, 250);
    } catch (e) {
      host.textContent = "(couldn't render this part)";
      console.error("alphaTab init error", e);
    }
  }

  function renderMidiTrackBar(data) {
    const bar = document.getElementById("miditracks");
    if (!bar) return;
    bar.innerHTML = `<span class="lbl">Score</span>` +
      data.tracks.map((t, i) =>
        `<button type="button" class="trackpill ${i === midiState.trackIndex ? "active" : ""}" data-track="${i}">${esc(t.name)}</button>`
      ).join("");
    bar.querySelectorAll("[data-track]").forEach(btn => {
      btn.onclick = () => selectMidiTrack(parseInt(btn.dataset.track, 10));
    });
    let opts = document.getElementById("midiopts");
    if (!opts) {
      opts = document.createElement("div");
      opts.className = "midiopts";
      opts.id = "midiopts";
      bar.insertAdjacentElement("afterend", opts);
    }
    const track = data.tracks[midiState.trackIndex];
    const tabAvailable = track && (track.kind === "guitar" || track.kind === "bass");
    opts.innerHTML = `
      <label${tabAvailable ? "" : ' style="opacity:.5"'}>
        <input type="checkbox" id="opt-tab" ${midiState.showTab ? "checked" : ""} ${tabAvailable ? "" : "disabled"}>
        Guitar tab
      </label>
      <label>
        <input type="checkbox" id="opt-score" ${midiState.showScore ? "checked" : ""}>
        Standard notation
      </label>`;
    const optTab = opts.querySelector("#opt-tab");
    const optScore = opts.querySelector("#opt-score");
    if (optTab) optTab.onchange = () => setMidiStave("tab", optTab.checked);
    if (optScore) optScore.onchange = () => setMidiStave("score", optScore.checked);
  }

  function setMidiStave(which, on) {
    if (which === "tab") midiState.showTab = on; else midiState.showScore = on;
    if (!midiState.showTab && !midiState.showScore) {
      if (which === "tab") midiState.showScore = true; else midiState.showTab = true;
    }
    const data = (window.THEBAG_SCORES || {})[midiState.songId];
    if (data) { renderMidiTrackBar(data); renderMidiTrack(data); }
  }

  function selectMidiTrack(i) {
    const data = (window.THEBAG_SCORES || {})[midiState.songId];
    if (!data) return;
    midiState.trackIndex = i;
    const track = data.tracks[i];
    if (track && track.kind !== "guitar" && track.kind !== "bass") midiState.showScore = true;
    renderMidiTrackBar(data);
    renderMidiTrack(data);
  }

  function mountNotations() {
    mountedNotations.forEach(api => { try { api.destroy(); } catch (e) {} });
    mountedNotations = [];
    if (!window.alphaTab || window.THEBAG_OFFLINE) return;
    document.querySelectorAll(".notation-surface[data-notation-key]").forEach(el => {
      const src = notationSources[el.dataset.notationKey];
      if (!src) return;
      el.textContent = src;
      try {
        mountedNotations.push(new alphaTab.AlphaTabApi(el, {
          core: { fontDirectory: "vendor/alphatab/font/" },
          tex: true
        }));
      } catch (e) {
        el.textContent = "(notation failed to render)";
      }
    });
  }

  /* ---------- Songsterr Index ---------- */
  const SS = window.THEBAG_SONGSTERR || { fetched: "", songs: [] };
  const SS_KINDS = [["guitar", "G"], ["bass", "B"], ["drums", "D"], ["keys", "K"], ["vocals", "V"], ["other", "O"]];
  const ssFmt = new Intl.NumberFormat("en-US");
  for (const t of SS.songs) {
    t.kinds = {};
    for (const tr of t.tracks) t.kinds[tr.k] = (t.kinds[tr.k] || 0) + 1;
    t.tunings = [...new Set(t.tracks.map(tr => tr.t).filter(Boolean))];
    t.norm = normTitle(t.title);
  }
  function songsterrLinks(s) {
    const band = bandName(s);
    const find = title => SS.songs.find(t => t.band === band && t.norm === normTitle(title));
    const parts = s.title.split(/\s*[>\/]\s*/).filter(Boolean);
    const hits = [];
    const whole = find(s.title);
    if (whole) hits.push({ label: "Songsterr", url: whole.url });
    else if (parts.length > 1) {
      for (const p of parts) {
        const t = find(p);
        if (t) hits.push({ label: "Songsterr: " + t.title, url: t.url });
      }
    }
    return hits;
  }

  let ssQ = "", ssBand = "All", ssInst = "", ssAlt = false, ssSort = "views", ssShown = 150;
  function renderSongsterr() {
    document.title = "Songsterr | theBag";
    topbar.innerHTML = `<h1>Songsterr</h1><span class="sl-idx">${ssFmt.format(SS.songs.length)}</span>`;
    const counts = {};
    for (const t of SS.songs) counts[t.band] = (counts[t.band] || 0) + 1;
    const bands = Object.keys(counts).sort();
    app.innerHTML = `
      <div class="container">
        <div class="filter-bar">
          <div class="search-box">
            <label class="visually-hidden" for="ss-search">Search Songsterr tabs</label>
            <input type="search" id="ss-search" placeholder="Search Songsterr tabs…" value="${esc(ssQ)}">
          </div>
          <label class="visually-hidden" for="ss-band">Band</label>
          <select id="ss-band">
            <option value="All" ${ssBand === "All" ? "selected" : ""}>All bands</option>
            ${bands.map(b => `<option value="${esc(b)}" ${ssBand === b ? "selected" : ""}>${esc(b)} (${counts[b]})</option>`).join("")}
          </select>
        </div>
        <div class="ssopts">
          <label>Track
            <select id="ss-inst">
              ${[["", "Any"], ["guitar", "Guitar"], ["bass", "Bass"], ["drums", "Drums"], ["keys", "Keys"], ["vocals", "Vocals"]]
                .map(([v, l]) => `<option value="${v}" ${ssInst === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
          </label>
          <label>Sort
            <select id="ss-sort">
              ${[["views", "Most viewed"], ["az", "Title A–Z"], ["tracks", "Most tracks"]]
                .map(([v, l]) => `<option value="${v}" ${ssSort === v ? "selected" : ""}>${l}</option>`).join("")}
            </select>
          </label>
          <label><input type="checkbox" id="ss-alt" ${ssAlt ? "checked" : ""}> Alt tunings</label>
        </div>
        <div id="sslist"></div>
      </div>`;

    app.querySelector("#ss-search").oninput = (e) => { ssQ = e.target.value; ssShown = 150; renderSongsterrList(); };
    app.querySelector("#ss-band").onchange = (e) => { ssBand = e.target.value; ssShown = 150; renderSongsterrList(); };
    app.querySelector("#ss-inst").onchange = (e) => { ssInst = e.target.value; ssShown = 150; renderSongsterrList(); };
    app.querySelector("#ss-sort").onchange = (e) => { ssSort = e.target.value; ssShown = 150; renderSongsterrList(); };
    app.querySelector("#ss-alt").onchange = (e) => { ssAlt = e.target.checked; ssShown = 150; renderSongsterrList(); };
    renderSongsterrList();
  }

  function ssFiltered() {
    const terms = ssQ.toLowerCase().split(/\s+/).filter(Boolean);
    let out = SS.songs.filter(t =>
      (ssBand === "All" || t.band === ssBand) &&
      (!ssInst || t.kinds[ssInst]) &&
      (!ssAlt || t.tunings.length) &&
      terms.every(w => t.title.toLowerCase().includes(w)));
    if (ssSort === "az") out = out.slice().sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true, sensitivity: "base" }) || b.views - a.views);
    else if (ssSort === "tracks") out = out.slice().sort((a, b) => b.tracks.length - a.tracks.length || b.views - a.views);
    return out;
  }

  function renderSongsterrList() {
    const all = ssFiltered(), vis = all.slice(0, ssShown);
    const rows = vis.map(t => {
      const trk = SS_KINDS.filter(([k]) => t.kinds[k]).map(([k, l]) => {
        const names = t.tracks.filter(tr => tr.k === k).map(tr => tr.n ? `${tr.i} (${tr.n})` : tr.i);
        return `<span class="sstrk ${k}" title="${esc(names.join("\n"))}">${l}${t.kinds[k] > 1 ? "×" + t.kinds[k] : ""}</span>`;
      }).join("");
      return `<li><a class="ssrow" href="${esc(t.url)}" target="_blank" rel="noopener">
        <div class="sl-grow">
          <div class="song-row-title">${esc(t.title)}</div>
          <div class="song-row-sub" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
            <span>${esc(t.band)}</span>${trk}
            ${t.tunings.map(x => `<span class="tag-quiet">${esc(x)}</span>`).join("")}
          </div>
        </div>
        <div class="ssviews">${ssFmt.format(t.views)}</div>
        ${ico("external", 15)}
      </a></li>`;
    }).join("");

    const host = document.getElementById("sslist");
    host.innerHTML =
      `<div class="list-meta"><span>${ssFmt.format(all.length)} tabs</span><span>Views</span></div>` +
      (rows ? `<ul class="list-reset">${rows}</ul>` : `<div class="empty">${SS.songs.length ? "No tabs match." : "songsterr-index.js missing."}</div>`) +
      (all.length > vis.length ? `<button type="button" class="btn ssmore" id="ss-more">Show ${ssFmt.format(Math.min(150, all.length - vis.length))} more</button>` : "");
    const moreBtn = host.querySelector("#ss-more");
    if (moreBtn) moreBtn.onclick = () => { ssShown += 150; renderSongsterrList(); };
  }

  /* ---------- Setlists & View/Edit Modes ---------- */
  let setlistEdit = false;

  function setlistLyricsStats(sl) {
    const uniqIds = [...new Set(setSongs(sl).map(x => x.id))];
    const missing = uniqIds.filter(id => {
      const s = getSong(id);
      return s && songStats(s).missingLyrics;
    });
    return { total: uniqIds.length, ready: uniqIds.length - missing.length, missingIds: missing };
  }

  function renderSetlists() {
    setlistEdit = false;
    document.title = "Setlists | theBag";
    topbar.innerHTML = `
      <h1>Setlists</h1>
      <div class="topbar-actions">
        <button type="button" class="btn small ghost" id="btn-paste-set">Quick Paste</button>
        <button type="button" class="btn small primary" id="btn-new-set">${ico("plus", 15)} New</button>
      </div>`;
    topbar.querySelector("#btn-paste-set").onclick = () => openQuickSetlistModal();
    topbar.querySelector("#btn-new-set").onclick = async () => {
      const name = await askPrompt({ title: "New Setlist", label: "Setlist name", initial: "Set " + (setlists.length + 1), okLabel: "Create" });
      if (!name) return;
      const sl = { id: "show-" + slugify(name) + "-" + uid().slice(0, 4), name, songIds: ["hdr:Set I"] };
      setlists.unshift(sl);
      saveSetlists();
      setlistEdit = true;
      go({ view: "setlist", id: sl.id });
    };

    if (!setlists.length) {
      app.innerHTML = `<div class="container"><div class="empty">No setlists yet.</div></div>`;
      return;
    }

    app.innerHTML = `<div class="container"><ul class="list-reset">${setlists.map(sl => {
      const n = setSongs(sl).length;
      const lr = setlistLyricsStats(sl);
      return `<li class="sl-row">
        <div class="sl-grow">
          <button type="button" class="sl-title-btn" data-open-set="${esc(sl.id)}">${esc(sl.name)}</button>
          <div class="sl-sub">${n} song${n === 1 ? "" : "s"} &middot; ${lr.ready}/${lr.total} with lyrics</div>
        </div>
        <button type="button" class="btn small primary" ${n ? "" : "disabled"} data-play-set="${esc(sl.id)}">
          ${ico("play", 13)} Play
        </button>
      </li>`;
    }).join("")}</ul></div>`;

    app.querySelectorAll("[data-open-set]").forEach(b => {
      b.onclick = () => { setlistEdit = false; go({ view: "setlist", id: b.dataset.openSet }); };
    });
    app.querySelectorAll("[data-play-set]").forEach(b => {
      b.onclick = () => startShow(b.dataset.playSet, 0);
    });
  }

  function formatSetlistAsText(sl) {
    const lines = [sl.name];
    let curLine = [];
    const flush = () => {
      if (!curLine.length) return;
      lines[lines.length - 1] += curLine.join(", ");
      curLine = [];
    };
    let buf = "";
    for (const raw of sl.songIds) {
      const it = itemInfo(raw);
      if (it.type === "header") {
        if (buf) { curLine.push(buf); buf = ""; }
        flush();
        lines.push(it.label + ": ");
      } else {
        const s = getSong(it.id);
        const title = s ? s.title : it.id;
        if (it.segue) buf += title + " > ";
        else { curLine.push(buf + title); buf = ""; }
      }
    }
    if (buf) curLine.push(buf.replace(/ > $/, ""));
    flush();
    return lines.join("\n");
  }

  function openSetlistNotesModal(sl, startEdit) {
    let editing = !!startEdit;
    function drawModal() {
      const title = sl.notesLabel || "Setlist Notes";
      openModal({
        title,
        closedby: editing ? "closerequest" : "any",
        bodyHTML: editing ? `
          <label for="sl-notes-label" style="display:block;font-weight:600;margin-bottom:4px">Link label</label>
          <input type="text" id="sl-notes-label" value="${esc(sl.notesLabel || "Notes")}" style="margin-bottom:10px">
          <label for="sl-notes-text" style="display:block;font-weight:600;margin-bottom:4px">Notes</label>
          <textarea id="sl-notes-text" rows="14" autofocus>${esc(sl.notes || "")}</textarea>` : `
          <pre class="setlist-notes-pre">${esc(sl.notes || "No notes yet.")}</pre>`,
        footHTML: editing ? `
          <button type="button" class="btn" id="sln-cancel">Cancel</button>
          <button type="button" class="btn primary" id="sln-save">Save notes</button>` : `
          <button type="button" class="btn" id="sln-copy">Copy</button>
          <button type="button" class="btn" id="sln-edit">Edit</button>
          <button type="button" class="btn primary" id="sln-done" autofocus>Done</button>`,
        onMount(m) {
          if (editing) {
            m.querySelector("#sln-cancel").onclick = () => { editing = false; if (sl.notes) drawModal(); else m.close(); };
            m.querySelector("#sln-save").onclick = () => {
              sl.notesLabel = m.querySelector("#sl-notes-label").value.trim() || "Notes";
              sl.notes = m.querySelector("#sl-notes-text").value;
              saveSetlists();
              showToast("Saved setlist notes");
              m.close();
              render();
            };
          } else {
            m.querySelector("#sln-copy").onclick = async () => {
              try { await navigator.clipboard.writeText(sl.notes || ""); showToast("Copied notes"); }
              catch (e) { showToast("Copy failed", true); }
            };
            m.querySelector("#sln-edit").onclick = () => { editing = true; drawModal(); };
            m.querySelector("#sln-done").onclick = () => m.close();
          }
        }
      });
    }
    drawModal();
  }

  function renderSetlist(id) {
    const sl = setlists.find(x => x.id === id);
    if (!sl) return go({ view: "setlists" });
    document.title = `${sl.name} | theBag`;
    const lr = setlistLyricsStats(sl);
    const totalSongs = setSongs(sl).length;

    topbar.innerHTML = `
      <button type="button" class="iconbtn ghost" id="btn-sl-back" aria-label="Back to setlists">${ico("back", 20)}</button>
      <h1>${esc(sl.name)}</h1>
      <div class="topbar-actions">
        <button type="button" class="btn small ${setlistEdit ? "primary" : ""}" id="btn-sl-edit">${setlistEdit ? "Done" : "Edit"}</button>
        ${setlistEdit ? "" : `<button type="button" class="btn small primary" ${totalSongs ? "" : "disabled"} id="btn-sl-play">${ico("play", 13)} Play</button>`}
      </div>`;

    topbar.querySelector("#btn-sl-back").onclick = () => go({ view: "setlists" });
    topbar.querySelector("#btn-sl-edit").onclick = () => { setlistEdit = !setlistEdit; renderSetlist(id); };
    const playTop = topbar.querySelector("#btn-sl-play");
    if (playTop) playTop.onclick = () => startShow(id, 0);

    let songNo = 0;
    app.innerHTML = `<div class="container">
      ${setlistEdit ? `
        <div class="editbar" style="margin-top:0">
          <button type="button" class="btn small primary" id="btn-sl-add">${ico("plus", 14)} Songs</button>
          <button type="button" class="btn small" id="btn-sl-break">+ Set break</button>
          <button type="button" class="btn small" id="btn-sl-edit-notes">${esc(sl.notesLabel || "Notes")}</button>
          <button type="button" class="btn small" id="btn-sl-rename">Rename</button>
          <button type="button" class="btn small" id="btn-sl-copy">Copy text</button>
          <button type="button" class="btn small" id="btn-sl-dup">Duplicate</button>
          ${window.THEBAG_OFFLINE ? "" : `<button type="button" class="btn small" id="btn-sl-sync">Save to repo</button>`}
          <button type="button" class="btn small danger" id="btn-sl-del">Delete</button>
        </div>` : `
        <div class="set-subhead">
          <span>${totalSongs} song${totalSongs === 1 ? "" : "s"}${lr.missingIds.length ? ` &middot; ${lr.missingIds.length} missing lyrics` : " &middot; all lyrics ready"}</span>
          <div class="set-subhead-actions">
            ${sl.notes ? `<button type="button" class="btn small ghost" id="btn-sl-notes" style="color:var(--accent)">${esc(sl.notesLabel || "Notes")}</button>` : ""}
            ${lr.missingIds.length ? `<button type="button" class="btn small ghost" id="btn-fill-missing" style="color:var(--accent)">Fill lyrics</button>` : ""}
          </div>
        </div>`}

      <ol class="sl-list" id="setlist-items" role="list">
        ${sl.songIds.map((raw, i) => {
          const it = itemInfo(raw);
          const upDis = i === 0 ? "disabled" : "";
          const dnDis = i === sl.songIds.length - 1 ? "disabled" : "";
          if (it.type === "header") {
            return `
              <li class="sl-row header" data-idx="${i}" data-label="${esc(it.label)}">
                ${setlistEdit ? `<button type="button" class="drag-handle" aria-label="Reorder ${esc(it.label)}">${ico("grip", 16)}</button>` : ""}
                <div class="sl-grow"><div class="t">${esc(it.label)}</div></div>
                ${setlistEdit ? `<div class="sl-ctl">
                  <button type="button" class="iconbtn ghost" ${upDis} data-move="-1" aria-label="Move ${esc(it.label)} up">${ico("up", 16)}</button>
                  <button type="button" class="iconbtn ghost" ${dnDis} data-move="1" aria-label="Move ${esc(it.label)} down">${ico("down", 16)}</button>
                  <button type="button" class="iconbtn ghost" data-remove aria-label="Remove ${esc(it.label)}">${ico("x", 16)}</button>
                </div>` : ""}
              </li>`;
          }
          const s = getSong(it.id);
          const idxNum = songNo++;
          const title = s ? s.title : "(missing song)";
          const k = s ? shortKey(s.key, transposeMap[s.id] || 0) : "";
          return `
            <li class="sl-row" data-idx="${i}" data-label="${esc(title)}">
              ${setlistEdit ? `<button type="button" class="drag-handle" aria-label="Reorder ${esc(title)}">${ico("grip", 16)}</button>` : ""}
              <span class="sl-idx">${idxNum + 1}</span>
              <div class="sl-grow">
                <button type="button" class="sl-title-btn" data-view-song="${esc(it.id)}">
                  ${esc(title)}${it.segue ? ' <span class="segue" aria-label="segues into next">&rsaquo;</span>' : ""}
                </button>
              </div>
              ${!setlistEdit ? `
                ${k ? `<span class="key-tag">${esc(k)}</span>` : ""}
                <button type="button" class="iconbtn ghost" data-play-from="${idxNum}" aria-label="Start show at ${esc(title)}">${ico("play", 14)}</button>` : `
                <div class="sl-ctl">
                  <button type="button" class="iconbtn ghost" aria-pressed="${it.segue}" data-segue aria-label="Toggle segue after ${esc(title)}">${ico("chevron", 16)}</button>
                  <button type="button" class="iconbtn ghost" ${upDis} data-move="-1" aria-label="Move ${esc(title)} up">${ico("up", 16)}</button>
                  <button type="button" class="iconbtn ghost" ${dnDis} data-move="1" aria-label="Move ${esc(title)} down">${ico("down", 16)}</button>
                  <button type="button" class="iconbtn ghost" data-remove aria-label="Remove ${esc(title)}">${ico("x", 16)}</button>
                </div>`}
            </li>`;
        }).join("")}
      </ol>
      ${sl.songIds.length ? "" : `<div class="empty">Empty setlist. Tap Edit to add songs.</div>`}
    </div>`;

    const notesBtn = app.querySelector("#btn-sl-notes");
    if (notesBtn) notesBtn.onclick = () => openSetlistNotesModal(sl, false);
    const fillBtn = app.querySelector("#btn-fill-missing");
    if (fillBtn) fillBtn.onclick = () => openSmartLyricsModal(lr.missingIds[0], () => renderSetlist(id), { ids: lr.missingIds, pos: 0 });

    if (setlistEdit) {
      app.querySelector("#btn-sl-add").onclick = () => openSetlistPicker(sl);
      app.querySelector("#btn-sl-break").onclick = async () => {
        const label = await askPrompt({ title: "Add Set Break", label: "Header label", initial: "Set II" });
        if (label) { sl.songIds.push("hdr:" + label); saveSetlists(); renderSetlist(id); }
      };
      app.querySelector("#btn-sl-edit-notes").onclick = () => openSetlistNotesModal(sl, true);
      app.querySelector("#btn-sl-rename").onclick = async () => {
        const name = await askPrompt({ title: "Rename Setlist", label: "Setlist name", initial: sl.name });
        if (name) { sl.name = name; saveSetlists(); renderSetlist(id); }
      };
      app.querySelector("#btn-sl-copy").onclick = async () => {
        try { await navigator.clipboard.writeText(formatSetlistAsText(sl)); showToast("Copied setlist text"); }
        catch (e) { showToast("Copy failed", true); }
      };
      app.querySelector("#btn-sl-dup").onclick = () => {
        const copy = { id: "show-" + uid(), name: sl.name + " (copy)", songIds: sl.songIds.slice() };
        setlists.unshift(copy);
        saveSetlists();
        go({ view: "setlist", id: copy.id });
      };
      const syncBtn = app.querySelector("#btn-sl-sync");
      if (syncBtn) syncBtn.onclick = () => saveSetlistsToRepo();
      app.querySelector("#btn-sl-del").onclick = async () => {
        const ok = await askConfirm({ title: "Delete setlist?", message: `Delete "${sl.name}"?`, confirmLabel: "Delete", danger: true });
        if (!ok) return;
        setlists = setlists.filter(x => x.id !== id);
        saveSetlists();
        go({ view: "setlists" });
      };
    }

    const listEl = document.getElementById("setlist-items");
    listEl.querySelectorAll("[data-view-song]").forEach(b => {
      b.onclick = () => go({ view: "song", id: b.dataset.viewSong, fromSetlist: id });
    });
    listEl.querySelectorAll("[data-play-from]").forEach(b => {
      b.onclick = () => startShow(id, parseInt(b.dataset.playFrom, 10));
    });
    listEl.querySelectorAll("[data-segue]").forEach(b => {
      b.onclick = () => {
        const i = parseInt(b.closest("li").dataset.idx, 10);
        const raw = sl.songIds[i];
        sl.songIds[i] = raw.endsWith(">") ? raw.slice(0, -1) : raw + ">";
        saveSetlists();
        renderSetlist(id);
      };
    });
    listEl.querySelectorAll("[data-remove]").forEach(b => {
      b.onclick = () => {
        const i = parseInt(b.closest("li").dataset.idx, 10);
        sl.songIds.splice(i, 1);
        saveSetlists();
        renderSetlist(id);
      };
    });
    listEl.querySelectorAll("[data-move]").forEach(b => {
      b.onclick = () => {
        const li = b.closest("li");
        const i = parseInt(li.dataset.idx, 10);
        const d = parseInt(b.dataset.move, 10);
        const j = i + d;
        if (j < 0 || j >= sl.songIds.length) return;
        const label = li.dataset.label;
        [sl.songIds[i], sl.songIds[j]] = [sl.songIds[j], sl.songIds[i]];
        saveSetlists();
        renderSetlist(id);
        const movedRow = document.querySelector(`#setlist-items li[data-idx="${j}"]`);
        if (movedRow) {
          const preferBtn = movedRow.querySelector(`[data-move="${d}"]`);
          const altBtn = movedRow.querySelector(`[data-move="${-d}"]`);
          const targetBtn = (preferBtn && !preferBtn.disabled) ? preferBtn : altBtn;
          if (targetBtn) targetBtn.focus({ preventScroll: true });
          movedRow.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
        announce(`Moved ${label} to position ${j + 1} of ${sl.songIds.length}`);
      };
    });

    if (setlistEdit) enableSetlistDragAndDrop(listEl, sl, () => renderSetlist(id));
  }

  /* Accessible pointer drag-and-drop */
  function enableSetlistDragAndDrop(container, sl, onReordered) {
    if (!container || !sl.songIds.length) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let activeDrag = null;

    function getItems() { return [...container.children].filter(el => el.matches("li.sl-row")); }

    function moveNodeAtomic(item, refNode) {
      if ("moveBefore" in Element.prototype) container.moveBefore(item, refNode);
      else if (refNode) refNode.before(item);
      else container.append(item);
    }

    function computeDropRef(clientY) {
      const items = getItems();
      const cRect = container.getBoundingClientRect();
      const clampedY = Math.max(cRect.top, Math.min(cRect.bottom, clientY));
      const yInContainer = clampedY - cRect.top - container.clientTop + container.scrollTop;
      for (const sibling of items) {
        const mid = sibling.offsetTop + sibling.offsetHeight / 2;
        if (yInContainer < mid) return sibling;
      }
      return null;
    }

    function updateDropMarker(dragged, refNode) {
      if (!refNode && dragged === getItems().at(-1)) { container.removeAttribute("data-drop"); return; }
      if (refNode === dragged || refNode === dragged.nextElementSibling) { container.removeAttribute("data-drop"); return; }
      const items = getItems();
      let y;
      const cRect = container.getBoundingClientRect();
      if (refNode) {
        const prev = refNode.previousElementSibling;
        const rNext = refNode.getBoundingClientRect();
        y = prev ? (prev.getBoundingClientRect().bottom + rNext.top) / 2 : rNext.top - 2;
      } else {
        y = items.at(-1).getBoundingClientRect().bottom + 2;
      }
      container.setAttribute("data-drop", "");
      container.style.setProperty("--drop-x", cRect.left + "px");
      container.style.setProperty("--drop-y", y + "px");
      container.style.setProperty("--drop-w", cRect.width + "px");
    }

    container.querySelectorAll(".drag-handle").forEach(handle => {
      handle.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || activeDrag) return;
        const item = handle.closest("li.sl-row");
        if (!item) return;
        e.preventDefault();
        item.getAnimations().forEach(a => a.finish());
        const rect = item.getBoundingClientRect();
        activeDrag = {
          item, handle, pointerId: e.pointerId, startY: e.clientY, lastY: e.clientY,
          startScrollTop: app.scrollTop, origNext: item.nextElementSibling, refNode: item.nextElementSibling, rafId: 0
        };
        document.documentElement.classList.add("is-dragging-list");
        item.classList.add("is-dragging");
        try { handle.setPointerCapture(e.pointerId); } catch (err) {}

        const stepScroll = () => {
          if (!activeDrag) return;
          const aRect = app.getBoundingClientRect();
          const zone = Math.min(rect.height, aRect.height / 3);
          let dy = 0;
          if (activeDrag.lastY < aRect.top + zone) dy = -Math.min(18, ((aRect.top + zone - activeDrag.lastY) / zone) * 14);
          else if (activeDrag.lastY > aRect.bottom - zone) dy = Math.min(18, ((activeDrag.lastY - (aRect.bottom - zone)) / zone) * 14);
          if (dy) {
            app.scrollTop += dy;
            activeDrag.item.style.translate = `0px ${(activeDrag.lastY - activeDrag.startY) + (app.scrollTop - activeDrag.startScrollTop)}px`;
            activeDrag.refNode = computeDropRef(activeDrag.lastY);
            updateDropMarker(activeDrag.item, activeDrag.refNode);
          }
          activeDrag.rafId = requestAnimationFrame(stepScroll);
        };
        activeDrag.rafId = requestAnimationFrame(stepScroll);
      });
    });

    const onPointerMove = (e) => {
      if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
      activeDrag.lastY = e.clientY;
      activeDrag.item.style.translate = `0px ${(e.clientY - activeDrag.startY) + (app.scrollTop - activeDrag.startScrollTop)}px`;
      activeDrag.refNode = computeDropRef(e.clientY);
      updateDropMarker(activeDrag.item, activeDrag.refNode);
    };

    const cleanupDrag = (commit) => {
      if (!activeDrag) return;
      const d = activeDrag;
      activeDrag = null;
      cancelAnimationFrame(d.rafId);
      document.documentElement.classList.remove("is-dragging-list");
      container.removeAttribute("data-drop");
      container.style.removeProperty("--drop-x");
      container.style.removeProperty("--drop-y");
      container.style.removeProperty("--drop-w");

      if (commit && d.refNode !== d.origNext && d.refNode !== d.item) {
        const beforeRects = new Map(getItems().map(el => [el, el.getBoundingClientRect()]));
        d.item.style.translate = "";
        moveNodeAtomic(d.item, d.refNode);
        sl.songIds = getItems().map(el => sl.songIds[parseInt(el.dataset.idx, 10)]);
        saveSetlists();
        const newIdx = getItems().indexOf(d.item);

        if (!reducedMotion) {
          for (const el of getItems()) {
            const oldR = beforeRects.get(el), newR = el.getBoundingClientRect();
            if (oldR && (oldR.top !== newR.top || oldR.left !== newR.left)) {
              el.animate([{ translate: `${oldR.left - newR.left}px ${oldR.top - newR.top}px` }, { translate: "0px 0px" }], { duration: 180, easing: "ease-out" });
            }
          }
        }
        d.item.classList.remove("is-dragging");
        announce(`Moved ${d.item.dataset.label} to position ${newIdx + 1}`);
        setTimeout(() => onReordered(), reducedMotion ? 0 : 190);
      } else {
        d.item.style.translate = "";
        d.item.classList.remove("is-dragging");
        if (!commit) announce(`Cancelled reordering ${d.item.dataset.label}`);
      }
    };

    const onPointerEnd = (e) => { if (activeDrag && e.pointerId === activeDrag.pointerId) cleanupDrag(e.type === "pointerup"); };
    const onLostCapture = (e) => { if (activeDrag && e.target === activeDrag.handle) cleanupDrag(false); };
    const onKeyDown = (e) => { if (activeDrag && e.key === "Escape") { e.preventDefault(); cleanupDrag(false); } };

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerEnd);
    document.addEventListener("pointercancel", onPointerEnd);
    container.addEventListener("lostpointercapture", onLostCapture);
    document.addEventListener("keydown", onKeyDown);
  }

  /* ---------- Searchable Setlist Picker & Quick Paste ---------- */
  function openSetlistPicker(sl) {
    let q = "", bFilter = "All";
    const songs = allSongs();
    const bands = allBands();

    openModal({
      title: `Add to “${sl.name}”`,
      closedby: "any",
      bodyHTML: `
        <div class="filter-bar" style="margin-bottom:10px">
          <div class="search-box">
            <label class="visually-hidden" for="pick-search">Search songs</label>
            <input type="search" id="pick-search" autofocus placeholder="Search songs…">
          </div>
          <label class="visually-hidden" for="pick-band">Band</label>
          <select id="pick-band">
            <option value="All">All bands</option>
            ${bands.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join("")}
          </select>
        </div>
        <ul class="list-reset" id="pick-list"></ul>`,
      footHTML: `<button type="button" class="btn primary" id="pick-done">Done</button>`,
      onMount(m) {
        const listEl = m.querySelector("#pick-list");
        const searchEl = m.querySelector("#pick-search");
        function draw() {
          const ql = q.toLowerCase().trim();
          const hits = songs.filter(s =>
            (bFilter === "All" || bandName(s) === bFilter) &&
            (!ql || s.title.toLowerCase().includes(ql) || (s.aliases || []).some(a => a.toLowerCase().includes(ql)))
          ).slice(0, 120);
          listEl.innerHTML = hits.map(s => {
            const count = setSongs(sl).filter(x => x.id === s.id).length;
            return `<li class="sl-row">
              <div class="sl-grow">
                <div class="song-row-title">${esc(s.title)}</div>
                <div class="song-row-sub">${esc(bandName(s))}${s.key ? " · " + esc(shortKey(s.key)) : ""}</div>
              </div>
              <button type="button" class="btn small ${count ? "" : "primary"}" data-pick-add="${esc(s.id)}">
                ${count ? `+ (${count})` : "+ Add"}
              </button>
            </li>`;
          }).join("") || `<li class="empty">No matching songs.</li>`;
          listEl.querySelectorAll("[data-pick-add]").forEach(btn => {
            btn.onclick = () => { sl.songIds.push(btn.dataset.pickAdd); saveSetlists(); draw(); announce("Added song"); };
          });
        }
        searchEl.oninput = () => { q = searchEl.value; draw(); };
        m.querySelector("#pick-band").onchange = (e) => { bFilter = e.target.value; draw(); };
        m.querySelector("#pick-done").onclick = () => m.close();
        m.addEventListener("close", () => renderSetlist(sl.id), { once: true });
        draw();
      }
    });
  }

  function openQuickSetlistModal() {
    let parsed = [];
    const songs = allSongs();
    openModal({
      title: "Quick-Paste Setlist",
      closedby: "closerequest",
      bodyHTML: `
        <label for="qs-name" style="display:block;font-weight:600;margin-bottom:4px">Setlist name</label>
        <input type="text" id="qs-name" autofocus placeholder="e.g. 11/28/2026 Bobby's Shorts">
        <label for="qs-raw" style="display:block;font-weight:600;margin:10px 0 4px">Paste setlist</label>
        <textarea id="qs-raw" rows="7" placeholder="Set I: Bertha, Althea > Jack Straw, ...&#10;Set II: Deal, Scarlet Begonias > Fire on the Mountain&#10;E: Sugaree"></textarea>
        <div id="qs-preview" style="margin-top:12px"></div>`,
      footHTML: `
        <button type="button" class="btn" id="qs-cancel">Cancel</button>
        <button type="button" class="btn primary" id="qs-create" disabled>Create Setlist</button>`,
      onMount(m) {
        const nameEl = m.querySelector("#qs-name");
        const rawEl = m.querySelector("#qs-raw");
        const prevEl = m.querySelector("#qs-preview");
        const createBtn = m.querySelector("#qs-create");

        function update() {
          parsed = parseSetlistText(rawEl.value, songs);
          createBtn.disabled = !parsed.some(x => x.type === "song");
          if (!parsed.length) { prevEl.innerHTML = ""; return; }
          prevEl.innerHTML = parsed.map((it, idx) => {
            if (it.type === "header") return `<div class="drawer-hdr">${esc(it.label)}</div>`;
            if (it.song) {
              return `<div style="display:flex;align-items:center;gap:6px;font-size:14px;padding:3px 0">
                <span style="color:var(--ok)">${ico("check", 14)}</span>
                <span>${esc(it.song.title)}${it.segue ? " &rsaquo;" : ""}</span>
              </div>`;
            }
            return `<div style="font-size:14px;padding:3px 0">
              <label><input type="checkbox" checked data-stub="${idx}"> Create stub: <strong>${esc(it.rawTitle)}</strong>${it.segue ? " &rsaquo;" : ""}</label>
            </div>`;
          }).join("");
        }

        rawEl.oninput = update;
        m.querySelector("#qs-cancel").onclick = () => m.close();
        createBtn.onclick = () => {
          const name = nameEl.value.trim() || "New Show";
          const songIds = [];
          parsed.forEach((it, idx) => {
            if (it.type === "header") { songIds.push("hdr:" + it.label); return; }
            let sid = it.song ? it.song.id : null;
            if (!sid) {
              const cb = prevEl.querySelector(`[data-stub="${idx}"]`);
              if (cb && cb.checked) {
                sid = "custom-" + slugify(it.rawTitle);
                if (!getSong(sid)) saveOverride({ id: sid, title: it.rawTitle, band: "Grateful Dead", key: "", tempo: null, feel: "", notes: "", sections: [{ label: "Verse", chords: "", lyrics: "" }] });
              }
            }
            if (sid) songIds.push(sid + (it.segue ? ">" : ""));
          });
          const sl = { id: "show-" + slugify(name) + "-" + uid().slice(0, 4), name, songIds };
          setlists.unshift(sl);
          saveSetlists();
          m.close();
          showToast(`Created "${name}"`);
          go({ view: "setlist", id: sl.id });
        };
      }
    });
  }

  /* ---------- Show Mode & Swipeable Navigation Drawer ---------- */
  let show = null;
  let wakeLock = null;
  let scrollRaf = null;
  let lastFrameTs = 0;
  let scrollAcc = 0;

  async function acquireWakeLock() {
    try { if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen"); } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => {
    if (show && document.visibilityState === "visible") acquireWakeLock();
  });

  function startShow(setlistId, idx) {
    show = { setlistId, idx };
    acquireWakeLock();
    go({ view: "show" });
  }
  function exitShow() {
    stopAutoScroll();
    stopBpmPulse();
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    const slId = show ? show.setlistId : null;
    show = null;
    go(slId ? { view: "setlist", id: slId } : { view: "setlists" });
  }
  function showJump(d) {
    if (!show) return;
    const sl = setlists.find(x => x.id === show.setlistId);
    const n = show.idx + d;
    if (!sl || n < 0 || n >= setSongs(sl).length) return;
    show.idx = n;
    stopAutoScroll();
    render();
  }
  function stopAutoScroll() {
    if (scrollRaf) { cancelAnimationFrame(scrollRaf); scrollRaf = null; }
    lastFrameTs = 0; scrollAcc = 0;
    const b = document.getElementById("scrollbtn");
    if (b) { b.setAttribute("aria-pressed", "false"); b.innerHTML = ico("play", 16); }
  }
  function toggleAutoScroll() {
    if (scrollRaf) return stopAutoScroll();
    const body = document.getElementById("showbody");
    const btn = document.getElementById("scrollbtn");
    if (!body || !btn) return;
    btn.setAttribute("aria-pressed", "true");
    btn.innerHTML = ico("pause", 16);
    lastFrameTs = performance.now();
    const step = (ts) => {
      if (!scrollRaf) return;
      const dt = Math.min(0.1, (ts - lastFrameTs) / 1000);
      lastFrameTs = ts;
      const speed = LS.get("thebag.scrollspeed", 3);
      scrollAcc += speed * 6.5 * dt;
      if (scrollAcc >= 1) {
        const px = Math.floor(scrollAcc);
        body.scrollTop += px;
        scrollAcc -= px;
      }
      if (body.scrollTop + body.clientHeight >= body.scrollHeight - 2) { stopAutoScroll(); return; }
      scrollRaf = requestAnimationFrame(step);
    };
    scrollRaf = requestAnimationFrame(step);
  }

  const drawerEl = document.getElementById("show-drawer");
  const drawerScroller = drawerEl.querySelector(".Drawer-scroller");
  const drawerSheet = drawerEl.querySelector(".Drawer-sheet");
  const drawerCloseBtn = document.getElementById("drawer-close");
  const drawerBody = document.getElementById("drawer-body");

  if (!CSS.supports("animation-timeline: scroll()")) {
    drawerScroller.addEventListener("scroll", () => {
      const ratio = Math.max(0, Math.min(1, 1 - drawerScroller.scrollLeft / Math.max(1, drawerSheet.offsetWidth)));
      drawerEl.style.setProperty("--drawer-backdrop", String(ratio));
    });
  }
  const visibleThreshold = 1 / Math.max(1, window.innerWidth);
  const drawerObserver = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    const openBtn = document.getElementById("drawer-open");
    if (entry.intersectionRatio < visibleThreshold && drawerEl.open) {
      drawerEl.close();
      if (openBtn) openBtn.setAttribute("aria-expanded", "false");
    } else if (entry.intersectionRatio >= 0.99 && drawerEl.open) {
      if (openBtn) openBtn.setAttribute("aria-expanded", "true");
    }
  }, { root: drawerEl, threshold: [visibleThreshold, 1] });
  drawerObserver.observe(drawerSheet);

  async function openDrawer() {
    drawerEl.showModal();
    if (!CSS.supports("scroll-initial-target", "nearest")) {
      drawerScroller.scrollTo({ left: drawerScroller.offsetWidth, behavior: "instant" });
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    drawerScroller.scrollTo({ left: 0, behavior: "auto" });
  }
  function closeDrawer() {
    if (!drawerEl.open) return;
    drawerScroller.scrollTo({ left: drawerScroller.offsetWidth, behavior: "auto" });
  }
  drawerCloseBtn.addEventListener("click", closeDrawer);
  drawerEl.addEventListener("click", (e) => { if (!drawerSheet.contains(e.target)) closeDrawer(); });
  drawerEl.addEventListener("cancel", (e) => { if (e.cancelable) { e.preventDefault(); closeDrawer(); } });

  function currentSetLabel(sl, songIdx) {
    let seenSongs = 0, lastHdr = "";
    for (const raw of sl.songIds) {
      const it = itemInfo(raw);
      if (it.type === "header") lastHdr = it.label;
      else { if (seenSongs === songIdx) return lastHdr; seenSongs++; }
    }
    return lastHdr;
  }

  function renderShow() {
    const sl = setlists.find(x => x.id === show.setlistId);
    const songs = sl ? setSongs(sl) : [];
    if (!songs.length) return exitShow();
    show.idx = Math.min(show.idx, songs.length - 1);
    const cur = songs[show.idx];
    const s = getSong(cur.id);
    const nextItem = songs[show.idx + 1] || null;
    const nextSong = nextItem ? getSong(nextItem.id) : null;
    const setLbl = currentSetLabel(sl, show.idx);
    const semi = s ? (transposeMap[s.id] || 0) : 0;

    document.title = `Show: ${s ? s.title : sl.name} | theBag`;
    topbar.innerHTML = "";

    let songNo = 0;
    const notesRow = sl.notes
      ? `<button type="button" class="drawer-item" id="drawer-notes-btn" style="color:var(--accent)">
           <span style="flex:1">${esc(sl.notesLabel || "Setlist notes")}</span>
         </button>`
      : "";
    drawerBody.innerHTML = notesRow + sl.songIds.map(raw => {
      const it = itemInfo(raw);
      if (it.type === "header") return `<div class="drawer-hdr">${esc(it.label)}</div>`;
      const t = getSong(it.id);
      const i = songNo++;
      const k = t ? shortKey(t.key, transposeMap[t.id] || 0) : "";
      return `<button type="button" class="drawer-item ${i === show.idx ? "cur" : ""}" data-drawer-idx="${i}">
        <span class="sl-idx">${i + 1}</span>
        <span style="flex:1">${t ? esc(t.title) : "(missing)"}${it.segue ? ' <span class="segue">&rsaquo;</span>' : ""}</span>
        ${k ? `<span class="key-tag">${esc(k)}</span>` : ""}
      </button>`;
    }).join("");
    document.getElementById("drawer-title").textContent = sl.name;
    const dNotesBtn = drawerBody.querySelector("#drawer-notes-btn");
    if (dNotesBtn) dNotesBtn.onclick = () => { closeDrawer(); openSetlistNotesModal(sl, false); };
    drawerBody.querySelectorAll("[data-drawer-idx]").forEach(b => {
      b.onclick = () => { show.idx = parseInt(b.dataset.drawerIdx, 10); stopAutoScroll(); closeDrawer(); render(); };
    });

    app.innerHTML = `
      <div class="show">
        <div class="showbar">
          <button type="button" class="iconbtn ghost" id="drawer-open" aria-label="Open setlist drawer" aria-expanded="false" aria-controls="show-drawer">${ico("menu", 20)}</button>
          <span class="pos">${setLbl ? esc(setLbl) + " · " : ""}${show.idx + 1}/${songs.length}</span>
          <h1 class="title">${s ? esc(s.title) : "(missing)"}${cur.segue ? ' <span class="segue">&rsaquo;</span>' : ""}</h1>
          ${s ? `
            <div class="transpose-box" role="group" aria-label="Transpose key">
              <button type="button" class="iconbtn ghost" id="show-tr-down" aria-label="Transpose down">${ico("minus", 14)}</button>
              <span class="transpose-val">${esc(shortKey(s.key, semi) || (semi > 0 ? "+" + semi : String(semi)))}</span>
              <button type="button" class="iconbtn ghost" id="show-tr-up" aria-label="Transpose up">${ico("plus", 14)}</button>
            </div>` : ""}
          <button type="button" class="iconbtn ghost" id="show-fs-down" aria-label="Decrease font size">A&#8722;</button>
          <button type="button" class="iconbtn ghost" id="show-fs-up" aria-label="Increase font size">A+</button>
          <button type="button" class="iconbtn ghost" id="show-prefs" aria-label="Display settings">${ico("sliders", 17)}</button>
          <button type="button" class="iconbtn ghost" id="show-exit" aria-label="Exit show mode">${ico("x", 18)}</button>
        </div>

        <div class="showbody" id="showbody">
          <div class="song ${stagePrefs.cols2 ? "cols-2" : ""}">
            ${s ? songReadHTML(s, { midi: false, show: true }) : `<div class="empty">Song missing from bag</div>`}
            ${nextSong ? `
              <button type="button" class="upnext-card ${cur.segue ? "segue-next" : ""}" id="btn-upnext">
                <span><strong>${cur.segue ? "Segue &rsaquo;" : "Up next:"}</strong> ${esc(nextSong.title)}</span>
                <span class="key-tag">${esc(shortKey(nextSong.key, transposeMap[nextSong.id] || 0))}</span>
              </button>` : `<div class="sl-sub" style="margin-top:24px">End of setlist</div>`}
          </div>
        </div>

        <div class="showfoot">
          <button type="button" class="btn navbtn" id="show-prev" ${show.idx === 0 ? "disabled" : ""}>${ico("back", 16)} Prev</button>
          <button type="button" class="iconbtn" id="scrollbtn" aria-pressed="false" aria-label="Toggle auto-scroll" style="width:48px;height:46px">${ico("play", 16)}</button>
          <label class="visually-hidden" for="scroll-speed">Auto-scroll speed</label>
          <input id="scroll-speed" class="scrollspeed" type="range" min="1" max="10" value="${LS.get("thebag.scrollspeed", 3)}">
          <button type="button" class="btn navbtn ${cur.segue ? "primary" : ""}" id="show-next" ${show.idx === songs.length - 1 ? "disabled" : ""}>
            ${cur.segue ? "Segue" : "Next"} ${ico("chevron", 16)}
          </button>
        </div>
      </div>`;

    app.querySelector("#drawer-open").onclick = openDrawer;
    app.querySelector("#show-exit").onclick = exitShow;
    app.querySelector("#show-fs-down").onclick = () => bumpFont(-2);
    app.querySelector("#show-fs-up").onclick = () => bumpFont(2);
    app.querySelector("#show-prefs").onclick = () => openDisplayModal(s);
    if (s) {
      app.querySelector("#show-tr-down").onclick = () => bumpTranspose(s.id, -1);
      app.querySelector("#show-tr-up").onclick = () => bumpTranspose(s.id, 1);
      wireSongViewControls(app, s, true);
    }
    app.querySelector("#show-prev").onclick = () => showJump(-1);
    app.querySelector("#show-next").onclick = () => showJump(1);
    app.querySelector("#scrollbtn").onclick = toggleAutoScroll;
    app.querySelector("#scroll-speed").oninput = (e) => LS.set("thebag.scrollspeed", parseInt(e.target.value, 10));
    const upnext = app.querySelector("#btn-upnext");
    if (upnext) upnext.onclick = () => showJump(1);

    const bodyEl = document.getElementById("showbody");
    bodyEl.addEventListener("wheel", () => { if (scrollRaf) stopAutoScroll(); }, { passive: true });
    bodyEl.addEventListener("touchstart", () => { if (scrollRaf) stopAutoScroll(); }, { passive: true });
  }

  function openDisplayModal(s) {
    const scheme = getSchemePref();
    openModal({
      title: "Display Options",
      closedby: "any",
      bodyHTML: `
        <div class="editbar" style="margin-top:0">
          ${[
            ["showChords", "Chords"],
            ["showLyrics", "Lyrics"],
            ["showTabs", "Tabs"],
            ["showNotes", "Notes"],
            ["cols2", "2-Column"],
            ["bpmPulse", "BPM Pulse"]
          ].map(([k, lbl]) => `
            <button type="button" class="pill" aria-pressed="${!!stagePrefs[k]}" data-st-pref="${k}">${lbl}</button>
          `).join("")}
        </div>
        <div style="margin-top:12px">
          <div style="font-weight:700;font-size:13px;margin-bottom:8px">Theme</div>
          <div class="radio-group" role="radiogroup" aria-label="Theme">
            ${[
              ["system", `System (${currentSystemScheme()})`],
              ["dark", "Dark (Stage)"],
              ["light", "Light (Paper)"]
            ].map(([val, lbl]) => `
              <label><input type="radio" name="st-theme" value="${val}" ${scheme === val ? "checked" : ""}> ${lbl}</label>
            `).join("")}
          </div>
        </div>
        ${route.view === "show" ? `<p class="help-hint" style="margin-top:12px">Shortcuts: Left/Right song · Up/Down scroll · Space auto-scroll · [ / ] transpose · m drawer</p>` : ""}
        ${s ? `<div style="margin-top:12px"><button type="button" class="btn small" id="st-add-lyrics">+ Add / Edit lyrics for ${esc(s.title)}</button></div>` : ""}`,
      footHTML: `<button type="button" class="btn primary" id="st-done">Done</button>`,
      onMount(m) {
        m.querySelectorAll("[data-st-pref]").forEach(btn => {
          btn.onclick = () => {
            const k = btn.dataset.stPref;
            stagePrefs[k] = !stagePrefs[k];
            LS.set("thebag.stagePrefs", stagePrefs);
            btn.setAttribute("aria-pressed", String(stagePrefs[k]));
            render();
          };
        });
        m.querySelectorAll('input[name="st-theme"]').forEach(r => {
          r.onchange = () => { if (r.checked) setSchemePref(r.value); };
        });
        const lyrBtn = m.querySelector("#st-add-lyrics");
        if (lyrBtn && s) lyrBtn.onclick = () => { m.close(); openSmartLyricsModal(s.id, () => render()); };
        m.querySelector("#st-done").onclick = () => m.close();
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (route.view !== "show" || !show) return;
    if (modal.open || drawerEl.open) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const bodyEl = document.getElementById("showbody");
    const sl = setlists.find(x => x.id === show.setlistId);
    const songs = sl ? setSongs(sl) : [];
    const curSong = songs[show.idx] ? getSong(songs[show.idx].id) : null;

    if (e.key === "ArrowRight") { e.preventDefault(); showJump(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); showJump(-1); }
    else if (e.key === "PageDown" || e.key === "ArrowDown") {
      e.preventDefault();
      if (bodyEl) bodyEl.scrollBy({ top: bodyEl.clientHeight * 0.6, behavior: "smooth" });
    } else if (e.key === "PageUp" || e.key === "ArrowUp") {
      e.preventDefault();
      if (bodyEl) bodyEl.scrollBy({ top: -bodyEl.clientHeight * 0.6, behavior: "smooth" });
    } else if (e.key === " ") { e.preventDefault(); toggleAutoScroll(); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); bumpFont(2); }
    else if (e.key === "-") { e.preventDefault(); bumpFont(-2); }
    else if (e.key === "]" && curSong) { e.preventDefault(); bumpTranspose(curSong.id, 1); }
    else if (e.key === "[" && curSong) { e.preventDefault(); bumpTranspose(curSong.id, -1); }
    else if (e.key === "0" && curSong) { e.preventDefault(); delete transposeMap[curSong.id]; LS.set("thebag.transpose", transposeMap); render(); }
    else if (e.key.toLowerCase() === "m") { e.preventDefault(); openDrawer(); }
    else if (e.key === "Escape") { e.preventDefault(); exitShow(); }
  });

  /* ---------- Repo Sync, Offline Bundle & Backup/Restore ---------- */
  const LYRICS_HEADER = `/* ============================================================
   theBag \u2014 lyrics
   ============================================================ */
`;
  const CUSTOM_HEADER = `/* ============================================================
   theBag \u2014 user-owned custom & edited songs
   ============================================================ */
`;
  const SETLISTS_HEADER = `/* ============================================================
   theBag \u2014 shipped setlists
   ============================================================ */
`;

  function collectAllLyrics() {
    const out = {};
    for (const s of allSongs()) {
      const per = {};
      for (const sec of (s.sections || [])) {
        if (sec.lyrics && sec.lyrics.trim()) per[sec.label] = sec.lyrics;
      }
      if (Object.keys(per).length) out[s.id] = per;
    }
    return out;
  }

  function downloadFile(filename, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type || "text/javascript" }));
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function postOrDownload(endpoint, filename, text, successMsg) {
    if (!window.THEBAG_OFFLINE && location.protocol !== "file:") {
      try {
        const res = await fetch(endpoint, { method: "POST", body: text });
        if (res && res.ok) {
          serverOnline = true;
          showToast(successMsg);
          return true;
        }
      } catch (e) {}
    }
    downloadFile(filename, text);
    showToast(`Downloaded ${filename}`);
    return false;
  }

  async function saveLyricsToRepo() {
    const lyricsObj = collectAllLyrics();
    const text = LYRICS_HEADER + "window.THEBAG_LYRICS = " + JSON.stringify(lyricsObj, null, 2) + ";\n";
    const ok = await postOrDownload("api/lyrics", "lyrics.js", text,
      `Saved lyrics (${Object.keys(lyricsObj).length} songs) & rebuilt offline bundle`);
    if (ok) {
      window.THEBAG_LYRICS = lyricsObj;
      let touched = false;
      for (const id in lyricsObj) {
        const ov = overrides[id];
        if (!ov || !ov.sections) continue;
        for (const sec of ov.sections) {
          if (sec.lyrics && lyricsObj[id][sec.label] === sec.lyrics) { sec.lyrics = ""; touched = true; }
        }
        const base = baseSongs.find(b => b.id === id);
        if (base && JSON.stringify(ov) === JSON.stringify(base)) { delete overrides[id]; touched = true; }
      }
      if (touched) LS.set("thebag.overrides", overrides);
    }
    return ok;
  }

  async function saveCustomSongsToRepo() {
    const customMap = new Map(customRepoSongs().map(s => [s.id, s]));
    for (const id in overrides) {
      const ov = JSON.parse(JSON.stringify(overrides[id]));
      if (ov.sections) ov.sections = ov.sections.map(sec => Object.assign({}, sec, { lyrics: "" }));
      customMap.set(id, ov);
    }
    const list = [...customMap.values()];
    const text = CUSTOM_HEADER + "window.THEBAG_CUSTOM_SONGS = " + JSON.stringify(list, null, 2) + ";\n";
    const ok = await postOrDownload("api/custom-songs", "songs-custom.js", text,
      `Saved ${list.length} custom chart(s) & rebuilt offline bundle`);
    if (ok) window.THEBAG_CUSTOM_SONGS = list;
    return ok;
  }

  async function saveSetlistsToRepo() {
    const text = SETLISTS_HEADER + "window.THEBAG_SETLISTS = " + JSON.stringify(setlists, null, 2) + ";\n";
    const ok = await postOrDownload("api/setlists", "setlists.js", text,
      `Saved ${setlists.length} setlist(s) & rebuilt offline bundle`);
    if (ok) window.THEBAG_SETLISTS = JSON.parse(JSON.stringify(setlists));
    return ok;
  }

  function exportData() {
    const mergedOverrides = {};
    const repoLyrics = window.THEBAG_LYRICS || {};
    for (const s of customRepoSongs()) mergedOverrides[s.id] = withRepoLyrics(s);
    for (const s of baseSongs) {
      if (repoLyrics[s.id] && !mergedOverrides[s.id]) {
        mergedOverrides[s.id] = withRepoLyrics(s);
      }
    }
    for (const id in overrides) mergedOverrides[id] = withRepoLyrics(overrides[id]);
    const payload = JSON.stringify({ overrides: mergedOverrides, setlists, transposeMap, stagePrefs }, null, 2);
    downloadFile("thebag-backup.json", payload, "application/json");
    showToast("Downloaded thebag-backup.json");
  }

  async function openSettingsModal() {
    await checkServer();
    const scheme = getSchemePref();
    const isOffline = !!window.THEBAG_OFFLINE;
    openModal({
      title: "Settings & Sync",
      closedby: "any",
      bodyHTML: `
        <div style="margin-bottom:18px">
          <div style="font-weight:700;font-size:13px;margin-bottom:8px">Appearance</div>
          <div class="radio-group" role="radiogroup" aria-label="Color scheme">
            ${[
              ["system", `System (${currentSystemScheme()})`],
              ["dark", "Dark (Stage)"],
              ["light", "Light (Paper)"]
            ].map(([val, lbl]) => `
              <label><input type="radio" name="cfg-theme" value="${val}" ${scheme === val ? "checked" : ""}> ${lbl}</label>
            `).join("")}
          </div>
        </div>

        ${isOffline ? `
          <div style="margin-bottom:18px">
            <div style="font-weight:700;font-size:13px;margin-bottom:4px">Offline Mode</div>
            <p class="help-hint" style="margin:0">
              Running from the standalone offline bundle. Edits and setlists save in this browser; export a JSON backup below to transfer between devices.
            </p>
          </div>` : `
          <div style="margin-bottom:18px">
            <div style="font-weight:700;font-size:13px;margin-bottom:4px">Repo Sync &amp; Offline Bundle</div>
            <p class="help-hint" style="margin:0 0 10px">
              ${serverOnline ? "Connected to local repo server — syncing updates the repo and rebuilds theBag-offline.html." : "Static mode — sync buttons download .js files."}
            </p>
            <div class="editbar" style="margin:0">
              <button type="button" class="btn small primary" id="cfg-sync-all">Sync All &amp; Rebuild Offline</button>
              <button type="button" class="btn small" id="cfg-sync-lyr">lyrics.js</button>
              <button type="button" class="btn small" id="cfg-sync-cust">songs-custom.js</button>
              <button type="button" class="btn small" id="cfg-sync-set">setlists.js</button>
            </div>
          </div>`}

        <div>
          <div style="font-weight:700;font-size:13px;margin-bottom:8px">Backup &amp; Restore</div>
          <div class="editbar" style="margin:0">
            <button type="button" class="btn small" id="cfg-export">Download JSON</button>
            <label for="cfg-restore" class="btn small" style="cursor:pointer">Restore / Merge JSON</label>
            <input type="file" id="cfg-restore" accept=".json" class="visually-hidden">
          </div>
        </div>`,
      footHTML: `<button type="button" class="btn primary" id="cfg-close">Done</button>`,
      onMount(m) {
        m.querySelectorAll('input[name="cfg-theme"]').forEach(r => {
          r.onchange = () => { if (r.checked) setSchemePref(r.value); };
        });
        if (!isOffline) {
          m.querySelector("#cfg-sync-lyr").onclick = saveLyricsToRepo;
          m.querySelector("#cfg-sync-cust").onclick = saveCustomSongsToRepo;
          m.querySelector("#cfg-sync-set").onclick = saveSetlistsToRepo;
          m.querySelector("#cfg-sync-all").onclick = async () => {
            await saveLyricsToRepo();
            await saveCustomSongsToRepo();
            await saveSetlistsToRepo();
            render();
          };
        }
        m.querySelector("#cfg-export").onclick = exportData;
        m.querySelector("#cfg-restore").onchange = (e) => {
          const f = e.target.files[0];
          if (!f) return;
          const r = new FileReader();
          r.onload = () => {
            try {
              const data = JSON.parse(String(r.result || "{}"));
              let songCount = 0;
              let slCount = 0;
              if (data.overrides && typeof data.overrides === "object") {
                songCount = Object.keys(data.overrides).length;
                Object.assign(overrides, data.overrides);
                LS.set("thebag.overrides", overrides);
              }
              if (Array.isArray(data.setlists)) {
                slCount = data.setlists.length;
                for (const sl of data.setlists) {
                  const idx = setlists.findIndex(x => x.id === sl.id);
                  if (idx >= 0) setlists[idx] = sl; else setlists.push(sl);
                }
                saveSetlists();
              }
              if (data.transposeMap && typeof data.transposeMap === "object") {
                Object.assign(transposeMap, data.transposeMap);
                LS.set("thebag.transpose", transposeMap);
              }
              if (data.stagePrefs && typeof data.stagePrefs === "object") {
                Object.assign(stagePrefs, data.stagePrefs);
                LS.set("thebag.stage", stagePrefs);
              }
              showToast(songCount || slCount ? `Merged ${songCount} song(s) and ${slCount} setlist(s)` : "Backup merged");
              m.close();
              render();
            } catch (err) {
              showToast("Invalid JSON backup", true);
            }
          };
          r.readAsText(f);
        };
        m.querySelector("#cfg-close").onclick = () => m.close();
      }
    });
  }

  if (!window.THEBAG_OFFLINE && "serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  render();
})();
