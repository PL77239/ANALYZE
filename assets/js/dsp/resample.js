// Simple linear resampler. Good enough for feature extraction (not for playback).

export function resampleLinear(input, srIn, srOut) {
  if (srIn === srOut) return input;
  const ratio = srOut / srIn;
  const outLen = Math.max(1, Math.round(input.length * ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i / ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = pos - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

// Downmix stereo (or n channels) to a single mono channel.
export function downmix(channels) {
  if (channels.length === 1) return channels[0];
  const len = channels[0].length;
  const out = new Float32Array(len);
  const n = channels.length;
  for (let c = 0; c < n; c++) {
    const ch = channels[c];
    for (let i = 0; i < len; i++) out[i] += ch[i];
  }
  const inv = 1 / n;
  for (let i = 0; i < len; i++) out[i] *= inv;
  return out;
}
