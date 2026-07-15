// Module worker: runs the heavy DSP off the main thread so the UI stays fluid.

import { analyze } from "./dsp/analyzer.js";

self.onmessage = (e) => {
  const { type } = e.data;
  if (type !== "analyze") return;
  const { channels, sampleRate, options } = e.data;
  try {
    const chans = channels.map((buf) => new Float32Array(buf));
    const result = analyze(chans, sampleRate, options || {}, (p) => {
      self.postMessage({ type: "progress", ...p });
    });
    self.postMessage({ type: "result", result });
  } catch (err) {
    self.postMessage({ type: "error", message: err && err.message ? err.message : String(err), stack: err && err.stack });
  }
};
