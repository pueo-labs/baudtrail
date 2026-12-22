#!/usr/bin/env node
// Runs all Applesoft unit tests and scripted E2E playthroughs on pinned jsbasic.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkJsbasic, resolveJsbasicDir, runBas } from "./run_bas.mjs";
import { makeTempDiskDir, playScripted } from "./play.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(REPO_ROOT, "src");
const BAUDTRAIL_BAS = path.join(SRC_DIR, "BAUDTRAIL.bas");

let failures = 0;

function assert(cond, msg) {
  if (!cond) {
    failures += 1;
    console.error(`[FAIL] ${msg}`);
  } else {
    console.log(`[OK]   ${msg}`);
  }
}

// --- 1. Applesoft Unit Tests ---
console.log("=== Running Applesoft Unit Tests ===");
const unitTests = [
  { file: "test/TEST_PRNG.bas", expect: "PASS TEST_PRNG" },
  { file: "test/TEST_MATH.bas", expect: "PASS TEST_MATH" },
  { file: "test/TEST_SAVE.bas", expect: "PASS TEST_SAVE" },
  { file: "test/TEST_CARDS.bas", expect: "PASS TEST_CARDS" }
];

for (const ut of unitTests) {
  const vfsDir = makeTempDiskDir();
  try {
    const res = await runBas({
      sourcePath: path.join(REPO_ROOT, ut.file),
      vfsDir,
      writeThrough: true
    });
    const ok = res.ok && res.output.includes(ut.expect) && !res.output.includes("FAIL ");
    assert(ok, `${ut.file} -> ${res.output.trim().split("\n").pop() || res.error}`);
    if (!ok) console.error(res.output, res.error || "");
  } finally {
    fs.rmSync(vfsDir, { recursive: true, force: true });
  }
}

// --- 2. E2E #1: Instructive First Failure (Naive 300-baud Direct Toll Run) ---
console.log("\n=== E2E #1: Instructive First Failure ===");
{
  const vfsDir = makeTempDiskDir();
  try {
    // Always the direct call, always keep the damage, never shop: this must fail.
    let menus = 0;
    const res = await playScripted(vfsDir, (prompt) => {
      if (prompt.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "1" : "7"; }
      if (prompt.includes("PRESS RETURN")) return "";
      if (prompt.includes("SEED:")) return "1978";
      if (prompt.includes("ROLE") || prompt.includes("(1/2)")) return "2";
      if (prompt.includes("MODE")) return "3";
      if (prompt.includes("BUY ITEM")) return "0";
      if (prompt.includes("CHOICE (C/S)")) return "C";
      return "1";
    });
    const hitPostMortem = res.output.includes("CARRIER LOST - LAB POST-MORTEM");
    const earnedBadge = res.output.includes("BADGE EARNED: FIRST POST-MORTEM!");
    assert(hitPostMortem, "Naive 300-baud daytime run triggers instructive Post-Mortem");
    assert(earnedBadge, "Instructive failure awards FIRST POST-MORTEM badge");
    if (!hitPostMortem) {
      console.error("E2E #1 error:", res.error);
      console.error(res.output.slice(-1500));
    }
  } finally {
    fs.rmSync(vfsDir, { recursive: true, force: true });
  }
}

// --- 3. E2E #2: Full 5-Leg Strategic Victory + Shop + Badges + Hall of Sysops ---
console.log("\n=== E2E #2: Full 5-Leg Strategic Victory ===");
{
  const vfsDir = makeTempDiskDir();
  try {
    let menuVisits = 0;
    let codexStep = 0;
    let askedHelpRoute = false;
    let hubVisits = 0;
    let shopQueue = ["1", "0", "2", "4", "0", "5", "0", "7", "0"];
    let benchStep = 0;
    const benchCmds = [
      "HELP", "AT", "ATI", "AT*70", "ATDT", "ATDT 555-0178",
      "CAKE", "PRESS Y", "2600",
      "CALC", "2000", "ATH", "EXIT"
    ];
    const res = await playScripted(vfsDir, (prompt, out) => {
      if (prompt.includes("PRESS RETURN")) return "";
      if (prompt.includes("SELECT (1-7")) {
        menuVisits += 1;
        if (menuVisits === 1) return "6"; // Audio -> SFX
        if (menuVisits === 2) return "6"; // Audio -> SFX + RETRO VOICE CUES!
        if (menuVisits === 3) return "H"; // Open Lore & Strategy Card!
        if (menuVisits === 4) return "1"; // New run (with SFX + VOICE active!)
        if (menuVisits === 5) return "3"; // Check 2-page Codex!
        if (menuVisits === 6) return "4"; // Check Badges & Hall!
        if (menuVisits === 7) return "5"; // Test AT Command Bench & Easter Eggs!
        return "7"; // Quit
      }
      if (prompt.includes("MODEM>") || prompt.includes("FILE SIZE")) {
        return benchStep < benchCmds.length ? benchCmds[benchStep++] : "EXIT";
      }
      if (prompt.includes("READ CARD")) {
        codexStep += 1;
        return codexStep === 1 ? "N" : "0"; // Flip to Page 2/2 then return!
      }
      if (prompt.includes("SEED:")) return "1978";
      if (prompt.includes("ROLE")) return "3"; // Night Owl
      if (prompt.includes("MODE")) return "1"; // Standard Lab Period (exercises lo-res maps too!)
      if (prompt.includes("CHOOSE ROUTE")) {
        if (!askedHelpRoute) { askedHelpRoute = true; return "?"; } // Inspect inline Sysop Tactical Card!
        return "2"; // Off-peak Relay
      }
      if (prompt.includes("ACTION (1/2)")) return "1"; // NAK & Resend!
      if (prompt.includes("DECISION (1/2)")) return "1"; // Careful historical option
      if (prompt.includes("HUB ACTION")) {
        if (out.slice(-400).includes("NOTHING TO RESEND")) return "1"; // Clean check: post and move on
        hubVisits += 1;
        return hubVisits === 3 ? "4" : "3"; // Push-your-luck rival challenge on Leg 3!
      }
      if (prompt.includes("BLOCK ACTION")) return "R";
      if (prompt.includes("BUY ITEM")) return shopQueue.length ? shopQueue.shift() : "0";
      if (prompt.includes("CHOICE (C/S)")) return "C";
      if (prompt.includes("INITIALS")) return "SYS";
      return "";
    });

    assert(res.ok, `Strategic 5-leg playthrough exited cleanly (${res.error || "ok"})`);
    assert(res.output.includes("AUDIO: SFX + RETRO VOICE CUES"), "Cycled audio to SFX + Retro Voice Cues");
    assert(res.output.includes("[VOICE] CAR-RI-ER DE-TECT-ED"), "Emitted retro voice cue on modem connect");
    assert(res.output.includes("[VOICE] CAR-RI-ER COM-PLETE"), "Emitted retro voice cue on victory");
    assert(res.output.includes("ROOM 204 LORE & QUICK STRATEGY CARD"), "Opened Main Menu Lore & Strategy Card");
    assert(res.output.includes("ROOM 204 - 1978 (FICTION)"), "Displayed the opening scene from STORY.TXT");
    assert(res.output.includes("SYSOP TACTICAL CARD - SEED 1978"), "Opened inline ? Sysop Tactical Card on route screen");
    assert(res.output.includes("PRICES INCLUDE 2QT 4M FOR YOUR MODEM"), "Route prices say what the modem adds");
    assert(res.output.includes("[CLEAN STREAK X"), "Triggered Clean Streak momentum bonus");
    assert(res.output.includes("CARRIER COMPLETE - PACIFIC GATEWAY!"), "Reached Pacific Gateway victory screen");
    assert(res.output.includes("P.S. TERRY - WE SAVED YOUR CHAIR."), "A clean copy delivers the true last line");
    assert(res.output.includes("BEAT TERRY!") || res.output.includes("CARRIER SLIPPED!"), "Leg 3 hub ran the rival challenge");
    assert(res.output.includes("/16 BLOCKS MATCH."), "Checked the copy at a hub");
    assert(res.output.includes("GRADE: "), "Displayed Sysop letter grade on victory report card");
    assert(res.output.includes("FORECAST:"), "Displayed dynamic Line Forecast before route choice");
    assert(res.output.includes("> GET /CLUB.HTML       (HTTP/0.9)"), "Rendered Leg 4 HTTP/0.9 live hub terminal");
    assert(res.loresDraws > 150, `Lo-res phosphor graphics drew ${res.loresDraws} pixels (title + 5 sculpted maps + waveforms)`);
    assert(res.output.includes("LAB CARD CODEX - PAGE 2/2"), "Paginated 16-card Lab Card Codex to Page 2/2");
    assert(res.output.includes("SYSOP MERIT BADGES & HALL OF SYSOPS"), "Opened Badges & Hall of Sysops viewer");
    assert(res.output.includes("  1  SYS  "), "Recorded player initials in Hall of Sysops rank 1");
    assert(res.output.includes("*70 CALL WAITING DISABLED"), "AT Command Bench handled AT*70");
    assert(res.output.includes("NO DIALTONE (USE ATDT 555-0178)"), "AT Command Bench safely handled bare ATDT");
    assert(res.output.includes("CONNECT 300 (SIMULATED - NO LINE)"), "AT Command Bench responded to ATDT");
    assert(res.output.includes("IT WAS ORDERED BY PHONE IN 1978."), "The bench answers a hidden phrase (CAKE)");
    assert(res.output.includes("YOU PRESSED Y."), "The bench answers a hidden phrase of two words (PRESS Y)");
    assert(res.output.includes("2600 HZ TONE?"), "AT Bench unlocked 2600 Hz Easter Egg");
    assert(res.output.includes("66.7 SEC"), "AT Command Bench 8N1 speed calculator computed 2000 chars at 300 baud");
    assert(fs.existsSync(path.join(vfsDir, "LOG1.TXT")), "Persisted LOG1.TXT to virtual DOS 3.3 disk");
    const overlongLines = res.output
      .split("\n")
      .filter((l) => !l.startsWith("MODEM>") && !l.startsWith("FILE SIZE") && l.length > 39);
    assert(
      overlongLines.length === 0,
      overlongLines.length === 0
        ? "All rendered E2E screen lines fit <= 39 Apple IIe columns"
        : `Found ${overlongLines.length} line(s) > 39 cols:\n` + overlongLines.map((l) => `  (${l.length}) "${l}"`).join("\n")
    );
    if (!res.ok || !res.output.includes("CARRIER COMPLETE")) {
      console.error(res.output.slice(-2000));
    }
  } finally {
    fs.rmSync(vfsDir, { recursive: true, force: true });
  }
}

// --- 4. E2E #3: Mid-Run Save & Resume across two separate BAUDTRAIL sessions ---
console.log("\n=== E2E #3: Mid-Run Save & Resume ===");
{
  const vfsDir = makeTempDiskDir();
  try {
    // Session A: play Leg 1, save at between-leg prompt, quit
    let menuA = 0;
    let shopA = ["1", "0"];
    const resA = await playScripted(vfsDir, (prompt) => {
      if (prompt.includes("PRESS RETURN")) return "";
      if (prompt.includes("SELECT (1-7")) { menuA += 1; return menuA === 1 ? "1" : "7"; }
      if (prompt.includes("SEED:")) return "1984";
      if (prompt.includes("ROLE")) return "1"; // Wirehead
      if (prompt.includes("MODE")) return "3"; // Fast
      if (prompt.includes("CHOOSE ROUTE")) return "3";
      if (prompt.includes("ACTION (1/2)")) return "1";
      if (prompt.includes("DECISION (1/2)")) return "1";
      if (prompt.includes("HUB ACTION")) return "2"; // Swap floppy tips (+2 QT)
      if (prompt.includes("BUY ITEM")) return shopA.length ? shopA.shift() : "0";
      if (prompt.includes("CHOICE (C/S)")) return "S"; // Save & exit to menu!
      return "";
    });
    assert(resA.ok && resA.output.includes("GAME SAVED AND CHECKED!"), "Session A saved mid-run and read it back");
    assert(fs.existsSync(path.join(vfsDir, "SAVE1.TXT")), "SAVE1.TXT exists on disk between sessions");

    // Session B: launch fresh, detect SAVE.TXT, resume from Leg 2 and finish to victory!
    // Also inject unsafe punctuation into Sysop Initials ("w,i:r!") to verify sanitization.
    let menuB = 0;
    let shopB = ["8", "2", "4", "0", "5", "0", "6", "0"];
    const resB = await playScripted(vfsDir, (prompt) => {
      if (prompt.includes("PRESS RETURN")) return "";
      if (prompt.includes("SELECT (1-7")) {
        menuB += 1;
        if (menuB === 1) return "2"; // Resume
        if (menuB === 2) return "4"; // View Hall to verify sanitized initials persisted
        return "7";
      }
      if (prompt.includes("CHOOSE ROUTE")) return "2";
      if (prompt.includes("ACTION (1/2)")) return "1";
      if (prompt.includes("DECISION (1/2)")) return "1";
      if (prompt.includes("HUB ACTION")) return "1"; // Post sysop log (+1 PT, +50 score)
      if (prompt.includes("BUY ITEM")) return shopB.length ? shopB.shift() : "0";
      if (prompt.includes("CHOICE (C/S)")) return "C";
      if (prompt.includes("INITIALS")) return "w!i$r";
      return "";
    });
    assert(resB.ok && resB.output.includes("RESUME SAVED (LEG 2 SD 1984)"), "Session B displayed saved Leg 2 and Seed 1984 on menu");
    assert(resB.output.includes("LEG 2/5 1984"), "Session B resumed cleanly at Leg 2 (1984)");
    assert(resB.output.includes("SOLD SPARE 5.25 DISK!"), "Used emergency floppy swap in shop");
    assert(resB.output.includes("CARRIER COMPLETE - PACIFIC GATEWAY!"), "Session B completed resumed run to victory");
    assert(resB.output.includes("  1  WIR  "), "Sanitized unsafe initials ('w!i$r') cleanly to 'WIR' in Hall of Sysops");
    const logRaw = fs.readFileSync(path.join(vfsDir, "LOG1.TXT"), "utf8");
    assert(!logRaw.includes(",") && !logRaw.includes(":"), "LOG1.TXT contains no unsafe DOS 3.3 INPUT delimiters");
    if (!resB.ok || !resB.output.includes("CARRIER COMPLETE")) {
      console.error(resB.output.slice(-2000));
    }
  } finally {
    fs.rmSync(vfsDir, { recursive: true, force: true });
  }
}

// --- 5. Standalone LABCALC Utility E2E Test ---
console.log("\n=== E2E #4: Standalone LABCALC Disk Utility ===");
{
  const res = await runBas({
    sourcePath: path.join(SRC_DIR, "LABCALC.bas"),
    vfsDir: SRC_DIR,
    inputs: ["1", "2000", "", "2", "2000", "", "3", "A", "", "4", "2000", "2", "", "Q"]
  });
  assert(res.ok && res.output.includes("LABCALC CLOSED."), "LABCALC ran all 4 calculators and exited cleanly");
  assert(res.output.includes("2400 V.22BIS"), "LABCALC speed table includes V.22bis 2400 bit/s");
  assert(res.output.includes("128-BYTE BLOCKS:  16"), "LABCALC XMODEM planner computed 16 blocks for 2000 bytes");
  assert(res.output.includes("[0] 10000010 [1]"), "LABCALC 8N1 inspector framed ASCII 'A' (65) LSB-first");
  assert(res.output.includes("SAVINGS:      2 QUARTERS PER CALL"), "LABCALC toll estimator compared 300 vs 9600 baud");
}

// --- 6. Security Test: VFS Path Traversal Rejection in run_bas.mjs ---
console.log("\n=== Security Test: VFS Path Traversal & CRT Server Allow-List ===");
{
  const vfsDir = makeTempDiskDir();
  try {
    const evilBas = '10 D$ = CHR$(4)\n20 PRINT D$;"OPEN ../README.md"\n30 END\n';
    const res = await runBas({ sourceText: evilBas, vfsDir, writeThrough: true });
    assert(!res.ok && String(res.error || "").includes("unsafe DOS 3.3 filename"), "VFS blocked path traversal attempt (../README.md)");
  } finally {
    fs.rmSync(vfsDir, { recursive: true, force: true });
  }
  // The same for the scripted player, driven only by game text: Control-D starts a DOS command.
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-outside-"));
  const target = path.join(outside, "KEEP.TXT");
  fs.writeFileSync(target, "KEEP");
  const evilDir = makeTempDiskDir();
  try {
    const rel = `../${path.basename(outside)}/KEEP.TXT`;
    const program = path.join(evilDir, "EVIL.bas");
    const blocked = [];
    for (const cmd of [`DELETE ${rel}`, `OPEN ${rel}`]) {
      fs.writeFileSync(program, `10 PRINT CHR$(4);"${cmd}"\n20 PRINT CHR$(4);"WRITE ${rel}"\n30 PRINT "GONE"\n40 PRINT CHR$(4);"CLOSE"\n`);
      const r = await playScripted(evilDir, () => undefined, { program, noCache: true });
      blocked.push(!r.ok && String(r.error).includes("unsafe DOS 3.3 filename"));
    }
    assert(blocked.every(Boolean) && fs.readFileSync(target, "utf8") === "KEEP", "The scripted player cannot delete or write outside its disk folder");
    const events = path.join(evilDir, "EVENTS.TXT");
    fs.writeFileSync(events, fs.readFileSync(events, "utf8").split("\n").map((l, i) => (i % 17 === 2 ? "\u0004DELETE CARDS.TXT" : l)).join("\n"));
    const r = await playScripted(evilDir, (p, out) => (out.includes("BAD EVENTS.TXT") ? undefined
      : p.includes("SELECT (1-7") ? "1" : p.includes("SEED:") ? "1978" : p.includes("MODE") ? "3" : p.includes("PRESS") ? "" : "2"));
    assert(r.output.includes("BAD EVENTS.TXT") && fs.existsSync(path.join(evilDir, "CARDS.TXT")), "An events file with a hidden DOS command is refused, and the command does not run");
  } finally {
    fs.rmSync(outside, { recursive: true, force: true });
    fs.rmSync(evilDir, { recursive: true, force: true });
  }
  const fake = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-fake-"));
  try {
    for (const f of ["basic.js", "dos.js"]) fs.writeFileSync(path.join(fake, f), `${fs.readFileSync(path.join(resolveJsbasicDir(), f), "utf8")}//`);
    let refused = false;
    try { checkJsbasic(fake); } catch { refused = true; }
    assert(refused, "A changed interpreter is refused");
  } finally {
    fs.rmSync(fake, { recursive: true, force: true });
  }
  const crtHtml = fs.readFileSync(path.join(REPO_ROOT, "tools", "lab_crt.html"), "utf8");
  assert(!/https?:\/\//i.test(crtHtml), "lab_crt.html makes zero external network/CDN references");
  const crtSrv = fs.readFileSync(path.join(REPO_ROOT, "tools", "serve_crt.mjs"), "utf8");
  assert(crtSrv.includes("127.0.0.1") && crtSrv.includes("ALLOWED_SRC"), "serve_crt.mjs binds localhost-only with strict file allow-list");
}

// --- 7. Secret Seed 1992 & Audio PRNG Invariance Test ---
console.log("\n=== E2E #5: Secret Chalkboard Seed 1992 ===");
{
  const vfsDir = makeTempDiskDir();
  try {
    let m = 0;
    const res = await playScripted(vfsDir, (prompt) => {
      if (prompt.includes("PRESS RETURN")) return "";
      if (prompt.includes("SELECT (1-7")) { m += 1; return m === 1 ? "6" : m === 2 ? "6" : m === 3 ? "1" : "7"; }
      if (prompt.includes("SEED:")) return "1992";
      if (prompt.includes("ROLE")) return "1";
      if (prompt.includes("MODE")) return "3";
      if (prompt.includes("CHOOSE ROUTE")) return "2";
      if (prompt.includes("ACTION (1/2)")) return "1";
      if (prompt.includes("DECISION (1/2)")) return "1";
      if (prompt.includes("HUB ACTION")) return "1";
      if (prompt.includes("BUY ITEM")) return "0";
      if (prompt.includes("CHOICE (C/S)")) return "S";
      return "";
    });
    assert(res.ok && res.output.includes("SEED 1992 - THE STATE LAB"), "Entering Chalkboard Seed 1992 triggered secret Room 204 whisper");
    assert(res.output.includes("[VOICE] THIS IS ROU-TINE"), "Seed 1992 emitted retro voice cue THIS IS ROU-TINE");
  } finally {
    fs.rmSync(vfsDir, { recursive: true, force: true });
  }
}

if (failures > 0) {
  console.error(`\nTest suite failed with ${failures} failure(s).`);
  process.exit(1);
}
console.log("\nAll Applesoft unit tests and E2E playthroughs passed!");
