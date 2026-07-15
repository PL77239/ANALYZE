# ANALYZE — AI Audio Track Analyzer

A **fully client-side** web app that analyzes audio tracks and returns an
AI-style critique — inspired by tools like *Grumpy Music*, but with **zero
uploads**: every byte of DSP runs in your browser via the Web Audio API and a
custom FFT. Drop an `.mp3` or `.wav` and get tempo, genre, vocal detection and a
**50-point evaluation** across five sections.

It is a static site, so it deploys to **GitHub Pages** (or any static host) with
no backend.

## What it does

- **Supported files:** `.mp3`, `.wav`
- **Tempo (BPM)** via onset-envelope autocorrelation with octave correction.
- **Genre inference** driven primarily by **BPM, groove and vocal presence**,
  plus spectral brightness and bass emphasis (rule-based classifier over ~17
  genres — House, Techno, DnB, Hip-Hop, Pop, Rock, Metal, Ambient, Jazz, …).
- **Vocal detection** (heuristic, no model needed) fusing four cues:
  vocal-band energy (300–3400 Hz), centre-panned dominance (mid vs side),
  syllabic amplitude modulation (3–8 Hz) and melodic movement. You can override
  the auto-decision (Auto / Has vocals / Instrumental).

### The 50-point evaluation

Each section scores **0–10**. Total is **out of 50**. If **no vocals** are
detected, the *Vocals & phrases* section is excluded and the total **rounds down
to a max of 40**.

| Section | What it measures |
| --- | --- |
| **Groove** | Pulse clarity, tempo stability, dynamic life, swing, syncopation |
| **Mix quality** | Frequency balance, dynamic range/crest, clipping, stereo image |
| **Vocals & phrases** | Presence in the mix, phrasing dynamics, clarity *(excluded if instrumental → max 40)* |
| **Structure & arrangement** | Section count, contrast, energy movement (self-similarity + novelty) |
| **Chord progression & harmony** | Key/tonal clarity, diatonic coherence, harmonic movement, chord variety |

You also get a **radar chart**, an **energy arc** with detected section
boundaries, a **chroma / frequency profile**, an estimated **key** and chord
progression, and written **strengths / weaknesses / recommendations** generated
from the measured metrics.

### Per-section guidance

Every section has an expandable **"What this measures & how to improve"** panel
with a plain-English explanation plus **recommended actions tailored to the
track's own metrics** (e.g. "true-peak limit to ~-1 dBTP" when clipping is
detected, or swing/velocity advice when the groove is stiff).

### Genre-aware groove (swing & off-beat)

Groove isn't judged against a rigid straight grid. For dance/urban genres
(House, Techno, DnB, Hip-Hop, Funk, …) **swing and off-beat activity are scored
as groove, not error** — matching how these styles actually derive their feel —
and the timing-stability metric accepts swung/triplet subdivisions. This follows
common production guidance (house swing ~52–57%, hip-hop ~60–70%, off-beat hats
that push the track forward).

### Reference tracks

Once BPM, genre and key are detected, the bottom of the report suggests **3
well-known reference tracks** in a similar tempo / genre / key to A/B against.
Matching tolerates half/double tempo and relative major↔minor keys (both the
detector and the catalogue values are approximate). Each card links to a search.

## How it works (methodology)

There is no ML server. The analysis is honest, transparent DSP:

1. **Decode** the file with `decodeAudioData` → PCM channels + sample rate.
2. Heavy work is offloaded to a **Web Worker** so the UI stays fluid.
3. A custom **radix-2 FFT** powers an STFT (2048 window / 512 hop) that yields
   spectral flux (onset novelty), band energies, spectral centroid/flatness/
   rolloff, an RMS envelope and a 12-bin **chroma** vector.
4. Those features feed the tempo, groove, harmony (Krumhansl–Schmuckler key +
   triad-template chords), structure (Foote-style novelty), mix and vocal
   modules, which are aggregated into the five scores + genre + feedback.

> Scores are **directional guidance**, not gospel — the vocal detector and
> genre classifier are heuristics, which is why a manual override exists.

## Project structure

```
index.html                 # UI
assets/css/styles.css       # styling (dark, glassmorphism, animated)
assets/js/main.js           # UI controller, decode, worker, canvases
assets/js/analyzer.worker.js# module worker running the pipeline
assets/js/dsp/              # the DSP engine
  fft.js window.js resample.js spectral.js
  tempo.js vocals.js mix.js structure.js harmony.js
  genre.js scoring.js feedback.js guidance.js references.js analyzer.js
test/                       # Node + headless-browser tests
```

## Run locally

Because it uses ES modules and a module worker, serve it over HTTP (opening the
file directly won't work):

```bash
npm run serve          # python3 -m http.server 8080
# then open http://localhost:8080
```

## Tests

```bash
npm test               # Node DSP pipeline checks (synthetic audio)
npm run test:browser   # headless-Chrome end-to-end (needs Chrome + a local server on :8123)
```

## Deploy to GitHub Pages

This repo includes a workflow (`.github/workflows/pages.yml`) that publishes the
site on every push to the default branch. Enable it via
**Settings → Pages → Build and deployment → Source: GitHub Actions**. The site
is served from the repo root, so no build step is required.

## License

MIT
