// Data-driven written feedback in the spirit of an A&R / producer / engineer
// critique. Strings are templated from the computed metrics so the language
// tracks the actual analysis rather than being random.

function tier(score) {
  if (score >= 8.5) return "exceptional";
  if (score >= 7) return "strong";
  if (score >= 5.5) return "solid";
  if (score >= 4) return "developing";
  return "weak";
}

export function buildFeedback(result) {
  const { groove, mix, vocals, structure, harmony, tempo, genre, vocalsPresent } = result;
  const strengths = [];
  const weaknesses = [];
  const recommendations = [];

  // Groove
  if (groove.score >= 7) strengths.push(`The rhythmic foundation is ${tier(groove.score)} — a clear, confident pulse at ${Math.round(tempo.bpm)} BPM with good dynamic life.`);
  else if (groove.score < 5) {
    weaknesses.push(`The groove feels ${tier(groove.score)}: the pulse reads as ${groove.pulseClarity < 5 ? "unclear/loose" : "stiff"} and the rhythmic energy is limited.`);
    recommendations.push(groove.dynamics < 5 ? "Add rhythmic dynamics — vary velocities/accents so the groove breathes instead of running flat." : "Tighten timing so the beat locks; quantise or re-perform the core rhythm elements.");
  }
  if (groove.syncopation > 0.55) recommendations.push("There's heavy off-grid activity — make sure the downbeat stays anchored so the groove doesn't feel disorienting.");

  // Mix
  if (mix.score >= 7) strengths.push(`The mix is ${tier(mix.score)}: frequency balance and dynamics are working well together.`);
  if (mix.metrics.clippingPercent > 0.1) { weaknesses.push(`Clipping detected on ~${mix.metrics.clippingPercent}% of samples — the master is being driven into distortion.`); recommendations.push("Pull the output ceiling down (true-peak limit to about -1 dBTP) to remove clipping."); }
  if (mix.metrics.dynamicRangeDb < 5) { weaknesses.push(`Dynamic range is very tight (${mix.metrics.dynamicRangeDb} dB) — the track is heavily compressed and can feel fatiguing.`); recommendations.push("Ease off bus/master compression to restore transient impact and dynamic contrast."); }
  if (mix.balanceScore < 5) { weaknesses.push("The tonal balance is skewed — some frequency regions dominate while others feel underrepresented."); recommendations.push("Reference the spectral balance against a commercial track in the same genre and correct with broad EQ moves."); }
  if (mix.metrics.stereoCorrelation < 0) { weaknesses.push("Negative stereo correlation suggests phase issues that will collapse in mono."); recommendations.push("Check phase / mid-side processing; the mix should stay coherent when summed to mono."); }

  // Vocals
  if (vocalsPresent) {
    if (vocals.score >= 7) strengths.push(`Vocals sit ${tier(vocals.score)} in the mix with clear phrasing and presence.`);
    else {
      if (vocals.presence < 5) { weaknesses.push("Vocals feel buried or thin against the instrumental."); recommendations.push("Carve space for the lead vocal (dip competing mids around 1-3 kHz) and ride the level for consistency."); }
      if (vocals.phrasing < 5) recommendations.push("Vary the vocal phrasing/dynamics so lines feel intentional rather than flat.");
    }
  } else {
    strengths.push("Read as an instrumental — scored out of 40, with the vocal section excluded.");
  }

  // Structure
  if (structure.score >= 7) strengths.push(`The arrangement is ${tier(structure.score)} — around ${structure.sections} distinct sections with good contrast and momentum.`);
  else {
    if (structure.sections <= 2) { weaknesses.push("The arrangement feels static — few clearly distinct sections."); recommendations.push("Introduce contrast: add/remove elements between sections, and build toward a clear peak."); }
    if (structure.dynamicScore < 5) recommendations.push("Create more energy movement across the track (intro build, drop/chorus lift, breakdown).");
  }

  // Harmony
  if (harmony.score >= 7) strengths.push(`Harmonically ${tier(harmony.score)}: a clear ${harmony.key} tonality with meaningful chord movement.`);
  else {
    if (harmony.metrics.harmonicMovement < 4) { weaknesses.push("Harmony is fairly static — limited chord movement over the track."); recommendations.push("Add harmonic interest — passing chords, inversions, or a modulation to lift a section."); }
    if (harmony.metrics.tonalClarity < 4) weaknesses.push("Tonality reads as ambiguous/washy — the key centre isn't strongly established.");
  }

  // Genre note
  const summary = `Reads primarily as ${genre.primary.name}${genre.candidates[1] ? ` (with ${genre.candidates[1].name} tendencies)` : ""}, ~${Math.round(tempo.bpm)} BPM.`;

  if (!strengths.length) strengths.push("There's a workable foundation here to build on.");
  if (!recommendations.length) recommendations.push("Solid across the board — refine to taste and reference against commercial releases in the genre.");

  return { summary, strengths, weaknesses, recommendations };
}
