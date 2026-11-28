/* ============================================================
   theBag — shipped song charts
   Chords/structure verified against rukind, Ultimate Guitar,
   and other tab archives (July 2026). Lyrics fields are left
   empty on purpose — paste yours in via Edit; they save to
   localStorage without touching this file.
   ============================================================ */
window.THEBAG_SONGS = [

{
  id: "china-rider",
  title: "China Cat Sunflower > I Know You Rider",
  key: "G > D",
  tempo: 112,
  feel: "Bright, bouncy China Cat into a driving folk-rock Rider (~124)",
  notes: "China Cat rides the descending G double-stop riff (Mixolydian F-natural color) with Weir's high harmonized answer. After the solo, the band shifts the intro figure up to E and jams there; A→B7 cadences give way to a long D7 vamp ('Feelin' Groovy' lilt) — heard first as V of G, it flips into the new tonic. The G–Bm–A–D walk-up lands the downbeat of Rider and the tempo kicks up.",
  // Auto-transcribed (MuScriptor) from archive.org gd73-02-15.sbd.hall.1580.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "China Cat > I Know You Rider — auto-transcribed", source: "media/ChinaRider.mid" },
  sections: [
    { label: "China: Intro", lyrics: "",
      chords: "G | G | G | G\nG | G | G | G",
      note: "Riff vamp — Garcia's descending G double-stops, Weir's chiming answer up at the 7th–9th fret." },
    { label: "China: Verse 1", lyrics: "",
      chords: "G | G | G | G\nG | G | G | G\nD | C | D | (G)",
      note: "Whole verse on the riff vamp; D–C–D cadence caps it." },
    { label: "China: Verse 2", lyrics: "",
      chords: "G | G | G | G\nG | G | G | G\nD | C | D | (G)" },
    { label: "China: Solo", lyrics: "",
      chords: "G (riff vamp) x8\nC | D7 | G",
      note: "Solo over the verse vamp; C–D7–G re-plants G before the modulation (or resolve to E to launch the jam)." },
    { label: "China: E Jam", lyrics: "",
      chords: "E | E | E | E (vamp)\nA | B7 | E",
      note: "Intro figure transposed up to E; A–B7 cadences reinforce the new key." },
    { label: "SEGUE: Transition Jam", lyrics: "",
      chords: "A | B7 | E  (x2)\nD7 | D7 | D7 | D7  (extended D-Mixolydian vamp)\nG | Bm | A | D",
      note: "The long D7 is the pivot — V of G becomes the new tonic. Walk-up lands bar one of Rider; tempo lifts." },
    { label: "Rider: Verse", lyrics: "",
      chords: "D | C | G | D\nD | C | G | D",
      note: "Every standard verse; three-part harmony from the top." },
    { label: "Rider: Solo Verse", lyrics: "",
      chords: "D | C | G | D\nD | C | G | D  (repeat 2–4x)",
      note: "Solo over the verse changes between vocal verses; often two solo sections." },
    { label: "Rider: Variation Verse", lyrics: "",
      chords: "F | C | F | C\nF | F | D | D",
      note: "The 'headlight' verse — the climax, usually second-to-last, sung full-throat with high fills." },
    { label: "Rider: Ending", lyrics: "",
      chords: "D | C | G | D\nD | C | G | D … D (sustained, band hits)",
      note: "Final verse, big rave-up on D, cold stop. Caps the medley — no segue out." }
  ]
},

{
  id: "sugar-magnolia",
  title: "Sugar Magnolia",
  key: "A (coda in B)",
  tempo: 134,
  feel: "Upbeat driving country-rock, bright backbeat",
  notes: "Classic set-closer/encore. Weir's chiming hammer-on riff over the A–D vamp. Two verse/chorus cycles, extended jam on the A vamp building to a peak, then a near-silent breakdown into the half-time bridge — which modulates up a whole step — before slamming into the Sunshine Daydream coda in B. Sunshine Daydream is sometimes detached and saved for the encore.",
  // Auto-transcribed (MuScriptor) from archive.org gd73-06-10.sbd.hollister.174.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Sugar Magnolia — auto-transcribed", source: "media/SugarMagnolia.mid" },
  sections: [
    { label: "Intro", lyrics: "",
      chords: "A | D | A | D\nA | D | A | D",
      note: "Chimey hammer-on riff over the I–IV vamp." },
    { label: "Verse", lyrics: "",
      chords: "A | D | A | A\nG | E | A | A\nA | C#m | F#m | F#m\nE | D  A | E | A",
      note: "Second couplet dips through the relative minors before cadencing home." },
    { label: "Chorus", lyrics: "",
      chords: "D | G  D | A | A\nD | G  D | E | A" },
    { label: "Jam", lyrics: "",
      chords: "A | D | A | D  (open vamp, A–G–D Mixolydian colors)",
      note: "Builds to a full-band peak, then breaks down to near-silence before the bridge." },
    { label: "Bridge (coda lead-in)", lyrics: "",
      chords: "B | E | B | B\nB | A | E | D | A | B\nA | E | B",
      note: "Half-time out of the breakdown; modulates A up to B." },
    { label: "Sunshine Daydream (coda)", lyrics: "",
      chords: "B | E  B | F# | E  B\nB | E  B | F# | E  B  (repeat, building)\nE | B (final hits)",
      note: "Anthemic rave-up, stacked harmonies, ends on big sustained B chords." }
  ]
},

{
  id: "sunshine-daydream",
  title: "Sunshine Daydream",
  key: "B",
  tempo: 134,
  feel: "Anthemic rave-up — Sugar Mag's coda, detached",
  notes: "Sugar Magnolia's coda played standalone as a set-closer/encore (the classic '72 / 80s move). Either take the half-time bridge lead-in to build into it, or slam straight into the B rave-up. Stacked harmonies, every cycle bigger, ends on huge sustained B hits.",
  // Auto-transcribed (MuScriptor) from archive.org gd76-06-11.sbd.jmason.7824.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Sunshine Daydream — auto-transcribed", source: "media/SunshineDaydream.mid" },
  sections: [
    { label: "Lead-in (optional bridge)", lyrics: "",
      chords: "B | E | B | B\nB | A | E | D | A | B\nA | E | B",
      note: "Half-time build (same as Sugar Mag's bridge); skip if kicking straight in." },
    { label: "Sunshine Daydream", lyrics: "",
      chords: "B | E  B | F# | E  B\nB | E  B | F# | E  B  (repeat, building)",
      note: "Stacked vocals, building intensity each cycle." },
    { label: "Ending", lyrics: "",
      chords: "E | B (final hits)",
      note: "Big sustained B chords, cold stop." }
  ]
},

{
  id: "eyes-of-the-world",
  title: "Eyes of the World",
  key: "E (chorus pivots to G)",
  tempo: 134,
  feel: "Breezy, flowing, samba-tinged major-key groove",
  notes: "Signature ascending Emaj7 arpeggio riff anchors every return to the vamp. Long intro jam, then three verse/chorus cycles separated by open jams. Solo sections widen to a two-chord Emaj7–Bm7 cycle (E Ionian over Emaj7, E Mixolydian/B Dorian over Bm7); the outro broadens to Emaj7–Bm7–A. '73–74 versions are brisk with the 7/8 'Stronger Than Dirt' E-minor coda; later versions wind the vamp down and segue — Eyes almost never ends cold.",
  // Auto-transcribed (MuScriptor) from archive.org gd73-06-10.sbd.hollister.174.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Eyes of the World — auto-transcribed", source: "media/EyesOfTheWorld.mid" },
  sections: [
    { label: "Intro Jam", lyrics: "",
      chords: "Emaj7 | Emaj7 | A | A  (extended vamp)",
      note: "Ascending Emaj7 arpeggio riff; jam at length before verse 1." },
    { label: "Verse", lyrics: "",
      chords: "Emaj7 | A | Emaj7 | Bm7  A\nEmaj7 | A | Emaj7 | Bm7  A\nE7 | E7 | A | A",
      note: "E7 bars add the Mixolydian b7 pushing into the IV." },
    { label: "Pre-Chorus", lyrics: "",
      chords: "A | C#m | B | A\nC#m | B | D | A" },
    { label: "Chorus", lyrics: "",
      chords: "G | C | G | C\nD | C | G | C\nG | C | D | Bm  A",
      note: "Pivot toward G major; closing Bm–A tips back into the Emaj7 groove." },
    { label: "Jam", lyrics: "",
      chords: "Emaj7 | Emaj7 | Bm7 | Bm7  (two-chord vamp, extended)",
      note: "Main solo territory between verse cycles." },
    { label: "Outro Jam", lyrics: "",
      chords: "Emaj7 | Emaj7 | Bm7 | Bm7 | A | A  (repeat)",
      note: "Wind down and segue into the next tune." }
  ]
},

{
  id: "the-other-one",
  title: "The Other One",
  key: "E (Dorian/Mixolydian modal jam)",
  tempo: 170,
  feel: "Surging fast 3/4 (felt in 6/8) — tribal, tom-heavy, big dynamic swells",
  notes: "Launched by Phil's ascending E blues-scale bass run exploding into the full-band E vamp. One-chord modal framework with D and A colors; verses punctuate open-ended jams that drift into space and back. The unison descending E–D–C–A run is the rally signal to bring the band back for a verse. Essentially never ends cold — segues into Stella Blue, Wharf Rat, Morning Dew, or back to drums.",
  // Auto-transcribed (MuScriptor) from archive.org gd87-04-03.sennme80.clark-miller.24898.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "The Other One — auto-transcribed", source: "media/TheOtherOne.mid" },
  sections: [
    { label: "Bass Intro", lyrics: "",
      chords: "E (open vamp)",
      note: "Rumbling ascending E blues run → full-band crash onto the vamp." },
    { label: "Main Jam Vamp", lyrics: "",
      chords: "E | E | E | E  (D and A colors ad lib)",
      note: "E7#9 inversions rocked against D-triad moves; E Dorian/Mixolydian. Open-ended." },
    { label: "Verse", lyrics: "",
      chords: "E | E | E | E\nE | E | E | E",
      note: "Sung over the static vamp with hard band accents on each phrase." },
    { label: "Refrain / Tag", lyrics: "",
      chords: "A | A | E | E",
      note: "Lifts to IV, then the unison descending run (E–D–C–A) dumps back into the vamp." },
    { label: "Jam", lyrics: "",
      chords: "E vamp — free modal, D and A colors, excursions off-tonality",
      note: "Can run 10+ minutes; whisper-quiet space alternating with roaring peaks." }
  ]
},

{
  id: "dark-star",
  title: "Dark Star",
  key: "A Mixolydian",
  tempo: 80,
  feel: "Floating mid-tempo 4/4 — gentle swung eighths, conversational group improv",
  notes: "The flagship jam vehicle. Everything floats over the A–G (I–bVII) vamp; the lyrical dual-guitar main theme bookends each verse and is the structural glue. Jams routinely dissolve the vamp into free/atonal space before re-gathering on the theme. Verse 2 is frequently omitted. Virtually never ends cold — segues into St. Stephen, El Paso, Eyes, Morning Dew, or space.",
  sections: [
    { label: "Intro Vamp", lyrics: "",
      chords: "A | G | A | G  (Em often subs for G)",
      note: "Rolling two-chord I–bVII figure." },
    { label: "Main Theme", lyrics: "",
      chords: "A | G | A | G | A",
      note: "The singable dual-guitar melody arcing through A Mixolydian; played into and out of each verse." },
    { label: "Verse", lyrics: "",
      chords: "A | Em | A | Em\nA | Em | A | Em" },
    { label: "Refrain", lyrics: "",
      chords: "D | Em | D | Em | A",
      note: "Verse-closing couplet; cues the theme reprise. Harmony is deliberately loose here." },
    { label: "Jam", lyrics: "",
      chords: "A | G (or A | Em) vamp, open-ended",
      note: "Whole A Mixolydian mode is home; dissolves into free space and re-forms on the theme." }
  ]
},

{
  id: "ramble-on-rose",
  title: "Ramble On Rose",
  key: "D",
  tempo: 92,
  feel: "Swung ragtime shuffle — honky-tonk bounce, lazy behind-the-beat vocal",
  notes: "Very stable arrangement: intro, V1, V2, chorus, bridge, V3, chorus, solo over the verse changes, bridge, final verse, final chorus with a big ritard ending. The II7 (E7) is the ragtime hook. Ends properly on D — no segue.",
  // 4-part score generated from media/RambleOnRose.mid by scripts/mid2tex.py.
  // Track data lives in media/RambleOnRose.score.js (window.THEBAG_SCORES).
  score: { label: "Ramble On Rose — 4-part score", source: "media/RambleOnRose.mid" },
  sections: [
    { label: "Intro", lyrics: "",
      chords: "D | E7 | F#m | G | D  G | A | D",
      note: "Instrumental pass through the verse cadence, piano-led." },
    { label: "Verse", lyrics: "",
      chords: "D | E7\nF#m | G | D | G  A\nD | E7\nF#m | G | D | G  A",
      note: "Two matched couplets resolving through F#m–G–D to the V." },
    { label: "Chorus", lyrics: "",
      chords: "D | G\nE7 | G  D\nA | D",
      note: "Final chorus stretches the A–D cadence for the cold ending." },
    { label: "Bridge", lyrics: "",
      chords: "Bm | C\nBm | C | G\nBm | C\nD | A | Bm  E7 | A",
      note: "Bm–C vamp; played twice per performance." },
    { label: "Solo", lyrics: "",
      chords: "D | E7 | F#m | G | D | G  A  (verse changes)",
      note: "One pass through the verse form, before the second bridge." }
  ]
},

{
  id: "bird-song",
  title: "Bird Song",
  key: "E / E Mixolydian",
  tempo: 68,
  feel: "Floating, spacious, meditative build-and-release jam",
  notes: "Descending harmonized E-Mixolydian riff (E7 rocking against D) opens, answers every vocal line, and closes the tune. V1, V2, chorus, riff, V3, then a long E7 jam from near-silence to a peak — the chorus climb (B–A–E) is the exit ramp back out. Ends soft on a sustained E. (Early-70s versions were in D — transpose down a whole step.)",
  // Auto-transcribed (MuScriptor) from archive.org gd73-06-10.sbd.hollister.174.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Bird Song — auto-transcribed", source: "media/BirdSong.mid" },
  sections: [
    { label: "Intro / Main Riff", lyrics: "",
      chords: "E7 | D  E7 | D  E7",
      notation: "\\staff{tabs}\n:8 7.6 4.5 5.5 4.4 7.5 5.5 7.4 4.4 | 5.5 7.5 r r r r r r",
      tab: "e|-----------------------------------------------------|\nB|-----------------------------------------------------|\nG|---9--7-9----9--7-9---9---9--7-9----9--7-9---9-------|\nD|---9--7-9----9--7-9---9---9--7-9----9--7-9---9-------|\nA|------------------------7----------------------7-----|\nE|-------------------------------------------------------  (play 4–8x)\n\nMain riff (played 4x in the intro, 2x after each verse):\ne|----------------------------|\nB|----------------------------|\nG|----------------------------|\nD|---------4-------7-4--------|\nA|-----4-5----7--5-----5--7---|\nE|---7------------------------|",
      note: "The signature descending riff — also the answer to every vocal phrase. (E tuning, played from 1977 on; capo/transpose down a whole step for the pre-'74 D versions.) Notation above is the isolated 'Main riff' bar; rhythm is a straight-eighth approximation of the source tab's spacing — the full raw tab below has both the intro fill and the main riff." },
    { label: "Verse", lyrics: "",
      chords: "E7 | E7  (riff answers)\nE7 | E7  (riff answers)\nC | G | D | A | E7",
      note: "Third line is the climbing turnaround bVI–bIII–bVII–IV–I." },
    { label: "Chorus", lyrics: "",
      chords: "C#m | B  A | E | B  A | E | B  A | E\nC#m | B  A | E | B  A | E | B  A | E7",
      note: "Rolling vi–V–IV–I cycle; same cadence rides out of the big jam." },
    { label: "Jam", lyrics: "",
      chords: "E7 vamp (D color ad lib) — E Mixolydian throughout",
      note: "Starts hushed, builds to a full-band peak, resolves through the chorus climb; the riff signals re-entry." },
    { label: "Outro", lyrics: "",
      chords: "E7 | D  E7 | D  E7 | E (let ring)",
      note: "Riff decaying to a soft sustained E." }
  ]
},

{
  id: "alabama-getaway",
  title: "Alabama Getaway",
  key: "A (blues/Mixolydian)",
  tempo: 152,
  feel: "Up-tempo Chuck Berry-style boogie shuffle",
  notes: "Garcia kicks it off solo with a double-stop blues riff on A. The signature move is the C–C–A tag (two hits on the borrowed bIII resolving to A) capping every verse, chorus, and solo pass. Intro, V1, chorus, short solo, V2, chorus, longer solo, V3, then the chorus 3–4x to close. Ends cold on A.",
  // Machine transcription (MuScriptor) of the 1981-03-14 Hartford audience
  // tape, converted by scripts/mid2tex.py. Track data in
  // media/AlabamaGetaway.score.js. Auto-transcribed from a live audience
  // recording — treat as an approximate guide, not an accurate chart.
  score: { label: "Alabama Getaway — 3/14/81 Hartford (auto-transcribed)",
           source: "media/AlabamaGetaway_1981-03-14.mid" },
  sections: [
    { label: "Intro", lyrics: "",
      chords: "A | A | A | A\nE | D | C  C | A",
      note: "Lead riff over the A vamp, E–D–C turnaround into verse 1." },
    { label: "Verse", lyrics: "",
      chords: "A | A | A | A\nE | E | D | C  C  A",
      note: "Two-line couplet, played twice per verse." },
    { label: "Chorus", lyrics: "",
      chords: "A | A | D | D\nE | D | C  C | C  C  A",
      note: "The C–C–A tag is doubled at the end." },
    { label: "Solo", lyrics: "",
      chords: "A | D | E | D | C  C | A  (x2 per pass)",
      note: "Over the chorus changes; A major mixed with A blues." },
    { label: "Outro", lyrics: "",
      chords: "A | A | D | D\nE | D | C  C | C  C  A",
      note: "Chorus repeated 3–4x; cold ending on A." }
  ]
},

{
  id: "cumberland-blues",
  title: "Cumberland Blues",
  key: "G (chorus section in C)",
  tempo: 150,
  feel: "Fast bluegrass/country-boogie two-feel, walking bass",
  notes: "Multi-part mini-suite. Verses vamp on G with busy walking bass; each caps with the three-part-harmony chromatic tag (F#→Bb→B, then Bb–A–Ab down to G). Verse 3 ends C→D to pivot into the C section. Two banjo-roll-style solos over the G vamp are standard. Live versions run hot — faster than the studio take. Ends cold on G with the harmony tag.",
  // Auto-transcribed (MuScriptor) from archive.org gd71-08-06.aud.bertrando.yerys.129.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Cumberland Blues — auto-transcribed", source: "media/CumberlandBlues.mid" },
  sections: [
    { label: "Intro", lyrics: "",
      chords: "G | G | G | G",
      note: "Boogie riff, descending bass pickup into the vamp." },
    { label: "Verse", lyrics: "",
      chords: "G | G | G | G\nG | G | G | G\nF# | Bb | B | Bb  A  Ab  G",
      note: "Last line is the harmony chromatic tag." },
    { label: "Verse 3 (transition)", lyrics: "",
      chords: "G | G | G | G\nG | G | C | D",
      note: "C–D turnaround pivots toward C." },
    { label: "Chorus (C section)", lyrics: "",
      chords: "C | C | F  C | F  C\nC | F | C  Am7  C7 | Em  G",
      note: "Call-and-response vocals on the F–C answers; walks back toward G." },
    { label: "Solo", lyrics: "",
      chords: "G | G | G | G\nG | G | G | G",
      note: "Two solos over the verse vamp; second one longer and hotter." },
    { label: "Final section", lyrics: "",
      chords: "G | C  G | C | C  G | A | D\nC  D | C  G | Am7 | G",
      note: "The A major (II) pushing to D is the lift." },
    { label: "Outro", lyrics: "",
      chords: "F# | Bb | B | Bb  A  Ab  G",
      note: "Chromatic harmony tag reprised; cold ending on G." }
  ]
},

{
  id: "althea",
  title: "Althea",
  key: "Bm / E Mixolydian",
  tempo: 78,
  feel: "Laid-back sixteenth-note groove — funky country saunter",
  notes: "Built on a 4-bar call-and-response riff: Bm–A resolving to A (call), then Bm–A resolving to E with a chromatic G#→B walkup (response). Asus4/A7 passing motion decorates the A bars. Bm sits in the strong metric spot but E7 is home. Intro x2, V1, riff x2, V2, riff x2, V3, riff x2, bridge, main solo over the riff, final verse, outro riff — live endings land on E.",
  // Auto-transcribed (MuScriptor) from archive.org gd86-12-15.nakcm101-dwonk.25263.sbeok.flacf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Althea — auto-transcribed", source: "media/Althea.mid" },
  sections: [
    { label: "Intro", lyrics: "",
      chords: "Bm  A | E  A | Bm  A | E  (x2)",
      note: "Main riff; chromatic walkup G#–A#–B at the end of the response." },
    { label: "Verse (first half)", lyrics: "",
      chords: "Bm  A | E  A | Bm  A | E\nBm  A | E  A | Bm  A | E" },
    { label: "Verse (second half)", lyrics: "",
      chords: "A | C#m | D | A\nC#m | E | Bm  A | E",
      note: "Shifts clearly into A major for four bars, then back to the riff." },
    { label: "Interlude", lyrics: "",
      chords: "Bm  A | E  A | Bm  A | E  (x2)",
      note: "Between each verse; short fills." },
    { label: "Bridge", lyrics: "",
      chords: "D | G | E | E\nD | G | E | Bm  A  E",
      note: "IV–bVII against the E center; once, after verse 3." },
    { label: "Solo", lyrics: "",
      chords: "Bm  A | E  A | Bm  A | E  (several passes)" },
    { label: "Outro", lyrics: "",
      chords: "Bm  A | E  A | Bm  A | E",
      note: "Riff repeats after the final verse; end on E." }
  ]
},

{
  id: "jack-straw",
  title: "Jack Straw",
  key: "E (zones: E7 vamp, F#7 vamp, D section)",
  tempo: 120,
  feel: "Loping country-rock that famously accelerates (~110 up toward 128)",
  notes: "Four harmonic zones cycled rather than verse/chorus: A = split-vocal head in E; B = E7sus4–E7 vamp; C = the same vamp up a whole step (F#7sus4–F#7, the signature lift) released by a D–Bm–A–E walkdown; D = the D-major zone ending in the unison chromatic figure D–G–D–G–F#–F–E with Esus4–E hits. Post-'77 versions insert a building E-Mixolydian jam before the final head. Typical order: A, B, C, D, A, B+C, D, jam, A (partial), ending figure. Ends on massive Esus4–E strums.",
  links: [
    { label: "Jack Straw Solo w/ Tabs (Jacksnax 4Guitar)", url: "https://www.youtube.com/watch?v=wkoHfVGOJho" }
  ],
  // Auto-transcribed (MuScriptor) from archive.org gd77-05-08.sbd.hicks.4982.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Jack Straw — auto-transcribed", source: "media/JackStraw.mid" },
  sections: [
    { label: "A: Head (duet vocals)", lyrics: "",
      chords: "E | F#m | C#m | A\nE | Bm | D  A | E  G#m  D  A\nE | F#m | C#m | A\nE | Bm | D  A | E  B  A  E  E7",
      note: "Opens and closes the song." },
    { label: "B: E vamp", lyrics: "",
      chords: "E7sus4 | E7 | E7sus4 | E7\nE7sus4 | E7 | E7sus4 | E7",
      note: "Rhythmic sus4-to-7 chops." },
    { label: "C: F# vamp", lyrics: "",
      chords: "F#7sus4 | F#7 | F#7sus4 | F#7\nF#7sus4 | F#7 | F#7sus4 | D  Bm  A  E",
      note: "Whole-step lift; the walkdown releases the tension." },
    { label: "D: D section", lyrics: "",
      chords: "D | Bm | A | E\nD | Bm | A | E\nD | Bm | A | E\nD | Bm | A | E  A",
      note: "Last pass runs into the ending figure." },
    { label: "Jam", lyrics: "",
      chords: "E7sus4 | E7 | E7sus4 | E7",
      note: "Post-'77: building E-Mixolydian ensemble jam before the final head." },
    { label: "Ending figure", lyrics: "",
      chords: "D  G | D  G | F#  F | E  Esus4  E  Esus4  E",
      note: "Unison chromatic walkdown with punctuating hits; final chord E." }
  ]
},

{
  id: "big-river",
  title: "Big River",
  key: "A",
  tempo: 240,
  feel: "Breakneck train-beat rockabilly — felt in 2 (~120 cut time)",
  notes: "Johnny Cash cover, Weir first-set staple. One 16-bar form serves verse and chorus alike; the B major (II7) pushing to E7 in bars 7–8 is the signature move. Chorus, V1, chorus, solo, V2, chorus, longer solo (keys trade in later years), V3, final chorus, quick E7–A stinger. Solos mix A major and A blues, Bakersfield style.",
  // Auto-transcribed (MuScriptor) from archive.org gd73-06-10.sbd.hollister.174.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Big River — auto-transcribed", source: "media/BigRiver.mid" },
  sections: [
    { label: "Intro", lyrics: "",
      chords: "A | A | E7 | A",
      note: "Short kickoff lick; sometimes straight in on A." },
    { label: "Verse / Chorus (same 16 bars)", lyrics: "",
      chords: "A | A | A | A\nA | A | B | E7\nA | A | D | D\nA | E7 | A | A",
      note: "Chorus after every verse (unlike Cash's original)." },
    { label: "Solo", lyrics: "",
      chords: "A | A | A | A\nA | A | B | E7\nA | A | D | D\nA | E7 | A | A",
      note: "Two or more passes; first simpler, second busier." },
    { label: "Outro", lyrics: "",
      chords: "A | E7 | A | A",
      note: "Final chorus ends with a quick stinger on A." }
  ]
},

{
  id: "brokedown-palace",
  title: "Brokedown Palace",
  key: "G",
  tempo: 66,
  feel: "Slow hymn-like ballad, three-part harmony",
  notes: "Classic encore/closer. Opens with a sung prologue starting on A (II of G) before settling into the G body. The refrain's B major (III) is the emotional peak, resolving deceptively to C. No solo section — melodic fills throughout. Final refrain line repeats with a ritard, ending softly on G. (Pre-'74 versions a whole step lower.)",
  // Auto-transcribed (MuScriptor) from archive.org gd71-08-06.aud.bertrando.yerys.129.sbeok.shnf;
  // converted by scripts/mid2tex.py. Approximate guide, not a verified chart.
  score: { label: "Brokedown Palace — auto-transcribed", source: "media/BrokedownPalace.mid" },
  sections: [
    { label: "Prologue", lyrics: "",
      chords: "A | Bm | C | G  D\nA | Em | C | D",
      note: "Sung head starting on the II chord; the D sets up the G body." },
    { label: "Verse", lyrics: "",
      chords: "G | C | G  Em | C  G\nG  Bm | C  G | A | C  G",
      note: "The A (II) near the end lifts back into the refrain." },
    { label: "Refrain", lyrics: "",
      chords: "G | B | C | G  A\nG | A | C  G",
      note: "B major (III) is the signature chord — resolves to C, not Em." },
    { label: "Outro", lyrics: "",
      chords: "G | A | C  G | C  G",
      note: "Final refrain line repeated with a ritard; ends soft on G." }
  ]
},

{
  id: "bertha",
  title: "Bertha",
  key: "G",
  tempo: 136,
  feel: "Driving shuffle",
  notes: "G–C–G riff anchors intro, breaks, and outro. Bridge climbs C–C#dim–D–Am before dropping C–G–D–C–Am–C back to G. Cold stop.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "G | C  G | C  G | C  G",
      note: "I–IV–I riff vamp; repeats between verses." },
    { label: "Verse", lyrics: "",
      chords: "G | C  G | C  G | C  G\nC | G | C  G | C  G" },
    { label: "Bridge", lyrics: "",
      chords: "C  C#dim | D  Am | G | C  D\nC | G | D | C\nAm | C | G | C  G | C  G",
      note: "Chromatic climb C–C#dim–D–Am." },
    { label: "Solo", lyrics: "",
      chords: "G | C  G | C  G | C  G\nC | G | C  G | C  G" },
    { label: "Outro", lyrics: "",
      chords: "G | C  G | C  G | G",
      note: "Cold stop on G." }
  ]
},

{
  id: "they-love-each-other",
  title: "They Love Each Other",
  key: "G",
  tempo: 104,
  feel: "Mid-tempo shuffle",
  notes: "Chromatic F7–F#7–G7 walk-up connects phrases. Early '73 versions ran faster (~136 bpm) with the F–C–G bridge.",
  sections: [
    { label: "Intro / Walk", lyrics: "",
      chords: "G | F7  F#7  G7 | G | C  G",
      tab: "E--3--3--3---------------3--3--3--3--3----------------------\nB--3--3--3--10--11--12---3--3--3--5--3----------------------\nG--4--4--4---------------4--4--4--5--4----------------------\nD--5--5--5--10--11--12---5--5--5--5--5----------------------\nA--5--5--5---------------5--5--5--3--5----------------------\nE--3--3--3---------------3--3--3-----3----------------------" },
    { label: "Verse", lyrics: "",
      chords: "G | F7  F#7  G7 | G | C  G\nG | F7  F#7  G7 | G | C  G\nG | C" },
    { label: "Chorus", lyrics: "",
      chords: "G | F7  F#7  G7 | G | C  G\nG | C | G" },
    { label: "Bridge", lyrics: "",
      chords: "F | C | G | F7  F#7  G7\nF | C | G | F7  F#7  G7\nF | C | G | C  G" },
    { label: "Solo", lyrics: "",
      chords: "G | F7  F#7  G7 | G | C  G  (repeat)" },
    { label: "Outro", lyrics: "",
      chords: "G | F7  F#7  G7 | G | C  G | G" }
  ]
},

{
  id: "brown-eyed-women",
  title: "Brown-Eyed Women",
  key: "E",
  tempo: 108,
  feel: "Country-rock groove",
  notes: "Verses start on vi (C#m) and resolve to E. Chorus lifts to Bm–A–E. Ends cleanly on E.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "C#m | E | B | A | E",
      tab: "E-----------------------------------------------------------\nB-----------------------------------------------------------\nG-------4-5-6-6----6^8\\6--4-4---4h6p4-----------------------\nD---4^6--------------------------------6--------------------\nA-----------------------------------------------------------\nE-----------------------------------------------------------\n\nE-----------------------------------------------------4-----\nB-----------------------------------------------------5-----\nG---------------------------------0--1----------------6-----\nD---4\\2--2--2------2--2-----2--4----------------------6-----\nA---------------4---------------------------2-2--3-3--4-----\nE-----------------------------------------------------------" },
    { label: "Verse", lyrics: "",
      chords: "C#m | E | B | A\nC#m | E | A | E\nB | A | E | B\nA | E  C#m | F#m | A  E" },
    { label: "Chorus", lyrics: "",
      chords: "Bm | A | E\nBm | A | E\nC#m  B | A  G#m\nA | E\nF#m | A  E",
      note: "Descending C#m–B–A–G#m turnaround." },
    { label: "Solo", lyrics: "",
      chords: "C#m | E | B | A\nC#m | E | A | E\nB | A | E | B\nA | E  C#m | F#m | A  E" },
    { label: "Outro", lyrics: "",
      chords: "Bm | A | E\nF#m | A | E (ritard)" }
  ]
},

{
  id: "morning-dew",
  title: "Morning Dew",
  key: "D",
  tempo: 66,
  feel: "Slow ballad",
  notes: "Four-bar cycle D–C–G–D followed by F–C–Em–D. Starts sparse and builds dynamics through each solo to a big peak on D.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "D | C | G | D\nD | C | G | D",
      tab: "E----2-|-------|------|------------------|\nB----3-|-------|------|------------------|\nG----2-|-------|------|------------------|\nD----0-|-------|----3-|-------------2--0-|\nA------|-0-2-3-|-3----|-------0--3-------|\nE------|-------|------|-1--3-------------|\n\nE-----------------|-----------------------\nB----------3p1--3-|-------1-------1-------\nG-2p0--2----------|--0h2-----0h2----0h2---\nD-----------------|----------------------0\nA-----------------|-----------------------\nE-----------------|-----------------------" },
    { label: "Verse", lyrics: "",
      chords: "D | C | G | D\nD | C | G | D\nF | C | Em | D\nF | C | Em | D" },
    { label: "Interlude / Riff", lyrics: "",
      chords: "D | C | G | D",
      tab: "E----10p8--10--8---8p7-----7h8--7---------------------------\nB----------------------------------10--8--10----------------\nG-----------------------------------------------------------\nD-----------------------------------------------------------\nA-----------------------------------------------------------\nE-----------------------------------------------------------" },
    { label: "Solo / Walk-Up", lyrics: "",
      chords: "D | C | G | D\nD | C | G | D\nF | C | Em | D\nF | C | Em | D",
      tab: "E---------------------------------------------------8----8--9--10\nB--------------------------------------7---8--8^10----10-------10\nG--------------------------6--7---7^9--------------------------11\nD-0--2--4--5^7--10--7--10--------------------------------------12\nA--------------------------------------------------------------12\nE--------------------------------------------------------------10" },
    { label: "Outro", lyrics: "",
      chords: "D | C | G | D  (repeat, building)\nD (sustained)" }
  ]
},

{
  id: "deal",
  title: "Deal",
  key: "A",
  tempo: 128,
  feel: "Country-rock boogie",
  notes: "Verse walks A–C#7–F#m–E–D7–Adim and A–G#–G–F# into B–D. Chorus rides the A–G–D tag for extended solos. Cold stop on A.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "A | A",
      tab: "E-----------------------------------------------------------\nB-----------------------------------------------------------\nG------------------------2----------------------------------\nD---------------2--2--4----4--2--2--------------------------\nA---4---0--3h4----------------------4-----------------------\nE-----------------------------------------------------------" },
    { label: "Verse", lyrics: "",
      chords: "A | C#7 | F#m  E | D7  Adim\nA | A  G#  G  F# | B | D" },
    { label: "Chorus", lyrics: "",
      chords: "A | C#7 | F#m  E | D7  Adim\nA | G  D | A | G  D  A\nG | D | A" },
    { label: "Solo / Jam", lyrics: "",
      chords: "A | C#7 | F#m  E | D7  Adim\nA | A  G#  G  F# | B | D\nA | G  D | A  (repeat)" },
    { label: "Outro", lyrics: "",
      chords: "G | D | A  (repeat, hard stop on A)" }
  ]
},

{
  id: "scarlet-begonias",
  title: "Scarlet Begonias",
  key: "E",
  tempo: 104,
  feel: "Island shuffle",
  notes: "E–B–A groove with F#–B–A–E bridge. Outro drops onto a B–A Mixolydian vamp to segue into Fire on the Mountain.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "B | E | B | E",
      tab: "E-----7-------------------------------------------------\nB------------------------7-----5----4---5-7---9---9h10--\nG---------9p8------8----------------4-------------------\nD-9-------------9--------------6--------6-9---9---9h11--\nA-------------------------------------------------------\nE-------------------------------------------------------" },
    { label: "Verse", lyrics: "",
      chords: "E | E | B | A\nE | E | B | A\nA | E  B | A | E\nA | E  B | A | E  B",
      tab: "E--------------------------\nB--------------------------\nG--------------------------\nD---------------------6--7-\nA----6h7p6-----9-----------\nE--7-----------------------" },
    { label: "Bridge", lyrics: "",
      chords: "E | F# | A | B\nF#m | B | A | E",
      tab: "           E                        F#\nE---------------------------------------------------------------------\nB---------------------------------------------------------------------\nG---------------------------------------------------------------------\nD--------------------------------2-----------------------4------------\nA-----------------------2-2--4------------------4-4--6----------------\nE------------0----2--4----------------2---4--6------------------------\n\n    A                     B" },
    { label: "Jam / Segue (> Fire)", lyrics: "",
      chords: "E | B | A | E\nB | B | A | A  (transition vamp)",
      tab: "E--------------------------------------------------------\nB--------------------------------------------------------\nG----------------------6----------6---9---8--8-----------\nD----------9--7-----7-----9----7----------------9---7----\nA-----6h9--------9-------------------------------------9-\nE--7-----------------------------------------------------",
      note: "Pivot to B–A vamp for Fire on the Mountain." }
  ]
},

{
  id: "fire-on-the-mountain",
  title: "Fire on the Mountain",
  key: "B",
  tempo: 104,
  feel: "Two-chord funk groove",
  notes: "Unbroken B–A (B Mixolydian) vamp throughout, usually emerging out of Scarlet Begonias.",
  sections: [
    { label: "Intro (Bass & Guitar)", lyrics: "",
      chords: "B | B | A | A  (vamp)",
      tab: "Phil Bass Intro:\nE-----------------------------------------------------------\nB-----------------------------------------------------------\nG-----------------------------------------------------------\nD-------9-9--9---9---9---------7-7--------------------------\nA-----9------------9---------7------------------------------\nE---7----------7-----------5----------5--0--5--7p5--0-------\n\nJerry Guitar Intro:\nE----------------------7--6---------------------------------\nB---7---7\\6--7---9--7--------10--9--10----------------------\nG-----------------------------------------------------------\nD-----------------------------------------------------------\nA-----------------------------------------------------------\nE-----------------------------------------------------------" },
    { label: "Verse", lyrics: "",
      chords: "B | B | A | A  (repeat)" },
    { label: "Chorus", lyrics: "",
      chords: "B | B | A | A  (repeat)" },
    { label: "Jam", lyrics: "",
      chords: "B | A  (B Mixolydian vamp)" },
    { label: "Outro", lyrics: "",
      chords: "B | B | A | A",
      tab: "E---19----18--16--14--11--------------17--16---14----14--16-\nB-------------------------14--12--14--------------17--------\nG-----------------------------------------------------------\nD-----------------------------------------------------------\nA-----------------------------------------------------------\nE-----------------------------------------------------------" }
  ]
},

{
  id: "peggy-o",
  title: "Peggy-O",
  aliases: ["Fennario", "Fennerio"],
  key: "A",
  tempo: 74,
  feel: "Folk ballad",
  notes: "Strophic 16-bar form in A (early '73–'74 in G). No separate chorus; lyrical solos play over the verse changes.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "A | D | A | A" },
    { label: "Verse", lyrics: "",
      chords: "A | D | A | A\nA | F#m | C#m | C#m\nD | A | A | F#m\nA | D | A | A" },
    { label: "Solo", lyrics: "",
      chords: "A | D | A | A\nA | F#m | C#m | C#m\nD | A | A | F#m\nA | D | A | A" },
    { label: "Outro", lyrics: "",
      chords: "A | D | A | A (ritard)" }
  ]
},

{
  id: "sugaree",
  title: "Sugaree",
  key: "E",
  tempo: 84,
  feel: "Slow soul-rock",
  notes: "Built on a B–E pendulum vamp. Usually stretches for two building solos over B–E before ending on E.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "B | E | B | E | B | E | B | E",
      tab: "E---------------------0--0--0--0----------------------------\nB---------------------0--0--0--0----------------------------\nG---------------------1--1--2--1----------------------------\nD---------------------2--2--2--2----------------------------\nA-----2----2-2-0------2--2--2--2----------------------------\nE-2h4----2-------4-2--0--0--0--0----------------------------\n\nE----------------------0--0--0--0---------------------------\nB----------------------0--0--0--0---------------------------\nG----------------------1--1--2--1---------------------------\nD--------4h6-4---------2--2--2--2---------------------------\nA-----2--------6p4--2--2--2--2--2---------------------------\nE-2h4------------------0--0--0--0---------------------------" },
    { label: "Verse", lyrics: "",
      chords: "B | E | B | E\nB | E | B | E\nF#m | C#m | A | E\nB | C#m | A | E" },
    { label: "Chorus", lyrics: "",
      chords: "B | E | C#m | A  E\nB | E | C#m | A  E\nC#m | A  E | B" },
    { label: "Solo / Jam", lyrics: "",
      chords: "B | E  (extended vamp)" },
    { label: "Outro", lyrics: "",
      chords: "C#m | A  E | B | E" }
  ]
}

];

window.THEBAG_SONGS.forEach(s => { if (!s.band) s.band = "Grateful Dead"; });
