// Iterative radix-2 Cooley-Tukey FFT (in-place, complex input).
// Sizes must be powers of two. Designed for reuse across frames to avoid GC churn.

export class FFT {
  constructor(size) {
    if ((size & (size - 1)) !== 0) {
      throw new Error(`FFT size must be a power of two, got ${size}`);
    }
    this.size = size;
    this.half = size >> 1;
    this.cosTable = new Float32Array(this.half);
    this.sinTable = new Float32Array(this.half);
    for (let i = 0; i < this.half; i++) {
      const angle = (-2 * Math.PI * i) / size;
      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }
    // Bit-reversal permutation table.
    this.rev = new Uint32Array(size);
    let bits = 0;
    while (1 << bits < size) bits++;
    for (let i = 0; i < size; i++) {
      let x = i;
      let r = 0;
      for (let b = 0; b < bits; b++) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      this.rev[i] = r;
    }
    this.re = new Float32Array(size);
    this.im = new Float32Array(size);
  }

  // Transform in place. re/im are Float32Array of length size.
  transform(re, im) {
    const n = this.size;
    const rev = this.rev;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    const cos = this.cosTable;
    const sin = this.sinTable;
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = cos[k];
          const wi = sin[k];
          const a = i + j;
          const b = a + half;
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
        }
      }
    }
  }

  // Compute magnitude spectrum of a real-valued frame (length <= size, zero padded).
  // Returns a Float32Array of length half+1 (0..Nyquist) reusing an internal buffer.
  magnitude(frame, out) {
    const n = this.size;
    const re = this.re;
    const im = this.im;
    const len = Math.min(frame.length, n);
    for (let i = 0; i < len; i++) { re[i] = frame[i]; im[i] = 0; }
    for (let i = len; i < n; i++) { re[i] = 0; im[i] = 0; }
    this.transform(re, im);
    const bins = this.half + 1;
    const mag = out || new Float32Array(bins);
    for (let i = 0; i < bins; i++) {
      mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
    }
    return mag;
  }
}
