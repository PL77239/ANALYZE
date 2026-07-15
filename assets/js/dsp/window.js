// Window functions and small math helpers shared across the DSP modules.

export function hann(size) {
  const w = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
  }
  return w;
}

export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

export function mean(arr) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return arr.length ? s / arr.length : 0;
}

export function std(arr, m) {
  if (!arr.length) return 0;
  const mu = m === undefined ? mean(arr) : m;
  let s = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - mu;
    s += d * d;
  }
  return Math.sqrt(s / arr.length);
}

export function median(arr) {
  if (!arr.length) return 0;
  const c = Array.from(arr).sort((a, b) => a - b);
  const mid = c.length >> 1;
  return c.length % 2 ? c[mid] : 0.5 * (c[mid - 1] + c[mid]);
}

export function percentile(arr, p) {
  if (!arr.length) return 0;
  const c = Array.from(arr).sort((a, b) => a - b);
  const idx = clamp(Math.round((p / 100) * (c.length - 1)), 0, c.length - 1);
  return c[idx];
}

// Map a value from an input range to 0..1 with soft clamping.
export function normRange(x, lo, hi) {
  if (hi === lo) return 0;
  return clamp((x - lo) / (hi - lo), 0, 1);
}

// Smooth a 1D signal with a moving average of the given radius.
export function smooth(arr, radius) {
  if (radius <= 0) return Float32Array.from(arr);
  const n = arr.length;
  const out = new Float32Array(n);
  let acc = 0;
  const win = 2 * radius + 1;
  for (let i = 0; i < Math.min(radius, n); i++) acc += arr[i];
  for (let i = 0; i < n; i++) {
    const add = i + radius;
    const rem = i - radius - 1;
    if (add < n) acc += arr[add];
    if (rem >= 0) acc -= arr[rem];
    const lo = Math.max(0, i - radius);
    const hi = Math.min(n - 1, i + radius);
    out[i] = acc / (hi - lo + 1);
  }
  return out;
}
