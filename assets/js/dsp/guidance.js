// Per-section explanations + tailored, actionable recommendations. The "blurb"
// explains what each section measures; the "actions" adapt to the actual
// metrics (and, for groove, to the genre — dance/urban grooves are judged on
// swing/off-beat feel, not against a rigid straight grid).

const GROOVE_FORGIVING = new Set([
  "House", "Techno", "Trance", "Dubstep", "Drum & Bass",
  "Hip-Hop / Trap", "Lo-fi Hip-Hop", "Funk / Disco", "R&B / Soul",
  "Reggaeton / Latin", "Jazz",
]);

function grooveGuidance(r) {
  const g = r.sections.groove;
  const genre = r.genre.primary.name;
  const forgiving = GROOVE_FORGIVING.has(genre);
  const actions = [];

  if (g.pulseClarity < 5)
    actions.push("Reinforce the main pulse — a stronger, more consistent kick/beat makes the tempo and groove read clearly.");
  if (g.stability < 5) {
    actions.push(forgiving
      ? `Your rhythm sits off the straight grid — that's expected for ${genre}. Keep the kick and downbeat anchored, and let hats/percussion carry the movement.`
      : "Tighten timing on the core elements (kick/snare) while leaving hats and percussion a touch looser for feel.");
  }
  if (g.dynamics < 5)
    actions.push("Add velocity variation and ghost notes: vary hats ~10-15%, keep kick/snare ~5-8%. Accents and quiet ghost notes are what create the head-nod.");
  if (forgiving && g.swing < 0.08)
    actions.push("Try introducing swing — roughly 52-57% for house, 60-70% for hip-hop — to stretch off-beats and add forward motion. Even a 2-3% shift is audible.");
  if (forgiving && g.syncopation > 0.55)
    actions.push("Strong off-beat activity here — that's good groove for this genre. Use sidechain/space so the kick still punches through the syncopation.");
  if (!forgiving && g.syncopation > 0.6)
    actions.push("Lots of off-grid hits for this style — make sure the downbeat stays obvious so the groove doesn't feel disorienting.");
  if (!actions.length)
    actions.push("Groove is working. Loop it inside the full mix and check the feel on multiple systems (headphones, car, speakers) to confirm it translates.");

  return {
    blurb: "Pulse clarity, timing stability, dynamic accents, swing and syncopation. Off-beat placement and swing are scored as groove — not error — for dance and urban genres.",
    actions,
  };
}

function mixGuidance(r) {
  const m = r.sections.mix;
  const actions = [];
  if (m.metrics.clippingPercent > 0.1)
    actions.push(`Clipping on ~${m.metrics.clippingPercent}% of samples — true-peak limit the master to about -1 dBTP to stop the distortion.`);
  if (m.metrics.dynamicRangeDb < 5)
    actions.push(`Dynamic range is tight (${m.metrics.dynamicRangeDb} dB). Ease master/bus compression to bring back transient impact and let the track breathe.`);
  if (m.balanceScore < 5)
    actions.push("Tonal balance is skewed — compare the frequency-profile chart to a commercial reference in this genre and correct with broad EQ moves.");
  if (m.metrics.stereoCorrelation < 0)
    actions.push("Negative stereo correlation = phase issues that collapse in mono. Check mid/side processing and confirm the mix still holds up summed to mono.");
  if (r.meta.channels >= 2 && m.metrics.stereoWidth < 0.05)
    actions.push("The image is quite narrow — widen pads/FX with stereo processing while keeping the low end (kick/bass) mono.");
  if (!actions.length)
    actions.push("The mix reads clean. Do a final loudness/true-peak check for your target platform (about -14 LUFS for streaming) before mastering.");
  return {
    blurb: "Frequency balance vs a genre-typical target, dynamic range / crest factor, clipping, and the stereo image (width + mono compatibility).",
    actions,
  };
}

function vocalGuidance(r) {
  if (!r.vocalsPresent) {
    return {
      blurb: "Presence in the mix, phrasing dynamics and clarity of the lead vocal.",
      actions: [
        "No vocals were detected, so this section is excluded and the total is capped at 40.",
        "If the track does have vocals, use the override above (Has vocals) to re-run and include this section out of 50.",
      ],
    };
  }
  const v = r.sections.vocals;
  const actions = [];
  if (v.presence < 5)
    actions.push("The vocal feels buried — carve 1-3 kHz space in competing instruments and automate the vocal level so every line stays consistent and up-front.");
  if (v.phrasing < 5)
    actions.push("Phrasing reads flat — comp the most expressive takes and vary dynamics/timing so lines feel intentional rather than static.");
  if (v.clarity < 5)
    actions.push("Improve clarity with de-essing and subtractive EQ; keep the lead centred and controlled with gentle compression.");
  if (!actions.length)
    actions.push("Vocals sit well. Add tasteful delay/reverb sends for depth without washing out intelligibility, and double/harmonise hooks for lift.");
  return {
    blurb: "Presence in the mix (level + centre placement), phrasing dynamics, and clarity of the lead vocal.",
    actions,
  };
}

function structureGuidance(r) {
  const s = r.sections.structure;
  const actions = [];
  if (s.sections <= 2)
    actions.push("The arrangement is quite flat — introduce more distinct sections (intro, build, drop/chorus, breakdown, outro) so the track has a journey.");
  if (s.contrastScore < 5)
    actions.push("Increase contrast between sections: add or strip layers so each change is clearly audible (e.g. filter the drop-in, drop the bass in the breakdown).");
  if (s.dynamicScore < 5)
    actions.push("Shape a stronger energy arc — build tension with risers/filters, then release into a clear peak, and pull back before the next lift.");
  if (!actions.length)
    actions.push(`Nicely arranged (~${s.sections} sections). Make sure transitions are smooth (fills, sweeps, impacts) so sections connect rather than just switching.`);
  return {
    blurb: "Number of distinct sections, timbral/harmonic contrast between them, and overall energy movement (via a self-similarity + novelty analysis).",
    actions,
  };
}

function harmonyGuidance(r) {
  const h = r.sections.harmony;
  const actions = [];
  if (h.metrics.harmonicMovement < 4)
    actions.push("Harmony is fairly static — add movement with more chord changes, passing chords, or a modulation to lift a later section.");
  if (h.metrics.tonalClarity < 4)
    actions.push(`Tonality reads as ambiguous — establish the key (${h.key}) more strongly with clear bass root notes and less dissonant clutter.`);
  if (h.metrics.chordVariety < 4)
    actions.push("Expand the chord palette — try inversions, 7ths/9ths, or a borrowed chord to add colour beyond the core progression.");
  if (!actions.length)
    actions.push(`Solid harmony in ${h.key}. Consider a small twist (a surprise chord or key change) to make a section memorable, and voice chords to avoid muddy low mids.`);
  return {
    blurb: "Key/tonal clarity, how diatonic the chords are to the key, harmonic movement (rate of chord change) and chord variety.",
    actions,
  };
}

export function buildGuidance(r) {
  return {
    "Groove": grooveGuidance(r),
    "Mix quality": mixGuidance(r),
    "Vocals & phrases": vocalGuidance(r),
    "Structure & arrangement": structureGuidance(r),
    "Chord progression & harmony": harmonyGuidance(r),
  };
}
