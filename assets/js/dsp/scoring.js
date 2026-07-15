// Aggregates the five section scores into the final evaluation.
//
// Sections (each 0-10):
//   1. Groove
//   2. Mix quality
//   3. Vocals and phrases   (excluded when no vocals -> max drops to 40)
//   4. Structure and arrangement
//   5. Chord progression, harmony
//
// Total is out of 50 when vocals are present, otherwise out of 40.

import { clamp } from "./window.js";

export function computeScores({ groove, mix, vocals, structure, harmony, vocalsPresent }) {
  const sections = [
    { key: "groove", label: "Groove", score: round1(groove.score) },
    { key: "mix", label: "Mix quality", score: round1(mix.score) },
    {
      key: "vocals",
      label: "Vocals & phrases",
      score: vocalsPresent ? round1(vocals.score) : null,
      excluded: !vocalsPresent,
    },
    { key: "structure", label: "Structure & arrangement", score: round1(structure.score) },
    { key: "harmony", label: "Chord progression & harmony", score: round1(harmony.score) },
  ];

  const maxScore = vocalsPresent ? 50 : 40;
  let total = 0;
  for (const s of sections) if (s.score !== null) total += s.score;
  total = +total.toFixed(1);

  const percent = +((total / maxScore) * 100).toFixed(1);
  const grade = gradeFor(percent);

  return { sections, total, maxScore, percent, grade };
}

function round1(x) {
  return +clamp(x, 0, 10).toFixed(1);
}

function gradeFor(percent) {
  if (percent >= 90) return { letter: "A", verdict: "Release-ready" };
  if (percent >= 80) return { letter: "A-", verdict: "Very strong" };
  if (percent >= 72) return { letter: "B+", verdict: "Strong, minor polish" };
  if (percent >= 64) return { letter: "B", verdict: "Solid, needs refinement" };
  if (percent >= 56) return { letter: "C+", verdict: "Promising, work to do" };
  if (percent >= 48) return { letter: "C", verdict: "Developing" };
  if (percent >= 38) return { letter: "D", verdict: "Early / rough" };
  return { letter: "E", verdict: "Back to the drawing board" };
}
