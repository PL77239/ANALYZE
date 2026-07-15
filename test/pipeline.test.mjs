// Node-side validation of the DSP pipeline using synthetic signals.
// This exercises analyze() directly (no browser Web Audio needed) and asserts
// the analysis produces sane, expected-range outputs.

import assert from "node:assert";
import { analyze } from "../assets/js/dsp/analyzer.js";
import { grooveScore } from "../assets/js/dsp/tempo.js";

const SR = 44100;

function makeStereo(len) {
  return [new Float32Array(len), new Float32Array(len)];
}

// A drum-like impulse envelope (fast attack, exp decay).
function hit(buf, at, amp, decay, freq) {
  for (let i = 0; i < decay * SR; i++) {
    const idx = at + i;
    if (idx >= buf.length) break;
    const t = i / SR;
    const env = Math.exp(-t / decay) * amp;
    buf[idx] += Math.sin(2 * Math.PI * freq * t) * env;
  }
}
function noiseHit(buf, at, amp, decay) {
  for (let i = 0; i < decay * SR; i++) {
    const idx = at + i;
    if (idx >= buf.length) break;
    const t = i / SR;
    buf[idx] += (Math.random() * 2 - 1) * Math.exp(-t / decay) * amp;
  }
}

// Build a 20s instrumental "track": 120 BPM 4/4 beat + bass + a chord pad that
// changes across two sections.
function buildInstrumental() {
  const dur = 24;
  const len = dur * SR;
  const [L, R] = makeStereo(len);
  const bpm = 120;
  const beat = (60 / bpm) * SR;
  const nBeats = Math.floor(len / beat);

  for (let b = 0; b < nBeats; b++) {
    const at = Math.floor(b * beat);
    // Kick on every beat, snare on 2 and 4, hats on eighths.
    hit(L, at, 0.9, 0.18, 60); hit(R, at, 0.9, 0.18, 60);
    if (b % 2 === 1) { noiseHit(L, at, 0.5, 0.12); noiseHit(R, at, 0.5, 0.12); }
    noiseHit(L, at + beat / 2, 0.12, 0.03); noiseHit(R, at + beat / 2, 0.12, 0.03);
  }

  // Bass + chords: section A (C major) first half, section F major second half.
  const chords = [
    { start: 0, end: len / 2, root: 130.81, third: 164.81, fifth: 196.0 }, // C E G
    { start: len / 2, end: len, root: 174.61, third: 220.0, fifth: 261.63 }, // F A C
  ];
  for (const c of chords) {
    for (let i = c.start; i < c.end; i++) {
      const t = i / SR;
      const amp = c.end - c.start === len ? 0.1 : 0.12;
      const bass = Math.sin(2 * Math.PI * (c.root / 2) * t) * 0.18;
      const pad =
        (Math.sin(2 * Math.PI * c.root * t) +
          Math.sin(2 * Math.PI * c.third * t) +
          Math.sin(2 * Math.PI * c.fifth * t)) * amp;
      L[i] += bass + pad * 1.0;
      R[i] += bass + pad * 0.96; // slight stereo
    }
  }

  // Normalise to avoid clipping.
  normalize([L, R], 0.9);
  return { channels: [L, R], sampleRate: SR, expectedBpm: bpm };
}

// Track with an added centre "vocal": a pitched, vibrato, syllabically-gated
// tone in the vocal band.
function addVocal(channels) {
  const [L, R] = channels;
  const len = L.length;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    // syllabic gate ~4 Hz, pitch ~ 300 Hz with vibrato and melody drift
    const gate = Math.max(0, Math.sin(2 * Math.PI * 4 * t)) ** 2;
    const pitch = 300 + 40 * Math.sin(2 * Math.PI * 0.3 * t) + 6 * Math.sin(2 * Math.PI * 5.5 * t);
    const harm = Math.sin(2 * Math.PI * pitch * t) + 0.5 * Math.sin(2 * Math.PI * 2 * pitch * t) + 0.3 * Math.sin(2 * Math.PI * 3 * pitch * t);
    const v = harm * gate * 0.22;
    L[i] += v; R[i] += v; // centre panned
  }
  normalize(channels, 0.95);
  return channels;
}

function normalize(channels, target) {
  let peak = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
  if (peak === 0) return;
  const g = target / peak;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) ch[i] *= g;
}

function run() {
  let failures = 0;
  const check = (name, cond, extra = "") => {
    if (cond) console.log(`  \u2713 ${name}`);
    else { console.log(`  \u2717 ${name} ${extra}`); failures++; };
  };

  console.log("\n=== Instrumental track ===");
  const inst = buildInstrumental();
  const r1 = analyze(inst.channels, inst.sampleRate, {});
  console.log(`  bpm=${r1.tempo.bpm} genre=${r1.genre.primary.name} total=${r1.scores.total}/${r1.scores.maxScore} vocals=${r1.vocalsPresent}`);
  console.log(`  key=${r1.sections.harmony.key} sections=${r1.sections.structure.sections} groove=${r1.sections.groove.score.toFixed(1)}`);

  check("BPM detected near 120", Math.abs(r1.tempo.bpm - 120) <= 4, `(got ${r1.tempo.bpm})`);
  check("Max score is 40 when instrumental", r1.scores.maxScore === 40 || r1.vocalsPresent, `(vocalsPresent=${r1.vocalsPresent}, max=${r1.scores.maxScore})`);
  check("Total within max", r1.scores.total <= r1.scores.maxScore + 0.01);
  check("Five sections present", r1.scores.sections.length === 5);
  check("Groove score > 0", r1.sections.groove.score > 0);
  check("Structure found >= 2 sections", r1.sections.structure.sections >= 2, `(got ${r1.sections.structure.sections})`);
  check("Key is C-ish major", r1.sections.harmony.key.startsWith("C") || r1.sections.harmony.key.startsWith("F"), `(got ${r1.sections.harmony.key})`);
  check("Feedback produced", r1.feedback.strengths.length > 0 && r1.feedback.recommendations.length > 0);
  check("Radar has 5 axes", r1.viz.radar.length === 5);
  check("Three reference tracks returned", r1.references.length === 3, `(got ${r1.references.length})`);
  check("References have search links", r1.references.every((x) => x.search.startsWith("https://")));
  console.log(`  refs: ${r1.references.map((x) => `${x.title} (${x.bpm}bpm/${x.key})`).join(" | ")}`);
  check("Guidance for all 5 sections", Object.keys(r1.guidance).length === 5);
  check("Groove guidance has actions", r1.guidance["Groove"].actions.length > 0);
  check("Vocal guidance notes exclusion when instrumental", r1.guidance["Vocals & phrases"].actions.join(" ").includes("40"));

  console.log("\n=== Track with vocals (manual override present) ===");
  const withVoc = addVocal(buildInstrumental().channels);
  const r2 = analyze(withVoc, SR, { vocalOverride: "present" });
  console.log(`  vocals=${r2.vocalsPresent} vocalScore=${r2.sections.vocals.score.toFixed(1)} total=${r2.scores.total}/${r2.scores.maxScore}`);
  check("Max score is 50 with vocals", r2.scores.maxScore === 50);
  check("Vocal section scored > 0", r2.sections.vocals.score > 0);
  check("Vocals present in scores.sections", r2.scores.sections.find((s) => s.label === "Vocals & phrases").score !== null);

  console.log("\n=== Auto vocal detection sensitivity ===");
  const autoVoc = analyze(addVocal(buildInstrumental().channels), SR, {});
  const autoInst = analyze(buildInstrumental().channels, SR, {});
  console.log(`  vocal-track likelihood=${autoVoc.vocalDetection.likelihood} | instrumental likelihood=${autoInst.vocalDetection.likelihood}`);
  check("Vocal track scores higher likelihood than instrumental", autoVoc.vocalDetection.likelihood > autoInst.vocalDetection.likelihood, `(${autoVoc.vocalDetection.likelihood} vs ${autoInst.vocalDetection.likelihood})`);

  console.log("\n=== Genre-aware groove (swing / off-beat) ===");
  const swungMetrics = { pulseClarity: 0.7, stability: 0.7, dynamics: 0.7, syncopation: 0.65, swing: 0.4 };
  const edmScore = grooveScore(swungMetrics, "Techno");
  const orchScore = grooveScore(swungMetrics, "Classical / Orchestral");
  console.log(`  same swung groove -> Techno=${edmScore} vs Classical=${orchScore}`);
  check("Swing/off-beat rewarded for dance genres over non-dance", edmScore > orchScore, `(${edmScore} vs ${orchScore})`);
  check("Straight groove not broken", grooveScore({ pulseClarity: 0.8, stability: 0.9, dynamics: 0.6, syncopation: 0.1, swing: 0 }, "House") > 6);

  console.log("\n=== Silence / edge case ===");
  const silence = makeStereo(SR * 5);
  const r3 = analyze(silence, SR, {});
  check("Silence does not crash and yields finite total", Number.isFinite(r3.scores.total));

  console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}\n`);
  process.exit(failures === 0 ? 0 : 1);
}

run();
