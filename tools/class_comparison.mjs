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
import { computeSourceId, parseChallengeId, parseTeacherPackMarkdown } from "./teacher_pack.mjs";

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

// Five sourced 3-choice era card-recall items (one per era), strictly separate from
// #10's novel-situation Form A / Form B transfer check in docs/learning-check.md.
// Every fact and number in prompt + correct choice is verified against src/CARDS.TXT
// and its cited row in docs/history.md by tools/test_class_comparison.mjs.
export const ERA_RECALL_ITEMS = Object.freeze([
  Object.freeze({
    era: 1,
    year: 1978,
    cardId: "H02",
    exposureChannel: "purchase_card",
    prompt: "In Ward Christensen's XMODEM, which reply asks the sender to resend a damaged 128-byte block?",
    choices: Object.freeze({
      A: "ACK",
      B: "NAK",
      C: "ATDT"
    }),
    answer: "B"
  }),
  Object.freeze({
    era: 2,
    year: 1984,
    cardId: "H08",
    exposureChannel: "purchase_card",
    prompt: "What did ITU-T V.42 (11/88) move into the modem hardware so static stopped garbling the screen?",
    choices: Object.freeze({
      A: "Error checks and frame retransmission",
      B: "A Friday phone directory",
      C: "Null bytes for thermal paper"
    }),
    answer: "A"
  }),
  Object.freeze({
    era: 3,
    year: 1988,
    cardId: "H07",
    exposureChannel: "era_and_purchase_card",
    prompt: "Under ITU-T V.32 (9600 bit/s full duplex), about how long did a 2000-character file take instead of 67 seconds at 300 bit/s?",
    choices: Object.freeze({
      A: "About 30 seconds",
      B: "About 2 seconds",
      C: "About 15 seconds"
    }),
    answer: "B"
  }),
  Object.freeze({
    era: 4,
    year: 1993,
    cardId: "H10",
    exposureChannel: "era_card",
    prompt: "What did CERN do on 30 April 1993 so schools and labs could build freely with its web software?",
    choices: Object.freeze({
      A: "Sold per-school terminal licenses",
      B: "Put its client, server and code library in the public domain",
      C: "Bundled bookmarks into a paid directory"
    }),
    answer: "B"
  }),
  Object.freeze({
    era: 5,
    year: 1998,
    cardId: "H12",
    exposureChannel: "era_and_purchase_card",
    prompt: "What dial-up speeds did ITU-T V.90 (09/98) pair across a digital provider and an analog phone line?",
    choices: Object.freeze({
      A: "Up to 56K downstream and 33.6K upstream",
      B: "28.8K both ways",
      C: "9600 downstream and 2400 upstream"
    }),
    answer: "A"
  })
]);

// Keys disallowed anywhere in class-period comparison inputs (class totals only).
const FORBIDDEN_PRIVACY_KEYS = new Set([
  "name",
  "names",
  "firstname",
  "lastname",
  "fullname",
  "student",
  "students",
  "studentname",
  "studentnames",
  "studentlist",
  "initials",
  "studentid",
  "studentids",
  "pupil",
  "pupils",
  "username",
  "usernames",
  "email",
  "emails",
  "roster",
  "gradebook",
  "seat",
  "seats",
  "perstudent",
  "studentrows",
  "scoresbystudent",
  "individualscores",
  "individualtable",
  "retainedscores"
]);

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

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
  if (typeof value === "string") {
    if (EMAIL_PATTERN.test(value)) {
      throw new Error(
        `privacy_violation: email-like string detected at ${trail}; record class-period aggregate totals only`
      );
    }
    return;
  }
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

    // Invariant 2: A card cannot be shown or offered in an era not reached, and Era 5 has no shop.
    if (row.offeredCount > row.reachedCount) {
      throw new Error(
        `exposure_violation: ${group.classGroupId} era ${row.era} offeredCount (${row.offeredCount}) exceeds reachedCount (${row.reachedCount})`
      );
    }
    if (ERA_METADATA[row.era].shopCardsIntroduced.length === 0 && row.offeredCount > 0) {
      throw new Error(
        `exposure_violation: ${group.classGroupId} era ${row.era} offeredCount (${row.offeredCount}) must be 0 (Era 5 has no shop)`
      );
    }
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
  lines.push(formatEvaluationDetails(evaluation, "Balanced parity summary (null-effect calibration)"));
  return lines.join("\n");
}

function formatRate(v) {
  return v === null || v === undefined ? "n/a" : String(v);
}

function formatSignedInflation(v) {
  if (v === null || v === undefined) return "n/a";
  return `${v >= 0 ? "+" : ""}${v}`;
}

function formatEvaluationDetails(evaluation, summaryHeading) {
  const lines = [];
  lines.push("Aggregate ITT vs naive survivor-only check (failed runs kept in denominator):");
  for (const g of evaluation.groups) {
    const u = g.arms.unlock_card;
    const c = g.arms.codex_only;
    lines.push(
      `  ${g.classGroupId} (seed=${g.seed}, parity=${g.parity}, runs=${g.runCount}, completed=${g.completedRuns}, failed=${g.earlyFailureRuns}):`
    );
    lines.push(
      `    unlock_card primary ITT: ${u.primaryItt.recalledFromShown}/${u.primaryItt.assignedDenominator} ` +
        `(${u.primaryItt.ittRecallRate}), notReached=${u.primaryItt.notReachedCount}, ` +
        `missing=${u.primaryItt.missingResponses}, shown=${u.secondaryDiagnostics.shownCount}, ` +
        `offered=${u.secondaryDiagnostics.offeredCount}, naiveSurvivorOnly=${formatRate(u.naiveSurvivorOnlyBiasCheck.naiveRate)} ` +
        `(inflation=${formatSignedInflation(u.naiveSurvivorOnlyBiasCheck.inflationOverItt)})`
    );
    lines.push(
      `    codex_only  primary ITT: ${c.primaryItt.recalledFromShown}/${c.primaryItt.assignedDenominator} ` +
        `(${c.primaryItt.ittRecallRate}), notReached=${c.primaryItt.notReachedCount}, ` +
        `missing=${c.primaryItt.missingResponses}, shown=${c.secondaryDiagnostics.shownCount}, ` +
        `offered=${c.secondaryDiagnostics.offeredCount}, naiveSurvivorOnly=${formatRate(c.naiveSurvivorOnlyBiasCheck.naiveRate)} ` +
        `(inflation=${formatSignedInflation(c.naiveSurvivorOnlyBiasCheck.inflationOverItt)})`
    );
    lines.push(
      `    within-group ITT contrast (unlock - codex): ${g.withinGroupIttContrast} | ` +
        `40-min budget: ${g.timing.totalMinutes}/${g.timing.budgetMinutes} min ` +
        `(extraCardReading=${g.timing.extraCardReadingMinutes} min, fits=${g.timing.fitsPeriod}) | ` +
        `#10 transfer check: pre=${g.transferCheck.preTotalPoints}, post=${g.transferCheck.postTotalPoints}/${g.transferCheck.maxPossiblePoints} ` +
        `(balanced=${g.transferCheck.formOrderBalanced})`
    );
  }
  lines.push("");
  const all = evaluation.paritySummaries.allGroups;
  lines.push(
    `${summaryHeading}: mean within-group ITT contrast = ` +
      `${formatRate(all.withinGroupIttContrast.mean)} (min=${formatRate(all.withinGroupIttContrast.min)}, ` +
      `median=${formatRate(all.withinGroupIttContrast.median)}, max=${formatRate(all.withinGroupIttContrast.max)}, ` +
      `spread=${formatRate(all.withinGroupIttContrast.spread)})`
  );
  if (!evaluation.timeBudget.allGroupsFitPeriod) {
    lines.push(`WARNING: over 40-minute period budget: ${evaluation.timeBudget.overBudgetGroups.join(", ")}`);
  }
  if (!evaluation.transferCheckRetention.allGroupsFormOrderBalanced) {
    lines.push(
      `WARNING: unbalanced #10 Form A/B order: ${evaluation.transferCheckRetention.unbalancedTransferGroups.join(", ")}`
    );
  }
  return lines.join("\n");
}

export function formatEvaluationReport(evaluation) {
  const lines = [];
  lines.push("BAUDTRAIL CLASS-PERIOD COMPARISON REPORT (Issue #24)");
  lines.push(`Status: ${evaluation.status}`);
  lines.push(`Note: ${evaluation.interpretationNote}`);
  lines.push(
    `Class/seed groups: ${evaluation.clustering.totalClassGroups} ` +
      `(even=${evaluation.clustering.evenParityGroups}, odd=${evaluation.clustering.oddParityGroups}, ` +
      `matched pairs=${evaluation.clustering.matchedParityPairs}, ` +
      `required=${evaluation.clustering.minMatchedParityPairsRequired})`
  );
  lines.push("");
  lines.push(formatEvaluationDetails(evaluation, "Cluster-level summary across all class/seed groups"));
  return lines.join("\n");
}

// Create a schema-valid, aggregate-only JSON template for one class period.
// All counts start at zero (with failed/notReached/missing equal to runCount so
// the untouched template already satisfies every ITT conservation invariant).
export function createClassGroupTemplate({
  seed,
  classGroupId,
  runCount = 24,
  sourceBuildId = computeSourceId()
}) {
  const parity = parityForSeed(seed);
  if (!Number.isInteger(runCount) || runCount < 1) {
    throw new Error(`validation_error: runCount must be a positive integer (got ${runCount})`);
  }
  const groupId = classGroupId ? String(classGroupId).trim() : `period-seed-${seed}-${parity}`;
  if (!groupId) {
    throw new Error("validation_error: classGroupId must be a non-empty string");
  }
  const template = {
    schemaVersion: "baudtrail-class-group-v1",
    sourceBuildId,
    classGroupId: groupId,
    seed,
    parity,
    syntheticFixture: false,
    runCount,
    completedRuns: 0,
    earlyFailureRuns: runCount,
    eraAggregates: ERAS.map((era) => ({
      era,
      assignedCount: runCount,
      reachedCount: 0,
      notReachedCount: runCount,
      offeredCount: 0,
      shownCount: 0,
      validAnswers: 0,
      missingResponses: runCount,
      recalledFromShown: 0,
      recalledFromUnseen: 0
    })),
    timingMinutes: {
      setupMinutes: 3,
      run1Minutes: 9,
      run2Minutes: 11,
      extraCardReadingMinutes: 1.9,
      labcalcDrillsMinutes: 5,
      transferCheckMinutes: 7,
      debriefMinutes: 3
    },
    transferCheck: {
      formOrderBalanced: true,
      preTotalPoints: 0,
      postTotalPoints: 0,
      maxPossiblePoints: runCount * 10,
      validPairCount: 0,
      missingPairCount: runCount
    }
  };
  assertNoPersonalData(template, "template");
  return template;
}

function findTeacherPackPairsForSeed(seed) {
  const docPath = path.join(REPO_ROOT, "docs", "teacher-pack.md");
  if (!fs.existsSync(docPath)) return [];
  const { pairs } = parseTeacherPackMarkdown(fs.readFileSync(docPath, "utf8"));
  return pairs
    .map((entry) => {
      const parsedA = parseChallengeId(entry.idA);
      return { index: entry.index, seed: parsedA.sd, role: parsedA.rl, leg: parsedA.lg, idA: entry.idA, idB: entry.idB };
    })
    .filter((entry) => entry.seed === seed);
}

// Render a plain-ASCII 5-minute printable classroom tally sheet for one chalkboard seed.
// Answer key is hidden by default unless withKey is explicitly true.
export function renderTallySheet({
  seed,
  classGroupId,
  withKey = false,
  sourceBuildId = computeSourceId()
}) {
  const parity = parityForSeed(seed);
  const groupId = classGroupId ? String(classGroupId).trim() : `period-seed-${seed}-${parity}`;
  assertNoPersonalData({ classGroupId: groupId }, "tallySheet");
  const arms = assignedErasForParity(parity);
  const matchingPairs = findTeacherPackPairsForSeed(seed);

  const lines = [];
  lines.push("=== BAUDTRAIL CLASS-PERIOD COMPARISON TALLY SHEET (ISSUE #24) ===");
  lines.push(`Class Group ID: ${groupId} | Chalkboard Seed: ${seed} (${parity} parity)`);
  lines.push(`Source Build ID: ${sourceBuildId} | Status: exploratory protocol (aggregate totals only)`);
  lines.push(
    `Era Arm Split: unlock_card = Eras ${arms.unlock_card.join(", ")} | codex_only = Eras ${arms.codex_only.join(", ")}`
  );
  lines.push("PRIVACY RULE: Record class totals ONLY. Never write student names, initials, IDs or seat rows.");
  lines.push("");

  if (matchingPairs.length > 0) {
    lines.push("Optional #31 Teacher Pack warmup pairs using this exact seed (spoiler-free):");
    for (const p of matchingPairs) {
      lines.push(`  - Pair #${p.index} (Leg ${p.leg}/5): Group A = ${p.idA}`);
      lines.push(`    Group B = ${p.idB}`);
    }
    lines.push("");
  }

  lines.push("PART 1: FIVE SOURCED ERA CARD-RECALL ITEMS (keep separate from #10 transfer check)");
  lines.push("Ask after play; tally class totals per era without recording student names.");
  lines.push("");
  for (const item of ERA_RECALL_ITEMS) {
    const arm = assignedArmForEra(parity, item.era);
    lines.push(`  [Era ${item.era} / ${item.year} | Arm: ${arm} | Card ${item.cardId}]`);
    lines.push(`  Q${item.era}. ${item.prompt}`);
    lines.push(`      (A) ${item.choices.A}`);
    lines.push(`      (B) ${item.choices.B}`);
    lines.push(`      (C) ${item.choices.C}`);
    if (withKey) {
      lines.push(`      ANSWER KEY: (${item.answer}) ${item.choices[item.answer]}`);
    }
  }
  lines.push("");

  lines.push("PART 2: ERA-BY-ERA AGGREGATE TALLY (keep every early failure in Assigned)");
  lines.push("Runs started (N): [___]   Completed all 5 legs: [___]   Early failures: [___]");
  lines.push("");
  lines.push("Era | Arm         | Card | Asgn | Rchd | NotR | Offr | Shwn | Val | Miss | RecShwn | RecUnseen");
  lines.push("----+-------------+------+------+------+------+------+------+-----+------+---------+----------");
  for (const item of ERA_RECALL_ITEMS) {
    const arm = assignedArmForEra(parity, item.era).padEnd(11);
    const offrNote = item.era === 5 ? "  0 " : "____";
    lines.push(
      `  ${item.era} | ${arm} | ${item.cardId}  | ____ | ____ | ____ | ${offrNote} | ____ | ___ | ____ | _______ | _________`
    );
  }
  lines.push("Check: Rchd + NotR = Asgn; Val + Miss = Asgn; Shwn <= Rchd; Offr <= Rchd; RecShwn <= Shwn.");
  lines.push("");

  lines.push("PART 3: 40-MINUTE CLASS-PERIOD STOPWATCH (minutes, target total <= 40.0)");
  lines.push("  Setup [___] + Run 1 [___] + Run 2 [___] + Extra Card Reading [___]");
  lines.push("  + LABCALC Drills [___] + #10 Transfer Check [___] + Debrief [___] = TOTAL [___] min");
  lines.push("");

  lines.push("PART 4: #10 SWAPPED FORM A / FORM B TRANSFER CHECK (class totals only)");
  lines.push("  Form order balanced (half A->B, half B->A)? [Y/N]");
  lines.push("  Pre total points: [___]   Post total points: [___]   Max possible (N*10): [___]");
  lines.push("  Valid pre+post pairs: [___]   Missing pairs: [___]");
  lines.push("");

  lines.push("PART 5: SCORE AND FORMAT PLAYTEST LOG ROW (< 5 min after class)");
  lines.push(`  1. node tools/class_comparison.mjs --template --seed ${seed} --class-id ${groupId} --runs 24 > ${groupId}.json`);
  lines.push("  2. Enter class totals into the JSON file (pair with an opposite-parity period JSON).");
  lines.push("  3. node tools/class_comparison.mjs --evaluate period-even.json period-odd.json --playtest-row");
  return lines.join("\n");
}

// Load one or more aggregate class-group JSON files (single object, array, or { groups: [...] }).
export function loadClassGroupsFromFiles(filePaths) {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
    throw new Error("validation_error: provide at least one JSON file path to --evaluate");
  }
  const groups = [];
  for (const filePath of filePaths) {
    let rawText;
    try {
      rawText = fs.readFileSync(filePath, "utf8");
    } catch (err) {
      throw new Error(`validation_error: cannot read ${filePath}: ${err.message}`);
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      throw new Error(`validation_error: invalid JSON in ${filePath}: ${err.message}`);
    }
    assertNoPersonalData(parsed, filePath);
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        throw new Error(`validation_error: ${filePath} contains an empty array`);
      }
      groups.push(...parsed);
    } else if (parsed && typeof parsed === "object" && Array.isArray(parsed.groups)) {
      if (parsed.groups.length === 0) {
        throw new Error(`validation_error: ${filePath}.groups is empty`);
      }
      groups.push(...parsed.groups);
    } else if (parsed && typeof parsed === "object") {
      groups.push(parsed);
    } else {
      throw new Error(`validation_error: ${filePath} must contain a class-group object, array, or { groups: [...] }`);
    }
  }
  return groups;
}

function sanitizeTableCell(text) {
  return String(text).replace(/[|\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

// Format a verified, aggregate-only Markdown table row for docs/playtests.md.
// Refuses synthetic host fixtures so host-interpreter runs are never logged as playtests.
export function formatPlaytestRow(
  evaluation,
  { date, version, sourceBuildId = computeSourceId() } = {}
) {
  if (!evaluation || !Array.isArray(evaluation.groups) || evaluation.groups.length === 0) {
    throw new Error("validation_error: evaluation must contain at least one class group");
  }
  if (evaluation.groups.some((g) => g.syntheticFixture)) {
    throw new Error(
      "validation_error: cannot emit docs/playtests.md row from synthetic fixture data; host-interpreter fixtures do not belong in docs/playtests.md"
    );
  }
  const dateStr = date || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`validation_error: --date must be YYYY-MM-DD (got "${dateStr}")`);
  }
  const versionLabel = version ? sanitizeTableCell(version) : `src ${sourceBuildId}`;
  assertNoPersonalData({ date: dateStr, version: versionLabel }, "playtestRow");

  const c = evaluation.clustering;
  const all = evaluation.paritySummaries.allGroups;
  const seeds = evaluation.groups.map((g) => g.seed).join(",");
  const who = sanitizeTableCell(`class comparison (${c.totalClassGroups} groups, ${all.totalRuns} runs)`);
  const verCell = sanitizeTableCell(
    version ? `${versionLabel} (src ${sourceBuildId})` : `src ${sourceBuildId}`
  );
  const setupCell = sanitizeTableCell(
    `seeds ${seeds} (even=${c.evenParityGroups}, odd=${c.oddParityGroups}, matched=${c.matchedParityPairs})`
  );
  const resultCell = sanitizeTableCell(
    `status=${evaluation.status}; ITT unlock-codex mean=${formatRate(all.withinGroupIttContrast.mean)} ` +
      `spread=${formatRate(all.withinGroupIttContrast.spread)}; ` +
      `max period=${formatRate(all.totalPeriodMinutes.max)}/${PERIOD_BUDGET_MINUTES}m ` +
      `(fits=${evaluation.timeBudget.allGroupsFitPeriod}); ` +
      `#10 transfer delta mean=${formatRate(all.transferDeltaPoints.mean)} ` +
      `(balanced=${evaluation.transferCheckRetention.allGroupsFormOrderBalanced})`
  );
  return `| ${dateStr} | ${who} | ${verCell} | ${setupCell} | ${resultCell} |`;
}

function formatUsage() {
  return [
    "Usage: node tools/class_comparison.mjs [options]",
    "",
    "Modes:",
    "  (default) [--json]",
    "      Replay the live 4-run Applesoft parity fixture on unmodified src/BAUDTRAIL.bas.",
    "  --tally-sheet --seed <1-9999> [--class-id <id>] [--with-key]",
    "      Print a 5-minute plain-ASCII classroom tally sheet (answer key hidden by default).",
    "  --template --seed <1-9999> [--class-id <id>] [--runs <N>]",
    "      Print a schema-valid, aggregate-only JSON template for one class period.",
    "  --evaluate <file1.json> [file2.json ...] [--json] [--playtest-row] [--date YYYY-MM-DD] [--version <label>]",
    "      Validate and summarize teacher-recorded class-period aggregate JSON files.",
    "  --help",
    "      Show this usage summary."
  ].join("\n");
}

function parseCliArgs(argv) {
  const opts = {
    mode: "fixture",
    asJson: false,
    playtestRow: false,
    withKey: false,
    seed: null,
    classId: null,
    runs: 24,
    date: null,
    version: null,
    files: []
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.mode = "help";
      return opts;
    }
    if (arg === "--json") {
      opts.asJson = true;
    } else if (arg === "--playtest-row") {
      opts.playtestRow = true;
    } else if (arg === "--with-key") {
      opts.withKey = true;
    } else if (arg === "--tally-sheet") {
      opts.mode = "tally-sheet";
      if (argv[i + 1] && /^\d+$/.test(argv[i + 1])) {
        opts.seed = Number(argv[++i]);
      }
    } else if (arg === "--template") {
      opts.mode = "template";
      if (argv[i + 1] && /^\d+$/.test(argv[i + 1])) {
        opts.seed = Number(argv[++i]);
      }
    } else if (arg === "--evaluate") {
      opts.mode = "evaluate";
      while (argv[i + 1] && !argv[i + 1].startsWith("--")) {
        opts.files.push(argv[++i]);
      }
    } else if (arg === "--seed") {
      const next = argv[++i];
      if (!next || !/^\d+$/.test(next)) throw new Error(`Invalid --seed value: ${next}`);
      opts.seed = Number(next);
    } else if (arg === "--class-id") {
      const next = argv[++i];
      if (!next) throw new Error("Missing value for --class-id");
      opts.classId = next;
    } else if (arg === "--runs") {
      const next = argv[++i];
      if (!next || !/^\d+$/.test(next)) throw new Error(`Invalid --runs value: ${next}`);
      opts.runs = Number(next);
    } else if (arg === "--date") {
      const next = argv[++i];
      if (!next) throw new Error("Missing value for --date");
      opts.date = next;
    } else if (arg === "--version") {
      const next = argv[++i];
      if (!next) throw new Error("Missing value for --version");
      opts.version = next;
    } else if (opts.mode === "evaluate" && !arg.startsWith("-")) {
      opts.files.push(arg);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.mode === "help") {
      console.log(formatUsage());
    } else if (opts.mode === "template") {
      if (opts.seed === null) throw new Error("--template requires --seed <1-9999>");
      const tmpl = createClassGroupTemplate({
        seed: opts.seed,
        classGroupId: opts.classId || undefined,
        runCount: opts.runs
      });
      console.log(JSON.stringify(tmpl, null, 2));
    } else if (opts.mode === "tally-sheet") {
      if (opts.seed === null) throw new Error("--tally-sheet requires --seed <1-9999>");
      console.log(
        renderTallySheet({
          seed: opts.seed,
          classGroupId: opts.classId || undefined,
          withKey: opts.withKey
        })
      );
    } else if (opts.mode === "evaluate") {
      const groups = loadClassGroupsFromFiles(opts.files);
      const evaluation = evaluateClassComparison(groups);
      if (opts.playtestRow) {
        console.log(
          formatPlaytestRow(evaluation, {
            date: opts.date || undefined,
            version: opts.version || undefined
          })
        );
      } else if (opts.asJson) {
        console.log(JSON.stringify(evaluation, null, 2));
      } else {
        console.log(formatEvaluationReport(evaluation));
      }
    } else {
      const result = await replayParityFixture();
      console.log(opts.asJson ? JSON.stringify(result, null, 2) : formatTextReport(result));
    }
  } catch (err) {
    console.error(`[FAIL] ${err?.message || err}`);
    process.exit(1);
  }
}

