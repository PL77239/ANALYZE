// Vocal presence detection (heuristic, no ML model).
//
// There is no reliable pure-DSP way to be certain about vocals, so we combine
// several complementary cues that lead vocals tend to exhibit:
//   1. Energy concentrated in the vocal formant band (300-3400 Hz).
//   2. Centre-panned content (vocals are usually mixed to the centre) -> the
//      mid channel carries more vocal-band energy than the side channel.
//   3. Syllabic amplitude modulation in the 3-8 Hz range (speech/singing
//      rhythm) within the vocal band.
//   4. Harmonic, pitched activity that moves over time (melodic contour).
// The cues are fused into a 0..1 likelihood with a decision threshold.

import { FFT } from "./fft.js";
import { hann } from "./window.js";
import { clamp, mean, std, smooth, normRange } from "./window.js";

function bandEnergyEnvelope(signal, sampleRate, loHz, hiHz, frameSize, hop) {
  const fft = new FFT(frameSize);
  const win = hann(frameSize);
  const binHz = sampleRate / frameSize;
  const loBin = Math.max(1, Math.floor(loHz / binHz));
  const hiBin = Math.min(frameSize / 2, Math.ceil(hiHz / binHz));
  const nFrames = Math.max(0, Math.floor((signal.length - frameSize) / hop) + 1);
  const env = new Float32Array(nFrames);
  const frameBuf = new Float32Array(frameSize);
  let mag = new Float32Array(frameSize / 2 + 1);
  for (let fi = 0; fi < nFrames; fi++) {
    const start = fi * hop;
    for (let i = 0; i < frameSize; i++) frameBuf[i] = signal[start + i] * win[i];
    mag = fft.magnitude(frameBuf, mag);
    let e = 0;
    for (let b = loBin; b <= hiBin; b++) e += mag[b] * mag[b];
    env[fi] = Math.sqrt(e);
  }
  return env;
}

// Estimate the strength of amplitude modulation in a target rate band (Hz).
function modulationStrength(env, envRate, loRate, hiRate) {
  const n = env.length;
  if (n < 16) return 0;
  const m = mean(env);
  const centered = new Float32Array(n);
  for (let i = 0; i < n; i++) centered[i] = env[i] - m;
  const minLag = Math.max(1, Math.floor(envRate / hiRate));
  const maxLag = Math.min(n - 1, Math.ceil(envRate / loRate));
  let peak = 0;
  let zero = 0;
  for (let i = 0; i < n; i++) zero += centered[i] * centered[i];
  zero = zero || 1e-9;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += centered[i] * centered[i - lag];
    const norm = s / zero;
    if (norm > peak) peak = norm;
  }
  return clamp(peak, 0, 1);
}

export function analyzeVocals(mid, side, sampleRate, spectral, manualOverride) {
  const frameSize = 2048;
  const hop = 1024;
  const envRate = sampleRate / hop;

  // Vocal-band energy envelope for mid and side channels.
  const midVocal = bandEnergyEnvelope(mid, sampleRate, 300, 3400, frameSize, hop);
  const sideVocal = side ? bandEnergyEnvelope(side, sampleRate, 300, 3400, frameSize, hop) : null;

  // Cue 1: fraction of spectral energy in the vocal formant band.
  // Use precomputed band energies: bands ~ [0-60,60-120,120-250,250-500,
  // 500-1000,1000-2000,2000-4000,...]. Vocal band ~ indices 3..6 (250-4000Hz).
  let vocalBandFrac = 0;
  {
    const be = spectral.bandEnergy;
    let vocalE = 0, totalE = 0;
    for (let fi = 0; fi < be.length; fi++) {
      const bands = be[fi];
      let v = 0, t = 0;
      for (let b = 0; b < bands.length; b++) {
        t += bands[b];
        if (b >= 3 && b <= 6) v += bands[b];
      }
      vocalE += v; totalE += t;
    }
    vocalBandFrac = totalE > 0 ? vocalE / totalE : 0;
  }
  const cueBand = normRange(vocalBandFrac, 0.18, 0.6);

  // Cue 2: centre dominance in the vocal band (mid vs side).
  let cueCentre = 0.5;
  if (sideVocal) {
    const mE = mean(midVocal);
    const sE = mean(sideVocal);
    cueCentre = mE + sE > 0 ? clamp((mE - sE) / (mE + sE) + 0.2, 0, 1) : 0.5;
  }

  // Cue 3: syllabic modulation (3-8 Hz) in the vocal-band envelope.
  const cueMod = modulationStrength(smooth(midVocal, 1), envRate, 3, 8);

  // Cue 4: pitched melodic movement. Look at how much the chroma "argmax"
  // changes over time within voiced frames (vocals wander melodically more than
  // sustained pads, less randomly than percussion/noise).
  let cueMelody = 0;
  {
    const chroma = spectral.chroma;
    let changes = 0, voiced = 0;
    let prevArg = -1;
    for (let fi = 0; fi < chroma.length; fi += 2) {
      const c = chroma[fi];
      let arg = -1, mx = 0, sum = 0;
      for (let k = 0; k < 12; k++) { sum += c[k]; if (c[k] > mx) { mx = c[k]; arg = k; } }
      const peakiness = sum > 0 ? mx / sum : 0;
      if (peakiness > 0.14) {
        voiced++;
        if (prevArg >= 0 && arg !== prevArg) changes++;
        prevArg = arg;
      }
    }
    const changeRate = voiced > 0 ? changes / voiced : 0;
    cueMelody = 1 - Math.abs(changeRate - 0.28) * 2.2; // sweet spot around 0.28
    cueMelody = clamp(cueMelody, 0, 1);
  }

  const likelihood = clamp(
    0.34 * cueBand + 0.24 * cueCentre + 0.24 * cueMod + 0.18 * cueMelody,
    0,
    1
  );

  let present;
  if (manualOverride === "present") present = true;
  else if (manualOverride === "absent") present = false;
  else present = likelihood >= 0.5;

  return {
    present,
    likelihood: +likelihood.toFixed(3),
    autoDetected: likelihood >= 0.5,
    manual: manualOverride || "auto",
    cues: {
      vocalBandFraction: +vocalBandFrac.toFixed(3),
      centreDominance: +cueCentre.toFixed(3),
      syllabicModulation: +cueMod.toFixed(3),
      melodicMovement: +cueMelody.toFixed(3),
    },
    midVocalEnv: midVocal,
    envRate,
  };
}

// Quality of the vocal performance/phrasing when vocals are present. This
// evaluates presence-in-the-mix, dynamic phrasing, and consistency.
export function scoreVocals(vocalInfo, spectral) {
  if (!vocalInfo.present) return { score: 0, presence: 0, phrasing: 0, clarity: 0 };

  const env = vocalInfo.midVocalEnv;
  const m = mean(env) || 1e-9;
  const dyn = std(env, m) / m; // coefficient of variation -> phrasing dynamics

  // Presence: how strongly vocals sit in the mix (band fraction + centre).
  const presence = clamp(
    0.6 * normRange(vocalInfo.cues.vocalBandFraction, 0.2, 0.55) +
    0.4 * vocalInfo.cues.centreDominance,
    0, 1
  );

  // Phrasing: syllabic phrasing + dynamic contour (not flat, not chaotic).
  const phrasing = clamp(
    0.55 * vocalInfo.cues.syllabicModulation +
    0.45 * clamp(dyn, 0, 1),
    0, 1
  );

  // Clarity: melodic definition + presence in a controlled centre.
  const clarity = clamp(
    0.5 * vocalInfo.cues.melodicMovement +
    0.5 * vocalInfo.cues.centreDominance,
    0, 1
  );

  const raw = 0.4 * presence + 0.35 * phrasing + 0.25 * clarity;
  return {
    score: clamp(raw * 10, 0, 10),
    presence: +(presence * 10).toFixed(1),
    phrasing: +(phrasing * 10).toFixed(1),
    clarity: +(clarity * 10).toFixed(1),
  };
}
