// Headless browser smoke test: loads the page, uploads a WAV, and verifies the
// full UI pipeline (decode -> worker -> render) produces results with no errors.

import puppeteer from "puppeteer-core";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE_URL || "http://localhost:8123";
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome-stable";

const consoleErrors = [];
const pageErrors = [];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--autoplay-policy=no-user-gesture-required"],
});

try {
  const page = await browser.newPage();
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto(BASE, { waitUntil: "networkidle2", timeout: 30000 });

  const input = await page.$("#fileInput");
  await input.uploadFile(path.join(__dirname, "sample.wav"));

  await page.waitForSelector("#results:not(.hidden)", { timeout: 45000 });

  const data = await page.evaluate(() => ({
    total: document.getElementById("scoreTotal").textContent,
    max: document.getElementById("scoreMax").textContent,
    grade: document.getElementById("scoreGrade").textContent,
    genre: document.getElementById("genrePrimary").textContent,
    bpmChip: document.getElementById("metaChips").textContent,
    sections: document.querySelectorAll("#sections .section-row").length,
    genreItems: document.querySelectorAll("#genreList .genre-item").length,
    strengths: document.querySelectorAll("#fbStrengths li").length,
    vocalState: document.getElementById("vocalState").textContent,
    radarPx: document.getElementById("radar").width,
    energyPx: document.getElementById("energyArc").width,
    refCards: document.querySelectorAll("#referenceList .ref-card").length,
    guidanceBlocks: document.querySelectorAll("#sections .sec-details").length,
    guidanceActions: document.querySelectorAll("#sections .sec-actions li").length,
    firstRefHref: document.querySelector("#referenceList .ref-card")?.getAttribute("href") || "",
  }));

  let fail = 0;
  const check = (name, cond, extra = "") => {
    console.log(`  ${cond ? "\u2713" : "\u2717"} ${name}${cond ? "" : " " + extra}`);
    if (!cond) fail++;
  };

  console.log("\n=== Browser render ===");
  console.log(`  score=${data.total}${data.max} grade=${data.grade} genre=${data.genre}`);
  console.log(`  meta="${data.bpmChip.trim()}" vocal="${data.vocalState}"`);

  check("Results rendered", !!data.total);
  check("Total is numeric", !Number.isNaN(parseFloat(data.total)));
  check("Five section rows", data.sections === 5, `(got ${data.sections})`);
  check("Genre candidates listed", data.genreItems >= 3, `(got ${data.genreItems})`);
  check("Strengths listed", data.strengths >= 1);
  check("Meta shows BPM", /BPM/.test(data.bpmChip));
  check("Radar canvas sized", data.radarPx > 0);
  check("Energy canvas sized", data.energyPx > 0);
  check("Three reference cards rendered", data.refCards === 3, `(got ${data.refCards})`);
  check("Reference links valid", /^https:\/\//.test(data.firstRefHref), `(got ${data.firstRefHref})`);
  check("Five section guidance blocks", data.guidanceBlocks === 5, `(got ${data.guidanceBlocks})`);
  check("Section actions rendered", data.guidanceActions >= 5, `(got ${data.guidanceActions})`);
  check("No pageerror exceptions", pageErrors.length === 0, JSON.stringify(pageErrors));
  check("No console errors", consoleErrors.length === 0, JSON.stringify(consoleErrors));

  // Test the vocal override re-run.
  await page.click('.seg-btn[data-vocal="present"]');
  await page.waitForFunction(() => document.getElementById("scoreMax").textContent === "/50", { timeout: 30000 });
  const afterOverride = await page.evaluate(() => document.getElementById("scoreMax").textContent);
  check("Vocal override switches max to /50", afterOverride === "/50", `(got ${afterOverride})`);

  console.log(`\n${fail === 0 ? "BROWSER TEST PASSED" : fail + " BROWSER CHECK(S) FAILED"}\n`);
  await browser.close();
  process.exit(fail === 0 ? 0 : 1);
} catch (err) {
  console.error("Browser test error:", err.message);
  console.error("console errors:", consoleErrors);
  console.error("page errors:", pageErrors);
  await browser.close();
  process.exit(1);
}
