// Harmony analysis: key estimation (Krumhansl-Schmuckler), chord segmentation
// via triad template matching, and a harmony quality score based on tonal
// clarity, diatonic coherence and harmonic movement.

import { clamp, mean, normRange } from "./window.js";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// Krumhansl-Kessler key profiles.
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function rotate(arr, k) {
  const n = arr.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = arr[(i - k + n) % n];
  return out;
}

function correlation(a, b) {
  const ma = mean(a), mb = mean(b);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  return num / (Math.sqrt(da * db) || 1e-9);
}

// Aggregate the chroma frames into a single normalised pitch-class profile.
function meanChroma(spectral) {
  const acc = new Float32Array(12);
  for (let fi = 0; fi < spectral.chroma.length; fi++) {
    const c = spectral.chroma[fi];
    for (let k = 0; k < 12; k++) acc[k] += c[k];
  }
  let s = 0;
  for (let k = 0; k < 12; k++) s += acc[k];
  s = s || 1e-9;
  for (let k = 0; k < 12; k++) acc[k] /= s;
  return acc;
}

function estimateKey(profile) {
  let best = { corr: -Infinity, tonic: 0, mode: "major" };
  for (let t = 0; t < 12; t++) {
    const maj = correlation(profile, rotate(MAJOR_PROFILE, t));
    if (maj > best.corr) best = { corr: maj, tonic: t, mode: "major" };
    const min = correlation(profile, rotate(MINOR_PROFILE, t));
    if (min > best.corr) best = { corr: min, tonic: t, mode: "minor" };
  }
  return best;
}

// Build 24 triad templates (major + minor for each root).
function buildTriadTemplates() {
  const templates = [];
  const majorIntervals = [0, 4, 7];
  const minorIntervals = [0, 3, 7];
  for (let root = 0; root < 12; root++) {
    const maj = new Float32Array(12);
    for (const iv of majorIntervals) maj[(root + iv) % 12] = 1;
    templates.push({ name: `${NOTE_NAMES[root]}`, quality: "maj", root, vec: maj });
    const min = new Float32Array(12);
    for (const iv of minorIntervals) min[(root + iv) % 12] = 1;
    templates.push({ name: `${NOTE_NAMES[root]}m`, quality: "min", root, vec: min });
  }
  return templates;
}

const TRIADS = buildTriadTemplates();

function bestChord(chroma) {
  let bestIdx = 0, bestScore = -Infinity;
  for (let t = 0; t < TRIADS.length; t++) {
    let d = 0;
    const v = TRIADS[t].vec;
    for (let k = 0; k < 12; k++) d += chroma[k] * v[k];
    if (d > bestScore) { bestScore = d; bestIdx = t; }
  }
  return { chord: TRIADS[bestIdx], score: bestScore };
}

export function analyzeHarmony(spectral) {
  const profile = meanChroma(spectral);
  const key = estimateKey(profile);
  const keyName = `${NOTE_NAMES[key.tonic]} ${key.mode}`;

  // Diatonic set for the estimated key.
  const majScale = [0, 2, 4, 5, 7, 9, 11];
  const minScale = [0, 2, 3, 5, 7, 8, 10];
  const scale = (key.mode === "major" ? majScale : minScale).map((s) => (s + key.tonic) % 12);
  const scaleSet = new Set(scale);

  // Chord sequence over coarse blocks (~1 chord per 1.5s).
  const framesPerSec = spectral.envRate;
  const group = Math.max(1, Math.round(framesPerSec * 1.5));
  const chordSeq = [];
  let diatonicHits = 0, diatonicTotal = 0;
  let claritySum = 0, clarityCount = 0;
  for (let start = 0; start + group <= spectral.nFrames; start += group) {
    const c = new Float32Array(12);
    for (let g = 0; g < group; g++) {
      const cc = spectral.chroma[start + g];
      for (let k = 0; k < 12; k++) c[k] += cc[k];
    }
    let sum = 0;
    for (let k = 0; k < 12; k++) sum += c[k];
    if (sum < 1e-6) continue;
    for (let k = 0; k < 12; k++) c[k] /= sum;
    const { chord, score } = bestChord(c);
    chordSeq.push(chord.name);
    // Clarity: how peaked the chroma is (tonal vs noisy).
    let mx = 0;
    for (let k = 0; k < 12; k++) if (c[k] > mx) mx = c[k];
    claritySum += mx; clarityCount++;
    if (scaleSet.has(chord.root)) diatonicHits++;
    diatonicTotal++;
  }

  // Collapse consecutive duplicate chords for the progression display.
  const progression = [];
  for (const ch of chordSeq) if (progression[progression.length - 1] !== ch) progression.push(ch);
  const uniqueChords = new Set(chordSeq).size;

  // Metrics.
  const tonalClarity = clamp(normRange(key.corr, 0.35, 0.85), 0, 1);
  const diatonicCoherence = diatonicTotal ? diatonicHits / diatonicTotal : 0;
  // Harmonic movement: number of chord changes, normalised by length.
  const changes = Math.max(0, progression.length - 1);
  const changeRate = chordSeq.length ? changes / chordSeq.length : 0;
  const movement = clamp(normRange(changeRate, 0.05, 0.5), 0, 1);
  const chordVariety = clamp(normRange(uniqueChords, 2, 8), 0, 1);
  const chromaPeak = clarityCount ? claritySum / clarityCount : 0;
  const pitchedness = clamp(normRange(chromaPeak, 0.14, 0.4), 0, 1);

  const raw =
    0.3 * tonalClarity +
    0.24 * diatonicCoherence +
    0.22 * movement +
    0.14 * chordVariety +
    0.1 * pitchedness;

  return {
    score: clamp(raw * 10, 0, 10),
    key: keyName,
    keyConfidence: +tonalClarity.toFixed(2),
    progression: progression.slice(0, 24),
    uniqueChords,
    metrics: {
      tonalClarity: +(tonalClarity * 10).toFixed(1),
      diatonicCoherence: +(diatonicCoherence * 10).toFixed(1),
      harmonicMovement: +(movement * 10).toFixed(1),
      chordVariety: +(chordVariety * 10).toFixed(1),
    },
    chroma: Array.from(profile, (v) => +v.toFixed(3)),
  };
}
