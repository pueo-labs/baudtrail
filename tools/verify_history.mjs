#!/usr/bin/env node
// Verifies:
// 1. Every lab card ID in src/CARDS.TXT cites an existing row in docs/history.md.
// 2. Every source row H01..H16 in docs/history.md is covered by src/CARDS.TXT.
// 3. No unquoted commas or colons in DOS 3.3 INPUT text files (NODES.TXT, CARDS.TXT, EVENTS.TXT).
// 4. All display lines fit 40-column Apple IIe screen (<= 39 chars).
// 5. Pure ASCII across repository docs, source and tests (no em/en dashes, no emoji).

import { historyRows, numbers, unsupported } from "./card_history.mjs";
import { narratives, verifyNarratives } from "./narrative_history.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

let errors = 0;
function fail(msg) {
  errors += 1;
  console.error(`[FAIL] ${msg}`);
}

// 1. Extract H## IDs from docs/history.md
const historyText = fs.readFileSync(path.join(REPO_ROOT, "docs", "history.md"), "utf8");
const rows = historyRows(historyText);
const historyIds = new Set(rows.keys());
let checked = 0;
console.log(`Found ${historyIds.size} sourced history rows in docs/history.md: ${[...historyIds].sort().join(", ")}`);

// 2. Parse src/CARDS.TXT
const cardsLines = fs.readFileSync(path.join(REPO_ROOT, "src", "CARDS.TXT"), "utf8").replace(/\r\n/g, "\n").trim().split("\n");
const cardCount = Number(cardsLines[0]);
const cardIds = new Set();
let idx = 1;
for (let i = 0; i < cardCount; i += 1) {
  const id = cardsLines[idx++];
  const leg = Number(cardsLines[idx++]);
  const year = cardsLines[idx++];
  const title = cardsLines[idx++];
  const body = [cardsLines[idx++], cardsLines[idx++], cardsLines[idx++], cardsLines[idx++]];
  const src = cardsLines[idx++];
  if (cardIds.has(id)) fail("Duplicate card " + id);
  cardIds.add(id);
  const claims = [title, ...body].join(" ");
  checked += numbers(claims).length;
  for (const value of unsupported(id, claims, rows)) {
    fail("Card " + id + " has unsupported number " + value);
  }

  if (!historyIds.has(id)) {
    fail(`Card ${id} has no matching ### ${id}: row in docs/history.md`);
  }
  if (!src.includes(id)) {
    fail(`Card ${id} citation line "${src}" does not reference ${id}`);
  }
  if (leg < 1 || leg > 5) fail(`Card ${id} invalid leg ${leg}`);
  if (title.length > 39) fail(`Card ${id} title exceeds 39 chars (${title.length}): ${title}`);
  for (const [bi, bl] of body.entries()) {
    if (bl.length > 39) fail(`Card ${id} body line ${bi + 1} exceeds 39 chars (${bl.length}): ${bl}`);
  }
  if (src.length > 39) fail(`Card ${id} source line exceeds 39 chars (${src.length}): ${src}`);
}
if (idx !== cardsLines.length) {
  fail(`CARDS.TXT line count mismatch: consumed ${idx}, total ${cardsLines.length}`);
}
for (const hid of historyIds) {
  if (!cardIds.has(hid)) {
    fail(`History row ${hid} in docs/history.md is not referenced by any card in src/CARDS.TXT`);
  }
}

// 3. Check DOS 3.3 INPUT safety (no commas or colons) on src/*.TXT
const files = new Map();
for (const fname of ["NODES.TXT", "CARDS.TXT", "EVENTS.TXT", "STORY.TXT", "SECRETS.TXT", "PAGES.TXT"]) {
  const lines = fs.readFileSync(path.join(REPO_ROOT, "src", fname), "utf8").replace(/\r\n/g, "\n").trim().split("\n");
  if (narratives.includes(fname)) files.set(fname, lines);
  for (let ln = 0; ln < lines.length; ln += 1) {
    if (lines[ln].includes(",") || lines[ln].includes(":")) {
      fail(`${fname}:${ln + 1} contains comma or colon (unsafe for DOS 3.3 INPUT): ${lines[ln]}`);
    }
    if (lines[ln].length > 39) {
      fail(`${fname}:${ln + 1} exceeds 39 chars (${lines[ln].length}): ${lines[ln]}`);
    }
  }
}

const tagged = verifyNarratives(historyText, rows, files);
console.log("Checked " + tagged + " narrative lines against docs/history.md.");

// 3b. Check EVENTS.TXT choice labels fit <= 34 chars (39 minus " [1] ")
const evtLines = fs.readFileSync(path.join(REPO_ROOT, "src", "EVENTS.TXT"), "utf8").replace(/\r\n/g, "\n").trim().split("\n");
const evtCount = Number(evtLines[0]);
for (let e = 0; e < evtCount; e += 1) {
  const base = 1 + e * 17;
  for (const offset of [4, 10]) {
    const label = evtLines[base + offset];
    if (label.length > 34) {
      fail(`EVENTS.TXT event ${e + 1} choice exceeds 34 chars (${label.length}): ${label}`);
    }
  }
}

// 4. Pure ASCII check (no em dashes, en dashes, smart quotes, or emoji)
function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if ([".git", ".agents", "build", "node_modules"].includes(entry.name)) continue;
      out.push(...walkFiles(full));
    } else if (/\.(md|bas|txt|mjs|sh|html|yml)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

for (const file of walkFiles(REPO_ROOT)) {
  const rel = path.relative(REPO_ROOT, file);
  const text = fs.readFileSync(file, "utf8");
  for (let i = 0; i < text.length; i += 1) {
    const code = text.codePointAt(i);
    // Control-D would make DOS 3.3 run the rest of the line as a command.
    if (code > 127 || code === 127 || (code < 32 && ![9, 10, 13].includes(code))) {
      fail(`${rel} contains a non-ASCII or control character U+${code.toString(16).toUpperCase()} at offset ${i}`);
      break;
    }
  }
}

if (errors > 0) {
  console.error(`\nHistory and formatting check failed with ${errors} error(s).`);
  process.exit(1);
}
console.log(`Checked ${checked} numeric claims in ${cardIds.size} card titles and bodies against docs/history.md; DOS 3.3 data and pure-ASCII checks passed.`);
