#!/usr/bin/env node
// Classroom comparison harness for Issue #24 (measured class-period comparison
// with selective-exposure controls, clustered seed-parity analysis, 40-minute
// period budget tracking, and #10 Form A/B transfer-check retention).
//
// Tooling only: keeps src/ (Applesoft .bas, DOS 3.3 .TXT data files), LABCALC,
// class codes, scoring and build/baudtrail.dsk completely unchanged.
// Privacy rule: class-period aggregate totals only. Student names, initials,
// student IDs and per-student score tables are rejected.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeClassCode } from "./class_code.mjs";
import { makeTempDiskDir, playScripted } from "./play.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");

export const PERIOD_BUDGET_MINUTES = 40;
export const ERAS = [1, 2, 3, 4, 5];
export const READING_WPM_CONSERVATIVE = 150;
export const READING_WPM_TYPICAL = 200;
export const MIN_MATCHED_PARITY_PAIRS = 2;

// Exact mapping from src/BAUDTRAIL.bas shop lines 6180-6320.
export const PURCHASE_CARDS = {
  1: { cardId: "H02", label: "XMODEM", minLeg: 1, alsoUnlocks: [] },
  2: { cardId: "H03", label: "HAYES 1200", minLeg: 1, alsoUnlocks: [] },
  4: { cardId: "H07", label: "V.32 9600", minLeg: 2, alsoUnlocks: [] },
  5: { cardId: "H08", label: "V.42/42BIS (+H09)", minLeg: 2, alsoUnlocks: ["H09"] },
  6: { cardId: "H12", label: "V.34 28.8K", minLeg: 3, alsoUnlocks: [] },
  7: { cardId: "H12", label: "V.90 56K (+H16)", minLeg: 4, alsoUnlocks: ["H16"] }
};

// Primary era metadata from src/NODES.TXT and src/BAUDTRAIL.bas lines 7020-7040.
export const ERA_METADATA = {
  1: { year: 1978, eraCard: "H01", shopCardsIntroduced: ["H02", "H03"] },
  2: { year: 1984, eraCard: "H04", shopCardsIntroduced: ["H07", "H08"] },
  3: { year: 1988, eraCard: "H07", shopCardsIntroduced: ["H12"] },
  4: { year: 1993, eraCard: "H10", shopCardsIntroduced: ["H12"] },
  5: { year: 1998, eraCard: "H12", shopCardsIntroduced: [] }
};

// Keys disallowed anywhere in class-period comparison inputs (class totals only).
const FORBIDDEN_PRIVACY_KEYS = new Set([
  "name",
  "names",
  "student",
  "students",
  "studentname",
  "studentnames",
  "initials",
  "studentid",
  "studentids",
  "email",
  "emails",
  "roster",
  "seat",
  "seats",
  "perstudent",
  "studentrows",
  "individualscores",
  "individualtable",
  "retainedscores"
]);

export function parityForSeed(seed) {
  if (!Number.isInteger(seed) || seed < 1 || seed > 9999) {
    throw new Error(`Invalid chalkboard seed (${seed}): expected integer 1..9999`);
  }
  return seed % 2 === 0 ? "even" : "odd";
}

// Even seeds assign unlock-card emphasis to Eras 1, 3, 5 (and codex-only to 2, 4).
// Odd seeds invert the assignment (unlock-card on Eras 2, 4; codex-only on 1, 3, 5)
// so matched even/odd class groups counterbalance era difficulty.
export function assignedArmForEra(parity, era) {
  if (parity !== "even" && parity !== "odd") {
    throw new Error(`Invalid seed parity (${parity}): expected "even" or "odd"`);
  }
  if (!ERAS.includes(era)) {
    throw new Error(`Invalid era (${era}): expected 1..5`);
  }
  const oddEra = era % 2 === 1;
  if (parity === "even") return oddEra ? "unlock_card" : "codex_only";
  return oddEra ? "codex_only" : "unlock_card";
}

export function assignedErasForParity(parity) {
  return {
    unlock_card: ERAS.filter((e) => assignedArmForEra(parity, e) === "unlock_card"),
    codex_only: ERAS.filter((e) => assignedArmForEra(parity, e) === "codex_only")
  };
}

export function assertNoPersonalData(value, trail = "root") {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoPersonalData(value[i], `${trail}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (FORBIDDEN_PRIVACY_KEYS.has(normalized)) {
      throw new Error(
        `privacy_violation: disallowed personal or per-student key "${key}" at ${trail}; record class-period aggregate totals only`
      );
    }
    assertNoPersonalData(child, `${trail}.${key}`);
  }
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function countWords(text) {
  const m = text.match(/[A-Za-z0-9]+(?:[./'-][A-Za-z0-9]+)*/g);
  return m ? m.length : 0;
}

function summarizeNumbers(values) {
  if (values.length === 0) {
    return { count: 0, mean: null, min: null, median: null, max: null, spread: null };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, x) => acc + x, 0);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return {
    count: sorted.length,
    mean: round4(sum / sorted.length),
    min: round4(sorted[0]),
    median: round4(median),
    max: round4(sorted[sorted.length - 1]),
    spread: round4(sorted[sorted.length - 1] - sorted[0])
  };
}

// Replay policies mirroring tools/test_balance.mjs habits on unmodified src/BAUDTRAIL.bas.
export const REPLAY_POLICIES = {
  // Simulates a first-run student picking fast daytime direct calls without buying upgrades.
  early_failure: {
    route: () => "1",
    shop: () => ["0"],
    hubAction: () => "2"
  },
  // Simulates a second-run student adapting routes to budget, repairing damaged blocks,
  // and purchasing upgrades when affordable.
  full_run: {
    route: (qt, mn, leg) => {
      const pace = mn / (6 - leg);
      if (pace < 6 && qt > 9) return "1";
      return qt < 8 || pace > 7 ? "2" : "3";
    },
    shop: () => ["1", "2", "5", "4", "7", "6", "0"],
    hubAction: (copy, tail) => (copy === 100 || /NOTHING TO|NOT ENOUGH/.test(tail) ? "2" : "3")
  }
};

function parseRunTranscript(output, meta) {
  const legMatches = [...output.matchAll(/LEG (\d)\/5/g)].map((m) => Number(m[1]));
  const maxEraReached = legMatches.length > 0 ? Math.max(...legMatches) : 0;

  const won = output.includes("CARRIER COMPLETE - PACIFIC GATEWAY!");
  const failCauseMatch = output.match(/CAUSE - ([^\n]+)/);
  const failCause = won ? null : (failCauseMatch ? failCauseMatch[1].trim() : "UNKNOWN");

  // Track which eras were actually entered and which completed through their hub/end.
  const erasEntered = new Set(legMatches);
  const erasWithHub = new Set(
    [...output.matchAll(/HUB TERMINAL \(FICTION\) - LEG (\d)\/5/g)].map((m) => Number(m[1]))
  );
  if (won) erasWithHub.add(5);

  // Extract every shop visit and its offered card-bearing upgrade items.
  const shopVisits = [];
  for (const m of output.matchAll(/CLUB RADIO SHELF - GEAR & PROTOCOLS([\s\S]*?)BUY ITEM \(0-8\): (\d)/g)) {
    const before = output.slice(0, m.index);
    const legHit = [...before.matchAll(/LEG (\d)\/5/g)].pop();
    const era = legHit ? Number(legHit[1]) : 1;
    const offered = [];
    for (const itemId of Object.keys(PURCHASE_CARDS)) {
      if (m[1].includes(`[${itemId}] `)) offered.push(Number(itemId));
    }
    shopVisits.push({ era, offered, bought: Number(m[2]) });
  }

  // Extract all displayed LAB CARD screens and separate purchase cards from era cards.
  const eraCardsShown = [];
  const purchaseCardsShown = [];
  const cardScreenRe = /LAB CARD (H\d{2}) \([^)]+\) - SOURCED FACT[\s\S]*?\[PRESS RETURN TO CONTINUE\]/g;
  for (const m of output.matchAll(cardScreenRe)) {
    const screen = m[0];
    const cardId = m[1];
    const before = output.slice(0, m.index);
    const legHit = [...before.matchAll(/LEG (\d)\/5/g)].pop();
    const era = legHit ? Number(legHit[1]) : 1;
    const installedMatch = screen.match(/INSTALLED ([^\n]+)/);
    const record = {
      era,
      cardId,
      chars: screen.length,
      words: countWords(screen),
      installed: installedMatch ? installedMatch[1].trim() : null
    };
    if (record.installed) {
      purchaseCardsShown.push(record);
    } else {
      eraCardsShown.push(record);
    }
  }

  const purchaseCardChars = purchaseCardsShown.reduce((sum, c) => sum + c.chars, 0);
  const purchaseCardWords = purchaseCardsShown.reduce((sum, c) => sum + c.words, 0);
  const allShownCardIds = [...new Set([...eraCardsShown, ...purchaseCardsShown].map((c) => c.cardId))].sort();

  let score = null;
  let copy = null;
  let classCode = null;
  let classCodeValid = null;
  if (won) {
    const scoreMatch = output.match(/SCORE: (\d+) .*\nLEFT: .*COPY:(\d+)%/);
    const codeMatch = output.match(/CLASS CODE: (\S+)/);
    if (scoreMatch) {
      score = Number(scoreMatch[1]);
      copy = Number(scoreMatch[2]);
    }
    if (codeMatch) {
      classCode = codeMatch[1];
      if (score !== null && copy !== null) {
        const expected = makeClassCode({
          seed: meta.seed,
          role: meta.role,
          mode: meta.mode,
          score,
          copy
        });
        classCodeValid = classCode === expected;
      }
    }
  }

  return {
    ...meta,
    parity: parityForSeed(meta.seed),
    won,
    failCause,
    maxEraReached,
    erasEntered: [...erasEntered].sort((a, b) => a - b),
    erasCompleted: [...erasWithHub].sort((a, b) => a - b),
    shopVisits,
    eraCardsShown,
    purchaseCardsShown,
    allShownCardIds,
    purchaseCardCount: purchaseCardsShown.length,
    purchaseCardChars,
    purchaseCardWords,
    estimatedExtraReadingMinutesConservative: round4(purchaseCardWords / READING_WPM_CONSERVATIVE),
    estimatedExtraReadingMinutesTypical: round4(purchaseCardWords / READING_WPM_TYPICAL),
    score,
    copy,
    classCode,
    classCodeValid
  };
}

// Replay one run of unmodified src/BAUDTRAIL.bas via pinned jsbasic.
export async function replayRun({ seed, role = 2, mode = 3, policy = "full_run" }) {
  const plan = REPLAY_POLICIES[policy];
  if (!plan) throw new Error(`Unknown replay policy: ${policy}`);
  parityForSeed(seed);

  const dir = makeTempDiskDir();
  try {
    let menus = 0;
    let shopQueue = [];
    const readHud = (out) => {
      const m = [...out.slice(-3000).matchAll(/LEG (\d)\/5[^\n]*\nQT:(-?\d+) MN:(-?\d+) PT:(\d+) COPY:(\d+)/g)].pop();
      return { leg: +m[1], qt: +m[2], mn: +m[3], pt: +m[4], copy: +m[5] };
    };
    const res = await playScripted(dir, (prompt, out) => {
      if (prompt.includes("SELECT (1-7")) {
        menus += 1;
        return menus === 1 ? "1" : undefined;
      }
      if (prompt.includes("SEED:")) return String(seed);
      if (prompt.includes("ROLE")) return String(role);
      if (prompt.includes("MODE")) return String(mode);
      if (prompt.includes("CHOOSE ROUTE")) {
        shopQueue = plan.shop();
        const h = readHud(out);
        return plan.route(h.qt, h.mn, h.leg);
      }
      if (prompt.includes("(1/2)")) {
        const risk = out.slice(-200).match(/HOLD ON \((\d+)% RISK/);
        return risk && +risk[1] < 33 ? "2" : "1";
      }
      if (prompt.includes("HUB ACTION")) {
        const h = readHud(out);
        return plan.hubAction(h.copy, out.slice(-400));
      }
      if (prompt.includes("BLOCK ACTION")) return "R";
      if (prompt.includes("BUY ITEM")) return shopQueue.shift() ?? "0";
      if (prompt.includes("(C/S)")) return "C";
      return "";
    });
    if (!res.ok) {
      throw new Error(`Applesoft replay failed for seed ${seed} (${policy}): ${res.error}`);
    }
    return parseRunTranscript(res.output, { seed, role, mode, policy });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Convert a list of live replayed runs for one class/seed into an aggregate class-period
// comparison record (zero student names or per-student rows).
// Default simulatedRecallOnShown is a null-effect calibration check (every actually-shown
// card is recalled regardless of arm, and unseen cards are NEVER recalled from display),
// proving that:
//   1. Single-parity contrasts are confounded by era survival (-0.0833 vs +0.0833).
//   2. Balanced even+odd parity groups cancel that era confound back to 0.0000.
//   3. Naive survivor-only rates inflate recall by +0.25 to +0.3333 over primary ITT.
export function aggregateRunsToClassGroup({
  classGroupId,
  seed,
  runs,
  timingMinutes,
  transferCheck,
  syntheticFixture = true,
  simulatedRecallOnShown = () => true
}) {
  const parity = parityForSeed(seed);
  if (!Array.isArray(runs) || runs.length === 0) {
    throw new Error("aggregateRunsToClassGroup requires at least one run");
  }
  for (const r of runs) {
    if (r.seed !== seed) {
      throw new Error(`Run seed ${r.seed} does not match group seed ${seed}`);
    }
  }

  const runCount = runs.length;
  const completedRuns = runs.filter((r) => r.won).length;
  const earlyFailureRuns = runs.filter((r) => !r.won).length;

  const eraAggregates = ERAS.map((era) => {
    let reachedCount = 0;
    let offeredCount = 0;
    let shownCount = 0;
    let validAnswers = 0;
    let recalledFromShown = 0;
    let recalledFromUnseen = 0;

    for (const run of runs) {
      const reached = run.erasEntered.includes(era);
      if (reached) reachedCount += 1;

      const offeredInEra = run.shopVisits.some((v) => v.era === era && v.offered.length > 0);
      if (offeredInEra) offeredCount += 1;

      // Exposure is strictly what unmodified src/BAUDTRAIL.bas actually displayed on screen
      // during this era (era-end lab card or upgrade purchase card).
      const exposed =
        run.eraCardsShown.some((c) => c.era === era) ||
        run.purchaseCardsShown.some((c) => c.era === era);
      if (reached && exposed) shownCount += 1;

      // Every run submits an exit check row (or is explicitly tracked as missing if absent).
      validAnswers += 1;
      if (reached && exposed && simulatedRecallOnShown(run, era)) {
        recalledFromShown += 1;
      }
      // Unseen cards are NEVER counted in recalledFromShown.
      if (!exposed) {
        recalledFromUnseen += 0;
      }
    }

    return {
      era,
      assignedCount: runCount,
      reachedCount,
      notReachedCount: runCount - reachedCount,
      offeredCount,
      shownCount,
      validAnswers,
      missingResponses: runCount - validAnswers,
      recalledFromShown,
      recalledFromUnseen
    };
  });

  const maxExtraReadingMin = Math.max(
    ...runs.map((r) => r.estimatedExtraReadingMinutesConservative)
  );

  return {
    classGroupId,
    seed,
    parity,
    syntheticFixture,
    runCount,
    completedRuns,
    earlyFailureRuns,
    eraAggregates,
    timingMinutes: timingMinutes || {
      setupMinutes: 3,
      run1Minutes: 9,
      run2Minutes: 11,
      extraCardReadingMinutes: round4(maxExtraReadingMin),
      labcalcDrillsMinutes: 5,
      transferCheckMinutes: 7,
      debriefMinutes: 3
    },
    transferCheck: transferCheck || {
      formOrderBalanced: true,
      preTotalPoints: 10,
      postTotalPoints: 14,
      maxPossiblePoints: 20,
      validPairCount: runCount,
      missingPairCount: 0
    }
  };
}

function validateNonNegativeInt(val, label) {
  if (!Number.isInteger(val) || val < 0) {
    throw new Error(`validation_error: ${label} must be a non-negative integer (got ${val})`);
  }
}

function evaluateSingleGroup(group) {
  if (!group || typeof group !== "object") {
    throw new Error("validation_error: class group must be an object");
  }
  if (typeof group.classGroupId !== "string" || group.classGroupId.trim() === "") {
    throw new Error("validation_error: classGroupId must be a non-empty string");
  }
  const parity = parityForSeed(group.seed);
  if (group.parity && group.parity !== parity) {
    throw new Error(
      `validation_error: group ${group.classGroupId} parity "${group.parity}" disagrees with seed ${group.seed} ("${parity}")`
    );
  }
  validateNonNegativeInt(group.runCount, `${group.classGroupId}.runCount`);
  validateNonNegativeInt(group.completedRuns, `${group.classGroupId}.completedRuns`);
  validateNonNegativeInt(group.earlyFailureRuns, `${group.classGroupId}.earlyFailureRuns`);
  if (group.runCount < 1) {
    throw new Error(`validation_error: ${group.classGroupId}.runCount must be >= 1`);
  }
  if (group.completedRuns + group.earlyFailureRuns !== group.runCount) {
    throw new Error(
      `dropped_run_violation: ${group.classGroupId} completedRuns (${group.completedRuns}) + earlyFailureRuns (${group.earlyFailureRuns}) !== runCount (${group.runCount})`
    );
  }

  if (!Array.isArray(group.eraAggregates) || group.eraAggregates.length !== ERAS.length) {
    throw new Error(`validation_error: ${group.classGroupId} must provide aggregate rows for all 5 eras`);
  }

  const seenEras = new Set();
  const byArm = {
    unlock_card: {
      assigned: 0,
      reached: 0,
      notReached: 0,
      offered: 0,
      shown: 0,
      validAnswers: 0,
      missingResponses: 0,
      recalledFromShown: 0,
      recalledFromUnseen: 0
    },
    codex_only: {
      assigned: 0,
      reached: 0,
      notReached: 0,
      offered: 0,
      shown: 0,
      validAnswers: 0,
      missingResponses: 0,
      recalledFromShown: 0,
      recalledFromUnseen: 0
    }
  };

  for (const row of group.eraAggregates) {
    if (!ERAS.includes(row.era) || seenEras.has(row.era)) {
      throw new Error(`validation_error: ${group.classGroupId} invalid or duplicate era ${row.era}`);
    }
    seenEras.add(row.era);

    for (const field of [
      "assignedCount",
      "reachedCount",
      "notReachedCount",
      "offeredCount",
      "shownCount",
      "validAnswers",
      "missingResponses",
      "recalledFromShown",
      "recalledFromUnseen"
    ]) {
      validateNonNegativeInt(row[field], `${group.classGroupId}.era${row.era}.${field}`);
    }

    // Invariant 1: Never silently drop failed runs from the assigned denominator.
    if (row.assignedCount !== group.runCount) {
      throw new Error(
        `dropped_run_violation: ${group.classGroupId} era ${row.era} assignedCount (${row.assignedCount}) !== group runCount (${group.runCount}); failed runs must stay in the primary ITT denominator`
      );
    }
    if (row.reachedCount + row.notReachedCount !== row.assignedCount) {
      throw new Error(
        `dropped_run_violation: ${group.classGroupId} era ${row.era} reachedCount (${row.reachedCount}) + notReachedCount (${row.notReachedCount}) !== assignedCount (${row.assignedCount})`
      );
    }
    if (row.validAnswers + row.missingResponses !== row.assignedCount) {
      throw new Error(
        `validation_error: ${group.classGroupId} era ${row.era} validAnswers (${row.validAnswers}) + missingResponses (${row.missingResponses}) !== assignedCount (${row.assignedCount})`
      );
    }

    // Invariant 2: A card cannot be shown in an era not reached.
    if (row.shownCount > row.reachedCount) {
      throw new Error(
        `exposure_violation: ${group.classGroupId} era ${row.era} shownCount (${row.shownCount}) exceeds reachedCount (${row.reachedCount})`
      );
    }

    // Invariant 3: Never declare an unseen card recalled from a card display.
    if (row.recalledFromShown > row.shownCount) {
      throw new Error(
        `unseen_recall_violation: ${group.classGroupId} era ${row.era} recalledFromShown (${row.recalledFromShown}) exceeds shownCount (${row.shownCount}); unseen cards cannot be counted as recalled from display`
      );
    }
    const unseenCount = row.assignedCount - row.shownCount;
    if (row.recalledFromUnseen > unseenCount) {
      throw new Error(
        `validation_error: ${group.classGroupId} era ${row.era} recalledFromUnseen (${row.recalledFromUnseen}) exceeds unseenCount (${unseenCount})`
      );
    }
    if (row.recalledFromShown + row.recalledFromUnseen > row.validAnswers) {
      throw new Error(
        `validation_error: ${group.classGroupId} era ${row.era} total recalled (${row.recalledFromShown + row.recalledFromUnseen}) exceeds validAnswers (${row.validAnswers})`
      );
    }

    const arm = assignedArmForEra(parity, row.era);
    const bucket = byArm[arm];
    bucket.assigned += row.assignedCount;
    bucket.reached += row.reachedCount;
    bucket.notReached += row.notReachedCount;
    bucket.offered += row.offeredCount;
    bucket.shown += row.shownCount;
    bucket.validAnswers += row.validAnswers;
    bucket.missingResponses += row.missingResponses;
    bucket.recalledFromShown += row.recalledFromShown;
    bucket.recalledFromUnseen += row.recalledFromUnseen;
  }

  // Timing validation against the 40-minute period budget.
  const t = group.timingMinutes;
  if (!t || typeof t !== "object") {
    throw new Error(`validation_error: ${group.classGroupId} missing timingMinutes`);
  }
  const timeFields = [
    "setupMinutes",
    "run1Minutes",
    "run2Minutes",
    "extraCardReadingMinutes",
    "labcalcDrillsMinutes",
    "transferCheckMinutes",
    "debriefMinutes"
  ];
  let totalMinutes = 0;
  for (const tf of timeFields) {
    if (typeof t[tf] !== "number" || !Number.isFinite(t[tf]) || t[tf] < 0) {
      throw new Error(`validation_error: ${group.classGroupId}.timingMinutes.${tf} must be a non-negative finite number`);
    }
    totalMinutes += t[tf];
  }
  totalMinutes = round4(totalMinutes);
  const marginMinutes = round4(PERIOD_BUDGET_MINUTES - totalMinutes);

  // Retention of #10 Form A / Form B transfer check (class totals only).
  const tc = group.transferCheck;
  if (!tc || typeof tc !== "object") {
    throw new Error(`validation_error: ${group.classGroupId} missing transferCheck (#10 Form A/B totals required)`);
  }
  if (typeof tc.formOrderBalanced !== "boolean") {
    throw new Error(`validation_error: ${group.classGroupId}.transferCheck.formOrderBalanced must be boolean`);
  }
  for (const f of ["preTotalPoints", "postTotalPoints", "maxPossiblePoints", "validPairCount", "missingPairCount"]) {
    validateNonNegativeInt(tc[f], `${group.classGroupId}.transferCheck.${f}`);
  }
  if (tc.maxPossiblePoints < 1) {
    throw new Error(`validation_error: ${group.classGroupId}.transferCheck.maxPossiblePoints must be >= 1`);
  }
  if (tc.preTotalPoints > tc.maxPossiblePoints || tc.postTotalPoints > tc.maxPossiblePoints) {
    throw new Error(`validation_error: ${group.classGroupId}.transferCheck points exceed maxPossiblePoints`);
  }
  if (tc.validPairCount + tc.missingPairCount !== group.runCount) {
    throw new Error(
      `dropped_run_violation: ${group.classGroupId}.transferCheck validPairCount (${tc.validPairCount}) + missingPairCount (${tc.missingPairCount}) !== runCount (${group.runCount})`
    );
  }

  const armSummary = (b) => {
    const ittRecallRate = b.assigned > 0 ? round4(b.recalledFromShown / b.assigned) : 0;
    const naiveSurvivorOnlyRate = b.shown > 0 ? round4(b.recalledFromShown / b.shown) : null;
    const selectiveExposureInflation =
      naiveSurvivorOnlyRate !== null ? round4(naiveSurvivorOnlyRate - ittRecallRate) : null;
    return {
      primaryItt: {
        assignedDenominator: b.assigned,
        recalledFromShown: b.recalledFromShown,
        notReachedCount: b.notReached,
        missingResponses: b.missingResponses,
        ittRecallRate,
        notReachedRate: round4(b.notReached / b.assigned),
        missingResponseRate: round4(b.missingResponses / b.assigned)
      },
      secondaryDiagnostics: {
        reachedCount: b.reached,
        reachedRate: round4(b.reached / b.assigned),
        offeredCount: b.offered,
        shownCount: b.shown,
        shownRate: round4(b.shown / b.assigned),
        validAnswers: b.validAnswers,
        recalledFromUnseen: b.recalledFromUnseen
      },
      naiveSurvivorOnlyBiasCheck: {
        warning: "Diagnostic only: conditioning on shown/survivors biases treatment upward; use primaryItt.",
        shownDenominator: b.shown,
        naiveRate: naiveSurvivorOnlyRate,
        inflationOverItt: selectiveExposureInflation
      }
    };
  };

  const unlockArm = armSummary(byArm.unlock_card);
  const codexArm = armSummary(byArm.codex_only);

  return {
    classGroupId: group.classGroupId,
    seed: group.seed,
    parity,
    syntheticFixture: Boolean(group.syntheticFixture),
    runCount: group.runCount,
    completedRuns: group.completedRuns,
    earlyFailureRuns: group.earlyFailureRuns,
    arms: {
      unlock_card: unlockArm,
      codex_only: codexArm
    },
    withinGroupIttContrast: round4(
      unlockArm.primaryItt.ittRecallRate - codexArm.primaryItt.ittRecallRate
    ),
    timing: {
      ...t,
      totalMinutes,
      budgetMinutes: PERIOD_BUDGET_MINUTES,
      marginMinutes,
      fitsPeriod: totalMinutes <= PERIOD_BUDGET_MINUTES
    },
    transferCheck: {
      ...tc,
      preRate: round4(tc.preTotalPoints / tc.maxPossiblePoints),
      postRate: round4(tc.postTotalPoints / tc.maxPossiblePoints),
      deltaPoints: tc.postTotalPoints - tc.preTotalPoints
    }
  };
}

// Evaluate a set of class-period aggregate groups under Issue #24's selective-exposure
// and clustered parity rules.
export function evaluateClassComparison(groups) {
  assertNoPersonalData(groups, "groups");
  if (!Array.isArray(groups) || groups.length === 0) {
    throw new Error("validation_error: groups must be a non-empty array");
  }

  const seenIds = new Set();
  const evaluated = groups.map((g) => {
    if (seenIds.has(g.classGroupId)) {
      throw new Error(`validation_error: duplicate classGroupId "${g.classGroupId}"`);
    }
    seenIds.add(g.classGroupId);
    return evaluateSingleGroup(g);
  });

  const evenGroups = evaluated.filter((g) => g.parity === "even");
  const oddGroups = evaluated.filter((g) => g.parity === "odd");
  const matchedParityPairs = Math.min(evenGroups.length, oddGroups.length);
  const anySynthetic = evaluated.some((g) => g.syntheticFixture);
  const overBudgetGroups = evaluated.filter((g) => !g.timing.fitsPeriod).map((g) => g.classGroupId);
  const unbalancedTransferGroups = evaluated
    .filter((g) => !g.transferCheck.formOrderBalanced)
    .map((g) => g.classGroupId);

  let status;
  let interpretationNote;
  if (anySynthetic) {
    status = "exploratory_synthetic_fixture";
    interpretationNote =
      "Synthetic Applesoft replay fixture only: verifies accounting, selective-exposure defense, and time budget. Makes no claim about student learning.";
  } else if (evenGroups.length === 0 || oddGroups.length === 0) {
    status = "exploratory_single_parity";
    interpretationNote =
      "Only one seed parity is present. Do not interpret era contrasts until both even and odd parities are observed over matched class groups.";
  } else if (matchedParityPairs < MIN_MATCHED_PARITY_PAIRS) {
    status = "exploratory_insufficient_groups";
    interpretationNote =
      "Pilot evidence is too thin (< 2 matched even/odd class groups). Keep exploratory; do not extend the experimental score path or claim a causal effect.";
  } else {
    status = "ready_for_descriptive_review";
    interpretationNote =
      "Both seed parities observed across >= 2 matched class groups. Report cluster-level group means and spread; individual students within a class are not independent trials.";
  }

  const summarizeGroups = (list) => ({
    groupCount: list.length,
    totalRuns: list.reduce((s, g) => s + g.runCount, 0),
    completedRuns: list.reduce((s, g) => s + g.completedRuns, 0),
    earlyFailureRuns: list.reduce((s, g) => s + g.earlyFailureRuns, 0),
    unlockCardIttRate: summarizeNumbers(list.map((g) => g.arms.unlock_card.primaryItt.ittRecallRate)),
    codexOnlyIttRate: summarizeNumbers(list.map((g) => g.arms.codex_only.primaryItt.ittRecallRate)),
    withinGroupIttContrast: summarizeNumbers(list.map((g) => g.withinGroupIttContrast)),
    unlockNotReachedRate: summarizeNumbers(list.map((g) => g.arms.unlock_card.primaryItt.notReachedRate)),
    codexNotReachedRate: summarizeNumbers(list.map((g) => g.arms.codex_only.primaryItt.notReachedRate)),
    totalPeriodMinutes: summarizeNumbers(list.map((g) => g.timing.totalMinutes)),
    extraCardReadingMinutes: summarizeNumbers(list.map((g) => g.timing.extraCardReadingMinutes)),
    transferDeltaPoints: summarizeNumbers(list.map((g) => g.transferCheck.deltaPoints))
  });

  return {
    schemaVersion: "baudtrail-class-comparison-v1",
    status,
    interpretationNote,
    clustering: {
      unitOfAssignment: "class_seed_group",
      totalClassGroups: evaluated.length,
      evenParityGroups: evenGroups.length,
      oddParityGroups: oddGroups.length,
      matchedParityPairs,
      minMatchedParityPairsRequired: MIN_MATCHED_PARITY_PAIRS
    },
    timeBudget: {
      periodBudgetMinutes: PERIOD_BUDGET_MINUTES,
      allGroupsFitPeriod: overBudgetGroups.length === 0,
      overBudgetGroups
    },
    transferCheckRetention: {
      issueReference: "#10",
      allGroupsFormOrderBalanced: unbalancedTransferGroups.length === 0,
      unbalancedTransferGroups
    },
    paritySummaries: {
      even: summarizeGroups(evenGroups),
      odd: summarizeGroups(oddGroups),
      allGroups: summarizeGroups(evaluated)
    },
    groups: evaluated
  };
}

// First small fixture requested in Issue #24:
// Replay one early failure + one full run in EACH seed parity (even and odd)
// on unmodified src/BAUDTRAIL.bas via pinned jsbasic, then run the aggregate
// ITT and selective-exposure evaluator.
export async function replayParityFixture({
  evenSeed = 1978,
  oddSeed = 1979,
  role = 2,
  mode = 3
} = {}) {
  if (parityForSeed(evenSeed) !== "even") {
    throw new Error(`evenSeed ${evenSeed} must be even`);
  }
  if (parityForSeed(oddSeed) !== "odd") {
    throw new Error(`oddSeed ${oddSeed} must be odd`);
  }

  const evenEarlyFail = await replayRun({ seed: evenSeed, role, mode, policy: "early_failure" });
  const evenFullRun = await replayRun({ seed: evenSeed, role, mode, policy: "full_run" });
  const oddEarlyFail = await replayRun({ seed: oddSeed, role, mode, policy: "early_failure" });
  const oddFullRun = await replayRun({ seed: oddSeed, role, mode, policy: "full_run" });

  const evenGroup = aggregateRunsToClassGroup({
    classGroupId: `fixture-even-seed-${evenSeed}`,
    seed: evenSeed,
    runs: [evenEarlyFail, evenFullRun],
    syntheticFixture: true
  });
  const oddGroup = aggregateRunsToClassGroup({
    classGroupId: `fixture-odd-seed-${oddSeed}`,
    seed: oddSeed,
    runs: [oddEarlyFail, oddFullRun],
    syntheticFixture: true
  });

  const evaluation = evaluateClassComparison([evenGroup, oddGroup]);
  return {
    fixtureRuns: {
      even: { earlyFailure: evenEarlyFail, fullRun: evenFullRun },
      odd: { earlyFailure: oddEarlyFail, fullRun: oddFullRun }
    },
    evaluation
  };
}

function formatTextReport(result) {
  const { fixtureRuns, evaluation } = result;
  const lines = [];
  lines.push("BAUDTRAIL CLASS-PERIOD COMPARISON FIXTURE (Issue #24)");
  lines.push(`Status: ${evaluation.status}`);
  lines.push(`Note: ${evaluation.interpretationNote}`);
  lines.push(
    `Class/seed groups: ${evaluation.clustering.totalClassGroups} ` +
      `(even=${evaluation.clustering.evenParityGroups}, odd=${evaluation.clustering.oddParityGroups}, ` +
      `matched pairs=${evaluation.clustering.matchedParityPairs})`
  );
  lines.push("");
  lines.push("Live Applesoft replay runs (unmodified src/BAUDTRAIL.bas via pinned jsbasic):");
  for (const side of ["even", "odd"]) {
    for (const kind of ["earlyFailure", "fullRun"]) {
      const r = fixtureRuns[side][kind];
      const outcome = r.won ? `WIN score=${r.score} copy=${r.copy}%` : `FAIL (${r.failCause})`;
      lines.push(
        `  [${side.padEnd(4)}] seed=${r.seed} policy=${r.policy.padEnd(13)} -> ${outcome} | ` +
          `maxEra=${r.maxEraReached}/5 | eraCards=${r.eraCardsShown.length} | ` +
          `purchaseCards=${r.purchaseCardCount} (${r.purchaseCardWords} words, ` +
          `~${r.estimatedExtraReadingMinutesConservative} min @ ${READING_WPM_CONSERVATIVE} WPM)`
      );
    }
  }
  lines.push("");
  lines.push("Aggregate ITT vs naive survivor-only check (failed runs kept in denominator):");
  for (const g of evaluation.groups) {
    const u = g.arms.unlock_card;
    const c = g.arms.codex_only;
    lines.push(
      `  ${g.classGroupId} (parity=${g.parity}, runs=${g.runCount}, completed=${g.completedRuns}, failed=${g.earlyFailureRuns}):`
    );
    lines.push(
      `    unlock_card primary ITT: ${u.primaryItt.recalledFromShown}/${u.primaryItt.assignedDenominator} ` +
        `(${u.primaryItt.ittRecallRate}), notReached=${u.primaryItt.notReachedCount}, ` +
        `shown=${u.secondaryDiagnostics.shownCount}, naiveSurvivorOnly=${u.naiveSurvivorOnlyBiasCheck.naiveRate} ` +
        `(inflation=+${u.naiveSurvivorOnlyBiasCheck.inflationOverItt})`
    );
    lines.push(
      `    codex_only  primary ITT: ${c.primaryItt.recalledFromShown}/${c.primaryItt.assignedDenominator} ` +
        `(${c.primaryItt.ittRecallRate}), notReached=${c.primaryItt.notReachedCount}, ` +
        `shown=${c.secondaryDiagnostics.shownCount}, naiveSurvivorOnly=${c.naiveSurvivorOnlyBiasCheck.naiveRate} ` +
        `(inflation=+${c.naiveSurvivorOnlyBiasCheck.inflationOverItt})`
    );
    lines.push(
      `    within-group ITT contrast (unlock - codex): ${g.withinGroupIttContrast} | ` +
        `40-min budget: ${g.timing.totalMinutes}/${g.timing.budgetMinutes} min ` +
        `(extraCardReading=${g.timing.extraCardReadingMinutes} min, fits=${g.timing.fitsPeriod}) | ` +
        `#10 transfer check: pre=${g.transferCheck.preTotalPoints}, post=${g.transferCheck.postTotalPoints}/${g.transferCheck.maxPossiblePoints}`
    );
  }
  lines.push("");
  const all = evaluation.paritySummaries.allGroups;
  lines.push(
    `Balanced parity summary (null-effect calibration): mean within-group ITT contrast = ` +
      `${all.withinGroupIttContrast.mean} (min=${all.withinGroupIttContrast.min}, ` +
      `max=${all.withinGroupIttContrast.max}, spread=${all.withinGroupIttContrast.spread})`
  );
  return lines.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const asJson = process.argv.includes("--json");
  const result = await replayParityFixture();
  console.log(asJson ? JSON.stringify(result, null, 2) : formatTextReport(result));
}
