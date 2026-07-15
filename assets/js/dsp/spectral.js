// Short-time Fourier analysis. Runs the STFT once and derives the frame-level
// features that the other analysis modules consume: spectral flux (onset
// envelope), per-frame band energies, spectral centroid / flatness / rolloff,
// RMS envelope and a 12-bin chroma vector.

import { FFT } from "./fft.js";
import { hann } from "./window.js";

// Pitch class of a given frequency (0 = C). Reference A4 = 440Hz.
function chromaBinForFreq(freq) {
  if (freq <= 0) return -1;
  const midi = 69 + 12 * Math.log2(freq / 440);
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return pc;
}

export function computeSTFT(mono, sampleRate, opts = {}) {
  const frameSize = opts.frameSize || 2048;
  const hop = opts.hop || 512;
  const fft = new FFT(frameSize);
  const win = hann(frameSize);
  const bins = frameSize / 2 + 1;
  const binHz = sampleRate / frameSize;

  const nFrames = Math.max(0, Math.floor((mono.length - frameSize) / hop) + 1);

  // Frequency band edges (Hz) for balance/mix and timbre analysis.
  const bandEdges = [0, 60, 120, 250, 500, 1000, 2000, 4000, 8000, 16000, sampleRate / 2];
  const nBands = bandEdges.length - 1;

  // Precompute the band index for each bin.
  const binBand = new Int16Array(bins);
  for (let b = 0; b < bins; b++) {
    const f = b * binHz;
    let band = nBands - 1;
    for (let k = 0; k < nBands; k++) {
      if (f >= bandEdges[k] && f < bandEdges[k + 1]) { band = k; break; }
    }
    binBand[b] = band;
  }

  // Precompute chroma pitch class per bin (only for musically relevant range).
  const binChroma = new Int16Array(bins);
  for (let b = 0; b < bins; b++) {
    const f = b * binHz;
    binChroma[b] = f >= 55 && f <= 5000 ? chromaBinForFreq(f) : -1;
  }

  const flux = new Float32Array(nFrames);
  const rms = new Float32Array(nFrames);
  const centroid = new Float32Array(nFrames);
  const flatness = new Float32Array(nFrames);
  const rolloff = new Float32Array(nFrames);
  const bandEnergy = []; // nFrames arrays of length nBands
  const chroma = [];     // nFrames arrays of length 12

  let prevMag = new Float32Array(bins);
  const frameBuf = new Float32Array(frameSize);
  let mag = new Float32Array(bins);

  const envRate = sampleRate / hop;

  for (let fi = 0; fi < nFrames; fi++) {
    const start = fi * hop;
    let sumSq = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = mono[start + i] * win[i];
      frameBuf[i] = s;
      sumSq += s * s;
    }
    rms[fi] = Math.sqrt(sumSq / frameSize);

    mag = fft.magnitude(frameBuf, mag);

    // Spectral flux (positive differences) = onset novelty.
    let fx = 0;
    let totalMag = 0;
    let weighted = 0;
    let geoLog = 0;
    let arithMean = 0;
    let nz = 0;
    const bands = new Float32Array(nBands);
    const chr = new Float32Array(12);

    for (let b = 1; b < bins; b++) {
      const m = mag[b];
      const d = m - prevMag[b];
      if (d > 0) fx += d;
      totalMag += m;
      weighted += m * (b * binHz);
      if (m > 1e-9) { geoLog += Math.log(m); arithMean += m; nz++; }
      bands[binBand[b]] += m * m;
      const pc = binChroma[b];
      if (pc >= 0) chr[pc] += m;
    }
    flux[fi] = fx;
    centroid[fi] = totalMag > 0 ? weighted / totalMag : 0;

    // Spectral flatness = geometric mean / arithmetic mean of magnitudes.
    if (nz > 0) {
      const gm = Math.exp(geoLog / nz);
      const am = arithMean / nz;
      flatness[fi] = am > 0 ? gm / am : 0;
    }

    // Spectral rolloff (85% of energy).
    let cum = 0;
    const thresh = 0.85 * totalMag;
    let ro = 0;
    for (let b = 1; b < bins; b++) {
      cum += mag[b];
      if (cum >= thresh) { ro = b * binHz; break; }
    }
    rolloff[fi] = ro;

    bandEnergy.push(bands);
    chroma.push(chr);

    const tmp = prevMag; prevMag = mag; mag = tmp;
  }

  return {
    frameSize, hop, sampleRate, nFrames, envRate,
    bandEdges, nBands,
    flux, rms, centroid, flatness, rolloff, bandEnergy, chroma,
  };
}
