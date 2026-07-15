// Mix quality analysis: loudness & dynamics, frequency balance, stereo image,
// and clipping / distortion. Operates on the full-band stereo signal.

import { clamp, mean, std, normRange } from "./window.js";

// Approximate short-term dynamic range from block RMS distribution.
function dynamicRange(mono, sampleRate) {
  const block = Math.floor(0.3 * sampleRate); // 300 ms blocks
  if (block < 1) return { crest: 0, dr: 0, rms: 0, peak: 0 };
  const rmsValues = [];
  let peak = 0;
  for (let start = 0; start + block <= mono.length; start += block) {
    let s = 0;
    for (let i = 0; i < block; i++) {
      const v = mono[start + i];
      s += v * v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    const r = Math.sqrt(s / block);
    if (r > 1e-6) rmsValues.push(r);
  }
  if (!rmsValues.length) return { crest: 0, dr: 0, rms: 0, peak };
  rmsValues.sort((a, b) => a - b);
  const loud = rmsValues[Math.floor(rmsValues.length * 0.95)];
  const soft = rmsValues[Math.floor(rmsValues.length * 0.1)];
  const overallRms = Math.sqrt(mean(rmsValues.map((r) => r * r)));
  const dr = 20 * Math.log10((loud + 1e-9) / (soft + 1e-9));
  const crest = 20 * Math.log10((peak + 1e-9) / (overallRms + 1e-9));
  return { crest, dr, rms: overallRms, peak };
}

function clippingRate(channels) {
  let clipped = 0, total = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i += 4) { // stride for speed
      total++;
      if (Math.abs(ch[i]) >= 0.9999) clipped++;
    }
  }
  return total > 0 ? clipped / total : 0;
}

// Frequency balance vs a broadly "pleasant" target spectral tilt.
function frequencyBalance(spectral) {
  const be = spectral.bandEnergy;
  const nBands = spectral.nBands;
  const sum = new Float64Array(nBands);
  for (let fi = 0; fi < be.length; fi++) {
    const bands = be[fi];
    for (let b = 0; b < nBands; b++) sum[b] += bands[b];
  }
  let total = 0;
  for (let b = 0; b < nBands; b++) total += sum[b];
  total = total || 1e-9;
  const frac = Array.from(sum, (s) => s / total);

  // Group into perceptual regions: sub(0-1), bass(1-2), lowmid(2-3),
  // mid(3-5), high(6-7), air(8-9). Compare distribution to a target curve.
  const regions = {
    sub: frac[0],
    bass: frac[1] + frac[2],
    lowMid: frac[3],
    mid: frac[4] + frac[5],
    high: frac[6] + frac[7],
    air: frac[8] + frac[9],
  };
  // Target proportions (roughly balanced, bass-forward modern master).
  const target = { sub: 0.08, bass: 0.28, lowMid: 0.2, mid: 0.26, high: 0.13, air: 0.05 };
  let dev = 0;
  for (const k of Object.keys(target)) dev += Math.abs(regions[k] - target[k]);
  const balance = clamp(1 - dev / 1.1, 0, 1);
  return { regions, balance };
}

export function analyzeMix(channels, mono, sampleRate, spectral) {
  const dr = dynamicRange(mono, sampleRate);
  const clip = clippingRate(channels);
  const { regions, balance } = frequencyBalance(spectral);

  // Stereo correlation / width (mono-safe check).
  let correlation = 1;
  let width = 0;
  if (channels.length >= 2) {
    const L = channels[0], R = channels[1];
    const n = Math.min(L.length, R.length);
    let sLR = 0, sLL = 0, sRR = 0, sideE = 0, midE = 0;
    for (let i = 0; i < n; i += 2) {
      const l = L[i], r = R[i];
      sLR += l * r; sLL += l * l; sRR += r * r;
      const mid = (l + r) * 0.5, sd = (l - r) * 0.5;
      midE += mid * mid; sideE += sd * sd;
    }
    correlation = sLL > 0 && sRR > 0 ? sLR / Math.sqrt(sLL * sRR) : 1;
    width = midE + sideE > 0 ? sideE / (midE + sideE) : 0;
  }

  // Sub-score components (each 0..1).
  // Loudness/dynamics: reward a healthy DR (not over-compressed, not too quiet).
  const drScore = clamp(normRange(dr.dr, 3, 14), 0, 1);
  const crestScore = clamp(normRange(dr.crest, 6, 16), 0, 1);
  const loudnessScore = clamp(normRange(dr.rms, 0.03, 0.3), 0, 1);
  const dynamicsScore = 0.5 * drScore + 0.3 * crestScore + 0.2 * loudnessScore;

  // Clipping penalty.
  const clipScore = clamp(1 - clip * 120, 0, 1);

  // Stereo: some width is good; correlation shouldn't be negative (phase issues).
  const widthScore = clamp(normRange(width, 0.02, 0.4), 0, 1);
  const phaseScore = clamp((correlation + 0.2) / 1.0, 0, 1); // penalise anti-phase
  const stereoScore = channels.length >= 2
    ? 0.6 * widthScore + 0.4 * phaseScore
    : 0.5; // mono file: neutral

  const raw =
    0.34 * balance +
    0.3 * dynamicsScore +
    0.18 * clipScore +
    0.18 * stereoScore;

  return {
    score: clamp(raw * 10, 0, 10),
    balanceScore: +(balance * 10).toFixed(1),
    dynamicsScore: +(dynamicsScore * 10).toFixed(1),
    clipScore: +(clipScore * 10).toFixed(1),
    stereoScore: +(stereoScore * 10).toFixed(1),
    metrics: {
      dynamicRangeDb: +dr.dr.toFixed(1),
      crestFactorDb: +dr.crest.toFixed(1),
      integratedRms: +dr.rms.toFixed(3),
      peak: +dr.peak.toFixed(3),
      clippingPercent: +(clip * 100).toFixed(2),
      stereoCorrelation: +correlation.toFixed(2),
      stereoWidth: +width.toFixed(2),
      bands: regions,
    },
  };
}
