/* ============================================================
   theBag — Phish charts
   Verified against Ultimate Guitar and phish.net. Lyrics
   fields left empty on purpose — paste yours in via Edit.
   ============================================================ */
window.THEBAG_SONGS = (window.THEBAG_SONGS || []).concat([

{
  id: "phish-tweezer",
  title: "Tweezer",
  band: "Phish",
  key: "Am (Dorian) — jam ranges A Dorian to D Mixolydian",
  tempo: 92,
  feel: "Syncopated funk-rock groove, laid-back but driving",
  notes: "One of Phish's core open-ended (Type II) jam vehicles. The jam launches from the A7 vamp and modulates via a relative modal shift between A Dorian and D Mixolydian (same note pool as G major); the harmonic center brightens toward D when Mike Gordon leans on the low D. Jams can run 20+ minutes through ambient, dark, funk, and rock peaks before returning to the composed outro or segueing into another song. A related shorter arrangement, Tweezer Reprise, often closes the second set.",
  sections: [
    { label: "Intro / Groove", lyrics: "",
      chords: "A7 | A7 | A7 | A7",
      note: "Establishes the syncopated bass/drum groove underlying verse and jam." },
    { label: "Verse", lyrics: "",
      chords: "A7 | A7 | A7 | A7",
      note: "Vocal delivered over a static A7 vamp." },
    { label: "Chorus", lyrics: "",
      chords: "D7 | D9 | D5 | D9",
      note: "Brighter major-key lift for the chorus hook." },
    { label: "Bridge", lyrics: "",
      chords: "E7 | D | E7 | D | E7 | D | E7 | D",
      note: "Building pre-jam bridge." },
    { label: "Outro Jam", lyrics: "",
      chords: "A7 (vamp) → open modal improv",
      note: "Type-II improvisation modulating between A Dorian and D Mixolydian; builds to a rock peak or dissolves into ambient/segue territory." }
  ]
},

{
  id: "phish-yem",
  title: "You Enjoy Myself",
  band: "Phish",
  key: "G (composed section moves Gm7–C7–F–Bb–Eb–Am7b5–D)",
  tempo: 103,
  feel: "Through-composed fusion/funk intro and head, loose bouncy funk vamp for the vocal jam, hard rock climax",
  notes: "Phish's signature structurally complex composition. After the tightly arranged intro and head, the piece opens into a freeform bass-and-drums duet (historically accompanied by an on-stage trampoline bit), then a wordless call-and-response vocal improvisation vamping on Gm7–C7#9, before a composed rock outro restates the intro material.",
  sections: [
    { label: "Composed Intro", lyrics: "",
      chords: "Arpeggiated unison riff outlining Gm/C tonality",
      tab: "e|--------10-13-10---------------------------10-13-10---------|\nB|------11---------11---------------------11----------11------|\nG|----10----------------10--------------10--------------10----|\nD|-12----------------------12---------12------------------12--|\nA|12h13----------------------------13h12p12------------------------|\nE|------------------------------------------------------------|",
      note: "Rapid interlocking guitar/bass arpeggio figure played in tight unison — one of Phish's hardest-to-execute passages." },
    { label: "Head", lyrics: "",
      chords: "Gm7 | C7 | F | C7\nEb | Bb6(Gm/B) | C7",
      note: "Dense chromatic circle-of-fifths-style progression." },
    { label: "Interlude", lyrics: "",
      chords: "G | Am | Bm | C | Eb | Gm/D",
      note: "Ascending sequence leading into a held vamp." },
    { label: "Bass & Drums Duet", lyrics: "",
      chords: "(no fixed chords — freeform bass/drums duo)",
      note: "Extended improvised rhythm-section duet with no harmonic content." },
    { label: "Vocal Jam", lyrics: "",
      chords: "Gm7 | C7#9 | Gm7 | C7#9  (vamp, open-ended)",
      note: "Wordless call-and-response vocal improvisation over a static two-chord vamp before the band cues the return." },
    { label: "Composed Outro", lyrics: "",
      chords: "G (pedal, ritardando)",
      note: "Restates the intro material and rings out on a sustained G." }
  ]
},

{
  id: "phish-bathtub-gin",
  title: "Bathtub Gin",
  band: "Phish",
  key: "C",
  tempo: 116,
  feel: "Airy, waltzing swing feel over a straight rock backbeat, dreamy and expansive in the jam",
  notes: "The outro jam is a signature Type-II vehicle: after the composed verses and bridge, the band keeps vamping on the C–Gm7/F–Cm7 changes and gradually abandons the form, drifting into major-key, airy, exploratory improvisation that can build to a full-band peak before resolving. A common late-first-set or second-set jam vehicle.",
  sections: [
    { label: "Verse", lyrics: "",
      chords: "C | Gm7 | F | Cm7  (x2 per verse)",
      notation: "\\staff{tabs}\n:4 (1.2 2.4 3.5) (3.2 3.3 3.4 3.6) (10.2 10.3 10.4 8.5) (8.2 8.3 8.4 8.6)",
      tab: "e|------------------------------------------|\nB|---1-----3--------10------8---------------|\nG|---------3--------10------8---------------|\nD|---2-----3--------10------8---------------|\nA|---3-----x---------8------x---------------|\nE|---------3----------------8---------------|",
      note: "Two-chord-pair vamp repeated. Notation above renders the four chord shapes as even quarter-note hits (a reasonable reading of the tab, not a claimed exact strum pattern)." },
    { label: "Bridge", lyrics: "",
      chords: "D | C | Bb | Ab",
      note: "Chromatic descending transition chords." },
    { label: "Chorus", lyrics: "",
      chords: "C | Gm7 | F | Cm7",
      note: "Same vamp as verse, brighter vocal hook." },
    { label: "Outro Jam", lyrics: "",
      chords: "C | Gm7 | F | Cm7  (vamp dissolving into open improv)",
      note: "Open-ended, airy improvisation; classic Type-II jam vehicle." }
  ]
},

{
  id: "phish-harry-hood",
  title: "Harry Hood",
  band: "Phish",
  key: "D",
  tempo: 100,
  feel: "Builds from a soft, contemplative intro to a triumphant, anthemic rock crescendo",
  notes: "Long treasured as an emotional set-closer or show-closer, especially at outdoor summer shows. Structure moves through a minor-tinged verse, a bright D–A–G interlude vamp, a heavy-jam section riding A and E, a stepwise ascending bridge climbing key by half-steps to build tension, and finally the 'Big Jam' — an extended, majestic D–A–G vamp ridden for an open-ended emotional climax before the final resolving line.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "Dm | Am | Dm | Am | F | Em | F | Em",
      note: "Rhodes/piano-led vamp establishing minor tonality before brightening." },
    { label: "Verse", lyrics: "",
      chords: "Dm | Em | Am | Dm | Em | Am | D",
      note: "Vocal moves from minor coloring into D major." },
    { label: "Interlude", lyrics: "",
      chords: "D | A | G | D | A | G | G | Em | F#m | G | Em | A",
      note: "Bright major-key vamp, recurring instrumental hook." },
    { label: "Heavy Jam", lyrics: "",
      chords: "A | E (alternating, extended) | G | F#m | Em | F#m | G | G#",
      note: "Full-band build riding an A/E vamp with rising chromatic movement." },
    { label: "Ascending Bridge", lyrics: "",
      chords: "A | D | E | D | E | D  (x6) | Dbm | Bm | A",
      note: "Modulating call-and-response bridge stepping upward through keys into a heavy-distortion climax." },
    { label: "Big Jam / Outro", lyrics: "",
      chords: "D | A | G  (vamp, open-ended)",
      note: "Signature triumphant closing jam — extended improvisation over the same three chords before the final line." }
  ]
},

{
  id: "phish-chalk-dust-torture",
  title: "Chalk Dust Torture",
  band: "Phish",
  key: "E (live; studio recording a half-step down in Eb)",
  tempo: 90,
  feel: "Hard-driving, straight-eighth rock groove — feels almost double-time despite a moderate tempo",
  notes: "A high-energy rocker often used as a show opener or early-set igniter. The entire song rides a hypnotic two-chord E–A vamp under the verses, breaks, and guitar solo, with the chorus lifting briefly to G–A. The guitar solo is traditionally blues-in-E before a composed end-of-solo lead line. Historically a tight, non-improvisational rocker, though occasionally stretched into extended jams in more recent tours.",
  sections: [
    { label: "Intro / Main Riff", lyrics: "",
      chords: "E | A  (x8) | E | A  (x2)",
      tab: "e|--------0--------0-----0--|-----0--0-----------------|\nB|--------0--------0-----2--|-----2--2-----------------|\nG|--------0--H1----1-----2--|-----2--2-----------------|\nD|--------0--------0-----2--|-----2--2-----------------|\nA|--------2--------2-----0--|-----0--0-----------------|\nE|--0-----------0-----------|-----------0--3^-0--3^-0--|",
      note: "Syncopated pickup riff leads into the main hammer-on riff, played over the E–A vamp." },
    { label: "Verse", lyrics: "",
      chords: "E | A | E | A",
      note: "Vocal delivered over the same driving vamp." },
    { label: "Break", lyrics: "",
      chords: "E | A  (x2)" },
    { label: "Chorus", lyrics: "",
      chords: "G | A | G | E | G | A | G | A | G | A | E | A",
      note: "Chorus brightens briefly to G before returning to E–A." },
    { label: "Guitar Solo", lyrics: "",
      chords: "E | A  (extended, blues in E)",
      note: "Traditionally improvised over the E blues scale, building into a composed end-of-solo lead line." },
    { label: "Outro", lyrics: "",
      chords: "E | A | E | A | E | A | E | A" }
  ]
},

{
  id: "phish-mikes-weekapaug",
  title: "Mike's Song > Weekapaug Groove",
  band: "Phish",
  key: "Mike's Song: F#m; Weekapaug Groove: D",
  tempo: 100,
  feel: "Mike's Song: driving, heavy riff-rock with a dark minor-key edge; Weekapaug: bright, syncopated funk-rock groove",
  notes: "Mike's Groove is Phish's classic three-song suite — Mike's Song into I Am Hydrogen into Weekapaug Groove — played back-to-back without stopping. Mike's Song opens with an angular unison riff, moves through a driving verse, a staccato vamp, then a long open-ended jam before a composed chromatic walkdown cues the transition into I Am Hydrogen, a mellow instrumental interlude that gradually modulates the key down into Weekapaug's D major. Weekapaug Groove is a simple three-chord vamp used for both verse and chorus; the band jams freely over it before returning to the chorus hook to close the whole suite.",
  sections: [
    { label: "Mike's Song: Intro / Verse", lyrics: "",
      chords: "F#m | D | A  (riff-based, repeating through verse)",
      tab: "E|-----------------------------|----------------------------|\nB|-----------------------------|-10--10-10---10-------------|\nG|--------------------------9--|-11--11-11----9-------------|\nD|---------------------9-11----|-12--12-12---11-------------|\nA|----------9--9-10-11---------|----------------------------|\nE|-9-9-12----------------------|----------------------------|",
      note: "Angular unison intro riff repeats underneath the verse." },
    { label: "Mike's Song: Vamp / Breakdown", lyrics: "",
      chords: "F#m7 | B  (staccato two-chord figure, extended)",
      note: "Call-and-response riff section leading into the open jam." },
    { label: "Mike's Song: Jam", lyrics: "",
      chords: "F#m7 | B  (vamp, open-ended) → D | E | F#m7 → F#m7 | A | E | F  (chromatic walkdown, x8)",
      note: "Extended Type-II improvisation; the chromatic walkdown cues the transition into I Am Hydrogen." },
    { label: "I Am Hydrogen (bridge)", lyrics: "",
      chords: "A | E  (alternating, composed instrumental)",
      note: "Mellow arpeggiated instrumental interlude connecting Mike's Song to Weekapaug Groove, modulating the key down toward D." },
    { label: "Weekapaug Groove: Verse / Chorus", lyrics: "",
      chords: "D | G | A | D  (repeating; sometimes D | A | G)",
      note: "Same three-chord vamp used for both verse and chorus." },
    { label: "Weekapaug Groove: Jam / Outro", lyrics: "",
      chords: "D | G | A  (vamp, open-ended)",
      note: "Open jam over the same progression, returning to the chorus hook to close the Mike's Groove suite." }
  ]
}

]);
