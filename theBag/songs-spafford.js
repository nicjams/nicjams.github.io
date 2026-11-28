/* ============================================================
   theBag — Spafford charts
   Verified against SPAFFNERDS (fan setlist/song database) and
   GuitarTuna's Spafford chord charts, cross-checked against
   Relix/NYS Music/JamBase coverage for context. Spafford has
   much thinner tab documentation online than the other bands
   in the bag — these come from a single fan transcription
   source, and known key-label inconsistencies in that source
   are flagged in the "key" field rather than silently resolved.
   Treat chords here as a starting point, not gospel. Lyrics
   fields left empty on purpose — paste yours in via Edit.
   ============================================================ */
window.THEBAG_SONGS = (window.THEBAG_SONGS || []).concat([

{
  id: "spafford-backdoor-funk",
  title: "Backdoor Funk",
  band: "Spafford",
  key: "Am (uncertain)",
  tempo: 95,
  feel: "Dark, minor-key funk-rock built for improvisation — syncopated funk bass/keys under a prog-rock structure with hard-rock dynamics",
  notes: "Key/chord confidence: source chart labeled this \"C minor\" but the chord content actually centers on Am — likely a relative major/minor mislabel in the transcription. Written by bassist Jordan Fairless, debuted 12/22/2012. One of the band's most-played originals (225+ live performances), almost always Set 1 (opener or mid-set), used as a springboard for extended improvisation. Confidence on exact chords is moderate — sourced from a single non-official fan transcription (GuitarTuna), not an Ultimate Guitar-style verified chart.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "Am – C – B  (x2)\nAm – G\nAm – C  (x2)\nAm – C – G" },
    { label: "Verse", lyrics: "",
      chords: "Am – C – Am\nC – Am\nEm – Am\nD" },
    { label: "Verse (B section)", lyrics: "",
      chords: "E – Bb – Eb" },
    { label: "Interlude / Jam", lyrics: "",
      chords: "Am – C – B – Am – C – Am – Em – Am\n(modulating) F – Dm – G – C\nAm – Cm – G# – Fm – Bb\nC – Dm – Bb – Gm – C\nDsus4 – D – Am – Em",
      note: "Long instrumental passage per the available transcription; live versions extend well beyond this and are the song's main draw." },
    { label: "Recap / Outro", lyrics: "",
      chords: "Am – Em – Am – C – B – Am, resolving via E – Bb – Eb" }
  ]
},

{
  id: "spafford-leave-the-light-on",
  title: "Leave the Light On",
  band: "Spafford",
  key: "G (uncertain)",
  tempo: 154,
  feel: "Bright, buoyant, reggae-inflected jam-rock — one of Spafford's earliest and most melodic songs, a contrast to their heavier funk-metal material",
  notes: "Key/chord confidence: fan transcription — core vamp is G–F throughout, but the same source separately labels the song \"B major\" elsewhere. Written by bassist Jordan Fairless, debuted 9/1/2012 — one of the band's very first originals. Lead single/album opener of 2018's 'For Amusement Only,' described in press as 'reggae-fied.' Matisyahu sat in on it Halloween 2017. Extremely durable live (240+ performances), most often Set 1. Structurally simple compared to the band's funkier material — improvisation here tends to be melodic/textural rather than harmonically complex.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "G – F  (x10, straight alternation)" },
    { label: "Verse", lyrics: "",
      chords: "G – F – G – F – G" },
    { label: "Chorus", lyrics: "",
      chords: "F – G – F – G" },
    { label: "Verse 2", lyrics: "",
      chords: "F – G – F – G – F – G" },
    { label: "Chorus", lyrics: "",
      chords: "F – G – F – G" },
    { label: "Interlude / Jam", lyrics: "",
      chords: "G – F vamp extended over roughly a dozen bars, with one aside to C, then back to G – F",
      note: "Live versions expand this vamp considerably; it's the section most often stretched out." },
    { label: "Verse 3 / Outro", lyrics: "",
      chords: "G – F recap, chorus repeated 2-3x to close" }
  ]
},

{
  id: "spafford-hollywood",
  title: "Hollywood",
  band: "Spafford",
  key: "D",
  tempo: 200,
  feel: "Driving guitar-rock with a 'train beat' rhythm feel and a recognizable whistled hook",
  notes: "Written by guitarist Brian Moss, debuted 11/2/2013. On 2018's 'For Amusement Only'; a review specifically praised its two-part whistling section alongside the train-beat groove. Still active (100+ plays). The listed 200 BPM is likely a doubled/halved-tempo detection artifact — live performances feel like a mid/up-tempo rocker, not a breakneck one. Commonly slots with Backdoor Funk and Leave the Light On in the same Set 1 run.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "D – G – D" },
    { label: "Verse", lyrics: "",
      chords: "D – Bm – A – G – D – A" },
    { label: "Chorus", lyrics: "",
      chords: "Bm – D – G – D – A – Bm – A" },
    { label: "Verse 2 (with bridge)", lyrics: "",
      chords: "D – Bm – A – G – D – A, then F#m – G – D – Em – G – A" },
    { label: "Chorus", lyrics: "",
      chords: "Bm – D – G – D – A – Bm – A" },
    { label: "Interlude (whistle section)", lyrics: "",
      chords: "D – Em – A – Em – D – A – Em – G – Em – D – A",
      note: "The section press coverage identifies as the whistled hook." },
    { label: "Verse recap", lyrics: "",
      chords: "D – Bm – A – G – D – A" },
    { label: "Outro / Jam", lyrics: "",
      chords: "A – Bm – G – D vamp, repeating and extending, resolving through Em – Bm – A – D" }
  ]
},

{
  id: "spafford-fuel",
  title: "Fuel",
  band: "Spafford",
  key: "A (uncertain)",
  tempo: 91,
  feel: "Mid-tempo guitar-rock with a catchy central riff, circus/carnival imagery, introspective lyrics",
  notes: "Key/chord confidence: per source labeled A, but the actual chord content leans more on G/Bm/Em centers, suggesting a possible transposition/capo offset. The one wholly new song on 2018's 'For Amusement Only' — unlike most of that album's tracks, it hadn't been road-tested live before the record came out. Debuted live 5/4/2018. Frequently a Set 1 opener, though overall play count is modest compared to the band's oldest staples (30-40 performances). Conventional verse/chorus rock in the studio version, extended into a jam vehicle in concert.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "G – F – Am  (x4)" },
    { label: "Verse", lyrics: "",
      chords: "Bm – A – E – G – A – Bm – A – E – G – A – D" },
    { label: "Pre-chorus", lyrics: "",
      chords: "F#m – Em – D – Em – D" },
    { label: "Chorus", lyrics: "",
      chords: "F#m – Em – G – A – D – F#m – Em" },
    { label: "Verse 2 / Chorus repeat", lyrics: "",
      chords: "Bm – A – E – G – A, then chorus progression repeated with variation" },
    { label: "Extended Instrumental / Jam", lyrics: "",
      chords: "D – Em – A – G, then D – A – G, cycling and lengthening in live versions" },
    { label: "Outro", lyrics: "",
      chords: "G – F – Am" }
  ]
},

{
  id: "spafford-all-my-friends",
  title: "All My Friends",
  band: "Spafford",
  key: "G (uncertain)",
  tempo: 107,
  feel: "Short, upbeat rock tune that functions almost entirely as a launching pad into extended improvisation",
  notes: "Key/chord confidence: source lists \"A major,\" but the chord content (G, Bb, Dm, D, C) fits G major/minor-mixture, not A. Written by guitarist Brian Moss — the band's oldest original still in active rotation, debuted 8/17/2011. Notable almost entirely for what follows it: of roughly 110+ Set 1 performances, the overwhelming majority segue directly into the instrumental 'Bee Jam' — 'All My Friends > Bee Jam' is one of Spafford's signature, most-anticipated live pairings, regularly stretching past 15-20 minutes. The song has essentially no dedicated outro in performance — it resolves and flows straight into the jam.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "G – Bb – Dm – D – G – C – G" },
    { label: "Verse", lyrics: "",
      chords: "G – C – G – C – D – G" },
    { label: "Verse 2 (brief)", lyrics: "",
      chords: "D – G – C – D – G" },
    { label: "Transition into Bee Jam", lyrics: "",
      chords: "C – Gm – C – D – G – Dm – G",
      note: "Song resolves and moves directly into 'Bee Jam' rather than a formal outro — this segue is the whole point of the song live." }
  ]
},

{
  id: "spafford-aint-that-wrong",
  title: "Ain't That Wrong",
  band: "Spafford",
  key: "Em (uncertain)",
  tempo: 136,
  feel: "Anthemic, driving funk-rock with a tight, fast-paced groove",
  notes: "Key/chord confidence: chords vamp Em–A throughout with a G–D–A–E–Em turnaround, but the source separately labels this \"G minor\". One of Spafford's very earliest originals, debuted 5/4/2011. Re-recorded for 2018's 'For Amusement Only' with a guest saxophonist; reportedly performed at Madison Square Garden. Extremely durable live (250+ plays) — a setlist fixture appearing in Set 1, Set 2, and encores.",
  sections: [
    { label: "Intro", lyrics: "",
      chords: "Em – A  (x4)" },
    { label: "Verse", lyrics: "",
      chords: "Em – A – Em – A" },
    { label: "Chorus", lyrics: "",
      chords: "G – D – A – E – Em – G – D – A" },
    { label: "Interlude", lyrics: "",
      chords: "Em – A – Em – A" },
    { label: "Verse 2", lyrics: "",
      chords: "Em – A – Em – A  (variation)" },
    { label: "Extended Jam", lyrics: "",
      chords: "D – Bm – Em – Bm – Em – A vamp, extending, then G – D – A – Em – G – D turnaround",
      note: "Studio version already runs long for a rock single; live versions extend this section considerably as the song's dedicated jam segment." },
    { label: "Outro", lyrics: "",
      chords: "Em – A vamp under final refrain" }
  ]
}

]);
