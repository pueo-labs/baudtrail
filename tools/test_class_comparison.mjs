#!/usr/bin/env node
// Automated verification for tools/class_comparison.mjs (Issue #24).
// 1. Replays the first small fixture live on unmodified src/BAUDTRAIL.bas via pinned jsbasic:
//    one early failure and one full winning run in each seed parity (even and odd).
// 2. Proves failed runs stay in the primary ITT denominator, unseen cards are never
//    counted as recalled, selective-exposure survivor bias is quantified, and matched
//    even/odd parities cancel era-survival confounding under a null effect.
// 3. Verifies negative controls: dropped runs, unseen recall claims, personal data,
//    single-parity / thin-pilot gating, 40-minute budget overflow, and #10 transfer check.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { historyRows, unsupported } from "./card_history.mjs";
import {
  ERA_RECALL_ITEMS,
  MIN_MATCHED_PARITY_PAIRS,
  PERIOD_BUDGET_MINUTES,
  aggregateRunsToClassGroup,
  assignedArmForEra,
  assignedErasForParity,
  createClassGroupTemplate,
  evaluateClassComparison,
  formatEvaluationReport,
  formatPlaytestRow,
  loadClassGroupsFromFiles,
  parityForSeed,
  renderTallySheet,
  replayParityFixture
} from "./class_comparison.mjs";
import { computeSourceId } from "./teacher_pack.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed += 1;
    console.log(`[OK]   ${msg}`);
  } else {
    failed += 1;
    console.error(`[FAIL] ${msg}`);
  }
}

function assertThrows(fn, pattern, msg) {
  try {
    fn();
    failed += 1;
    console.error(`[FAIL] ${msg} (did not throw)`);
  } catch (err) {
    const text = String(err && err.message ? err.message : err);
    if (pattern.test(text)) {
      passed += 1;
      console.log(`[OK]   ${msg}`);
    } else {
      failed += 1;
      console.error(`[FAIL] ${msg} (unexpected error: ${text})`);
    }
  }
}

function makeRealClassGroup({
  classGroupId,
  seed,
  runCount = 24,
  completedRuns = 16,
  unlockRecallPerEra = 14,
  codexRecallPerEra = 10,
  extraCardReadingMinutes = 1.9,
  setupMinutes = 3,
  formOrderBalanced = true
}) {
  const parity = parityForSeed(seed);
  const earlyFailureRuns = runCount - completedRuns;
  const eraAggregates = [1, 2, 3, 4, 5].map((era) => {
    const arm = assignedArmForEra(parity, era);
    const reachedCount = era <= 2 ? runCount : completedRuns;
    const shownCount = era <= 2 ? runCount : completedRuns;
    const recalledFromShown = Math.min(
      shownCount,
      arm === "unlock_card" ? unlockRecallPerEra : codexRecallPerEra
    );
    return {
      era,
      assignedCount: runCount,
      reachedCount,
      notReachedCount: runCount - reachedCount,
      offeredCount: era <= 4 ? reachedCount : 0,
      shownCount,
      validAnswers: runCount,
      missingResponses: 0,
      recalledFromShown,
      recalledFromUnseen: 0
    };
  });

  return {
    classGroupId,
    seed,
    parity,
    syntheticFixture: false,
    runCount,
    completedRuns,
    earlyFailureRuns,
    eraAggregates,
    timingMinutes: {
      setupMinutes,
      run1Minutes: 9,
      run2Minutes: 11,
      extraCardReadingMinutes,
      labcalcDrillsMinutes: 5,
      transferCheckMinutes: 7,
      debriefMinutes: 3
    },
    transferCheck: {
      formOrderBalanced,
      preTotalPoints: 110,
      postTotalPoints: 156,
      maxPossiblePoints: 240,
      validPairCount: runCount,
      missingPairCount: 0
    }
  };
}

// 1. Seed parity and era counterbalance rules.
assert(parityForSeed(1978) === "even", "Even chalkboard seed 1978 maps to even parity");
assert(parityForSeed(1979) === "odd", "Odd chalkboard seed 1979 maps to odd parity");
assert(
  JSON.stringify(assignedErasForParity("even")) === JSON.stringify({ unlock_card: [1, 3, 5], codex_only: [2, 4] }),
  "Even parity assigns unlock_card to Eras 1, 3, 5 and codex_only to Eras 2, 4"
);
assert(
  JSON.stringify(assignedErasForParity("odd")) === JSON.stringify({ unlock_card: [2, 4], codex_only: [1, 3, 5] }),
  "Odd parity inverts era assignment to counterbalance era difficulty"
);

// 2. Live 4-run Applesoft parity fixture on unmodified src/BAUDTRAIL.bas via pinned jsbasic.
const fixture = await replayParityFixture({ evenSeed: 1978, oddSeed: 1979, role: 2, mode: 3 });
const { even, odd } = fixture.fixtureRuns;
const evalResult = fixture.evaluation;

assert(!even.earlyFailure.won && even.earlyFailure.maxEraReached < 5, "Even parity early failure stops before Era 5 on unmodified BAUDTRAIL.bas");
assert(even.earlyFailure.purchaseCardCount === 0, "Even parity early failure sees 0 purchase cards");
assert(even.fullRun.won && even.fullRun.maxEraReached === 5, "Even parity full run wins all 5 eras on unmodified BAUDTRAIL.bas");
assert(even.fullRun.purchaseCardCount === 6 && even.fullRun.purchaseCardWords > 0, "Even parity full run displays all 6 purchase cards with measured word count");
assert(even.fullRun.classCodeValid === true, "Even parity full run produces a valid unmodified class code");

assert(!odd.earlyFailure.won && odd.earlyFailure.maxEraReached < 5, "Odd parity early failure stops before Era 5 on unmodified BAUDTRAIL.bas");
assert(odd.earlyFailure.purchaseCardCount === 0, "Odd parity early failure sees 0 purchase cards");
assert(odd.fullRun.won && odd.fullRun.maxEraReached === 5, "Odd parity full run wins all 5 eras on unmodified BAUDTRAIL.bas");
assert(odd.fullRun.purchaseCardCount === 6 && odd.fullRun.purchaseCardWords > 0, "Odd parity full run displays all 6 purchase cards with measured word count");
assert(odd.fullRun.classCodeValid === true, "Odd parity full run produces a valid unmodified class code");

assert(
  evalResult.status === "exploratory_synthetic_fixture",
  "Synthetic replay fixture stays labeled exploratory_synthetic_fixture (no learning claim)"
);
assert(
  evalResult.clustering.totalClassGroups === 2 &&
    evalResult.clustering.evenParityGroups === 1 &&
    evalResult.clustering.oddParityGroups === 1 &&
    evalResult.clustering.matchedParityPairs === 1,
  "Fixture reports exact cluster counts: 2 groups, 1 even, 1 odd, 1 matched pair"
);

const evenGroupEval = evalResult.groups.find((g) => g.parity === "even");
const oddGroupEval = evalResult.groups.find((g) => g.parity === "odd");

// Failed runs MUST stay in the primary ITT denominator and show naive survivor-only inflation.
assert(
  evenGroupEval.arms.unlock_card.primaryItt.assignedDenominator === 6 &&
    evenGroupEval.arms.unlock_card.primaryItt.notReachedCount === 1 &&
    evenGroupEval.arms.unlock_card.primaryItt.recalledFromShown === 4 &&
    evenGroupEval.arms.unlock_card.primaryItt.ittRecallRate === 0.6667,
  "Even unlock_card ITT keeps failed run in denominator (4/6 = 0.6667, notReached=1)"
);
assert(
  evenGroupEval.arms.unlock_card.naiveSurvivorOnlyBiasCheck.naiveRate === 1 &&
    evenGroupEval.arms.unlock_card.naiveSurvivorOnlyBiasCheck.inflationOverItt === 0.3333,
  "Even unlock_card quantifies selective-exposure inflation when conditioning on shown/survivors (+0.3333)"
);
assert(
  oddGroupEval.arms.unlock_card.primaryItt.assignedDenominator === 4 &&
    oddGroupEval.arms.unlock_card.primaryItt.notReachedCount === 1 &&
    oddGroupEval.arms.unlock_card.primaryItt.recalledFromShown === 3 &&
    oddGroupEval.arms.unlock_card.primaryItt.ittRecallRate === 0.75,
  "Odd unlock_card ITT keeps failed run in denominator (3/4 = 0.75, notReached=1)"
);
assert(
  oddGroupEval.arms.unlock_card.naiveSurvivorOnlyBiasCheck.naiveRate === 1 &&
    oddGroupEval.arms.unlock_card.naiveSurvivorOnlyBiasCheck.inflationOverItt === 0.25,
  "Odd unlock_card quantifies selective-exposure inflation (+0.25)"
);
assert(
  evenGroupEval.withinGroupIttContrast === -0.0833 &&
    oddGroupEval.withinGroupIttContrast === 0.0833 &&
    evalResult.paritySummaries.allGroups.withinGroupIttContrast.mean === 0,
  "Null-effect calibration proves single-parity era confound (-0.0833 / +0.0833) cancels to 0 across balanced parities"
);
assert(
  evalResult.timeBudget.periodBudgetMinutes === PERIOD_BUDGET_MINUTES &&
    evalResult.timeBudget.allGroupsFitPeriod === true &&
    evenGroupEval.timing.extraCardReadingMinutes > 1.5,
  "40-minute period budget tracks live purchase-card reading overhead accurately"
);
assert(
  evalResult.transferCheckRetention.issueReference === "#10" &&
    evalResult.transferCheckRetention.allGroupsFormOrderBalanced === true &&
    evenGroupEval.transferCheck.deltaPoints === 4,
  "#10 Form A/B swapped transfer check totals are retained alongside card comparison"
);

// 3. Negative controls: dropped runs, unseen cards declared recalled, exposure violations.
const baseEvenGroup = aggregateRunsToClassGroup({
  classGroupId: "neg-even-1978",
  seed: 1978,
  runs: [even.earlyFailure, even.fullRun],
  syntheticFixture: true
});

const droppedRunGroup = structuredClone(baseEvenGroup);
droppedRunGroup.eraAggregates[4].assignedCount = 1; // Silently drops failed run from Era 5!
droppedRunGroup.eraAggregates[4].notReachedCount = 0;
droppedRunGroup.eraAggregates[4].validAnswers = 1;
assertThrows(
  () => evaluateClassComparison([droppedRunGroup]),
  /dropped_run_violation/,
  "Negative control: silently dropping a failed run from Era 5 denominator is rejected"
);

const unseenRecallGroup = structuredClone(baseEvenGroup);
// Era 5 only showed the card to 1 of 2 runs (the full run); claiming 2 recalled from display must fail.
unseenRecallGroup.eraAggregates[4].recalledFromShown = 2;
assertThrows(
  () => evaluateClassComparison([unseenRecallGroup]),
  /unseen_recall_violation/,
  "Negative control: declaring an unseen card recalled from display is rejected"
);

const impossibleExposureGroup = structuredClone(baseEvenGroup);
impossibleExposureGroup.eraAggregates[4].shownCount = 2; // Exceeds reachedCount (1).
assertThrows(
  () => evaluateClassComparison([impossibleExposureGroup]),
  /exposure_violation/,
  "Negative control: shownCount exceeding reachedCount is rejected"
);

const impossibleOfferGroup = structuredClone(baseEvenGroup);
impossibleOfferGroup.eraAggregates[3].offeredCount = 2; // Exceeds reachedCount (1).
assertThrows(
  () => evaluateClassComparison([impossibleOfferGroup]),
  /exposure_violation/,
  "Negative control: offeredCount exceeding reachedCount is rejected"
);

const era5OfferGroup = structuredClone(baseEvenGroup);
era5OfferGroup.eraAggregates[4].offeredCount = 1; // Era 5 has no shop in BAUDTRAIL.bas.
assertThrows(
  () => evaluateClassComparison([era5OfferGroup]),
  /exposure_violation/,
  "Negative control: offeredCount > 0 in Era 5 (no shop) is rejected"
);

// 4. Privacy guard negative controls (no names, initials, student IDs, emails, or per-student rows).
for (const [badKey, badVal] of [
  ["studentName", "Alex"],
  ["firstName", "Jordan"],
  ["initials", "A.B."],
  ["studentId", "S-104"],
  ["gradebook", { a: 1 }],
  ["individualScores", [{ score: 10 }]],
  ["roster", ["student-1"]]
]) {
  const leaky = structuredClone(baseEvenGroup);
  leaky[badKey] = badVal;
  assertThrows(
    () => evaluateClassComparison([leaky]),
    /privacy_violation/,
    `Privacy guard rejects disallowed key "${badKey}"`
  );
}

const emailLeaky = structuredClone(baseEvenGroup);
emailLeaky.classGroupId = "period-1-alex@school.edu";
assertThrows(
  () => evaluateClassComparison([emailLeaky]),
  /privacy_violation/,
  "Privacy guard rejects email-like string values"
);

// 5. Clustering and thin-pilot gating on non-synthetic class-period groups.
const realEven1 = makeRealClassGroup({ classGroupId: "period-1-even", seed: 1978 });
const realOdd1 = makeRealClassGroup({ classGroupId: "period-2-odd", seed: 1979 });
const realEven2 = makeRealClassGroup({ classGroupId: "period-3-even", seed: 1984, unlockRecallPerEra: 13 });
const realOdd2 = makeRealClassGroup({ classGroupId: "period-4-odd", seed: 1985, unlockRecallPerEra: 15 });

const singleParityEval = evaluateClassComparison([realEven1, realEven2]);
assert(
  singleParityEval.status === "exploratory_single_parity",
  "Single-parity class data stays exploratory_single_parity (cannot interpret era contrast)"
);

const thinPilotEval = evaluateClassComparison([realEven1, realOdd1]);
assert(
  thinPilotEval.status === "exploratory_insufficient_groups" &&
    thinPilotEval.clustering.matchedParityPairs === 1 &&
    thinPilotEval.clustering.minMatchedParityPairsRequired === MIN_MATCHED_PARITY_PAIRS,
  "One matched class pair (even with 48 students) stays exploratory_insufficient_groups"
);

const fourClassEval = evaluateClassComparison([realEven1, realOdd1, realEven2, realOdd2]);
assert(
  fourClassEval.status === "ready_for_descriptive_review" &&
    fourClassEval.clustering.totalClassGroups === 4 &&
    fourClassEval.clustering.matchedParityPairs === 2 &&
    fourClassEval.paritySummaries.allGroups.withinGroupIttContrast.spread !== null,
  "Two matched even/odd class pairs (4 class groups) unlock descriptive cluster summary with spread"
);

// 6. 40-minute time budget overflow and #10 Form A/B balance checks.
const overBudgetClass = makeRealClassGroup({
  classGroupId: "period-over-40",
  seed: 1988,
  setupMinutes: 6,
  extraCardReadingMinutes: 2.5
});
const overBudgetEval = evaluateClassComparison([overBudgetClass, realOdd1]);
assert(
  overBudgetEval.timeBudget.allGroupsFitPeriod === false &&
    overBudgetEval.timeBudget.overBudgetGroups.includes("period-over-40"),
  "Schedules exceeding 40 minutes are explicitly flagged as over budget"
);

const unbalancedTransfer = makeRealClassGroup({
  classGroupId: "period-unbalanced-ab",
  seed: 1993,
  formOrderBalanced: false
});
const unbalancedEval = evaluateClassComparison([realEven1, unbalancedTransfer]);
assert(
  unbalancedEval.transferCheckRetention.allGroupsFormOrderBalanced === false &&
    unbalancedEval.transferCheckRetention.unbalancedTransferGroups.includes("period-unbalanced-ab"),
  "Unbalanced Form A/B ordering in #10 transfer check is flagged"
);

// 7. Sourced 5-era recall check items match src/CARDS.TXT and docs/history.md with zero unsupported numbers.
const cardsLines = fs
  .readFileSync(path.join(REPO_ROOT, "src", "CARDS.TXT"), "utf8")
  .replace(/\r\n/g, "\n")
  .trim()
  .split("\n");
const cardIdsInDisk = new Set();
const cardCount = Number(cardsLines[0]);
for (let i = 0; i < cardCount; i += 1) {
  cardIdsInDisk.add(cardsLines[1 + i * 9]);
}
const rows = historyRows(fs.readFileSync(path.join(REPO_ROOT, "docs", "history.md"), "utf8"));
assert(ERA_RECALL_ITEMS.length === 5, "Exactly 5 sourced era card-recall items exist (one per era)");
for (const item of ERA_RECALL_ITEMS) {
  const choices = Object.values(item.choices);
  const badNums = unsupported(item.cardId, `${item.prompt} ${item.choices[item.answer]}`, rows);
  assert(
    cardIdsInDisk.has(item.cardId) &&
      rows.has(item.cardId) &&
      badNums.length === 0 &&
      choices.length === 3 &&
      new Set(choices).size === 3 &&
      Boolean(item.choices[item.answer]),
    `Era ${item.era} recall item (${item.cardId}) is grounded in src/CARDS.TXT + docs/history.md with 3 distinct choices`
  );
}

// 8. Template round-trip, spoiler-free tally sheet, and playtest-row guardrails.
const sourceBuildId = computeSourceId();
const blankTemplate = createClassGroupTemplate({
  seed: 1978,
  classGroupId: "period-template-check",
  runCount: 24
});
const blankEval = evaluateClassComparison([blankTemplate]);
assert(
  blankTemplate.sourceBuildId === sourceBuildId &&
    blankTemplate.syntheticFixture === false &&
    blankEval.status === "exploratory_single_parity" &&
    blankEval.groups[0].arms.unlock_card.primaryItt.assignedDenominator === 72,
  "Fresh aggregate JSON template passes evaluateClassComparison cleanly out of the box"
);

const studentSheet = renderTallySheet({ seed: 1978, classGroupId: "period-1-even", withKey: false });
const teacherSheet = renderTallySheet({ seed: 1978, classGroupId: "period-1-even", withKey: true });
assert(
  studentSheet.includes("Chalkboard Seed: 1978 (even parity)") &&
    studentSheet.includes(`Source Build ID: ${sourceBuildId}`) &&
    studentSheet.includes("Pair #1 (Leg 3/5)") &&
    !studentSheet.includes("ANSWER KEY:") &&
    !studentSheet.includes("Best route switch"),
  "Default tally sheet is spoiler-free (no answer keys, no #31 clue/route spoilers)"
);
assert(
  (teacherSheet.match(/ANSWER KEY:/g) || []).length === 5,
  "Tally sheet with --with-key includes all 5 era answer keys"
);

const playtestRow = formatPlaytestRow(fourClassEval, {
  date: "2026-12-31",
  version: "v0.9"
});
assert(
  playtestRow.startsWith("| 2026-12-31 | class comparison (4 groups, 96 runs) | v0.9 ") &&
    playtestRow.includes(`src ${sourceBuildId}`) &&
    playtestRow.includes("even=2, odd=2, matched=2") &&
    playtestRow.includes("status=ready_for_descriptive_review") &&
    playtestRow.includes("spread=") &&
    playtestRow.split("|").length === 7,
  "formatPlaytestRow emits a valid 5-column aggregate-only Markdown row for docs/playtests.md"
);

assertThrows(
  () => formatPlaytestRow(evalResult, { date: "2026-12-31" }),
  /synthetic fixture/,
  "Negative control: formatPlaytestRow refuses synthetic host-interpreter fixture data"
);

assertThrows(
  () => formatPlaytestRow(fourClassEval, { date: "12/31/2026" }),
  /YYYY-MM-DD/,
  "Negative control: formatPlaytestRow rejects non-ISO date format"
);

const textReport = formatEvaluationReport(fourClassEval);
assert(
  textReport.includes("BAUDTRAIL CLASS-PERIOD COMPARISON REPORT (Issue #24)") &&
    textReport.includes("ready_for_descriptive_review"),
  "formatEvaluationReport renders readable cluster summary"
);

// 9. Live CLI subprocess checks (--template, --tally-sheet, --evaluate, --playtest-row, fail-closed errors).
const cliPath = path.join(REPO_ROOT, "tools", "class_comparison.mjs");
const runCli = (args) =>
  spawnSync(process.execPath, [cliPath, ...args], { encoding: "utf8" });

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-cc-cli-"));
try {
  const helpRes = runCli(["--help"]);
  assert(helpRes.status === 0 && helpRes.stdout.includes("--evaluate"), "CLI --help prints usage and exits 0");

  const tmplRes = runCli(["--template", "--seed", "1978", "--class-id", "period-a", "--runs", "20"]);
  const tmplJson = JSON.parse(tmplRes.stdout);
  assert(
    tmplRes.status === 0 && tmplJson.seed === 1978 && tmplJson.parity === "even" && tmplJson.runCount === 20,
    "CLI --template outputs valid aggregate JSON"
  );

  const sheetRes = runCli(["--tally-sheet", "--seed", "1979"]);
  assert(
    sheetRes.status === 0 &&
      sheetRes.stdout.includes("1979 (odd parity)") &&
      !sheetRes.stdout.includes("ANSWER KEY:"),
    "CLI --tally-sheet prints spoiler-free sheet for odd seed 1979"
  );

  const fEven1 = path.join(tmpDir, "p1.json");
  const fOdd1 = path.join(tmpDir, "p2.json");
  const fBatch = path.join(tmpDir, "batch.json");
  fs.writeFileSync(fEven1, JSON.stringify(realEven1), "utf8");
  fs.writeFileSync(fOdd1, JSON.stringify(realOdd1), "utf8");
  fs.writeFileSync(fBatch, JSON.stringify({ groups: [realEven2, realOdd2] }), "utf8");

  const loaded = loadClassGroupsFromFiles([fEven1, fOdd1, fBatch]);
  assert(loaded.length === 4, "loadClassGroupsFromFiles merges single-group and { groups: [...] } JSON files");

  const evalTextRes = runCli(["--evaluate", fEven1, fOdd1, fBatch]);
  assert(
    evalTextRes.status === 0 && evalTextRes.stdout.includes("Status: ready_for_descriptive_review"),
    "CLI --evaluate evaluates multi-file matched pairs and exits 0"
  );

  const evalJsonRes = runCli(["--evaluate", fEven1, fOdd1, fBatch, "--json"]);
  const parsedEval = JSON.parse(evalJsonRes.stdout);
  assert(
    evalJsonRes.status === 0 && parsedEval.clustering.matchedParityPairs === 2,
    "CLI --evaluate --json returns structured evaluation JSON"
  );

  const rowRes = runCli([
    "--evaluate",
    fEven1,
    fOdd1,
    fBatch,
    "--playtest-row",
    "--date",
    "2026-12-31",
    "--version",
    "v0.9"
  ]);
  assert(
    rowRes.status === 0 && rowRes.stdout.trim() === playtestRow,
    "CLI --evaluate --playtest-row matches formatPlaytestRow exactly"
  );

  // Fail-closed CLI negative controls.
  const badPrivacyFile = path.join(tmpDir, "bad-privacy.json");
  fs.writeFileSync(badPrivacyFile, JSON.stringify({ ...realEven1, studentName: "Terry" }), "utf8");
  const badPrivacyRes = runCli(["--evaluate", badPrivacyFile]);
  assert(
    badPrivacyRes.status !== 0 && badPrivacyRes.stderr.includes("privacy_violation"),
    "CLI --evaluate fails closed on personal data"
  );

  const badSynthFile = path.join(tmpDir, "bad-synth.json");
  fs.writeFileSync(badSynthFile, JSON.stringify(baseEvenGroup), "utf8");
  const badSynthRowRes = runCli(["--evaluate", badSynthFile, "--playtest-row"]);
  assert(
    badSynthRowRes.status !== 0 && badSynthRowRes.stderr.includes("synthetic fixture"),
    "CLI --evaluate --playtest-row fails closed on synthetic fixture JSON"
  );

  const badJsonFile = path.join(tmpDir, "bad.json");
  fs.writeFileSync(badJsonFile, "{not valid json", "utf8");
  const badJsonRes = runCli(["--evaluate", badJsonFile]);
  assert(
    badJsonRes.status !== 0 && badJsonRes.stderr.includes("invalid JSON"),
    "CLI --evaluate fails closed on malformed JSON"
  );

  const missingFileRes = runCli(["--evaluate", path.join(tmpDir, "missing.json")]);
  assert(
    missingFileRes.status !== 0 && missingFileRes.stderr.includes("cannot read"),
    "CLI --evaluate fails closed on missing input file"
  );

  const badFlagRes = runCli(["--bogus-flag"]);
  assert(
    badFlagRes.status !== 0 && badFlagRes.stderr.includes("Unknown argument"),
    "CLI fails closed on unknown argument"
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// 10. Boundary check: offline tooling only, zero network APIs in class_comparison.mjs.
const toolSource = fs.readFileSync(path.join(REPO_ROOT, "tools", "class_comparison.mjs"), "utf8");
assert(
  !/\b(fetch|XMLHttpRequest|WebSocket)\b|node:(http|https|net|dgram|tls)/.test(toolSource),
  "tools/class_comparison.mjs stays strictly offline (no network imports or calls)"
);

console.log(`\nClass comparison suite: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
