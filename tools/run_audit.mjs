#!/usr/bin/env node
// Runs tools/AUDIT.bas on pinned jsbasic against all clean .bas sources
// and against all planted violation fixtures in test/audit_fixtures/.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runBas } from "./run_bas.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const AUDIT_BAS = path.join(REPO_ROOT, "tools", "AUDIT.bas");

function findBasFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "audit_fixtures") continue;
      results.push(...findBasFiles(full));
    } else if (entry.name.toLowerCase().endsWith(".bas")) {
      results.push(full);
    }
  }
  return results.sort();
}

async function auditFile(filePath) {
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  const res = await runBas({
    sourcePath: AUDIT_BAS,
    vfsDir: dir,
    inputs: [base],
    maxSteps: 10000000
  });
  return res;
}

let failures = 0;

const cleanFiles = [
  ...findBasFiles(path.join(REPO_ROOT, "tools")),
  ...findBasFiles(path.join(REPO_ROOT, "src")),
  ...findBasFiles(path.join(REPO_ROOT, "test"))
];

console.log(`=== Auditing ${cleanFiles.length} clean Applesoft source file(s) ===`);
for (const file of cleanFiles) {
  const rel = path.relative(REPO_ROOT, file);
  const res = await auditFile(file);
  const passed = res.ok && res.output.includes("AUDIT PASS:");
  if (!passed) {
    failures += 1;
    console.error(`[FAIL] ${rel}\n${res.output}\n${res.error || ""}`);
  } else {
    const line = res.output.split("\n").find((l) => l.includes("AUDIT PASS:"));
    console.log(`[OK]   ${rel} -> ${line.trim()}`);
  }
}

const fixtureDir = path.join(REPO_ROOT, "test", "audit_fixtures");
const fixtures = fs.existsSync(fixtureDir)
  ? fs.readdirSync(fixtureDir).filter((f) => f.toLowerCase().endsWith(".bas")).sort()
  : [];

console.log(`\n=== Checking ${fixtures.length} planted violation fixture(s) ===`);
for (const name of fixtures) {
  const full = path.join(fixtureDir, name);
  const res = await auditFile(full);
  const rejected = res.ok && res.output.includes("AUDIT FAIL:");
  if (!rejected) {
    failures += 1;
    console.error(`[FAIL] Expected AUDIT FAIL for ${name}, got:\n${res.output}\n${res.error || ""}`);
  } else {
    const summary = res.output.split("\n").find((l) => l.includes("AUDIT FAIL:"));
    const reason = res.output.split("\n").find((l) => l.includes("FAIL LINE"));
    console.log(`[OK]   ${name} rejected -> ${reason ? reason.trim() : ""} | ${summary.trim()}`);
  }
}

if (failures > 0) {
  console.error(`\nAudit check failed with ${failures} issue(s).`);
  process.exit(1);
}
console.log("\nAll language-rule audits passed.");
