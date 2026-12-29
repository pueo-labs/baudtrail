#!/usr/bin/env node
// Automated ROM-free floppy-vs-browser screen parity, planted negative controls,
// and MAME receipt schema verification for baudtrail (Issue #23).

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildScenarioStrategy,
  captureRunReceipt,
  CHALKBOARD_SEEDS,
  compareReceipts,
  DEFAULT_DISK,
  DEFAULT_PLAYER,
  DOS_TEXT_FILES,
  extractFromDisk,
  extractFromSourceDir,
  formatMismatch,
  hashScreen40x24,
  RECEIPT_SCHEMA,
  REPO_ROOT,
  resolveAppleCommander,
  runAc,
  SRC_DIR,
  verifyDiskAgainstBrowser
} from "./compare_receipt.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let failures = 0;

function assert(cond, msg) {
  if (!cond) {
    failures += 1;
    console.error(`[FAIL] ${msg}`);
  } else {
    console.log(`[OK]   ${msg}`);
  }
}

console.log("=== 1. Floppy-vs-Browser 40x24 Screen Parity Across Chalkboard Seeds ===");
const parityReport = await verifyDiskAgainstBrowser({
  diskPath: DEFAULT_DISK,
  playerPath: DEFAULT_PLAYER,
  seeds: CHALKBOARD_SEEDS,
  includeEarlyFailure: true
});

assert(parityReport.ok, `All ${parityReport.runs.length} scenarios matched 100% across src/, build/baudtrail.dsk, and build/baudtrail-play.html`);
assert(parityReport.player_checked, "Verified embedded build/baudtrail-play.html bundle alongside build/baudtrail.dsk");

let earlyFailureReceipt = null;
for (const r of parityReport.runs) {
  const d = r.totals.derived_iie_s;
  assert(
    r.diskParity.ok && r.playerParity && r.playerParity.ok,
    `${r.scenario}: ${r.totals.prompt_count} prompts matched | ${r.totals.steps} stmts, ${r.totals.dos_opens} OPENs, ${r.totals.dos_read_bytes} B read | derived IIe est ${d.fast_s}s..${d.slow_s}s`
  );
  if (!r.diskParity.ok) console.error(formatMismatch(r.diskParity));
  if (r.playerParity && !r.playerParity.ok) console.error(formatMismatch(r.playerParity));
  assert(
    d.evidence_kind === "derived_host_estimate" && d.fast_s > 0 && d.slow_s >= d.fast_s,
    `${r.scenario}: derived Apple IIe timing envelope is positive, ordered, and honestly labeled`
  );
  if (r.scenario === "early-failure-1978") earlyFailureReceipt = r.receipt;
}

const ledgerPrompt = earlyFailureReceipt.prompts.find((p) =>
  p.screen_40x24.some((row) => row.includes("LEG START"))
);
assert(Boolean(ledgerPrompt), "Seed 1978 early-failure run captures the post-mortem ledger screen containing LEG START");

console.log("\n=== 2. Planted Negative Control #1: Disk-Only LEGSTART Tokenization Bug ===");
{
  const ac = resolveAppleCommander();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-neg-legstart-"));
  const badDisk = path.join(tmpDir, "bad-legstart.dsk");
  const src = extractFromSourceDir(SRC_DIR);
  try {
    fs.copyFileSync(DEFAULT_DISK, badDisk);
    const origBas = fs.readFileSync(path.join(SRC_DIR, "BAUDTRAIL.bas"), "utf8");
    const mutatedBas = origBas.replace('"LEG START"', '"LEGSTART"');
    assert(mutatedBas !== origBas, "Mutated scratch BAUDTRAIL.bas replaces LEG START with LEGSTART");
    runAc(ac, ["-d", badDisk, "BAUDTRAIL"]);
    runAc(ac, ["-bas", badDisk, "BAUDTRAIL"], Buffer.from(mutatedBas, "ascii"));

    const extractedBad = extractFromDisk(badDisk, ac);
    try {
      const badRun = await captureRunReceipt({
        programPath: extractedBad.programPath,
        vfsDir: extractedBad.dir,
        source: "jsbasic-disk",
        diskSha256: extractedBad.diskSha256,
        seed: 1978,
        scenario: "early-failure-1978",
        fixedInputs: earlyFailureReceipt.inputs,
        romResume: true
      });
      const cmp = compareReceipts(earlyFailureReceipt, badRun.receipt, { requireDiskShaMatch: false });
      assert(!cmp.ok && cmp.kind === "screen_mismatch", "Comparer rejects disk-only LEGSTART bug as screen_mismatch");
      const mm = cmp.firstMismatch;
      assert(
        Boolean(mm) && mm.promptIndex === ledgerPrompt.index,
        `Comparer stops at exact post-mortem ledger prompt #${ledgerPrompt.index} (got #${mm?.promptIndex})`
      );
      const hitRow = mm?.rowDiffs.find((d) => d.expected.includes("LEG START") && d.actual.includes("LEGSTART"));
      assert(Boolean(hitRow), "Diff pinpoints LEG START vs LEGSTART on the ledger row");
    } finally {
      extractedBad.cleanup();
    }
  } finally {
    src.cleanup();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

console.log("\n=== 3. Planted Negative Control #2: Disk-Only NODES.TXT Route Price Drift ===");
{
  const ac = resolveAppleCommander();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-neg-nodes-"));
  const badDisk = path.join(tmpDir, "bad-nodes.dsk");
  try {
    fs.copyFileSync(DEFAULT_DISK, badDisk);
    const origNodes = fs.readFileSync(path.join(SRC_DIR, "NODES.TXT"), "utf8");
    const lines = origNodes.split(/\r?\n/);
    // Leg 1 direct route cost sits right after "DIRECT LONG DISTANCE" (lines[5]).
    const dirIdx = lines.findIndex((l) => l.includes("DIRECT LONG DISTANCE"));
    assert(dirIdx >= 0, "Located Leg 1 direct route entry in NODES.TXT");
    const origQt = Number(lines[dirIdx + 1]);
    lines[dirIdx + 1] = String(origQt + 3);
    const mutatedNodes = lines.join("\n");

    runAc(ac, ["-d", badDisk, "NODES.TXT"]);
    runAc(ac, ["-ptx", badDisk, "NODES.TXT"], Buffer.from(mutatedNodes, "ascii"));

    const extractedBad = extractFromDisk(badDisk, ac);
    try {
      const badRun = await captureRunReceipt({
        programPath: extractedBad.programPath,
        vfsDir: extractedBad.dir,
        source: "jsbasic-disk",
        diskSha256: extractedBad.diskSha256,
        seed: 1978,
        scenario: "early-failure-1978",
        fixedInputs: earlyFailureReceipt.inputs,
        romResume: true
      });
      const cmp = compareReceipts(earlyFailureReceipt, badRun.receipt, { requireDiskShaMatch: false });
      assert(!cmp.ok && cmp.kind === "screen_mismatch", "Comparer rejects disk-only NODES.TXT price drift");
      const mm = cmp.firstMismatch;
      const routePromptIdx = earlyFailureReceipt.prompts.findIndex((p) =>
        p.prompt_hint.includes("CHOOSE ROUTE") || p.screen_40x24.some((r) => r.includes("CHOOSE ROUTE"))
      );
      assert(
        Boolean(mm) && mm.promptIndex === routePromptIdx,
        `Comparer catches route-price drift at exact route prompt #${routePromptIdx} (got #${mm?.promptIndex})`
      );
    } finally {
      extractedBad.cleanup();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

console.log("\n=== 4. Synthetic MAME Receipt Schema, Hash Binding & Allow-List Controls ===");
{
  const synthReceipt = {
    schema: RECEIPT_SCHEMA,
    source: "mame-apple2ee",
    evidence_kind: "mame_emulator",
    machine: "apple2ee",
    emulator_version: "MAME synthetic-test",
    disk_sha256: earlyFailureReceipt.disk_sha256,
    seed: earlyFailureReceipt.seed,
    scenario: earlyFailureReceipt.scenario,
    inputs: [...earlyFailureReceipt.inputs],
    prompts: earlyFailureReceipt.prompts.map((p) => ({
      index: p.index,
      input_kind: "EMU",
      prompt_hint: p.prompt_hint,
      reply: p.reply,
      screen_40x24: [...p.screen_40x24],
      screen_sha256: hashScreen40x24(p.screen_40x24),
      emu_elapsed_s: p.derived_iie_s.fast_s
    })),
    totals: {
      prompt_count: earlyFailureReceipt.prompts.length,
      emu_total_s: earlyFailureReceipt.totals.derived_iie_s.fast_s
    }
  };

  // 4a. Matching synthetic emulator receipt passes.
  const okCmp = compareReceipts(earlyFailureReceipt, synthReceipt, { requireDiskShaMatch: true });
  assert(okCmp.ok && okCmp.checkedPrompts === synthReceipt.prompts.length, "Matching synthetic MAME receipt passes with disk_sha256 binding");

  // 4b. Wrong disk_sha256 fails closed.
  const staleReceipt = { ...synthReceipt, disk_sha256: "0".repeat(64) };
  const staleCmp = compareReceipts(earlyFailureReceipt, staleReceipt, { requireDiskShaMatch: true });
  assert(!staleCmp.ok && staleCmp.kind === "disk_sha256_mismatch", "Stale MAME receipt with mismatched disk_sha256 fails closed");

  // 4c. Mutated screen row on ledger prompt fails at exact prompt index.
  const badScreenReceipt = structuredClone(synthReceipt);
  const legRowIdx = badScreenReceipt.prompts[ledgerPrompt.index].screen_40x24.findIndex((r) => r.includes("LEG START"));
  badScreenReceipt.prompts[ledgerPrompt.index].screen_40x24[legRowIdx] =
    badScreenReceipt.prompts[ledgerPrompt.index].screen_40x24[legRowIdx].replace("LEG START", "LEGSTART ");
  const badScreenCmp = compareReceipts(earlyFailureReceipt, badScreenReceipt, { requireDiskShaMatch: true });
  assert(
    !badScreenCmp.ok && badScreenCmp.kind === "screen_mismatch" && badScreenCmp.firstMismatch.promptIndex === ledgerPrompt.index,
    "Mutated MAME ledger screen fails at exact ledger prompt"
  );

  // 4d. Dated allow-list permits only the explicitly matched prompt/row; undated entry fails closed.
  const validAllowlist = [
    {
      id: "SYNTH-TEST-1",
      date: "2026-12-28",
      prompt_index: ledgerPrompt.index,
      row: legRowIdx,
      reason: "Synthetic test of dated allow-list matching",
      expected_line_pattern: "LEG START",
      actual_line_pattern: "LEGSTART"
    }
  ];
  const allowedCmp = compareReceipts(earlyFailureReceipt, badScreenReceipt, {
    requireDiskShaMatch: true,
    allowlist: validAllowlist
  });
  assert(
    allowedCmp.ok && allowedCmp.matchedAllowances.length === 1,
    "Valid dated allow-list entry permits only the specified prompt and row"
  );

  const undatedAllowlist = [{ ...validAllowlist[0], date: "undated" }];
  const undatedCmp = compareReceipts(earlyFailureReceipt, badScreenReceipt, {
    requireDiskShaMatch: true,
    allowlist: undatedAllowlist
  });
  assert(!undatedCmp.ok && undatedCmp.kind === "invalid_allowlist", "Undated allow-list entry fails closed");
}

console.log("\n=== 5. Zero-ROM Policy & Local MAME Script Static Checks ===");
{
  const luaPath = path.join(REPO_ROOT, "tools", "emu_receipt.lua");
  assert(fs.existsSync(luaPath), "tools/emu_receipt.lua exists for optional local MAME capture");
  const luaText = fs.readFileSync(luaPath, "utf8");
  const nonAscii = [...luaText].some((ch) => ch.charCodeAt(0) > 127);
  assert(!nonAscii, "tools/emu_receipt.lua is pure ASCII");
  assert(
    luaText.includes("0x0400") && luaText.includes("0x07D0") && luaText.includes("natkeyboard"),
    "tools/emu_receipt.lua maps Apple IIe Text Page 1 ($0400-$07D0) and MAME natkeyboard"
  );
  assert(
    !/https?:\/\//i.test(luaText) && !/\.rom\b/i.test(luaText),
    "tools/emu_receipt.lua contains zero ROM URLs or ROM filenames"
  );
  const buildText = fs.readFileSync(path.join(REPO_ROOT, "tools", "build.mjs"), "utf8");
  const ciText = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "ci.yml"), "utf8");
  assert(
    !buildText.includes("emu_receipt.lua") && !ciText.includes("emu_receipt.lua") && !ciText.includes("mame"),
    "Neither build.mjs nor CI invokes MAME or tools/emu_receipt.lua"
  );
}

if (failures > 0) {
  console.error(`\n${failures} parity check(s) failed.`);
  process.exit(1);
}
console.log("\nAll floppy-vs-browser screen parity checks and negative controls passed.");
