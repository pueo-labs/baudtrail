#!/usr/bin/env node
// Full build and verification pipeline for baudtrail.
// 1. Verifies history citations, DOS 3.3 data safety and pure ASCII.
// 2. Runs the Applesoft language-rule auditor (tools/AUDIT.bas) via pinned jsbasic.
// 3. Runs all Applesoft unit tests, E2E playthroughs, hub, balance, junk-input and storage fault tests via pinned jsbasic.
//    Steps 1 to 3 are independent and run side by side.
// 4. Tokenizes all Applesoft sources and packs build/baudtrail.dsk via pinned AppleCommander 16.0.
// 5. Builds and smoke-tests build/baudtrail-play.html, then verifies floppy-vs-browser 40x24 screen parity.
// 6. Enforces the 24 KB tokenized RAM budget and verifies bit-for-bit deterministic disk rebuilds.

import crypto from "node:crypto";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const BUILD_DIR = path.join(REPO_ROOT, "build");
const MAX_PROGRAM_BYTES = 24576;
const MAIN_RAM_BYTES = 36863;

// SHA-256 digests published with the AppleCommander 16.0 release.
const AC_SHA256 = {
  "ac-windows-amd64-16.0.exe": "db60dab6012b3fd6511b105c5695ebe05e9eecf938d27c2ff5482e1b79f365f4",
  "ac-linux-amd64-16.0": "7dfdc3f44f1991e6f4f12f7524760fe360d84a3e8dd27ea108a0bf58c419badc",
  "ac-linux-aarch64-16.0": "96e77b854e772ce679e7873f9b1b5de472507b18e881ea92a7868cf3e53d78b3",
  "ac-mac-aarch64-16.0": "1de5fd37d0c66f5c717509e417c2a075f269fc53ce19fdf898e268bcadac65fd",
  "ac-mac-x86_64-16.0": "70bc28a0e477373ed1bff48cfe1dd20cd56593bb115b20dcae8a6f048e609102",
  "AppleCommander-ac-16.0.jar": "e62ba86df549b1ebf2298f667904c498412fd2146c537dd24c5dec23efd7bce2"
};
function checkDownload(file) {
  const got = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  if (got !== AC_SHA256[path.basename(file)]) throw new Error(`${file} does not match the published AppleCommander 16.0 digest`);
  return file;
}

function resolveAppleCommander() {
  if (process.env.AC_BIN && fs.existsSync(process.env.AC_BIN)) {
    return { cmd: process.env.AC_BIN, prefixArgs: [] };
  }
  if (process.env.AC_JAR && fs.existsSync(process.env.AC_JAR)) {
    return { cmd: "java", prefixArgs: ["-jar", process.env.AC_JAR] };
  }
  const toolsDir = path.join(REPO_ROOT, ".agents", "tools");
  const candidates = [
    path.join(toolsDir, "ac-windows-amd64-16.0.exe"),
    path.join(toolsDir, "ac-linux-amd64-16.0"),
    path.join(toolsDir, "ac-linux-aarch64-16.0"),
    path.join(toolsDir, "ac-mac-aarch64-16.0"),
    path.join(toolsDir, "ac-mac-x86_64-16.0")
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return { cmd: checkDownload(c), prefixArgs: [] };
  }
  const jar = path.join(toolsDir, "AppleCommander-ac-16.0.jar");
  if (fs.existsSync(jar)) return { cmd: "java", prefixArgs: ["-jar", checkDownload(jar)] };

  throw new Error(
    "AppleCommander 16.0 not found. Set AC_BIN or AC_JAR, or download the 16.0 binary into .agents/tools/"
  );
}

function runAc(ac, args, stdinBuf = null) {
  const res = spawnSync(ac.cmd, [...ac.prefixArgs, ...args], {
    input: stdinBuf,
    encoding: "utf8"
  });
  if (res.status !== 0) {
    throw new Error(`AppleCommander failed (${args.join(" ")}):\n${res.stdout}\n${res.stderr}`);
  }
  return res.stdout;
}

function runNodeScript([relPath, ...args]) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(REPO_ROOT, relPath), ...args]);
    let output = "";
    child.stdout.on("data", (d) => { output += d; });
    child.stderr.on("data", (d) => { output += d; });
    child.on("error", (e) => resolve({ code: 1, output: `${output}${e}\n` }));
    child.on("close", (code) => resolve({ code: code ?? 1, output }));
  });
}

// The checks share nothing on disk, so run them side by side, at most one per spare core.
async function runChecks(checks) {
  const results = new Array(checks.length);
  let next = 0;
  async function worker() {
    while (next < checks.length) {
      const i = next++;
      results[i] = await runNodeScript(checks[i]);
    }
  }
  const lanes = Math.max(1, Math.min(6, os.availableParallelism() - 1));
  await Promise.all(Array.from({ length: lanes }, worker));
  checks.forEach((check, i) => console.log(`\n=== ${check.join(" ")} ===\n${results[i].output.trimEnd()}`));
  const failed = checks.filter((_, i) => results[i].code !== 0);
  if (failed.length > 0) {
    console.error(`\nFailed: ${failed.map((c) => c.join(" ")).join(", ")}`);
    process.exit(1);
  }
}

// The browser runs source text. Check what DOS players actually READ after
// tokenization too. All DATA in these programs occupies its own numbered line.
function verifyDiskData(ac, disk, name, source) {
  function records(listing) {
    const lines = new Map();
    for (const line of listing.split(/\r\n?|\n/)) {
      const match = /^\s*(\d+)\s+DATA\s+(.*)$/i.exec(line);
      if (!match) continue;
      const [, number, fields] = match;
      if (lines.has(number)) throw new Error(name + " duplicate DATA line " + number);
      lines.set(number, fields);
    }
    return lines;
  }
  const expected = records(source.toString("ascii"));
  const actual = records(runAc(ac, ["-e", disk, name]));
  for (const number of new Set([...expected.keys(), ...actual.keys()])) {
    if (actual.get(number) !== expected.get(number)) {
      throw new Error(name + " DATA mismatch on disk at line " + number +
        "\nsource: " + expected.get(number) + "\ndisk: " + actual.get(number));
    }
  }
}

function buildDiskImage(ac, targetDsk) {
  if (fs.existsSync(targetDsk)) fs.unlinkSync(targetDsk);
  runAc(ac, ["-dos140", targetDsk]);

  const basEntries = [
    { diskName: "BAUDTRAIL", file: path.join(REPO_ROOT, "src", "BAUDTRAIL.bas") },
    { diskName: "LABCALC", file: path.join(REPO_ROOT, "src", "LABCALC.bas") },
    { diskName: "DILEMMA", file: path.join(REPO_ROOT, "src", "DILEMMA.bas") },
    { diskName: "AUDIT", file: path.join(REPO_ROOT, "tools", "AUDIT.bas") }
  ];
  for (const entry of basEntries) {
    const src = fs.readFileSync(entry.file);
    runAc(ac, ["-bas", targetDsk, entry.diskName], src);
    verifyDiskData(ac, targetDsk, entry.diskName, src);
  }

  // EVENTS.ORG lets DILEMMA put the shipped events back.
  runAc(ac, ["-ptx", targetDsk, "EVENTS.ORG"], fs.readFileSync(path.join(REPO_ROOT, "src", "EVENTS.TXT")));
  const txtEntries = ["NODES.TXT", "CARDS.TXT", "EVENTS.TXT", "STORY.TXT", "SECRETS.TXT", "PAGES.TXT"];
  for (const name of txtEntries) {
    const data = fs.readFileSync(path.join(REPO_ROOT, "src", name));
    runAc(ac, ["-ptx", targetDsk, name], data);
  }
}

function sha256File(filePath) {
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(filePath));
  return h.digest("hex");
}

const skipChecks = process.argv.includes("--skip-checks");
if (!skipChecks) {
  console.log("=== Steps 1 to 3: data checks, language audit, unit, playthrough, hub, balance, junk-input and storage tests ===");
  await runChecks([
    ["tools/verify_history.mjs"],
    ["tools/test_card_history.mjs"],
    ["tools/run_audit.mjs"],
    ["tools/run_tests.mjs"],
    ["tools/test_hub.mjs"],
    ["tools/test_story.mjs"],
    ["tools/test_balance.mjs"],
    ["tools/test_teacher_pack.mjs"],
    ["tools/test_class_comparison.mjs"],
    ["tools/test_dilemma.mjs"],
    ...["0", "1", "2", "3", "4"].map((lane) => ["tools/test_fuzz.mjs", lane]),
    ...["states-host", "states-rom", "cuts-0", "cuts-1", "cuts-2", "cuts-3", "faults"].map((part) => ["tools/test_storage.mjs", part])
  ]);
}

console.log("\n=== Step 4: Tokenize and build 140K DOS 3.3 disk image ===");
const ac = resolveAppleCommander();
fs.mkdirSync(BUILD_DIR, { recursive: true });

const dskMain = path.join(BUILD_DIR, "baudtrail.dsk");
const dskVerify = path.join(BUILD_DIR, "baudtrail.verify.dsk");
buildDiskImage(ac, dskMain);
buildDiskImage(ac, dskVerify);

const listing = runAc(ac, ["-ll", dskMain]);
process.stdout.write(listing);

// Parse tokenized byte size of BAUDTRAIL from ac -ll output
const match = listing.match(/^\s*A\s+BAUDTRAIL\s+([\d,]+)\s+/m);
if (!match) {
  throw new Error("Could not find tokenized BAUDTRAIL entry in disk listing");
}
const progBytes = Number(match[1].replace(/,/g, ""));
const freeRam = MAIN_RAM_BYTES - progBytes;
console.log(
  `Memory budget: BAUDTRAIL tokenized = ${progBytes} bytes / ${MAX_PROGRAM_BYTES} byte cap (${freeRam} bytes left for vars/strings in 64K main RAM)`
);
if (progBytes > MAX_PROGRAM_BYTES) {
  throw new Error(`BAUDTRAIL tokenized size (${progBytes}) exceeds ${MAX_PROGRAM_BYTES}-byte budget!`);
}

// Verify all test/*.bas files also tokenize cleanly with AppleCommander 16.0
const testDsk = path.join(BUILD_DIR, "tests.verify.dsk");
if (fs.existsSync(testDsk)) fs.unlinkSync(testDsk);
runAc(ac, ["-dos140", testDsk]);
const testDir = path.join(REPO_ROOT, "test");
for (const f of fs.readdirSync(testDir).filter((n) => n.endsWith(".bas")).sort()) {
  const name = path.basename(f, ".bas").toUpperCase();
  runAc(ac, ["-bas", testDsk, name], fs.readFileSync(path.join(testDir, f)));
}
fs.unlinkSync(testDsk);
console.log("All test/*.bas programs tokenized cleanly with AppleCommander 16.0.");

// Verify bit-for-bit deterministic rebuild
const hash1 = sha256File(dskMain);
const hash2 = sha256File(dskVerify);
fs.unlinkSync(dskVerify);
if (hash1 !== hash2) {
  throw new Error(`Non-deterministic disk build!\n  build 1: ${hash1}\n  build 2: ${hash2}`);
}
console.log(`Bit-for-bit determinism verified: SHA-256 ${hash1}`);
console.log(`Disk image ready: ${path.relative(REPO_ROOT, dskMain)} (${fs.statSync(dskMain).size} bytes)`);

console.log("\n=== Step 5: One-file browser version and floppy-vs-browser parity ===");
for (const script of ["tools/build_player.mjs", "tools/test_player.mjs", "tools/test_parity.mjs"]) {
  const { code, output } = await runNodeScript([script]);
  process.stdout.write(output);
  if (code !== 0) process.exit(1);
}
