// Generates a synthetic stereo WAV file for browser smoke testing.
import fs from "node:fs";

const SR = 44100;
const dur = 16;
const len = dur * SR;
const L = new Float32Array(len);
const R = new Float32Array(len);
const bpm = 120;
const beat = (60 / bpm) * SR;

function hit(buf, at, amp, decay, freq) {
  for (let i = 0; i < decay * SR; i++) {
    const idx = at + i; if (idx >= buf.length) break;
    const t = i / SR;
    buf[idx] += Math.sin(2 * Math.PI * freq * t) * Math.exp(-t / decay) * amp;
  }
}
function noise(buf, at, amp, decay) {
  for (let i = 0; i < decay * SR; i++) {
    const idx = at + i; if (idx >= buf.length) break;
    const t = i / SR;
    buf[idx] += (Math.random() * 2 - 1) * Math.exp(-t / decay) * amp;
  }
}
const nBeats = Math.floor(len / beat);
for (let b = 0; b < nBeats; b++) {
  const at = Math.floor(b * beat);
  hit(L, at, 0.9, 0.18, 60); hit(R, at, 0.9, 0.18, 60);
  if (b % 2 === 1) { noise(L, at, 0.5, 0.12); noise(R, at, 0.5, 0.12); }
  noise(L, at + beat / 2, 0.1, 0.03); noise(R, at + beat / 2, 0.1, 0.03);
}
for (let i = 0; i < len; i++) {
  const t = i / SR;
  const seg = i < len / 2;
  const root = seg ? 130.81 : 174.61, third = seg ? 164.81 : 220.0, fifth = seg ? 196.0 : 261.63;
  const pad = (Math.sin(2 * Math.PI * root * t) + Math.sin(2 * Math.PI * third * t) + Math.sin(2 * Math.PI * fifth * t)) * 0.1;
  const bass = Math.sin(2 * Math.PI * (root / 2) * t) * 0.18;
  L[i] += pad + bass; R[i] += pad * 0.96 + bass;
}
let peak = 0;
for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.9 / peak;

const bytesPerSample = 2;
const dataLen = len * 2 * bytesPerSample;
const buf = Buffer.alloc(44 + dataLen);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + dataLen, 4); buf.write("WAVE", 8);
buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2 * bytesPerSample, 28);
buf.writeUInt16LE(2 * bytesPerSample, 32); buf.writeUInt16LE(16, 34);
buf.write("data", 36); buf.writeUInt32LE(dataLen, 40);
let off = 44;
for (let i = 0; i < len; i++) {
  const l = Math.max(-1, Math.min(1, L[i] * g));
  const r = Math.max(-1, Math.min(1, R[i] * g));
  buf.writeInt16LE((l * 32767) | 0, off); off += 2;
  buf.writeInt16LE((r * 32767) | 0, off); off += 2;
}
fs.writeFileSync(new URL("./sample.wav", import.meta.url), buf);
console.log("wrote test/sample.wav", (buf.length / 1048576).toFixed(2), "MB");
