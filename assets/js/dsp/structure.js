// Structure & arrangement analysis via a self-similarity matrix and a novelty
// curve (Foote's method). Detects section boundaries, measures how many
// distinct sections exist and how much dynamic/timbral contrast there is.

import { clamp, mean, std, smooth, normRange, percentile } from "./window.js";

// Aggregate the fine STFT frames into coarse feature vectors at ~1-2 Hz.
function coarseFeatures(spectral, targetRate) {
  const framesPerSec = spectral.envRate; // frames/sec of STFT (sr/hop)
  const group = Math.max(1, Math.round(framesPerSec / targetRate));
  const nOut = Math.floor(spectral.nFrames / group);
  const feats = [];
  const energies = new Float32Array(nOut);
  for (let o = 0; o < nOut; o++) {
    const start = o * group;
    const chroma = new Float32Array(12);
    const timbre = new Float32Array(spectral.nBands);
    let e = 0;
    for (let g = 0; g < group; g++) {
      const fi = start + g;
      const c = spectral.chroma[fi];
      const b = spectral.bandEnergy[fi];
      for (let k = 0; k < 12; k++) chroma[k] += c[k];
      for (let k = 0; k < spectral.nBands; k++) timbre[k] += b[k];
      e += spectral.rms[fi];
    }
    // L2 normalise each part so similarity focuses on shape not loudness.
    l2norm(chroma);
    l2norm(timbre);
    const vec = new Float32Array(12 + spectral.nBands);
    vec.set(chroma, 0);
    vec.set(timbre, 12);
    feats.push(vec);
    energies[o] = e / group;
  }
  return { feats, energies, rate: framesPerSec / group };
}

function l2norm(v) {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  s = Math.sqrt(s) || 1e-9;
  for (let i = 0; i < v.length; i++) v[i] /= s;
}

function cosineSim(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d; // already normalised
}

export function analyzeStructure(spectral, durationSec) {
  const { feats, energies, rate } = coarseFeatures(spectral, 2);
  const n = feats.length;
  if (n < 8) {
    return { score: 0, sections: 1, boundaries: [], contrast: 0, energyArc: [] };
  }

  // Novelty curve using a checkerboard kernel over the similarity matrix.
  // We compute novelty on the fly (avoid storing the full NxN matrix).
  const K = Math.max(4, Math.round(rate * 4)); // ~4s half-kernel
  const novelty = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let score = 0;
    for (let a = 1; a <= K; a++) {
      for (let b = 1; b <= K; b++) {
        const iPast = i - a, iFut = i + b - 1;
        if (iPast < 0 || iFut >= n) continue;
        // Gaussian taper of the checkerboard kernel.
        const w = Math.exp(-0.5 * ((a * a + b * b) / (K * K)));
        // Cross-block (past vs future) similarity is subtracted, within-block added.
        score += w * (2 * cosineSim(feats[iPast], feats[iFut]) - cosineSim(feats[i], feats[iFut]) - cosineSim(feats[iPast], feats[i]));
      }
    }
    novelty[i] = -score; // high when past and future differ (a boundary)
  }

  // Normalise novelty and peak-pick boundaries.
  const nv = smooth(novelty, 1);
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < n; i++) { if (nv[i] < mn) mn = nv[i]; if (nv[i] > mx) mx = nv[i]; }
  const span = mx - mn || 1e-9;
  for (let i = 0; i < n; i++) nv[i] = (nv[i] - mn) / span;

  const thr = percentile(nv, 78);
  const minGap = Math.round(rate * 8); // sections at least ~8s apart
  const boundaries = [];
  let last = -minGap;
  for (let i = 2; i < n - 2; i++) {
    if (nv[i] > thr && nv[i] >= nv[i - 1] && nv[i] >= nv[i + 1] && i - last >= minGap) {
      boundaries.push(i);
      last = i;
    }
  }
  const sections = boundaries.length + 1;

  // Contrast: average timbral/harmonic distance between adjacent sections.
  const segStarts = [0, ...boundaries, n];
  const segVecs = [];
  const segEnergy = [];
  for (let s = 0; s < segStarts.length - 1; s++) {
    const a = segStarts[s], b = segStarts[s + 1];
    const v = new Float32Array(feats[0].length);
    let e = 0;
    for (let i = a; i < b; i++) { for (let k = 0; k < v.length; k++) v[k] += feats[i][k]; e += energies[i]; }
    for (let k = 0; k < v.length; k++) v[k] /= (b - a);
    l2norm(v);
    segVecs.push(v);
    segEnergy.push(e / (b - a));
  }
  let contrast = 0;
  for (let s = 1; s < segVecs.length; s++) contrast += 1 - cosineSim(segVecs[s], segVecs[s - 1]);
  contrast = segVecs.length > 1 ? contrast / (segVecs.length - 1) : 0;

  // Energy arc: does the track build and vary (intro/verse/drop dynamics)?
  const eMax = Math.max(...energies) || 1e-9;
  const energyArc = Array.from(energies, (e) => +(e / eMax).toFixed(3));
  const energyVar = std(energies, mean(energies)) / (mean(energies) || 1e-9);

  // Score: reward an appropriate number of sections (roughly 3-8 for a full
  // song), meaningful contrast between them, and dynamic energy movement.
  const idealSections = clamp(1 - Math.abs(sections - 5) / 6, 0, 1);
  const contrastScore = clamp(normRange(contrast, 0.05, 0.4), 0, 1);
  const dynamicScore = clamp(normRange(energyVar, 0.1, 0.7), 0, 1);

  // Very short clips can't really have a full arrangement; scale expectations.
  const lengthFactor = clamp(normRange(durationSec, 20, 90), 0.35, 1);

  const raw = (0.4 * idealSections + 0.35 * contrastScore + 0.25 * dynamicScore) * (0.6 + 0.4 * lengthFactor);

  return {
    score: clamp(raw * 10, 0, 10),
    sections,
    boundaries: boundaries.map((b) => +(b / rate).toFixed(1)),
    contrast: +contrast.toFixed(3),
    energyVar: +energyVar.toFixed(3),
    energyArc,
    idealSectionsScore: +(idealSections * 10).toFixed(1),
    contrastScore: +(contrastScore * 10).toFixed(1),
    dynamicScore: +(dynamicScore * 10).toFixed(1),
  };
}
