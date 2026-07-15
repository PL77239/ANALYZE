// Top-level analysis pipeline. Given decoded PCM channels + sample rate, it runs
// the full DSP chain and returns a structured result with the five section
// scores, genre, key metrics and written feedback.

import { resampleLinear, downmix } from "./resample.js";
import { computeSTFT } from "./spectral.js";
import { estimateTempo, analyzeGroove, grooveScore } from "./tempo.js";
import { analyzeVocals, scoreVocals } from "./vocals.js";
import { analyzeMix } from "./mix.js";
import { analyzeStructure } from "./structure.js";
import { analyzeHarmony } from "./harmony.js";
import { classifyGenre, buildDescriptor } from "./genre.js";
import { computeScores } from "./scoring.js";
import { buildFeedback } from "./feedback.js";
import { buildGuidance } from "./guidance.js";
import { findReferences } from "./references.js";

const ANALYSIS_SR = 22050; // downsample target for feature extraction

export function analyze(channels, sampleRate, options = {}, progress = () => {}) {
  const t0 = performance.now();
  const originalDuration = channels[0].length / sampleRate;

  // Cap analysis length to keep it responsive (use up to ~5 minutes).
  const maxSamples = Math.floor(300 * sampleRate);
  const capped = channels.map((c) => (c.length > maxSamples ? c.subarray(0, maxSamples) : c));
  const duration = capped[0].length / sampleRate;

  progress({ stage: "Preparing signal", percent: 5 });

  // Full-band mono + stereo mid/side for mix and vocals.
  const monoFull = downmix(capped);
  let mid = monoFull;
  let side = null;
  if (capped.length >= 2) {
    const L = capped[0], R = capped[1];
    const n = Math.min(L.length, R.length);
    side = new Float32Array(n);
    for (let i = 0; i < n; i++) side[i] = (L[i] - R[i]) * 0.5;
  }

  // Downsampled mono for feature extraction.
  const mono = resampleLinear(monoFull, sampleRate, ANALYSIS_SR);

  progress({ stage: "Running spectral analysis", percent: 18 });
  const spectral = computeSTFT(mono, ANALYSIS_SR, { frameSize: 2048, hop: 512 });

  progress({ stage: "Detecting tempo & groove", percent: 40 });
  const tempo = estimateTempo(spectral.flux, spectral.envRate);
  const groove = analyzeGroove(tempo, spectral.flux, spectral.envRate);

  progress({ stage: "Analysing harmony & key", percent: 55 });
  const harmony = analyzeHarmony(spectral);

  progress({ stage: "Mapping structure", percent: 68 });
  const structure = analyzeStructure(spectral, duration);

  progress({ stage: "Evaluating mix", percent: 80 });
  const mix = analyzeMix(capped, monoFull, sampleRate, spectral);

  progress({ stage: "Detecting vocals", percent: 90 });
  // Vocal detection needs the (near) full-band mid/side; use a lightly
  // downsampled full-band version for speed but keep enough bandwidth.
  const vocalSr = Math.min(sampleRate, 22050);
  const midDs = resampleLinear(mid, sampleRate, vocalSr);
  const sideDs = side ? resampleLinear(side, sampleRate, vocalSr) : null;
  const vocals = analyzeVocals(midDs, sideDs, vocalSr, spectral, options.vocalOverride);
  const vocalsPresent = vocals.present;
  const vocalScore = scoreVocals(vocals, spectral);

  progress({ stage: "Scoring & classifying", percent: 96 });
  const descriptor = buildDescriptor({ bpm: tempo.bpm, groove, vocals, mix, harmony, spectral });
  const genre = classifyGenre(descriptor);

  // Genre-aware groove rescore: dance/urban grooves earn credit for swing and
  // off-beat activity rather than being penalised against a straight grid.
  groove.score = grooveScore(groove.raw, genre.primary.name);

  const scores = computeScores({
    groove,
    mix,
    vocals: vocalScore,
    structure,
    harmony,
    vocalsPresent,
  });

  const feedback = buildFeedback({
    groove, mix, vocals: vocalScore, structure, harmony, tempo, genre, vocalsPresent,
  });

  const bpm = +tempo.bpm.toFixed(1);
  const references = findReferences(genre.primary.name, bpm, harmony.key, 3);

  const result = {
    meta: {
      duration: +duration.toFixed(1),
      originalDuration: +originalDuration.toFixed(1),
      sampleRate,
      channels: channels.length,
      analysisMs: Math.round(performance.now() - t0),
    },
    tempo: { bpm, confidence: +tempo.confidence.toFixed(2) },
    genre,
    references,
    vocalsPresent,
    scores,
    feedback,
    sections: {
      groove,
      mix,
      vocals: vocalScore,
      structure,
      harmony,
    },
    vocalDetection: {
      present: vocals.present,
      likelihood: vocals.likelihood,
      autoDetected: vocals.autoDetected,
      manual: vocals.manual,
      cues: vocals.cues,
    },
    viz: {
      energyArc: structure.energyArc,
      boundaries: structure.boundaries,
      chroma: harmony.chroma,
      bands: mix.metrics.bands,
      radar: scores.sections.map((s) => ({ label: s.label, value: s.score })),
    },
  };

  // Per-section explanations + tailored recommended actions (needs the full
  // result to reason over metrics, genre and vocal presence).
  result.guidance = buildGuidance(result);

  progress({ stage: "Done", percent: 100 });
  return result;
}
