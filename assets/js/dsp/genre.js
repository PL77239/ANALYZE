// Rule-based genre classification from the extracted features. There is no
// trained model here (kept fully offline / static-host friendly), so we score
// each candidate genre against characteristic feature ranges and return the
// best matches with confidences. Primary drivers, as requested: BPM, groove,
// and vocal presence, augmented by spectral brightness and bass emphasis.

import { clamp, mean } from "./window.js";

// Gaussian membership for a value against a preferred centre/width.
function bell(x, center, width) {
  return Math.exp(-0.5 * Math.pow((x - center) / width, 2));
}
// Membership for a range [lo, hi] with soft edges.
function inRange(x, lo, hi, soft = (hi - lo) * 0.4 + 1e-6) {
  if (x >= lo && x <= hi) return 1;
  const d = x < lo ? lo - x : x - hi;
  return Math.exp(-0.5 * Math.pow(d / soft, 2));
}

// Each genre defines a scorer over the descriptor object.
const GENRES = [
  {
    name: "Ambient",
    score: (d) => 0.4 * inRange(d.bpm, 50, 100) + 0.3 * (1 - d.groove / 10) + 0.2 * (1 - d.vocal) + 0.1 * bell(d.brightness, 0.35, 0.25),
  },
  {
    name: "Classical / Orchestral",
    score: (d) => 0.3 * inRange(d.bpm, 50, 140) + 0.25 * (1 - d.percussive) + 0.2 * d.dynamics + 0.15 * (1 - d.vocal) + 0.1 * bell(d.brightness, 0.4, 0.3),
  },
  {
    name: "Lo-fi Hip-Hop",
    score: (d) => 0.35 * inRange(d.bpm, 70, 95) + 0.25 * d.swing + 0.2 * (1 - d.brightness) + 0.2 * (1 - d.vocal),
  },
  {
    name: "Hip-Hop / Trap",
    score: (d) => 0.35 * inRange(d.bpm, 70, 105) + 0.25 * d.bass + 0.2 * d.vocal + 0.2 * d.percussive,
  },
  {
    name: "R&B / Soul",
    score: (d) => 0.3 * inRange(d.bpm, 60, 110) + 0.3 * d.vocal + 0.2 * d.groove / 10 + 0.2 * bell(d.brightness, 0.45, 0.2),
  },
  {
    name: "Pop",
    score: (d) => 0.3 * inRange(d.bpm, 95, 130) + 0.3 * d.vocal + 0.2 * d.groove / 10 + 0.2 * bell(d.brightness, 0.55, 0.25),
  },
  {
    name: "House",
    score: (d) => 0.45 * inRange(d.bpm, 118, 128) + 0.25 * d.pulse + 0.15 * d.bass + 0.15 * (1 - d.vocal * 0.5),
  },
  {
    name: "Techno",
    score: (d) => 0.45 * inRange(d.bpm, 125, 140) + 0.25 * d.pulse + 0.15 * (1 - d.vocal) + 0.15 * d.percussive,
  },
  {
    name: "Trance",
    score: (d) => 0.4 * inRange(d.bpm, 130, 145) + 0.25 * d.pulse + 0.2 * d.brightness + 0.15 * d.dynamics,
  },
  {
    name: "Dubstep",
    score: (d) => 0.4 * inRange(d.bpm, 138, 145) + 0.3 * d.bass + 0.15 * d.syncopation + 0.15 * d.percussive,
  },
  {
    name: "Drum & Bass",
    score: (d) => 0.45 * inRange(d.bpm, 165, 180) + 0.25 * d.pulse + 0.15 * d.bass + 0.15 * d.percussive,
  },
  {
    name: "Rock",
    score: (d) => 0.3 * inRange(d.bpm, 100, 160) + 0.25 * d.brightness + 0.2 * d.vocal + 0.25 * d.percussive,
  },
  {
    name: "Metal",
    score: (d) => 0.3 * inRange(d.bpm, 120, 200) + 0.3 * d.brightness + 0.2 * d.percussive + 0.2 * d.loudness,
  },
  {
    name: "Funk / Disco",
    score: (d) => 0.3 * inRange(d.bpm, 100, 125) + 0.3 * d.groove / 10 + 0.2 * d.syncopation + 0.2 * d.bass,
  },
  {
    name: "Jazz",
    score: (d) => 0.3 * inRange(d.bpm, 80, 160) + 0.3 * d.swing + 0.2 * d.dynamics + 0.2 * d.harmonyRich,
  },
  {
    name: "Reggaeton / Latin",
    score: (d) => 0.4 * inRange(d.bpm, 88, 100) + 0.25 * d.syncopation + 0.2 * d.vocal + 0.15 * d.bass,
  },
  {
    name: "Folk / Acoustic",
    score: (d) => 0.3 * inRange(d.bpm, 70, 130) + 0.3 * (1 - d.percussive) + 0.2 * d.vocal + 0.2 * (1 - d.bass),
  },
];

export function classifyGenre(descriptor) {
  const scored = GENRES.map((g) => ({ name: g.name, raw: clamp(g.score(descriptor), 0, 1) }));
  scored.sort((a, b) => b.raw - a.raw);
  const total = scored.reduce((s, g) => s + g.raw, 0) || 1e-9;
  const top = scored.slice(0, 4).map((g) => ({
    name: g.name,
    confidence: +(g.raw / (scored[0].raw || 1e-9)).toFixed(3),
    share: +(g.raw / total).toFixed(3),
  }));
  return { primary: top[0], candidates: top };
}

// Build the descriptor consumed by the classifier from the analysis results.
export function buildDescriptor({ bpm, groove, vocals, mix, harmony, spectral }) {
  const centroids = spectral.centroid;
  const nyq = spectral.sampleRate / 2;
  const brightness = clamp(mean(centroids) / (nyq * 0.5), 0, 1);

  const bands = mix.metrics.bands;
  const bass = clamp((bands.sub + bands.bass) * 2.2, 0, 1);
  const flat = mean(spectral.flatness);
  const percussive = clamp(groove.pulseClarity / 10 * 0.6 + flat * 2, 0, 1);
  const harmonyRich = clamp(harmony.uniqueChords / 8, 0, 1);

  return {
    bpm,
    groove: groove.score,
    pulse: clamp(groove.pulseClarity / 10, 0, 1),
    syncopation: groove.syncopation,
    swing: groove.swing,
    dynamics: clamp(mix.metrics.dynamicRangeDb / 14, 0, 1),
    loudness: clamp(mix.metrics.integratedRms / 0.3, 0, 1),
    vocal: vocals.present ? clamp(0.5 + vocals.likelihood * 0.5, 0, 1) : clamp(vocals.likelihood, 0, 0.5),
    brightness,
    bass,
    percussive,
    harmonyRich,
  };
}
