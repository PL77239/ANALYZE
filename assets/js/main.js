// UI controller: file intake, decoding, worker orchestration, rendering and
// the interactive visualizations. All analysis runs client-side.

const els = {
  intro: document.getElementById("intro"),
  dropzone: document.getElementById("dropzone"),
  fileInput: document.getElementById("fileInput"),
  progress: document.getElementById("progress"),
  progressStage: document.getElementById("progressStage"),
  progressPct: document.getElementById("progressPct"),
  progressBar: document.getElementById("progressBar"),
  progressFile: document.getElementById("progressFile"),
  errorBox: document.getElementById("errorBox"),
  errorMsg: document.getElementById("errorMsg"),
  results: document.getElementById("results"),
  scoreTotal: document.getElementById("scoreTotal"),
  scoreMax: document.getElementById("scoreMax"),
  scoreGrade: document.getElementById("scoreGrade"),
  ringFg: document.getElementById("ringFg"),
  trackName: document.getElementById("trackName"),
  verdict: document.getElementById("verdict"),
  metaChips: document.getElementById("metaChips"),
  player: document.getElementById("player"),
  radar: document.getElementById("radar"),
  genrePrimary: document.getElementById("genrePrimary"),
  genreList: document.getElementById("genreList"),
  vocalState: document.getElementById("vocalState"),
  vocalCues: document.getElementById("vocalCues"),
  sections: document.getElementById("sections"),
  energyArc: document.getElementById("energyArc"),
  chroma: document.getElementById("chroma"),
  keyNote: document.getElementById("keyNote"),
  feedbackSummary: document.getElementById("feedbackSummary"),
  fbStrengths: document.getElementById("fbStrengths"),
  fbWeaknesses: document.getElementById("fbWeaknesses"),
  fbRecs: document.getElementById("fbRecs"),
  referenceList: document.getElementById("referenceList"),
  refIntro: document.getElementById("refIntro"),
  analysisTime: document.getElementById("analysisTime"),
};

const SECTION_COLORS = {
  Groove: "#7c5cff",
  "Mix quality": "#22d3ee",
  "Vocals & phrases": "#f472b6",
  "Structure & arrangement": "#34d399",
  "Chord progression & harmony": "#fbbf24",
};

let currentFile = null;
let currentChannels = null; // Float32Array[] cached for re-analysis on override
let currentSampleRate = 0;
let currentResult = null;
let worker = null;
let objectUrl = null;

// ---------- File intake ----------

function isSupported(file) {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".mp3") || name.endsWith(".wav") ||
    ["audio/mpeg", "audio/wav", "audio/x-wav", "audio/wave"].includes(file.type)
  );
}

els.dropzone.addEventListener("click", () => els.fileInput.click());
els.dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); els.fileInput.click(); }
});
els.fileInput.addEventListener("change", (e) => {
  if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
});

["dragenter", "dragover"].forEach((ev) =>
  els.dropzone.addEventListener(ev, (e) => { e.preventDefault(); els.dropzone.classList.add("drag"); })
);
["dragleave", "drop"].forEach((ev) =>
  els.dropzone.addEventListener(ev, (e) => { e.preventDefault(); els.dropzone.classList.remove("drag"); })
);
els.dropzone.addEventListener("drop", (e) => {
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) handleFile(f);
});

document.querySelectorAll("[data-reset]").forEach((b) => b.addEventListener("click", reset));

document.querySelectorAll(".seg-btn").forEach((b) =>
  b.addEventListener("click", () => {
    const mode = b.dataset.vocal;
    document.querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
    if (currentChannels) runAnalysis({ vocalOverride: mode === "auto" ? null : mode });
  })
);

async function handleFile(file) {
  if (!isSupported(file)) {
    showError(`Unsupported file "${file.name}". Please choose a .mp3 or .wav file.`);
    return;
  }
  currentFile = file;
  showProgress(`Reading ${file.name}…`, 2, file);

  try {
    const arrayBuffer = await file.arrayBuffer();
    setProgress("Decoding audio", 8);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    ctx.close();

    currentSampleRate = audioBuffer.sampleRate;
    currentChannels = [];
    for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
      currentChannels.push(audioBuffer.getChannelData(c).slice());
    }

    // Set up the audio player.
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    els.player.src = objectUrl;

    // Reset override to auto for a new file.
    document.querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x.dataset.vocal === "auto"));

    runAnalysis({ vocalOverride: null });
  } catch (err) {
    console.error(err);
    showError(`Could not decode "${file.name}". The file may be corrupt or use an unsupported codec. (${err.message || err})`);
  }
}

function runAnalysis(options) {
  showProgress(`Analyzing ${currentFile.name}…`, 12, currentFile);

  if (worker) worker.terminate();
  worker = new Worker(new URL("./analyzer.worker.js", import.meta.url), { type: "module" });

  // Copy channels so we can keep the originals for re-analysis (transfer moves them).
  const channelBuffers = currentChannels.map((c) => c.slice().buffer);

  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === "progress") {
      setProgress(msg.stage, msg.percent);
    } else if (msg.type === "result") {
      currentResult = msg.result;
      renderResult(msg.result);
    } else if (msg.type === "error") {
      console.error("Worker error:", msg.message, msg.stack);
      showError(`Analysis failed: ${msg.message}`);
    }
  };
  worker.onerror = (e) => showError(`Analysis worker error: ${e.message}`);

  worker.postMessage(
    { type: "analyze", channels: channelBuffers, sampleRate: currentSampleRate, options },
    channelBuffers
  );
}

// ---------- View state ----------

function showProgress(fileLabel, pct, file) {
  els.intro.classList.add("hidden");
  els.results.classList.add("hidden");
  els.errorBox.classList.add("hidden");
  els.progress.classList.remove("hidden");
  els.progressFile.textContent = file ? `${file.name} · ${(file.size / 1048576).toFixed(1)} MB` : "";
  setProgress(fileLabel, pct);
}
function setProgress(stage, pct) {
  els.progressStage.textContent = stage;
  els.progressPct.textContent = `${Math.round(pct)}%`;
  els.progressBar.style.width = `${pct}%`;
}
function showError(message) {
  els.progress.classList.add("hidden");
  els.results.classList.add("hidden");
  els.errorBox.classList.remove("hidden");
  els.errorMsg.textContent = message;
}
function reset() {
  els.results.classList.add("hidden");
  els.progress.classList.add("hidden");
  els.errorBox.classList.add("hidden");
  els.intro.classList.remove("hidden");
  els.fileInput.value = "";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------- Rendering ----------

function renderResult(r) {
  els.progress.classList.add("hidden");
  els.errorBox.classList.add("hidden");
  els.results.classList.remove("hidden");

  // Overview
  els.trackName.textContent = currentFile ? currentFile.name.replace(/\.(mp3|wav)$/i, "") : "track";
  els.scoreMax.textContent = `/${r.scores.maxScore}`;
  els.scoreGrade.textContent = `${r.scores.grade.letter} · ${r.scores.percent}%`;
  els.verdict.textContent = r.scores.grade.verdict;
  animateNumber(els.scoreTotal, r.scores.total, 900);

  // Score ring
  const circumference = 2 * Math.PI * 52;
  els.ringFg.style.strokeDasharray = `${circumference}`;
  const frac = r.scores.total / r.scores.maxScore;
  requestAnimationFrame(() => {
    els.ringFg.style.strokeDashoffset = `${circumference * (1 - frac)}`;
  });

  // Meta chips
  els.metaChips.innerHTML = "";
  chip(`<b>${r.tempo.bpm}</b> BPM`);
  chip(`Key <b>${r.sections.harmony.key}</b>`);
  chip(`<b>${formatDuration(r.meta.duration)}</b>`);
  chip(`${r.meta.channels === 1 ? "Mono" : "Stereo"} · ${(r.meta.sampleRate / 1000).toFixed(1)} kHz`);
  chip(r.vocalsPresent ? "Vocals detected" : "Instrumental");

  // Genre
  els.genrePrimary.textContent = r.genre.primary.name;
  els.genreList.innerHTML = "";
  r.genre.candidates.forEach((g) => {
    const pct = Math.round(g.confidence * 100);
    const item = document.createElement("div");
    item.className = "genre-item";
    item.innerHTML = `<span class="g-name">${g.name}</span>
      <span class="g-bar"><span class="g-fill" style="width:${pct}%"></span></span>
      <span class="g-val">${pct}%</span>`;
    els.genreList.appendChild(item);
  });

  // Vocal detection
  const vd = r.vocalDetection;
  els.vocalState.className = `vocal-state ${r.vocalsPresent ? "present" : "absent"}`;
  els.vocalState.textContent = r.vocalsPresent
    ? `Vocals present (${Math.round(vd.likelihood * 100)}% confidence)`
    : `Instrumental (${Math.round((1 - vd.likelihood) * 100)}% confidence)`;
  els.vocalCues.innerHTML = "";
  const cueLabels = {
    vocalBandFraction: "Vocal-band energy",
    centreDominance: "Centre dominance",
    syllabicModulation: "Syllabic rhythm",
    melodicMovement: "Melodic movement",
  };
  Object.entries(cueLabels).forEach(([k, label]) => {
    const v = Math.round((vd.cues[k] || 0) * 100);
    const row = document.createElement("div");
    row.className = "vocal-cue";
    row.innerHTML = `<span class="c-name">${label}</span>
      <span class="c-bar"><span class="c-fill" style="width:${v}%"></span></span>
      <span class="c-val">${v}%</span>`;
    els.vocalCues.appendChild(row);
  });
  document.querySelectorAll(".seg-btn").forEach((x) =>
    x.classList.toggle("active", x.dataset.vocal === (vd.manual === "auto" ? "auto" : vd.manual))
  );

  // Sections breakdown
  renderSections(r);

  // Visualizations
  drawRadar(r.viz.radar, r.scores.maxScore === 50);
  drawEnergyArc(r.viz.energyArc, r.viz.boundaries, r.meta.duration);
  drawChroma(r.viz.chroma, r.sections.harmony.key);
  els.keyNote.textContent = `Estimated key: ${r.sections.harmony.key} · ${r.sections.harmony.uniqueChords} distinct chords · progression: ${r.sections.harmony.progression.slice(0, 8).join(" → ") || "—"}`;

  // Feedback
  els.feedbackSummary.textContent = r.feedback.summary;
  fillList(els.fbStrengths, r.feedback.strengths);
  fillList(els.fbWeaknesses, r.feedback.weaknesses, "Nothing major flagged.");
  fillList(els.fbRecs, r.feedback.recommendations);

  // Reference tracks
  renderReferences(r);

  els.analysisTime.textContent = `analyzed in ${(r.meta.analysisMs / 1000).toFixed(1)}s`;

  els.results.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderSections(r) {
  els.sections.innerHTML = "";
  const detail = {
    Groove: () => [
      `pulse <b>${r.sections.groove.pulseClarity}</b>`,
      `stability <b>${r.sections.groove.stability}</b>`,
      `dynamics <b>${r.sections.groove.dynamics}</b>`,
      `swing <b>${r.sections.groove.swing}</b>`,
      `syncopation <b>${r.sections.groove.syncopation}</b>`,
    ],
    "Mix quality": () => [
      `balance <b>${r.sections.mix.balanceScore}</b>`,
      `dynamics <b>${r.sections.mix.dynamicsScore}</b>`,
      `DR <b>${r.sections.mix.metrics.dynamicRangeDb}dB</b>`,
      `clip <b>${r.sections.mix.metrics.clippingPercent}%</b>`,
      `stereo w. <b>${r.sections.mix.metrics.stereoWidth}</b>`,
    ],
    "Vocals & phrases": () => r.vocalsPresent ? [
      `presence <b>${r.sections.vocals.presence}</b>`,
      `phrasing <b>${r.sections.vocals.phrasing}</b>`,
      `clarity <b>${r.sections.vocals.clarity}</b>`,
    ] : [`instrumental — section excluded, scored out of 40`],
    "Structure & arrangement": () => [
      `sections <b>${r.sections.structure.sections}</b>`,
      `contrast <b>${r.sections.structure.contrastScore}</b>`,
      `dynamics <b>${r.sections.structure.dynamicScore}</b>`,
    ],
    "Chord progression & harmony": () => [
      `tonal clarity <b>${r.sections.harmony.metrics.tonalClarity}</b>`,
      `movement <b>${r.sections.harmony.metrics.harmonicMovement}</b>`,
      `diatonic <b>${r.sections.harmony.metrics.diatonicCoherence}</b>`,
      `variety <b>${r.sections.harmony.metrics.chordVariety}</b>`,
    ],
  };

  r.scores.sections.forEach((s) => {
    const color = SECTION_COLORS[s.label] || "#7c5cff";
    const excluded = s.excluded;
    const scoreHtml = excluded
      ? `<span class="sec-excluded">excluded (no vocals)</span>`
      : `<span class="sec-score">${s.score.toFixed(1)}<span class="sc-max">/10</span></span>`;
    const width = excluded ? 0 : (s.score / 10) * 100;
    const metrics = (detail[s.label] ? detail[s.label]() : []).map((m) => `<span class="metric">${m}</span>`).join("");
    const guide = r.guidance && r.guidance[s.label];
    const actionsHtml = guide
      ? `<details class="sec-details">
           <summary>What this measures &amp; how to improve</summary>
           <div class="sec-body">
             <p class="sec-blurb">${escapeHtml(guide.blurb)}</p>
             <p class="sec-actions-h">Recommended actions</p>
             <ul class="sec-actions">${guide.actions.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ul>
           </div>
         </details>`
      : "";
    const row = document.createElement("div");
    row.className = "section-row";
    row.innerHTML = `
      <div>
        <div class="sec-head"><span class="sec-name">${s.label}</span> ${scoreHtml}</div>
        <div class="sec-bar"><div class="sec-fill" style="width:${width}%;background:${color};box-shadow:0 0 14px ${color}88"></div></div>
      </div>
      <div class="sec-metrics">${metrics}</div>
      ${actionsHtml}`;
    els.sections.appendChild(row);
  });
}

function renderReferences(r) {
  const refs = r.references || [];
  els.refIntro.textContent = `Because this reads as ${r.genre.primary.name} at ~${Math.round(r.tempo.bpm)} BPM in ${r.sections.harmony.key}, here are three well-known tracks in that space:`;
  els.referenceList.innerHTML = "";
  refs.forEach((ref, i) => {
    const card = document.createElement("a");
    card.className = "ref-card";
    card.href = ref.search;
    card.target = "_blank";
    card.rel = "noopener";
    card.innerHTML = `
      <span class="ref-rank">#${i + 1}${ref.year ? " · " + ref.year : ""}</span>
      <span class="ref-title">${escapeHtml(ref.title)}</span>
      <span class="ref-artist">${escapeHtml(ref.artist)}</span>
      <span class="ref-meta">
        <span class="ref-tag ${ref.sameGenre ? "hit" : ""}">${escapeHtml(ref.genre)}</span>
        <span class="ref-tag ${ref.tempoMatch ? "hit" : ""}">${ref.bpm} BPM</span>
        <span class="ref-tag ${ref.keyMatch ? "hit" : ""}">${escapeHtml(ref.key)}</span>
      </span>
      <span class="ref-foot">
        <span class="ref-match">${ref.match}% match</span>
        <span class="ref-listen">search \u2197</span>
      </span>`;
    els.referenceList.appendChild(card);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function chip(html) {
  const c = document.createElement("span");
  c.className = "chip";
  c.innerHTML = html;
  els.metaChips.appendChild(c);
}
function fillList(ul, items, emptyText) {
  ul.innerHTML = "";
  const list = items && items.length ? items : (emptyText ? [emptyText] : []);
  list.forEach((t) => {
    const li = document.createElement("li");
    li.textContent = t;
    ul.appendChild(li);
  });
}
function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
function animateNumber(el, target, ms) {
  const start = performance.now();
  const from = 0;
  function step(now) {
    const t = Math.min(1, (now - start) / ms);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = (from + (target - from) * eased).toFixed(1);
    if (t < 1) requestAnimationFrame(step);
    else el.textContent = target.toFixed(1);
  }
  requestAnimationFrame(step);
}

// ---------- Canvas visualizations (HiDPI aware) ----------

function setupCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || canvas.parentElement.clientWidth || 640;
  const cssH = Number(canvas.getAttribute("height")) || 180;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  return { ctx, w: cssW, h: cssH };
}

function drawRadar(radarData, hasVocals) {
  const canvas = els.radar;
  const dpr = window.devicePixelRatio || 1;
  const size = Math.min(canvas.clientWidth || 300, 300);
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const cx = size / 2, cy = size / 2, R = size * 0.34;
  const n = radarData.length;

  ctx.clearRect(0, 0, size, size);

  // Grid rings
  for (let ring = 1; ring <= 4; ring++) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const rr = (R * ring) / 4;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.stroke();
  }
  // Spokes + labels
  ctx.font = "10px 'JetBrains Mono', monospace";
  ctx.fillStyle = "rgba(154,163,181,0.9)";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(x, y);
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.stroke();
    const lx = cx + Math.cos(a) * (R + 16), ly = cy + Math.sin(a) * (R + 16);
    ctx.textAlign = Math.abs(Math.cos(a)) < 0.3 ? "center" : Math.cos(a) > 0 ? "left" : "right";
    ctx.textBaseline = "middle";
    const label = shortLabel(radarData[i].label);
    ctx.fillText(label, lx, ly);
  }
  // Data polygon
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const idx = i % n;
    const a = (idx / n) * Math.PI * 2 - Math.PI / 2;
    const val = radarData[idx].value === null ? 0 : radarData[idx].value;
    const rr = (R * val) / 10;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "rgba(34,211,238,0.5)");
  grad.addColorStop(0.5, "rgba(124,92,255,0.5)");
  grad.addColorStop(1, "rgba(244,114,182,0.5)");
  ctx.fillStyle = grad;
  ctx.strokeStyle = "rgba(124,92,255,0.95)";
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  // Vertices
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const val = radarData[i].value === null ? 0 : radarData[i].value;
    const rr = (R * val) / 10;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fillStyle = radarData[i].value === null ? "rgba(251,191,36,0.9)" : "#fff";
    ctx.fill();
  }
}

function shortLabel(label) {
  return {
    "Groove": "Groove",
    "Mix quality": "Mix",
    "Vocals & phrases": "Vocals",
    "Structure & arrangement": "Structure",
    "Chord progression & harmony": "Harmony",
  }[label] || label;
}

function drawEnergyArc(arc, boundaries, duration) {
  const { ctx, w, h } = setupCanvas(els.energyArc);
  ctx.clearRect(0, 0, w, h);
  if (!arc || !arc.length) return;
  const pad = 8;
  const gw = w - pad * 2, gh = h - pad * 2;
  const n = arc.length;

  // Fill under curve
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(124,92,255,0.55)");
  grad.addColorStop(1, "rgba(124,92,255,0.02)");
  ctx.beginPath();
  ctx.moveTo(pad, h - pad);
  for (let i = 0; i < n; i++) {
    const x = pad + (i / (n - 1)) * gw;
    const y = pad + gh * (1 - arc[i]);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(pad + gw, h - pad);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Curve stroke
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = pad + (i / (n - 1)) * gw;
    const y = pad + gh * (1 - arc[i]);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Boundaries
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = "rgba(244,114,182,0.7)";
  boundaries.forEach((b) => {
    const x = pad + (b / duration) * gw;
    ctx.beginPath();
    ctx.moveTo(x, pad); ctx.lineTo(x, h - pad);
    ctx.stroke();
  });
  ctx.setLineDash([]);
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
function drawChroma(chroma, keyName) {
  const { ctx, w, h } = setupCanvas(els.chroma);
  ctx.clearRect(0, 0, w, h);
  if (!chroma || !chroma.length) return;
  const pad = 24;
  const gw = w - pad * 2, gh = h - pad * 1.6;
  const n = 12;
  const barW = (gw / n) * 0.62;
  const gap = gw / n;
  const max = Math.max(...chroma, 1e-6);
  const tonic = keyName ? keyName.split(" ")[0] : "";

  ctx.font = "10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  for (let i = 0; i < n; i++) {
    const val = chroma[i] / max;
    const x = pad + i * gap + (gap - barW) / 2;
    const bh = gh * val;
    const y = h - pad * 0.9 - bh;
    const isTonic = NOTE_NAMES[i] === tonic;
    const g = ctx.createLinearGradient(0, y, 0, y + bh);
    g.addColorStop(0, isTonic ? "#f472b6" : "#7c5cff");
    g.addColorStop(1, isTonic ? "rgba(244,114,182,0.2)" : "rgba(34,211,238,0.15)");
    ctx.fillStyle = g;
    roundRect(ctx, x, y, barW, bh, 3);
    ctx.fill();
    ctx.fillStyle = isTonic ? "#f472b6" : "rgba(154,163,181,0.85)";
    ctx.fillText(NOTE_NAMES[i], x + barW / 2, h - 6);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  if (h <= 0) return;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Redraw canvases on resize (results only).
let resizeTimer;
window.addEventListener("resize", () => {
  if (!currentResult || els.results.classList.contains("hidden")) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const r = currentResult;
    drawRadar(r.viz.radar, r.scores.maxScore === 50);
    drawEnergyArc(r.viz.energyArc, r.viz.boundaries, r.meta.duration);
    drawChroma(r.viz.chroma, r.sections.harmony.key);
  }, 150);
});

// Point the "source" link at the repo if hosted on GitHub Pages.
(function linkRepo() {
  const link = document.querySelector("[data-repo-link]");
  if (!link) return;
  const host = location.hostname;
  if (host.endsWith("github.io")) {
    const user = host.split(".")[0];
    const repo = location.pathname.split("/").filter(Boolean)[0] || "";
    link.href = `https://github.com/${user}/${repo}`;
  }
})();
