#!/usr/bin/env node
// Verifies every published route dilemma pair in docs/teacher-pack.md directly on
// unmodified src/BAUDTRAIL.bas via pinned jsbasic, plus negative-control unit tests
// proving the pair filter rejects ties, repeated decisions, hidden-only diffs,
// multi-clue diffs, non-monotonic paradoxes, and RNG-only flips.

import { fork, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  REPO_ROOT,
  RNG_PANEL_SIZE,
  buildSpoilerFreePackCatalog,
  classifyCandidatePair,
  computeSourceId,
  parseChallengeId,
  parseTeacherPackMarkdown,
  renderStudentHandout,
  replayBranchInApplesoft,
  searchCandidates,
  selectDiversePack,
  verifyPairInApplesoft
} from "./teacher_pack.mjs";

const PACK_DOC = path.join(REPO_ROOT, "docs", "teacher-pack.md");

let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  (cond ? console.log : console.error)(`${cond ? "[OK]  " : "[FAIL]"} ${msg}`);
}

function runNegativeControlUnitTests() {
  const baseA = {
    sd: 1978, rl: 2, pm: 3, lg: 3, wf: 2, sn: 48643, fs: 0, sc: 475,
    qt: 6, mn: 13, pt: 6, ig: 100, md: 2, xm: 0, hy: 1, cw: 1, v4: 1, cs: 2
  };
  const baseB = { ...baseA, qt: 12 };
  const winR2 = { won: true, sc: 2987, qt: 18, mn: 1, pt: 8, ig: 100 };
  const loseR1 = { won: false, sc: 0, qt: -1, mn: 12, pt: 6, ig: 100 };
  const winR3 = { won: true, sc: 2900, qt: 15, mn: 2, pt: 8, ig: 100 };
  const winR1B = { won: true, sc: 3187, qt: 22, mn: 4, pt: 8, ig: 100 };
  const winR2B = { won: true, sc: 3175, qt: 24, mn: 1, pt: 8, ig: 100 };
  const winR3B = { won: true, sc: 3100, qt: 21, mn: 3, pt: 8, ig: 100 };
  const goodRng = { aBetter: 18, aDecisive: 18, aRate: 1.0, bBetter: 22, bDecisive: 25, bRate: 0.88, pass: true };

  const brA = { 1: loseR1, 2: winR2, 3: winR3 };
  const brB = { 1: winR1B, 2: winR2B, 3: winR3B };

  // Positive control
  const ok = classifyCandidatePair({ stateA: baseA, stateB: baseB, branchesA: brA, branchesB: brB, rngReport: goodRng });
  assert(ok.accepted && ok.clue === "qt" && ok.bestA === 2 && ok.bestB === 1, "Positive control: valid single-clue pair accepted");

  // 1. Tie rejected
  const tieBrA = { 1: loseR1, 2: winR2, 3: { ...winR2 } };
  const tieRes = classifyCandidatePair({ stateA: baseA, stateB: baseB, branchesA: tieBrA, branchesB: brB, rngReport: goodRng });
  assert(!tieRes.accepted && tieRes.reason === "tie_or_no_winner", "Negative control: tied top routes rejected");

  // 1b. All-lose rejected
  const loseAll = { 1: loseR1, 2: loseR1, 3: loseR1 };
  const noWinRes = classifyCandidatePair({ stateA: baseA, stateB: baseB, branchesA: loseAll, branchesB: brB, rngReport: goodRng });
  assert(!noWinRes.accepted && noWinRes.reason === "tie_or_no_winner", "Negative control: no winning route rejected");

  // 2. Same decision rejected
  const sameRes = classifyCandidatePair({ stateA: baseA, stateB: baseB, branchesA: brA, branchesB: brA, rngReport: goodRng });
  assert(!sameRes.accepted && sameRes.reason === "same_decision", "Negative control: same best route rejected");

  // 3. Repeated decision signature rejected
  const seen = new Set([ok.signature]);
  const repRes = classifyCandidatePair({ stateA: baseA, stateB: baseB, branchesA: brA, branchesB: brB, rngReport: goodRng, seenSignatures: seen });
  assert(!repRes.accepted && repRes.reason === "repeated_decision", "Negative control: repeated decision signature rejected");

  // 4a. Hidden-only diff (identical HUD, different SN) rejected
  const hiddenOnly = classifyCandidatePair({
    stateA: baseA,
    stateB: { ...baseA, sn: baseA.sn + 1 },
    branchesA: brA,
    branchesB: brB,
    rngReport: goodRng
  });
  assert(!hiddenOnly.accepted && hiddenOnly.reason === "hidden_state_diff", "Negative control: hidden-only SN diff rejected");

  // 4b. Single visible clue + hidden SC diff rejected
  const hiddenSc = classifyCandidatePair({
    stateA: baseA,
    stateB: { ...baseB, sc: baseB.sc + 50 },
    branchesA: brA,
    branchesB: brB,
    rngReport: goodRng
  });
  assert(!hiddenSc.accepted && hiddenSc.reason === "hidden_state_diff", "Negative control: hidden SC mismatch rejected");

  // 4c. Single visible clue + hidden FS diff rejected
  const hiddenFs = classifyCandidatePair({
    stateA: baseA,
    stateB: { ...baseB, fs: 1 },
    branchesA: brA,
    branchesB: brB,
    rngReport: goodRng
  });
  assert(!hiddenFs.accepted && hiddenFs.reason === "hidden_state_diff", "Negative control: hidden FS mismatch rejected");

  // 5. Multi-clue diff rejected
  const multi = classifyCandidatePair({
    stateA: baseA,
    stateB: { ...baseB, mn: baseB.mn + 2 },
    branchesA: brA,
    branchesB: brB,
    rngReport: goodRng
  });
  assert(!multi.accepted && multi.reason === "multi_clue_diff", "Negative control: multi-clue diff rejected");

  // 6. No measurable cost in minutes/quarters/survival rejected
  const noCostBrB = {
    1: { won: true, sc: 3187, qt: 20, mn: 1, pt: 10, ig: 100 },
    2: { won: true, sc: 3175, qt: 20, mn: 1, pt: 8, ig: 100 },
    3: winR3B
  };
  const noCostRes = classifyCandidatePair({ stateA: baseA, stateB: baseB, branchesA: brA, branchesB: noCostBrB, rngReport: goodRng });
  assert(!noCostRes.accepted && noCostRes.reason === "no_measurable_cost", "Negative control: zero QT/MN/survival counterfactual cost rejected");

  // 7. Non-monotonic paradox (higher QT fails on lower QT's winning route) rejected
  const paradoxBrB = { 1: winR1B, 2: loseR1, 3: winR3B };
  const paradoxRes = classifyCandidatePair({ stateA: baseA, stateB: baseB, branchesA: brA, branchesB: paradoxBrB, rngReport: goodRng });
  assert(!paradoxRes.accepted && paradoxRes.reason === "non_monotonic_clue", "Negative control: continuation-policy paradox rejected");

  // 8. RNG-only flip rejected
  const badRng = { aBetter: 10, aDecisive: 25, aRate: 0.4, bBetter: 20, bDecisive: 25, bRate: 0.8, pass: false };
  const rngRes = classifyCandidatePair({ stateA: baseA, stateB: baseB, branchesA: brA, branchesB: brB, rngReport: badRng });
  assert(!rngRes.accepted && rngRes.reason === "rng_only_flip", "Negative control: RNG-only flip rejected");

  // 9. Strict Challenge ID parser negative controls
  const srcId = computeSourceId();
  const badIds = [
    ["malformed prefix", "NOTBT1-12345678-S1978-R2-M3-L2:1.R1.B1.E1.H2.S0"],
    ["seed zero", `BT1-${srcId}-S0-R2-M3-L2:1.R1.B1.E1.H2.S0`],
    ["out-of-order prefix legs", `BT1-${srcId}-S1978-R2-M3-L3:1.R1.B1.E2.H2.S3/3.R1.B1.E2.H2.S25`],
    ["wrong prefix step count", `BT1-${srcId}-S1978-R2-M3-L3:1.R1.B1.E2.H2.S3`],
    ["zero mixed with shop buy", `BT1-${srcId}-S1978-R2-M3-L2:1.R1.B1.E2.H2.S01`],
    ["duplicate shop buy", `BT1-${srcId}-S1978-R2-M3-L2:1.R1.B1.E2.H2.S11`],
    ["disallowed shop item 8", `BT1-${srcId}-S1978-R2-M3-L2:1.R1.B1.E2.H2.S8`]
  ];
  for (const [label, badId] of badIds) {
    let threw = false;
    try {
      parseChallengeId(badId);
    } catch {
      threw = true;
    }
    assert(threw, `Negative control: parseChallengeId rejects ${label}`);
  }
}

function runDeterminismAndCliTests(parsedDoc) {
  // Exact determinism across repeated runs of searchCandidates + selectDiversePack
  const run1 = searchCandidates([1978, 1984]);
  const run2 = searchCandidates([1978, 1984]);
  const pack1 = selectDiversePack(run1.candidates, 5).map((c) => `${c.clue}|${c.sd}|${c.rl}|${c.lg}|R${c.bestA}/R${c.bestB}|${c.signature}`);
  const pack2 = selectDiversePack(run2.candidates, 5).map((c) => `${c.clue}|${c.sd}|${c.rl}|${c.lg}|R${c.bestA}/R${c.bestB}|${c.signature}`);
  assert(
    JSON.stringify(run1.rejections) === JSON.stringify(run2.rejections) &&
      JSON.stringify(pack1) === JSON.stringify(pack2) &&
      pack1.length > 0,
    "Determinism check: repeated searchCandidates + selectDiversePack produce identical rejection counts and pairs"
  );

  // Handout spoiler guard: student handout omits clue, best routes, and counterfactuals
  const lead = parsedDoc.pairs[0];
  const studentHandout = renderStudentHandout(lead, { withKey: false });
  assert(
    studentHandout.includes(lead.idA) &&
      studentHandout.includes(lead.idB) &&
      !studentHandout.includes("TEACHER ANSWER KEY") &&
      !studentHandout.includes("Best route switch") &&
      !studentHandout.includes("Quarters (QT)") &&
      !studentHandout.includes("Counterfactual"),
    "Student handout includes both Challenge IDs and replay steps with zero answer/clue leakage"
  );
  const teacherHandout = renderStudentHandout(lead, { withKey: true });
  assert(
    teacherHandout.includes("TEACHER ANSWER KEY") && teacherHandout.includes("Quarters (QT)"),
    "Teacher handout (--with-key) appends the verified answer key"
  );

  // Spoiler-free browser Teacher Pack catalog check
  const catalog = buildSpoilerFreePackCatalog(fs.readFileSync(PACK_DOC, "utf8"));
  const catalogJson = JSON.stringify(catalog);
  const allowedKeys = new Set(["index", "seed", "role", "roleName", "leg", "idA", "idB"]);
  const keysExact = catalog.pairs.every((p) => {
    const keys = Object.keys(p);
    return keys.length === allowedKeys.size && keys.every((k) => allowedKeys.has(k));
  });
  assert(
    catalog.sourceId === parsedDoc.sourceId &&
      catalog.pairs.length === 10 &&
      keysExact &&
      !/("clue"|"bestA"|"bestB"|Quarters \(QT\)|Counterfactual|TEACHER ANSWER KEY)/i.test(catalogJson),
    "buildSpoilerFreePackCatalog emits all 10 pairs with exact non-spoiler keys and zero answer leakage"
  );

  // CLI --verify-pair positive and planted negative controls on unmodified src/BAUDTRAIL.bas
  const toolScript = path.join(REPO_ROOT, "tools", "teacher_pack.mjs");
  const runVerify = (idA, idB) =>
    spawnSync(process.execPath, [toolScript, "--verify-pair", idA, idB, "--json"], {
      encoding: "utf8"
    });

  const pos = runVerify(lead.idA, lead.idB);
  const posJson = JSON.parse(pos.stdout || "{}");
  assert(
    pos.status === 0 && posJson.accepted === true && posJson.clue === "qt" && posJson.bestA === 2 && posJson.bestB === 1,
    "CLI --verify-pair positive control accepts Pair 1 on unmodified src/BAUDTRAIL.bas"
  );

  const wrongBuild = runVerify(lead.idA.replace(parsedDoc.sourceId, "deadbeef"), lead.idB);
  const wrongBuildJson = JSON.parse(wrongBuild.stdout || "{}");
  assert(
    wrongBuild.status === 1 && wrongBuildJson.accepted === false && wrongBuildJson.reason === "source_id_mismatch",
    "CLI --verify-pair negative control rejects mismatched source build ID"
  );

  const identicalIds = runVerify(lead.idA, lead.idA);
  const identicalJson = JSON.parse(identicalIds.stdout || "{}");
  assert(
    identicalIds.status === 1 && identicalJson.accepted === false && identicalJson.reason === "hidden_state_diff",
    "CLI --verify-pair negative control rejects identical Challenge IDs (zero visible diffs)"
  );

  // Mutating Pair 1 Group B shop from S25 -> S2 drops V.42 and changes QT simultaneously (multi-clue / hidden diff)
  const corruptedB = lead.idB.replace(".S25", ".S2");
  const corruptedRes = runVerify(lead.idA, corruptedB);
  const corruptedJson = JSON.parse(corruptedRes.stdout || "{}");
  assert(
    corruptedRes.status === 1 && corruptedJson.accepted === false,
    `CLI --verify-pair negative control rejects corrupted shop clue in live Applesoft (${corruptedJson.reason})`
  );
}

async function verifySinglePair(entry, expectedSourceId) {
  const parsedA = parseChallengeId(entry.idA);
  const parsedB = parseChallengeId(entry.idB);
  const errors = [];

  if (parsedA.sourceId !== expectedSourceId || parsedB.sourceId !== expectedSourceId) {
    errors.push(`sourceId mismatch: A=${parsedA.sourceId} B=${parsedB.sourceId} expected=${expectedSourceId}`);
  }
  const check = await verifyPairInApplesoft(parsedA, parsedB, { rngPanelSize: RNG_PANEL_SIZE });
  if (!check.verdict.accepted) {
    errors.push(`rejected by classifier: ${check.verdict.reason} (${check.verdict.detail})`);
  } else {
    if (check.verdict.clue !== entry.clue) {
      errors.push(`clue mismatch: got ${check.verdict.clue}, doc says ${entry.clue}`);
    }
    if (check.verdict.bestA !== entry.bestA || check.verdict.bestB !== entry.bestB) {
      errors.push(`best route mismatch: got R${check.verdict.bestA}/R${check.verdict.bestB}, doc says R${entry.bestA}/R${entry.bestB}`);
    }
    if (check.stateA.sn !== entry.sn || check.stateB.sn !== entry.sn) {
      errors.push(`SN mismatch: A=${check.stateA.sn} B=${check.stateB.sn} doc=${entry.sn}`);
    }
    if (check.stateA.snBeforeWf !== entry.snBeforeWf || check.stateB.snBeforeWf !== entry.snBeforeWf) {
      errors.push(`pre-forecast SN mismatch: A=${check.stateA.snBeforeWf} B=${check.stateB.snBeforeWf} doc=${entry.snBeforeWf}`);
    }
  }

  // On Pair 1 (hand-checked lead), also verify Mode 1 (Lab Period) matches Mode 3 (Fast Lab).
  if (entry.index === 1 && errors.length === 0) {
    const m1A = await replayBranchInApplesoft(parsedA, entry.bestA, { mode: 1 });
    const m1B = await replayBranchInApplesoft(parsedB, entry.bestB, { mode: 1 });
    if (
      m1A.outcome.sc !== check.branchesA[entry.bestA].sc ||
      m1B.outcome.sc !== check.branchesB[entry.bestB].sc ||
      m1A.screen.hud.qt !== check.stateA.qt ||
      m1B.screen.hud.qt !== check.stateB.qt
    ) {
      errors.push("Mode 1 (Lab Period) did not match Mode 3 (Fast Lab) on Pair 1");
    }
  }

  return {
    index: entry.index,
    clue: entry.clue,
    sd: parsedA.sd,
    lg: parsedA.lg,
    bestA: entry.bestA,
    bestB: entry.bestB,
    rng: check.rngReport,
    errors
  };
}

// Worker mode: verify a comma-separated list of pair indices.
if (process.argv[2] === "--worker") {
  const indices = new Set(process.argv[3].split(",").map(Number));
  const doc = fs.readFileSync(PACK_DOC, "utf8");
  const { pairs } = parseTeacherPackMarkdown(doc);
  const expectedSourceId = computeSourceId();
  const results = [];
  for (const entry of pairs) {
    if (!indices.has(entry.index)) continue;
    results.push(await verifySinglePair(entry, expectedSourceId));
  }
  process.send({ results });
  process.disconnect();
} else {
  // 1. Negative-control unit tests on the rejection funnel
  runNegativeControlUnitTests();

  // 2. Document structure, pure ASCII, and source build ID checks
  assert(fs.existsSync(PACK_DOC), "docs/teacher-pack.md exists");
  const doc = fs.readFileSync(PACK_DOC, "utf8");
  assert(!/[\u2013\u2014]/.test(doc) && !/[^\x09\x0a\x0d\x20-\x7e]/.test(doc), "docs/teacher-pack.md is pure ASCII with zero em/en dashes or emojis");

  const expectedSourceId = computeSourceId();
  const parsedDoc = parseTeacherPackMarkdown(doc);
  assert(parsedDoc.sourceId === expectedSourceId, `Source build ID matches unmodified src/ (${expectedSourceId})`);
  assert(parsedDoc.pairs.length === 10, `Teacher pack contains 10 published pairs (got ${parsedDoc.pairs.length})`);

  const uniqueKeys = new Set(
    parsedDoc.pairs.map((p) => {
      const a = parseChallengeId(p.idA);
      return `${p.clue}|L${a.lg}|S${a.sd}`;
    })
  );
  assert(uniqueKeys.size === parsedDoc.pairs.length, "All published pairs have distinct (clue, leg, seed) entries");

  // 3. Replay and verify every published pair in parallel across worker processes
  const workerCount = Math.max(1, Math.min(4, os.availableParallelism() - 1));
  const buckets = Array.from({ length: workerCount }, () => []);
  parsedDoc.pairs.forEach((p, idx) => buckets[idx % workerCount].push(p.index));

  const allResults = [];
  await Promise.all(
    buckets
      .filter((b) => b.length > 0)
      .map(
        (bucket) =>
          new Promise((resolve, reject) => {
            let payload = null;
            const child = fork(fileURLToPath(import.meta.url), ["--worker", bucket.join(",")]);
            child.on("message", (m) => { payload = m; });
            child.on("close", (code) => {
              if (code === 0 && payload) {
                allResults.push(...payload.results);
                resolve();
              } else {
                reject(new Error(`Worker for pairs [${bucket.join(",")}] exited with code ${code}`));
              }
            });
          })
      )
  );

  allResults.sort((a, b) => a.index - b.index);
  for (const r of allResults) {
    assert(
      r.errors.length === 0,
      `Pair #${r.index} [${r.clue}] S${r.sd} L${r.lg} R${r.bestA}/R${r.bestB} ` +
        `(RNG A:${r.rng.aBetter}/${r.rng.aDecisive} B:${r.rng.bBetter}/${r.rng.bDecisive})` +
        (r.errors.length ? ` -> ${r.errors.join("; ")}` : "")
    );
  }
  assert(allResults.some((r) => r.index === 1 && r.errors.length === 0), "Lead Pair #1 verified identical in Mode 1 (Lab Period) and Mode 3 (Fast Lab)");

  // 4. Determinism, handout spoiler-guard, and live CLI --verify-pair checks
  runDeterminismAndCliTests(parsedDoc);

  process.exit(failures > 0 ? 1 : 0);
}
