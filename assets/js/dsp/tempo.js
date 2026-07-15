// Tempo (BPM) estimation and groove analysis from the onset envelope.

import { mean, std, smooth, clamp, normRange, percentile } from "./window.js";

// Normalise + half-wave rectify the onset envelope.
function prepEnvelope(flux) {
  const n = flux.length;
  const env = new Float32Array(n);
  // Local-mean subtraction to emphasise onsets over sustained energy.
  const local = smooth(flux, 8);
  for (let i = 0; i < n; i++) {
    const v = flux[i] - local[i];
    env[i] = v > 0 ? v : 0;
  }
  const mx = Math.max(1e-9, ...env);
  for (let i = 0; i < n; i++) env[i] /= mx;
  return env;
}

// Autocorrelation-based tempo estimate over a plausible BPM range.
export function estimateTempo(flux, envRate) {
  const env = prepEnvelope(flux);
  const n = env.length;
  if (n < 16) return { bpm: 0, confidence: 0, env, acf: new Float32Array(0), minLag: 0 };

  const minBpm = 60;
  const maxBpm = 200;
  const minLag = Math.max(2, Math.floor((60 / maxBpm) * envRate));
  const maxLag = Math.min(n - 1, Math.ceil((60 / minBpm) * envRate));

  const acf = new Float32Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += env[i] * env[i - lag];
    acf[lag] = s / (n - lag);
  }

  // Weight toward musically common tempi (log-gaussian around ~120 BPM) to
  // reduce octave errors, then pick the strongest lag.
  let bestLag = minLag;
  let bestVal = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * envRate) / lag;
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    const v = acf[lag] * (0.5 + 0.5 * w);
    if (v > bestVal) { bestVal = v; bestLag = lag; }
  }

  // Parabolic interpolation for sub-lag precision.
  let refined = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const a = acf[bestLag - 1], b = acf[bestLag], c = acf[bestLag + 1];
    const denom = a - 2 * b + c;
    if (Math.abs(denom) > 1e-9) refined = bestLag + (0.5 * (a - c)) / denom;
  }

  let bpm = (60 * envRate) / refined;

  // Octave correction: prefer the representative in 70-180 range.
  while (bpm < 70) bpm *= 2;
  while (bpm > 180) bpm /= 2;

  // Confidence: peak prominence relative to the surrounding ACF.
  const acfSlice = Array.from(acf.slice(minLag, maxLag + 1)).filter((v) => v > 0);
  const meanAcf = mean(acfSlice) || 1e-9;
  const confidence = clamp((acf[bestLag] / meanAcf - 1) / 2.5, 0, 1);

  return { bpm, confidence, env, acf, minLag, maxLag, bestLag };
}

// Groove analysis: pulse clarity, tempo stability, dynamic life and swing feel.
export function analyzeGroove(tempo, flux, envRate) {
  const env = tempo.env;
  const n = env.length;
  if (n < 16 || !tempo.bpm) {
    return {
      raw: { pulseClarity: 0, stability: 0, dynamics: 0, swing: 0, syncopation: 0, onsetCount: 0 },
      score: 0, pulseClarity: 0, stability: 0, dynamics: 0, swing: 0, syncopation: 0, onsetCount: 0,
    };
  }

  // Peak-pick onsets: local maxima above an adaptive threshold.
  const smoothed = smooth(env, 2);
  const thr = percentile(smoothed, 70) * 0.6;
  const peaks = [];
  for (let i = 2; i < n - 2; i++) {
    if (
      smoothed[i] > thr &&
      smoothed[i] >= smoothed[i - 1] &&
      smoothed[i] >= smoothed[i + 1] &&
      smoothed[i] >= smoothed[i - 2] &&
      smoothed[i] >= smoothed[i + 2]
    ) {
      peaks.push(i);
    }
  }

  // Pulse clarity from ACF peak prominence.
  const pulseClarity = tempo.confidence;

  // Inter-onset intervals and their consistency vs the beat period.
  const beatPeriod = (60 / tempo.bpm) * envRate;
  let stability = 0;
  let swing = 0;
  // Allowed musical subdivisions (per beat). Includes triplet and swung feels
  // so grooves that use swing/shuffle/off-beat placement are NOT treated as
  // "unstable" — they are perfectly valid, human-feeling rhythms.
  const SUBDIVS = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.25, 1.5, 2, 3, 4];
  if (peaks.length > 4) {
    const iois = [];
    for (let i = 1; i < peaks.length; i++) iois.push(peaks[i] - peaks[i - 1]);
    // Distance to the nearest allowed subdivision (straight OR swung/triplet).
    const errs = iois.map((ioi) => {
      const ratio = ioi / beatPeriod;
      let best = Infinity;
      for (const s of SUBDIVS) best = Math.min(best, Math.abs(ratio - s));
      best = Math.min(best, Math.abs(ratio - Math.round(ratio))); // whole beats too
      return best;
    });
    stability = clamp(1 - mean(errs) * 3, 0, 1);

    // Swing: alternating short/long eighth patterns (the "lurch" that creates
    // groove). Reported as a 0..1 amount (0 = straight, higher = more swung).
    const eighth = beatPeriod / 2;
    let swingSum = 0, swingCount = 0;
    for (let i = 1; i < iois.length; i++) {
      if (iois[i - 1] > eighth * 0.4 && iois[i] > eighth * 0.4) {
        const r = iois[i - 1] / (iois[i - 1] + iois[i]);
        swingSum += Math.abs(r - 0.5);
        swingCount++;
      }
    }
    swing = swingCount ? clamp((swingSum / swingCount) * 4, 0, 1) : 0;
  }

  // Dynamic life: variation of the onset envelope (a machine-flat signal or a
  // washy pad both score low; a lively groove has strong accented hits).
  const dyn = std(env, mean(env));
  const dynamics = clamp(dyn * 3.2, 0, 1);

  // Syncopation proxy: energy landing off the main grid.
  let onGrid = 0, offGrid = 0;
  for (const p of peaks) {
    const phase = (p % beatPeriod) / beatPeriod;
    const distToBeat = Math.min(phase, 1 - phase);
    if (distToBeat < 0.12) onGrid += smoothed[p];
    else offGrid += smoothed[p];
  }
  const syncopation = onGrid + offGrid > 0 ? clamp(offGrid / (onGrid + offGrid) * 1.6, 0, 1) : 0;

  const metrics = {
    pulseClarity,
    stability,
    dynamics,
    swing,
    syncopation,
    onsetCount: peaks.length,
  };

  // Default (genre-neutral) score; refined later once genre is known.
  const score = grooveScore(metrics, null);

  return {
    raw: metrics, // 0..1 values retained for genre-aware rescoring
    score,
    pulseClarity: +(pulseClarity * 10).toFixed(1),
    stability: +(stability * 10).toFixed(1),
    dynamics: +(dynamics * 10).toFixed(1),
    swing: +swing.toFixed(2),
    syncopation: +syncopation.toFixed(2),
    onsetCount: peaks.length,
  };
}

// Genres whose groove genuinely thrives on swing / off-beat / syncopation.
// For these we reward off-grid activity instead of treating it as a defect.
const GROOVE_FORGIVING = new Set([
  "House", "Techno", "Trance", "Dubstep", "Drum & Bass",
  "Hip-Hop / Trap", "Lo-fi Hip-Hop", "Funk / Disco", "R&B / Soul",
  "Reggaeton / Latin", "Jazz",
]);

// Compute the 0..10 groove score. When a genre is provided and it is a
// groove-forgiving/dance genre, syncopation and swing are treated as positive
// contributors (per production practice: off-beat hats and swing are what make
// EDM/hip-hop grooves move) rather than penalised against a "straight" ideal.
export function grooveScore(metrics, genreName) {
  const { pulseClarity, stability, dynamics, syncopation, swing } = metrics;
  const forgiving = genreName ? GROOVE_FORGIVING.has(genreName) : false;

  let feel;
  if (forgiving) {
    // Reward off-beat life directly: more syncopation + swing = more groove,
    // up to a healthy ceiling. Machine-straight dance beats are fine too, so
    // there is a solid floor.
    feel = clamp(0.45 + 0.75 * syncopation + 0.5 * swing, 0, 1);
  } else {
    // For non-dance material, extreme off-grid chaos can hurt cohesion, so keep
    // a gentle sweet-spot around a moderate amount of syncopation.
    feel = clamp(1 - Math.abs(syncopation - 0.4) * 1.0 + 0.3 * swing, 0, 1);
  }

  const raw =
    0.32 * pulseClarity +
    0.26 * stability +
    0.24 * dynamics +
    0.18 * feel;
  return +clamp(raw * 10, 0, 10).toFixed(3);
}
