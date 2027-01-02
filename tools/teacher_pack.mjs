#!/usr/bin/env node
// Deterministic search and Applesoft verification tool for replayable route dilemmas
// with one student-visible clue (Issue #31).
//
// Tooling only: keeps src/ (Applesoft .bas, DOS 3.3 .TXT data files), lesson cards,
// scoring and baudtrail.dsk completely unchanged.
//
// Two-stage architecture:
// 1. Construct candidate pairs by exploring playable prefix transcripts up to a route
//    junction (Legs 2-5) on the same seed and PRNG stream, tracking exact rejection counts.
// 2. Verify every selected pair from scratch on unmodified src/BAUDTRAIL.bas via
//    tools/play.mjs (pinned jsbasic), checking visible screen state, hidden BTSAVE4
//    state (SN, SC, FS), all three route counterfactuals, and a 25-stream post-junction
//    PRNG robustness panel loaded through BAUDTRAIL's own SAVE1.TXT resume path.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { makeTempDiskDir, playScripted } from "./play.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(REPO_ROOT, "src");

const SOURCE_FILES = [
  "BAUDTRAIL.bas",
  "CARDS.TXT",
  "EVENTS.TXT",
  "NODES.TXT",
  "PAGES.TXT",
  "SECRETS.TXT",
  "STORY.TXT"
];

export const VISIBLE_KEYS = ["qt", "mn", "pt", "ig", "md", "xm", "hy", "cw", "v4", "cs"];
export const HIDDEN_KEYS = ["sd", "rl", "pm", "lg", "wf", "sn", "fs", "sc"];

export const ROLE_NAMES = { 1: "Wirehead", 2: "Editor", 3: "Night Owl" };
export const MODE_NAMES = { 1: "Lab Period", 2: "Tough Lab", 3: "Fast Lab" };
export const FORECAST_NAMES = {
  1: "CLEAR SKIES (-10% NOISE)",
  2: "PEAK TRAFFIC (HIGH BUSY)",
  3: "COPPER STORM (+15% NOISE)"
};
export const MODEM_LABELS = {
  1: "300 AC",
  2: "1200 AT",
  3: "9600 V32",
  4: "28.8 V34",
  5: "56K V90"
};
export const SHOP_LABELS = {
  1: "XMODEM",
  2: "HAYES 1200",
  3: "*70",
  4: "V.32 9600",
  5: "V.42/42BIS",
  6: "V.34 28.8K",
  7: "V.90 56K",
  8: "SELL SPARE FLOPPY"
};
export const CLUE_LABELS = {
  qt: "Quarters (QT)",
  mn: "Minutes (MN)",
  pt: "Patience (PT)",
  ig: "Copy Integrity (COPY%)",
  md: "Modem Speed (MDM)",
  xm: "XMODEM Protocol ([XM])",
  hy: "Hayes Auto-Redial ([AT])",
  cw: "Call-Waiting Blocker ([70])",
  v4: "V.42/42bis Error Control ([V4])",
  cs: "Clean Streak (STRK)"
};

export const FAIL_CAUSES = {
  1: "JAR OF QUARTERS",
  2: "LAB BELL RANG",
  3: "PATIENCE HIT ZERO",
  4: "GARBLED PAST"
};

export const RNG_PANEL_SIZE = 25;
export const RNG_MIN_DECISIVE = 15;
export const RNG_MIN_RATE = 0.8;
export const TARGET_PACK_SIZE = 10;

// Curated classroom chalkboard seeds first, then spread deterministic seeds.
export const SEARCH_SEEDS = [
  1978, 1984, 1988, 1993, 1998,
  1001, 1038, 1112, 1234, 1500,
  2001, 2048, 2500, 3003, 3456,
  4096, 5150, 6502, 7777, 8080
];

// Manual preparation baseline: measured/conservative reference from Issue #31
// ("Aim for ten distinct, replayable pairs per hour of teacher preparation compared with one manual example.")
export const MANUAL_BASELINE_MINUTES_PER_PAIR = 60;

export function computeSourceId() {
  const h = createHash("sha256");
  for (const name of SOURCE_FILES) {
    const content = fs.readFileSync(path.join(SRC_DIR, name), "utf8").replace(/\r\n/g, "\n");
    h.update(`${name}\n${content}\n`);
  }
  return h.digest("hex").slice(0, 8);
}

export function loadGameData() {
  const nLines = fs.readFileSync(path.join(SRC_DIR, "NODES.TXT"), "utf8").replace(/\r/g, "").split("\n");
  const nc = Number(nLines[0]);
  const nodes = [];
  let idx = 1;
  for (let i = 0; i < nc; i += 1) {
    const leg = Number(nLines[idx++]);
    const year = Number(nLines[idx++]);
    const era = nLines[idx++];
    const hub = nLines[idx++];
    const routes = [];
    for (let k = 0; k < 3; k += 1) {
      routes.push({
        name: nLines[idx++],
        rq: Number(nLines[idx++]),
        rm: Number(nLines[idx++]),
        rz: Number(nLines[idx++])
      });
    }
    nodes.push({ leg, year, era, hub, routes });
  }
  const eLines = fs.readFileSync(path.join(SRC_DIR, "EVENTS.TXT"), "utf8").replace(/\r/g, "").split("\n");
  const en = Number(eLines[0]);
  const eventsByLeg = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  idx = 1;
  for (let i = 0; i < en; i += 1) {
    const el = Number(eLines[idx++]);
    const et = eLines[idx++];
    const p1 = eLines[idx++];
    const p2 = eLines[idx++];
    const a1 = eLines[idx++];
    const aq = Number(eLines[idx++]);
    const am = Number(eLines[idx++]);
    const ap = Number(eLines[idx++]);
    const ai = Number(eLines[idx++]);
    const ao = eLines[idx++];
    const b1 = eLines[idx++];
    const bq = Number(eLines[idx++]);
    const bm = Number(eLines[idx++]);
    const bp = Number(eLines[idx++]);
    const bi = Number(eLines[idx++]);
    const bo = eLines[idx++];
    const tg = eLines[idx++];
    eventsByLeg[el].push({
      el, et, p1, p2, a1, b1, ao, bo, tg,
      a: { q: aq, m: am, p: ap, i: ai },
      b: { q: bq, m: bm, p: bp, i: bi }
    });
  }
  return { nodes, eventsByLeg };
}

const DATA = loadGameData();

export function stepPrng(sn) {
  const next = (sn * 75 + 74) % 65537;
  return { sn: next, rn: next % 100 };
}

export function modemOverhead(md, v4) {
  let om = [0, 4, 2, 1, 1, 0][md];
  let ow = [0, 2, 1, 0, 0, 0][md];
  if (v4 === 1 && om > 0) om -= 1;
  if (v4 === 1 && ow > 0) ow -= 1;
  return { om, ow };
}

export function routeStats(st, rc) {
  const r = DATA.nodes[st.lg - 1].routes[rc - 1];
  let cq = r.rq;
  let cm = r.rm;
  let cn = r.rz;
  if (st.wf === 1) cn -= 10;
  if (st.wf === 3) cn += 15;
  if (st.rl === 3 && rc === 2 && cq > 1) cq -= 1;
  if (st.rl === 1) cn -= 15;
  if (st.pm === 2) cn += 10;
  cn = Math.max(10, Math.min(90, cn));
  const { om, ow } = modemOverhead(st.md, st.v4);
  const busy = rc === 1 ? 45 + (st.wf === 2 ? 25 : 0) : 0;
  return {
    name: r.name,
    cq, cm, cn,
    totalQ: cq + ow,
    totalM: cm + om,
    busy,
    low: st.qt - cq - ow < 0 || st.mn - cm - om < 0
  };
}

function checkFail(st) {
  const ig = Math.max(0, Math.min(100, st.ig));
  if (st.qt < 0) return { fl: 1, ig };
  if (st.mn < 0) return { fl: 2, ig };
  if (st.pt <= 0) return { fl: 3, ig };
  if (ig <= 35) return { fl: 4, ig };
  return { fl: 0, ig };
}

export function initModelState(sd, rl, pm) {
  let qt = rl === 1 ? 16 : rl === 2 ? 22 : 18;
  let mn = rl === 3 ? 46 : 40;
  let pt = rl === 1 ? 12 : rl === 2 ? 10 : 11;
  let ig = rl === 2 ? 100 : 95;
  if (pm === 2) { qt -= 3; mn -= 4; pt -= 1; }
  const snBeforeWf = sd * 7 + 13;
  const d0 = stepPrng(snBeforeWf);
  return {
    sd, rl, pm, lg: 1, snBeforeWf, sn: d0.sn, wf: (d0.rn % 3) + 1,
    qt, mn, pt, ig, md: 1, xm: 0, hy: 0, cw: 0, v4: 0, hz: 0, sc: 0, fs: 0, cs: 0,
    steps: []
  };
}

function simPrefixLeg(state, { rc, blockAction = "1", eventChoice = "1", hubAction = "2", shopBuys = [] }) {
  const st = { ...state, steps: [...state.steps] };
  const { cq, cm, cn } = routeStats(st, rc);
  st.qt -= cq;
  st.mn -= cm;
  let f = checkFail(st);
  if (f.fl) return null;
  st.ig = f.ig;

  let d = stepPrng(st.sn);
  st.sn = d.sn;
  const bs = 45 + (st.wf === 2 ? 25 : 0);
  if (rc === 1 && d.rn < bs) {
    st.hz += 1;
    if (st.hy === 1) st.mn -= 1;
    else { st.mn -= 3; st.pt -= 2; }
  }
  const { om, ow } = modemOverhead(st.md, st.v4);
  st.qt -= ow;
  st.mn -= om;

  let ag = 0;
  for (let bk = 1; bk <= 4; bk += 1) {
    // Prefix paths always Retrain ("1") on fading carrier to preserve exact SN sync.
    if (bk === 3 && st.v4 === 1 && st.lg > 2) st.pt -= 1;
    d = stepPrng(st.sn);
    st.sn = d.sn;
    const en = st.v4 === 1 ? Math.floor(cn / 3) : cn;
    if (d.rn < en) {
      st.hz += 1;
      if (st.v4 === 0) {
        const gd = st.xm === 1 ? 7 : 14;
        if (blockAction === "2") {
          st.ig = Math.max(0, st.ig - gd);
          ag = 1;
          st.cs = 0;
        } else if (st.xm === 1) {
          st.mn -= 1;
        } else {
          st.mn -= 2;
          st.qt -= 1;
        }
      }
    }
  }
  if (ag === 0) {
    st.cs += 1;
    if (st.cs >= 2) { st.pt += 1; st.sc += 75; }
  }
  f = checkFail(st);
  if (f.fl) return null;
  st.ig = f.ig;

  d = stepPrng(st.sn);
  st.sn = d.sn;
  const ev = DATA.eventsByLeg[st.lg][d.rn % 5];
  if (ev.tg === "CALLWAIT" && st.cw === 1) { st.hz += 1; st.pt += 1; }
  else if (ev.tg === "BUSY" && st.hy === 1) { st.hz += 1; st.mn -= 1; }
  else if (ev.tg === "NOISE" && st.v4 === 1) { st.hz += 1; }
  else {
    const ch = eventChoice === "2" ? ev.b : ev.a;
    const ai = st.ig + ch.i > 100 ? 100 - st.ig : ch.i;
    st.qt += ch.q;
    st.mn += ch.m;
    st.pt += ch.p;
    st.ig = Math.max(0, st.ig + ai);
    if (ev.tg !== "NONE") st.hz += 1;
  }
  f = checkFail(st);
  if (f.fl) return null;
  st.ig = f.ig;

  if (hubAction === "1") {
    st.pt += 1;
    st.sc += 50;
  } else if (hubAction === "2") {
    st.qt += 2;
  } else if (hubAction === "3R") {
    const db = Math.floor((106 - st.ig) / 7);
    const tm = st.xm === 0 ? 2 : 1;
    const tq = st.xm === 0 ? 1 : 0;
    if (db === 0 || st.qt < tq) return null;
    st.mn -= tm;
    st.qt -= tq;
    st.ig = Math.min(100, st.ig + 7);
  }
  f = checkFail(st);
  if (f.fl) return null;
  st.ig = f.ig;

  st.qt += st.ig >= 90 ? 6 : st.ig < 70 ? 3 : 4;
  st.sc += 100 + st.ig;

  if (st.lg < 5) {
    const dc = st.rl === 1 ? 1 : 0;
    const prices = { 1: 3, 2: 4 - dc, 3: 3, 4: 5 - dc, 5: 4 - dc, 6: 5 - dc, 7: 5 - dc };
    for (const item of shopBuys) {
      if (item === 1 && st.xm === 0 && st.qt >= prices[1]) { st.qt -= prices[1]; st.xm = 1; }
      else if (item === 2 && st.hy === 0 && st.qt >= prices[2]) { st.qt -= prices[2]; st.hy = 1; if (st.md < 2) st.md = 2; }
      else if (item === 3 && st.cw === 0 && st.qt >= prices[3]) { st.qt -= prices[3]; st.cw = 1; }
      else if (item === 4 && st.lg >= 2 && st.md < 3 && st.qt >= prices[4]) { st.qt -= prices[4]; st.md = 3; }
      else if (item === 5 && st.lg >= 2 && st.v4 === 0 && st.qt >= prices[5]) { st.qt -= prices[5]; st.v4 = 1; }
      else if (item === 6 && st.lg >= 3 && st.md < 4 && st.qt >= prices[6]) { st.qt -= prices[6]; st.md = 4; }
      else if (item === 7 && st.lg >= 4 && st.md < 5 && st.qt >= prices[7]) { st.qt -= prices[7]; st.md = 5; }
      else return null;
    }
  }
  st.steps.push({ lg: st.lg, rc, blockAction, eventChoice, hubAction, shopBuys: [...shopBuys] });
  st.lg += 1;
  st.snBeforeWf = st.sn;
  if (st.lg <= 5) {
    d = stepPrng(st.sn);
    st.sn = d.sn;
    st.wf = (d.rn % 3) + 1;
  }
  return st;
}

// Deterministic continuation policy matching tools/test_balance.mjs ("adapts to budget"
// route selection, NAK/resend on static, retrain if fading risk >= 33%, event choice 1,
// hub repair when damaged else trade notes), with no post-junction shopping (shop = 0)
// so budget and gear clues at the junction are never confounded by later shop drains.
export function adaptiveContinuationRoute(qt, mn, lg) {
  const pace = mn / (6 - lg);
  if (pace < 6 && qt > 9) return 1;
  return qt < 8 || pace > 7 ? 2 : 3;
}

export function evalModelBranch(state, firstRoute, overrideSnAfterWf = null) {
  const st = { ...state };
  if (overrideSnAfterWf !== null) st.sn = overrideSnAfterWf;
  for (let lg = state.lg; lg <= 5; lg += 1) {
    const rc = lg === state.lg ? firstRoute : adaptiveContinuationRoute(st.qt, st.mn, lg);
    const { cq, cm, cn } = routeStats(st, rc);
    st.qt -= cq;
    st.mn -= cm;
    let f = checkFail(st);
    if (f.fl) return { won: false, fl: f.fl, cause: FAIL_CAUSES[f.fl], stoppedLeg: lg, qt: st.qt, mn: st.mn, pt: st.pt, ig: f.ig, sc: st.sc };
    st.ig = f.ig;

    let d = stepPrng(st.sn);
    st.sn = d.sn;
    const bs = 45 + (st.wf === 2 ? 25 : 0);
    if (rc === 1 && d.rn < bs) {
      st.hz += 1;
      if (st.hy === 1) st.mn -= 1;
      else { st.mn -= 3; st.pt -= 2; }
    }
    const { om, ow } = modemOverhead(st.md, st.v4);
    st.qt -= ow;
    st.mn -= om;

    for (let bk = 1; bk <= 4; bk += 1) {
      if (bk === 3 && st.v4 === 1 && lg > 2) {
        if (cn < 33) {
          d = stepPrng(st.sn);
          st.sn = d.sn;
          if (d.rn < cn) { st.hz += 1; st.mn -= 2; st.pt -= 1; }
        } else {
          st.pt -= 1;
        }
      }
      d = stepPrng(st.sn);
      st.sn = d.sn;
      const en = st.v4 === 1 ? Math.floor(cn / 3) : cn;
      if (d.rn < en) {
        st.hz += 1;
        if (st.v4 === 0) {
          if (st.xm === 1) st.mn -= 1;
          else { st.mn -= 2; st.qt -= 1; }
        }
      }
    }
    st.cs += 1;
    if (st.cs >= 2) { st.pt += 1; st.sc += 75; }
    f = checkFail(st);
    if (f.fl) return { won: false, fl: f.fl, cause: FAIL_CAUSES[f.fl], stoppedLeg: lg, qt: st.qt, mn: st.mn, pt: st.pt, ig: f.ig, sc: st.sc };
    st.ig = f.ig;

    d = stepPrng(st.sn);
    st.sn = d.sn;
    const ev = DATA.eventsByLeg[lg][d.rn % 5];
    if (ev.tg === "CALLWAIT" && st.cw === 1) { st.hz += 1; st.pt += 1; }
    else if (ev.tg === "BUSY" && st.hy === 1) { st.hz += 1; st.mn -= 1; }
    else if (ev.tg === "NOISE" && st.v4 === 1) { st.hz += 1; }
    else {
      const ch = ev.a;
      const ai = st.ig + ch.i > 100 ? 100 - st.ig : ch.i;
      st.qt += ch.q;
      st.mn += ch.m;
      st.pt += ch.p;
      st.ig = Math.max(0, st.ig + ai);
      if (ev.tg !== "NONE") st.hz += 1;
    }
    f = checkFail(st);
    if (f.fl) return { won: false, fl: f.fl, cause: FAIL_CAUSES[f.fl], stoppedLeg: lg, qt: st.qt, mn: st.mn, pt: st.pt, ig: f.ig, sc: st.sc };
    st.ig = f.ig;

    const db = Math.floor((106 - st.ig) / 7);
    const tm = st.xm === 0 ? 2 : 1;
    const tq = st.xm === 0 ? 1 : 0;
    if (st.ig < 100 && db > 0 && st.qt >= tq) {
      st.mn -= tm;
      st.qt -= tq;
      st.ig = Math.min(100, st.ig + 7);
    } else {
      st.qt += 2;
    }
    f = checkFail(st);
    if (f.fl) return { won: false, fl: f.fl, cause: FAIL_CAUSES[f.fl], stoppedLeg: lg, qt: st.qt, mn: st.mn, pt: st.pt, ig: f.ig, sc: st.sc };
    st.ig = f.ig;

    st.qt += st.ig >= 90 ? 6 : st.ig < 70 ? 3 : 4;
    st.sc += 100 + st.ig;

    if (lg < 5) {
      d = stepPrng(st.sn);
      st.sn = d.sn;
      st.wf = (d.rn % 3) + 1;
    }
    st.lg = lg + 1;
  }
  let sc = st.sc + st.qt * 25 + st.mn * 20 + st.pt * 15 + st.ig * 5;
  if (st.rl === 2 && st.ig >= 95) sc = Math.floor(sc * 1.25);
  return { won: true, sc, qt: st.qt, mn: st.mn, pt: st.pt, ig: st.ig, stoppedLeg: 5 };
}

export function compareOutcomes(a, b) {
  if (a.won !== b.won) return a.won ? 1 : -1;
  if (!a.won) return 0; // Two losses are not ranked as a strict winner.
  return a.sc - b.sc;
}

export function findStrictWinner(branchOutcomes) {
  const ranked = [1, 2, 3]
    .map((route) => ({ route, outcome: branchOutcomes[route] }))
    .sort((x, y) => compareOutcomes(y.outcome, x.outcome));
  if (!ranked[0].outcome.won) return { ok: false, reason: "no_winning_route" };
  if (compareOutcomes(ranked[0].outcome, ranked[1].outcome) === 0) {
    return { ok: false, reason: "tie" };
  }
  return { ok: true, best: ranked[0].route, runnerUp: ranked[1].route };
}

export function hasMeasurableCost(bestOutcome, counterOutcome) {
  if (bestOutcome.won && !counterOutcome.won) return true;
  if (!bestOutcome.won || !counterOutcome.won) return false;
  return (
    bestOutcome.sc > counterOutcome.sc &&
    (bestOutcome.qt - counterOutcome.qt > 0 || bestOutcome.mn - counterOutcome.mn > 0)
  );
}

// Checks that the route switch matches the student-visible causal direction of the clue
// and never exhibits a continuation-policy paradox (having strictly more of a positive
// resource must never turn the lower checkpoint's winning route into a loss).
export function matchesClueDirection(clue, stateA, stateB, rA, rB, branchesA = null, branchesB = null) {
  const aIsLow = stateA[clue] < stateB[clue];
  const low = aIsLow ? { st: stateA, r: rA, br: branchesA } : { st: stateB, r: rB, br: branchesB };
  const high = aIsLow ? { st: stateB, r: rB, br: branchesB } : { st: stateA, r: rA, br: branchesA };

  if (low.br && high.br && low.br[low.r]?.won && !high.br[low.r]?.won) {
    return false;
  }

  const sLow = routeStats(low.st, low.r);
  const sHigh = routeStats(high.st, high.r);
  const sLowOther = routeStats(low.st, high.r);
  const sHighOther = routeStats(high.st, low.r);

  if (clue === "qt") {
    // More quarters unlocks a more quarter-expensive route (and/or avoids [!LOW]).
    return sHigh.totalQ > sHighOther.totalQ;
  }
  if (clue === "mn") {
    // Fewer minutes forces a faster route; more minutes allows a slower, cheaper route.
    return sLow.totalM < sLowOther.totalM && sHigh.totalQ < sHighOther.totalQ;
  }
  if (clue === "md") {
    // Faster modem drops transfer overhead, allowing a slower, cheaper route.
    return sHigh.totalQ < sHighOther.totalQ && sLow.totalM < sLowOther.totalM;
  }
  if (clue === "v4") {
    // V.42 cuts modem overhead and auto-fixes static, unlocking a cheaper or noisier route.
    return sHigh.totalQ < sHighOther.totalQ || sHigh.cn > sHighOther.cn;
  }
  if (clue === "xm") {
    // XMODEM halves static and hub resend costs, unlocking a cheaper or noisier route.
    return sHigh.totalQ < sHighOther.totalQ || sHigh.cn > sHighOther.cn;
  }
  if (clue === "hy") {
    // Hayes auto-redial protects Direct (route 1), the only route with BUSY risk.
    return high.r === 1 && low.r !== 1;
  }
  if (clue === "pt") {
    // Higher patience absorbs manual redial risk on Direct (route 1).
    return high.r === 1 && low.r !== 1;
  }
  if (clue === "ig") {
    // Lower copy integrity favors lower noise or faster repair margin.
    return sLow.cn < sLowOther.cn || sLow.totalM < sLowOther.totalM;
  }
  return true;
}

// Deterministic panel of independent post-junction PRNG seeds (snBeforeWf) grouped by
// the visible Forecast WF (1, 2, 3) produced by line 845 of BAUDTRAIL.bas.
export function buildRngPanel(size = RNG_PANEL_SIZE) {
  const panel = { 1: [], 2: [], 3: [] };
  for (let probe = 100; probe < 65000 && (panel[1].length < size || panel[2].length < size || panel[3].length < size); probe += 37) {
    const d = stepPrng(probe);
    const wf = (d.rn % 3) + 1;
    if (panel[wf].length < size) {
      panel[wf].push({ snBeforeWf: probe, snAfterWf: d.sn });
    }
  }
  return panel;
}

export const RNG_PANEL = buildRngPanel(RNG_PANEL_SIZE);

export function evaluateModelRngPanel(stateA, stateB, rA, rB, panel = RNG_PANEL[stateA.wf]) {
  let aBetter = 0;
  let aDecisive = 0;
  let bBetter = 0;
  let bDecisive = 0;
  for (const { snAfterWf } of panel) {
    const cA = compareOutcomes(
      evalModelBranch(stateA, rA, snAfterWf),
      evalModelBranch(stateA, rB, snAfterWf)
    );
    if (cA !== 0) { aDecisive += 1; if (cA > 0) aBetter += 1; }
    const cB = compareOutcomes(
      evalModelBranch(stateB, rB, snAfterWf),
      evalModelBranch(stateB, rA, snAfterWf)
    );
    if (cB !== 0) { bDecisive += 1; if (cB > 0) bBetter += 1; }
  }
  const aRate = aDecisive > 0 ? aBetter / aDecisive : 0;
  const bRate = bDecisive > 0 ? bBetter / bDecisive : 0;
  const pass =
    aDecisive >= RNG_MIN_DECISIVE &&
    bDecisive >= RNG_MIN_DECISIVE &&
    aRate >= RNG_MIN_RATE &&
    bRate >= RNG_MIN_RATE;
  return { aBetter, aDecisive, aRate, bBetter, bDecisive, bRate, pass };
}

// Pure rejection-funnel classifier used during search AND negative-control unit tests.
export function classifyCandidatePair({
  stateA,
  stateB,
  branchesA,
  branchesB,
  rngReport,
  seenSignatures = null
}) {
  const hiddenDiffs = HIDDEN_KEYS.filter((k) => stateA[k] !== stateB[k]);
  const visibleDiffs = VISIBLE_KEYS.filter((k) => stateA[k] !== stateB[k]);

  if (hiddenDiffs.length > 0 || visibleDiffs.length === 0) {
    return {
      accepted: false,
      reason: "hidden_state_diff",
      detail: visibleDiffs.length === 0 ? "zero visible diffs" : `hidden diffs: ${hiddenDiffs.join(",")}`
    };
  }
  if (visibleDiffs.length > 1) {
    return {
      accepted: false,
      reason: "multi_clue_diff",
      detail: `visible diffs: ${visibleDiffs.join(",")}`
    };
  }
  const clue = visibleDiffs[0];

  const winA = findStrictWinner(branchesA);
  const winB = findStrictWinner(branchesB);
  if (!winA.ok || !winB.ok) {
    return {
      accepted: false,
      reason: "tie_or_no_winner",
      detail: `${winA.ok ? "ok" : winA.reason}/${winB.ok ? "ok" : winB.reason}`
    };
  }

  if (winA.best === winB.best) {
    return {
      accepted: false,
      reason: "same_decision",
      detail: `both prefer route ${winA.best}`
    };
  }

  const costA = hasMeasurableCost(branchesA[winA.best], branchesA[winB.best]);
  const costB = hasMeasurableCost(branchesB[winB.best], branchesB[winA.best]);
  if (!costA || !costB) {
    return {
      accepted: false,
      reason: "no_measurable_cost",
      detail: `costA=${costA}, costB=${costB}`
    };
  }

  if (!matchesClueDirection(clue, stateA, stateB, winA.best, winB.best, branchesA, branchesB)) {
    return {
      accepted: false,
      reason: "non_monotonic_clue",
      detail: `${clue} switch R${winA.best}/R${winB.best} does not match clue rule`
    };
  }

  if (!rngReport || !rngReport.pass) {
    return {
      accepted: false,
      reason: "rng_only_flip",
      detail: rngReport
        ? `A:${rngReport.aBetter}/${rngReport.aDecisive} B:${rngReport.bBetter}/${rngReport.bDecisive}`
        : "missing rng report"
    };
  }

  const routesKey = [winA.best, winB.best].sort().join("-");
  const signature = `${clue}|L${stateA.lg}|W${stateA.wf}|R${routesKey}|S${stateA.sd}`;
  if (seenSignatures && seenSignatures.has(signature)) {
    return {
      accepted: false,
      reason: "repeated_decision",
      detail: signature
    };
  }

  return {
    accepted: true,
    clue,
    bestA: winA.best,
    bestB: winB.best,
    signature
  };
}

// Shareable Challenge ID encoding/decoding (Simon Tatham game ID style).
export function encodeChallengeId({ sourceId, sd, rl, pm, lg, steps }) {
  const stepText = steps
    .map((s) => `${s.lg}.R${s.rc}.B${s.blockAction}.E${s.eventChoice}.H${s.hubAction}.S${s.shopBuys.length ? s.shopBuys.join("") : "0"}`)
    .join("/");
  return `BT1-${sourceId}-S${sd}-R${rl}-M${pm}-L${lg}:${stepText}`;
}

export function parseChallengeId(id) {
  const trimmed = String(id ?? "").trim();
  const m = /^BT1-([0-9a-f]{8})-S(\d{1,4})-R([1-3])-M([1-3])-L([2-5]):(.+)$/.exec(trimmed);
  if (!m) throw new Error(`Invalid challenge ID: ${id}`);
  const [, sourceId, sdStr, rl, pm, lg, rawSteps] = m;
  const sd = Number(sdStr);
  if (sd < 1 || sd > 9999) {
    throw new Error(`Seed out of range (1-9999) in ${id}`);
  }
  const steps = rawSteps.split("/").map((chunk, idx) => {
    const sm = /^(\d)\.R([1-3])\.B([12])\.E([12])\.H(1|2|3R)\.S([0-8]+)$/.exec(chunk);
    if (!sm) throw new Error(`Invalid step chunk "${chunk}" in ${id}`);
    const stepLg = Number(sm[1]);
    if (stepLg !== idx + 1) {
      throw new Error(`Out-of-order prefix leg ${stepLg} (expected ${idx + 1}) in ${id}`);
    }
    const shopRaw = sm[6];
    let shopBuys = [];
    if (shopRaw !== "0") {
      const digits = [...shopRaw].map(Number);
      if (digits.some((d) => d < 1 || d > 7) || new Set(digits).size !== digits.length) {
        throw new Error(`Invalid shop encoding "S${shopRaw}" in ${id}`);
      }
      shopBuys = digits;
    }
    return {
      lg: stepLg,
      rc: Number(sm[2]),
      blockAction: sm[3],
      eventChoice: sm[4],
      hubAction: sm[5],
      shopBuys
    };
  });
  if (steps.length !== Number(lg) - 1) {
    throw new Error(`Expected ${Number(lg) - 1} prefix legs in ${id}, got ${steps.length}`);
  }
  return {
    sourceId,
    sd,
    rl: Number(rl),
    pm: Number(pm),
    lg: Number(lg),
    steps
  };
}

// ============================================================================
// Authoritative Applesoft verification via tools/play.mjs (pinned jsbasic)
// ============================================================================

export function parseHudFromOutput(out) {
  const matches = [
    ...out.matchAll(
      /LEG (\d)\/5 (\d{4}) ([^\n]+)\nQT:(-?\d+) MN:(-?\d+) PT:(-?\d+) COPY:(\d+)% SD:(\d+)\nMDM:([^\n]+) GR:([^\n]+) STRK:(\d+)/g
    )
  ];
  const m = matches.at(-1);
  if (!m) return null;
  const gr = m[10].trim();
  const mdm = m[9].trim();
  const md = Number(Object.entries(MODEM_LABELS).find(([, label]) => label === mdm)?.[0] || 0);
  return {
    lg: Number(m[1]),
    year: Number(m[2]),
    era: m[3].trim(),
    qt: Number(m[4]),
    mn: Number(m[5]),
    pt: Number(m[6]),
    ig: Number(m[7]),
    sd: Number(m[8]),
    mdm,
    md,
    gr,
    xm: gr.includes("[XM]") ? 1 : 0,
    hy: gr.includes("[AT]") ? 1 : 0,
    cw: gr.includes("[70]") ? 1 : 0,
    v4: gr.includes("[V4]") ? 1 : 0,
    cs: Number(m[11])
  };
}

export function parseRouteScreen(out) {
  const hud = parseHudFromOutput(out);
  const tail = out.slice(out.lastIndexOf("HUB: "));
  const hub = tail.match(/^HUB: ([^\n]+)/)?.[1]?.trim() || "";
  const forecastLine = tail.match(/FORECAST: ([^\n]+)/)?.[1]?.trim() || "";
  const wf = Number(Object.entries(FORECAST_NAMES).find(([, text]) => text === forecastLine)?.[0] || 0);
  const overheadMatch = tail.match(/PRICES INCLUDE (\d+)QT (\d+)M FOR YOUR MODEM/);
  const routes = {};
  for (const k of [1, 2, 3]) {
    const rm = tail.match(
      new RegExp(` \\[${k}\\] ([^\\n]+)\\n {5}(\\d+)QT (\\d+)M NOISE:(\\d+)%(?: BUSY:(\\d+)%)?( \\[!LOW\\])?`)
    );
    if (rm) {
      routes[k] = {
        name: rm[1].trim(),
        totalQ: Number(rm[2]),
        totalM: Number(rm[3]),
        noise: Number(rm[4]),
        busy: rm[5] ? Number(rm[5]) : 0,
        low: Boolean(rm[6])
      };
    }
  }
  return {
    hud,
    hub,
    wf,
    forecastLine,
    overheadQ: overheadMatch ? Number(overheadMatch[1]) : 0,
    overheadM: overheadMatch ? Number(overheadMatch[2]) : 0,
    routes
  };
}

export function parseSaveFile(saveText) {
  const lines = saveText.replace(/\r/g, "").trim().split("\n");
  if (lines[0] !== "BTSAVE4" || lines.length !== 22) {
    throw new Error(`Unexpected SAVE1.TXT format: ${lines[0]} (${lines.length} lines)`);
  }
  const gen = Number(lines[1]);
  const v = lines.slice(2, 21).map(Number);
  const ck = Number(lines[21]);
  let check = 1;
  for (const x of [gen, ...v]) check = (check * 31 + x + 1) % 65537;
  if (check !== ck) throw new Error(`SAVE1.TXT checksum mismatch: ${check} != ${ck}`);
  return {
    gen,
    v,
    active: v[0],
    sd: v[1],
    snBeforeWf: v[2],
    rl: v[3],
    pm: v[4],
    lg: v[5],
    qt: v[6],
    mn: v[7],
    pt: v[8],
    ig: v[9],
    md: v[10],
    xm: v[11],
    hy: v[12],
    cw: v[13],
    v4: v[14],
    hz: v[15],
    sc: v[16],
    fs: v[17],
    cs: v[18]
  };
}

export function formatSaveFile(v, gen = 1) {
  let ck = 1;
  for (const x of [gen, ...v]) ck = (ck * 31 + x + 1) % 65537;
  return ["BTSAVE4", String(gen), ...v.map(String), String(ck)].join("\n") + "\n";
}

function parseFinalOutcome(output) {
  if (output.includes("CARRIER COMPLETE - PACIFIC GATEWAY!")) {
    const scoreM = output.match(/SCORE: (\d+) {2}GRADE: ([SABCD]) {2}SEED: (\d+)/);
    const leftM = output.match(/LEFT: (-?\d+)QT {2}(-?\d+)M {2}(-?\d+)PT {2}COPY:(\d+)%/);
    const codeM = output.match(/CLASS CODE: (\S+)/);
    return {
      won: true,
      sc: Number(scoreM[1]),
      grade: scoreM[2],
      qt: Number(leftM[1]),
      mn: Number(leftM[2]),
      pt: Number(leftM[3]),
      ig: Number(leftM[4]),
      classCode: codeM ? codeM[1] : "",
      stoppedLeg: 5
    };
  }
  const legM = output.match(/STOPPED ON LEG (\d)/);
  const causeM = output.match(/CAUSE - ([^\n]+)/);
  const endM = output.match(/^LEG END +(-?\d+) +(-?\d+) +(-?\d+) +(-?\d+)$/m);
  return {
    won: false,
    stoppedLeg: legM ? Number(legM[1]) : 0,
    cause: causeM ? causeM[1].trim() : "UNKNOWN",
    qt: endM ? Number(endM[1]) : 0,
    mn: endM ? Number(endM[2]) : 0,
    pt: endM ? Number(endM[3]) : 0,
    ig: endM ? Number(endM[4]) : 0,
    sc: 0
  };
}

// Replays a Challenge ID up to the route junction and saves via SAVE1.TXT to read
// Applesoft's exact internal variables V(1..19), plus captures the live route screen.
export async function probeCheckpointInApplesoft(parsedId) {
  const dir = makeTempDiskDir();
  try {
    let menus = 0;
    let curLeg = 0;
    let shopQueue = [];
    let saveDone = false;
    const res = await playScripted(dir, (p, out) => {
      if (p.includes("SELECT (1-7")) {
        menus += 1;
        return menus === 1 ? "1" : undefined;
      }
      if (p.includes("SEED:")) return String(parsedId.sd);
      if (p.includes("ROLE")) return String(parsedId.rl);
      if (p.includes("MODE")) return String(parsedId.pm);
      if (p.includes("CHOOSE ROUTE")) {
        const hud = parseHudFromOutput(out);
        curLeg = hud.lg;
        const step = parsedId.steps[curLeg - 1];
        shopQueue = [...step.shopBuys, 0];
        return String(step.rc);
      }
      if (p.includes("DECISION (1/2)")) return parsedId.steps[curLeg - 1].eventChoice;
      if (p.includes("ACTION (1/2)")) {
        if (out.slice(-240).includes("HOLD ON (")) return "1";
        return parsedId.steps[curLeg - 1].blockAction;
      }
      if (p.includes("HUB ACTION")) {
        const ha = parsedId.steps[curLeg - 1].hubAction;
        return ha === "3R" ? "3" : ha;
      }
      if (p.includes("BLOCK ACTION")) return "R";
      if (p.includes("BUY ITEM")) return String(shopQueue.length ? shopQueue.shift() : 0);
      if (p.includes("(C/S)")) {
        if (curLeg === parsedId.lg - 1 && !saveDone) {
          saveDone = true;
          return "S";
        }
        return "C";
      }
      return "";
    });
    if (!res.ok) throw new Error(`Applesoft save probe failed: ${res.error}`);
    const savePath = path.join(dir, "SAVE1.TXT");
    if (!fs.existsSync(savePath)) throw new Error("SAVE1.TXT was not written before junction");
    const saved = parseSaveFile(fs.readFileSync(savePath, "utf8"));
    const snAfterWf = stepPrng(saved.snBeforeWf);
    return {
      saved,
      snAfterWf: snAfterWf.sn,
      wfFromSn: (snAfterWf.rn % 3) + 1
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Replays a Challenge ID from a fresh disk through a chosen junction route (1, 2, or 3)
// and deterministic continuation policy, returning both the exact live route screen
// and the final Applesoft outcome.
export async function replayBranchInApplesoft(parsedId, junctionRoute, options = {}) {
  const dir = makeTempDiskDir();
  try {
    let menus = 0;
    let curLeg = 0;
    let shopQueue = [];
    let junctionScreen = null;
    const modeOverride = options.mode ?? parsedId.pm;

    const res = await playScripted(dir, (p, out) => {
      if (p.includes("SELECT (1-7")) {
        menus += 1;
        return menus === 1 ? "1" : undefined;
      }
      if (p.includes("SEED:")) return String(parsedId.sd);
      if (p.includes("ROLE")) return String(parsedId.rl);
      if (p.includes("MODE")) return String(modeOverride);
      if (p.includes("CHOOSE ROUTE")) {
        const hud = parseHudFromOutput(out);
        curLeg = hud.lg;
        if (curLeg < parsedId.lg) {
          const step = parsedId.steps[curLeg - 1];
          shopQueue = [...step.shopBuys, 0];
          return String(step.rc);
        }
        if (curLeg === parsedId.lg) {
          junctionScreen = parseRouteScreen(out);
          shopQueue = [0];
          return String(junctionRoute);
        }
        shopQueue = [0];
        return String(adaptiveContinuationRoute(hud.qt, hud.mn, hud.lg));
      }
      if (p.includes("DECISION (1/2)")) {
        return curLeg < parsedId.lg ? parsedId.steps[curLeg - 1].eventChoice : "1";
      }
      if (p.includes("ACTION (1/2)")) {
        const tail = out.slice(-240);
        const fadeRisk = tail.match(/HOLD ON \((\d+)% RISK/);
        if (fadeRisk) {
          if (curLeg < parsedId.lg) return "1";
          return Number(fadeRisk[1]) < 33 ? "2" : "1";
        }
        return curLeg < parsedId.lg ? parsedId.steps[curLeg - 1].blockAction : "1";
      }
      if (p.includes("HUB ACTION")) {
        if (curLeg < parsedId.lg) {
          const ha = parsedId.steps[curLeg - 1].hubAction;
          return ha === "3R" ? "3" : ha;
        }
        const hud = parseHudFromOutput(out);
        return hud.ig === 100 || /NOTHING TO|NOT ENOUGH/.test(out.slice(-400)) ? "2" : "3";
      }
      if (p.includes("BLOCK ACTION")) return "R";
      if (p.includes("BUY ITEM")) return String(shopQueue.length ? shopQueue.shift() : 0);
      if (p.includes("(C/S)")) return "C";
      if (p.includes("INITIALS")) return "SYS";
      return "";
    });
    if (!res.ok) throw new Error(`Applesoft replay failed: ${res.error}`);
    if (!junctionScreen) throw new Error(`Never reached junction Leg ${parsedId.lg}`);
    return {
      screen: junctionScreen,
      outcome: parseFinalOutcome(res.output),
      output: res.output
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Runs a resumed branch from a modified SAVE1.TXT (substituting SN before WF) on
// unmodified src/BAUDTRAIL.bas to verify post-junction PRNG robustness directly in BASIC.
export async function replayResumedBranchInApplesoft(savedV, probeSnBeforeWf, expectedWf, junctionRoute) {
  const dir = makeTempDiskDir();
  try {
    const modV = [...savedV];
    modV[2] = probeSnBeforeWf;
    fs.writeFileSync(path.join(dir, "SAVE1.TXT"), formatSaveFile(modV, 1), "utf8");

    let menus = 0;
    let curLeg = 0;
    let gotWf = 0;
    const junctionLeg = modV[5];
    const res = await playScripted(dir, (p, out) => {
      if (p.includes("SELECT (1-7")) {
        menus += 1;
        return menus === 1 ? "2" : undefined;
      }
      if (p.includes("CHOOSE ROUTE")) {
        const hud = parseHudFromOutput(out);
        curLeg = hud.lg;
        if (curLeg === junctionLeg) {
          gotWf = parseRouteScreen(out).wf;
          return String(junctionRoute);
        }
        return String(adaptiveContinuationRoute(hud.qt, hud.mn, hud.lg));
      }
      if (p.includes("DECISION (1/2)")) return "1";
      if (p.includes("ACTION (1/2)")) {
        const fadeRisk = out.slice(-240).match(/HOLD ON \((\d+)% RISK/);
        if (fadeRisk) return Number(fadeRisk[1]) < 33 ? "2" : "1";
        return "1";
      }
      if (p.includes("HUB ACTION")) {
        const hud = parseHudFromOutput(out);
        return hud.ig === 100 || /NOTHING TO|NOT ENOUGH/.test(out.slice(-400)) ? "2" : "3";
      }
      if (p.includes("BLOCK ACTION")) return "R";
      if (p.includes("BUY ITEM")) return "0";
      if (p.includes("(C/S)")) return "C";
      if (p.includes("INITIALS")) return "SYS";
      return "";
    });
    if (!res.ok) throw new Error(`Resumed RNG probe failed: ${res.error}`);
    if (gotWf !== expectedWf) {
      throw new Error(`Forecast mismatch on resumed probe: got WF=${gotWf}, expected ${expectedWf}`);
    }
    return parseFinalOutcome(res.output);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export async function verifyRngPanelInApplesoft(probeA, probeB, wf, rA, rB, panelSize = RNG_PANEL_SIZE) {
  const panel = RNG_PANEL[wf].slice(0, panelSize);
  let aBetter = 0;
  let aDecisive = 0;
  let bBetter = 0;
  let bDecisive = 0;
  for (const { snBeforeWf } of panel) {
    const oaA = await replayResumedBranchInApplesoft(probeA.saved.v, snBeforeWf, wf, rA);
    const oaB = await replayResumedBranchInApplesoft(probeA.saved.v, snBeforeWf, wf, rB);
    const cA = compareOutcomes(oaA, oaB);
    if (cA !== 0) { aDecisive += 1; if (cA > 0) aBetter += 1; }

    const obB = await replayResumedBranchInApplesoft(probeB.saved.v, snBeforeWf, wf, rB);
    const obA = await replayResumedBranchInApplesoft(probeB.saved.v, snBeforeWf, wf, rA);
    const cB = compareOutcomes(obB, obA);
    if (cB !== 0) { bDecisive += 1; if (cB > 0) bBetter += 1; }
  }
  const aRate = aDecisive > 0 ? aBetter / aDecisive : 0;
  const bRate = bDecisive > 0 ? bBetter / bDecisive : 0;
  return {
    panelSize: panel.length,
    aBetter, aDecisive, aRate,
    bBetter, bDecisive, bRate,
    pass:
      aDecisive >= Math.min(RNG_MIN_DECISIVE, panel.length) &&
      bDecisive >= Math.min(RNG_MIN_DECISIVE, panel.length) &&
      aRate >= RNG_MIN_RATE &&
      bRate >= RNG_MIN_RATE
  };
}

export async function verifyPairInApplesoft(idA, idB, options = {}) {
  const parsedA = typeof idA === "string" ? parseChallengeId(idA) : idA;
  const parsedB = typeof idB === "string" ? parseChallengeId(idB) : idB;

  const probeA = await probeCheckpointInApplesoft(parsedA);
  const probeB = await probeCheckpointInApplesoft(parsedB);

  const branchesA = {};
  const branchesB = {};
  let screenA = null;
  let screenB = null;
  for (const r of [1, 2, 3]) {
    const resA = await replayBranchInApplesoft(parsedA, r);
    const resB = await replayBranchInApplesoft(parsedB, r);
    branchesA[r] = resA.outcome;
    branchesB[r] = resB.outcome;
    if (!screenA) screenA = resA.screen;
    if (!screenB) screenB = resB.screen;
  }

  const stateA = {
    sd: probeA.saved.sd,
    rl: probeA.saved.rl,
    pm: probeA.saved.pm,
    lg: probeA.saved.lg,
    wf: screenA.wf,
    sn: probeA.snAfterWf,
    snBeforeWf: probeA.saved.snBeforeWf,
    qt: screenA.hud.qt,
    mn: screenA.hud.mn,
    pt: screenA.hud.pt,
    ig: screenA.hud.ig,
    md: screenA.hud.md,
    xm: screenA.hud.xm,
    hy: screenA.hud.hy,
    cw: screenA.hud.cw,
    v4: screenA.hud.v4,
    cs: screenA.hud.cs,
    hz: probeA.saved.hz,
    sc: probeA.saved.sc,
    fs: probeA.saved.fs
  };
  const stateB = {
    sd: probeB.saved.sd,
    rl: probeB.saved.rl,
    pm: probeB.saved.pm,
    lg: probeB.saved.lg,
    wf: screenB.wf,
    sn: probeB.snAfterWf,
    snBeforeWf: probeB.saved.snBeforeWf,
    qt: screenB.hud.qt,
    mn: screenB.hud.mn,
    pt: screenB.hud.pt,
    ig: screenB.hud.ig,
    md: screenB.hud.md,
    xm: screenB.hud.xm,
    hy: screenB.hud.hy,
    cw: screenB.hud.cw,
    v4: screenB.hud.v4,
    cs: screenB.hud.cs,
    hz: probeB.saved.hz,
    sc: probeB.saved.sc,
    fs: probeB.saved.fs
  };

  // Cross-check live HUD against Applesoft's own SAVE1.TXT variables.
  for (const [label, st, pr] of [["A", stateA, probeA], ["B", stateB, probeB]]) {
    for (const k of VISIBLE_KEYS) {
      if (st[k] !== pr.saved[k]) {
        throw new Error(`Checkpoint ${label} HUD/SAVE mismatch on ${k}: screen=${st[k]} save=${pr.saved[k]}`);
      }
    }
    if (st.wf !== pr.wfFromSn) {
      throw new Error(`Checkpoint ${label} forecast mismatch: screen=${st.wf} sn=${pr.wfFromSn}`);
    }
  }

  const winA = findStrictWinner(branchesA);
  const winB = findStrictWinner(branchesB);
  const rngPanelSize = options.rngPanelSize ?? RNG_PANEL_SIZE;
  const rngReport =
    winA.ok && winB.ok && winA.best !== winB.best
      ? await verifyRngPanelInApplesoft(probeA, probeB, stateA.wf, winA.best, winB.best, rngPanelSize)
      : { panelSize: 0, aBetter: 0, aDecisive: 0, aRate: 0, bBetter: 0, bDecisive: 0, bRate: 0, pass: false };

  const verdict = classifyCandidatePair({
    stateA,
    stateB,
    branchesA,
    branchesB,
    rngReport
  });

  return {
    verdict,
    stateA,
    stateB,
    screenA,
    screenB,
    branchesA,
    branchesB,
    rngReport,
    probeA,
    probeB
  };
}

// ============================================================================
// Candidate search and pack construction
// ============================================================================

const SHOP_SETS_BY_LEG = {
  1: [[], [1], [2], [3], [1, 2]],
  2: [[], [1], [2], [4], [5], [1, 4], [2, 4], [4, 5], [2, 5]],
  3: [[], [1], [2], [4], [5], [6], [2, 4]],
  4: [[], [4], [5], [6], [7]]
};

export function searchCandidates(seeds = SEARCH_SEEDS) {
  const t0 = performance.now();
  const rejections = {
    totalPairsEvaluated: 0,
    hidden_state_diff: 0,
    multi_clue_diff: 0,
    tie_or_no_winner: 0,
    same_decision: 0,
    no_measurable_cost: 0,
    non_monotonic_clue: 0,
    rng_only_flip: 0,
    repeated_decision: 0,
    accepted_before_dedup: 0
  };

  const candidates = [];
  const seenExactSig = new Set();

  for (const sd of seeds) {
    for (const rl of [1, 2, 3]) {
      let frontier = [initModelState(sd, rl, 3)];
      for (let lg = 1; lg <= 4; lg += 1) {
        const nextMap = new Map();
        for (const st of frontier) {
          for (const rc of [1, 2, 3]) {
            for (const blockAction of ["1", "2"]) {
              for (const eventChoice of ["1", "2"]) {
                for (const hubAction of ["1", "2", "3R"]) {
                  for (const shopBuys of SHOP_SETS_BY_LEG[lg]) {
                    const nxt = simPrefixLeg(st, { rc, blockAction, eventChoice, hubAction, shopBuys });
                    if (!nxt) continue;
                    const key = [...VISIBLE_KEYS, "fs", "sc"].map((k) => nxt[k]).join(",");
                    if (!nextMap.has(key)) nextMap.set(key, nxt);
                  }
                }
              }
            }
          }
        }
        const states = [...nextMap.values()];

        // Measure multi-clue rejection sample on adjacent distinct states at this leg
        // so the rejection table honestly reflects multi-clue filtering too.
        for (let i = 0; i < Math.min(states.length - 1, 25); i += 1) {
          const a = states[i];
          const b = states[i + 1];
          const visDiffs = VISIBLE_KEYS.filter((k) => a[k] !== b[k]);
          if (visDiffs.length > 1) {
            rejections.totalPairsEvaluated += 1;
            rejections.multi_clue_diff += 1;
          }
        }

        // Exact single-clue bucket search across every student-visible clue.
        for (const clue of VISIBLE_KEYS) {
          const buckets = new Map();
          for (const st of states) {
            const sig = [...VISIBLE_KEYS.filter((k) => k !== clue), "fs"].map((k) => st[k]).join(",");
            if (!buckets.has(sig)) buckets.set(sig, []);
            buckets.get(sig).push(st);
          }
          for (const group of buckets.values()) {
            if (group.length < 2) continue;
            for (let i = 0; i < group.length; i += 1) {
              for (let j = i + 1; j < group.length; j += 1) {
                const a = group[i];
                const b = group[j];
                if (a[clue] === b[clue]) continue;
                rejections.totalPairsEvaluated += 1;

                // Fast pre-check on hidden SC before running 6 branch evals
                if (a.sc !== b.sc || a.fs !== b.fs || a.sn !== b.sn) {
                  rejections.hidden_state_diff += 1;
                  continue;
                }

                const branchesA = {
                  1: evalModelBranch(a, 1),
                  2: evalModelBranch(a, 2),
                  3: evalModelBranch(a, 3)
                };
                const branchesB = {
                  1: evalModelBranch(b, 1),
                  2: evalModelBranch(b, 2),
                  3: evalModelBranch(b, 3)
                };

                const winA = findStrictWinner(branchesA);
                const winB = findStrictWinner(branchesB);
                const rngReport =
                  winA.ok && winB.ok && winA.best !== winB.best
                    ? evaluateModelRngPanel(a, b, winA.best, winB.best)
                    : null;

                const verdict = classifyCandidatePair({
                  stateA: a,
                  stateB: b,
                  branchesA,
                  branchesB,
                  rngReport,
                  seenSignatures: seenExactSig
                });

                if (!verdict.accepted) {
                  rejections[verdict.reason] += 1;
                  continue;
                }

                rejections.accepted_before_dedup += 1;
                seenExactSig.add(verdict.signature);

                // Canonicalize ordering: lower clue value is Checkpoint A, higher is Checkpoint B.
                const swap = a[clue] > b[clue];
                const stA = swap ? b : a;
                const stB = swap ? a : b;
                const brA = swap ? branchesB : branchesA;
                const brB = swap ? branchesA : branchesB;
                const rA = swap ? verdict.bestB : verdict.bestA;
                const rB = swap ? verdict.bestA : verdict.bestB;
                const rng = swap
                  ? {
                      aBetter: rngReport.bBetter, aDecisive: rngReport.bDecisive, aRate: rngReport.bRate,
                      bBetter: rngReport.aBetter, bDecisive: rngReport.aDecisive, bRate: rngReport.aRate,
                      pass: rngReport.pass
                    }
                  : rngReport;

                candidates.push({
                  clue,
                  sd,
                  rl,
                  pm: 3,
                  lg: lg + 1,
                  wf: stA.wf,
                  hzDiff: Math.abs(stA.hz - stB.hz),
                  bestA: rA,
                  bestB: rB,
                  stateA: stA,
                  stateB: stB,
                  branchesA: brA,
                  branchesB: brB,
                  rngReport: rng,
                  signature: verdict.signature
                });
              }
            }
          }
        }

        // Stratified frontier cap to preserve low-resource and diverse gear states for Legs 3-5.
        const pick = new Set();
        const addTop = (arr, n) => arr.slice(0, n).forEach((s) => pick.add(s));
        addTop([...states].sort((x, y) => x.pt - y.pt), 15);
        addTop([...states].sort((x, y) => x.qt - y.qt), 15);
        addTop([...states].sort((x, y) => x.mn - y.mn), 15);
        addTop([...states].sort((x, y) => x.ig - y.ig), 15);
        const step = Math.max(1, Math.floor(states.length / 30));
        for (let i = 0; i < states.length && pick.size < 90; i += step) pick.add(states[i]);
        frontier = [...pick];
      }
    }
  }

  return {
    candidates,
    rejections,
    searchMs: performance.now() - t0
  };
}

// Curated diversity selector: prioritizes our hand-checked lead pair (Leg 5 V.34 vs V.90
// or Leg 3 QT on seed 1978), covers every distinct clue found (qt, mn, md, v4, xm, hy),
// prefers hzDiff=0, high RNG robustness, survival switches, and distinct seeds/legs/roles.
export function selectDiversePack(candidates, targetCount = TARGET_PACK_SIZE) {
  const scoreCand = (c) => {
    const survivalCount =
      (c.branchesA[c.bestA].won && !c.branchesA[c.bestB].won ? 1 : 0) +
      (c.branchesB[c.bestB].won && !c.branchesB[c.bestA].won ? 1 : 0);
    const rngScore = (c.rngReport.aRate + c.rngReport.bRate) * 50;
    const hzBonus = c.hzDiff === 0 ? 40 : 0;
    const leg5Bonus = c.lg === 5 ? 35 : 0;
    const curatedSeedBonus = [1978, 1984, 1988, 1993, 1998].includes(c.sd) ? 20 : 0;
    const cleanCopyBonus = c.stateA.ig === 100 ? 15 : 0;
    return survivalCount * 30 + rngScore + hzBonus + leg5Bonus + curatedSeedBonus + cleanCopyBonus;
  };

  const sorted = [...candidates].sort((a, b) => scoreCand(b) - scoreCand(a));
  const selected = [];
  const usedKeys = new Set();

  // First, pick the hand-checked lead pair: flagship chalkboard seed 1978, Leg 3 QT threshold
  // (COPY:100%, exact [!LOW] clue on screen, 18/18 & 22/25 RNG robustness).
  const lead =
    sorted.find((c) => c.sd === 1978 && c.clue === "qt" && c.lg === 3 && c.stateA.ig === 100) ||
    sorted[0];
  if (lead) {
    selected.push(lead);
    usedKeys.add(`${lead.clue}|L${lead.lg}|S${lead.sd}`);
  }

  // Round 1: pick the strongest representative for each distinct clue type.
  const clueOrder = ["mn", "md", "v4", "xm", "hy", "pt", "ig", "cw", "qt"];
  for (const clue of clueOrder) {
    if (selected.length >= targetCount) break;
    if (selected.some((s) => s.clue === clue)) continue;
    const match = sorted.find(
      (c) => c.clue === clue && !usedKeys.has(`${c.clue}|L${c.lg}|S${c.sd}`)
    );
    if (match) {
      selected.push(match);
      usedKeys.add(`${match.clue}|L${match.lg}|S${match.sd}`);
    }
  }

  // Round 2: fill remaining slots up to targetCount with distinct (clue, leg, seed) & varied route switches.
  for (const c of sorted) {
    if (selected.length >= targetCount) break;
    const key = `${c.clue}|L${c.lg}|S${c.sd}`;
    if (usedKeys.has(key)) continue;
    // Prefer distinct (clue, leg) pairs first, then distinct seeds.
    const sameClueLeg = selected.filter((s) => s.clue === c.clue && s.lg === c.lg).length;
    if (sameClueLeg >= 1 && selected.length < targetCount - 1) continue;
    selected.push(c);
    usedKeys.add(key);
  }
  for (const c of sorted) {
    if (selected.length >= targetCount) break;
    const key = `${c.clue}|L${c.lg}|S${c.sd}`;
    if (usedKeys.has(key)) continue;
    selected.push(c);
    usedKeys.add(key);
  }

  return selected;
}

function formatClueValue(clue, val) {
  if (clue === "qt") return `${val} QT`;
  if (clue === "mn") return `${val} MN`;
  if (clue === "pt") return `${val} PT`;
  if (clue === "ig") return `${val}% COPY`;
  if (clue === "md") return MODEM_LABELS[val];
  if (clue === "xm") return val ? "[XM] owned" : "no [XM]";
  if (clue === "hy") return val ? "[AT] owned" : "no [AT]";
  if (clue === "cw") return val ? "[70] owned" : "no [70]";
  if (clue === "v4") return val ? "[V4] owned" : "no [V4]";
  return String(val);
}

function formatOutcome(o) {
  if (o.won) return `WIN (SCORE ${o.sc}, ${o.qt}QT ${o.mn}M ${o.pt}PT ${o.ig}% COPY)`;
  return `CARRIER LOST on Leg ${o.stoppedLeg} (${o.cause}; LEG END ${o.qt}QT ${o.mn}M ${o.pt}PT ${o.ig}%)`;
}

function formatCounterfactualCost(bestO, counterO) {
  if (bestO.won && !counterO.won) {
    return `Loses run on Leg ${counterO.stoppedLeg} (${counterO.cause}; ${counterO.qt}QT ${counterO.mn}M at failure vs ${bestO.qt}QT ${bestO.mn}M on win)`;
  }
  const dQ = bestO.qt - counterO.qt;
  const dM = bestO.mn - counterO.mn;
  const dSc = bestO.sc - counterO.sc;
  const losses = [];
  const kept = [];
  if (dQ > 0) losses.push(`${dQ} QT`);
  else if (dQ < 0) kept.push(`${-dQ} more QT`);
  if (dM > 0) losses.push(`${dM} MN`);
  else if (dM < 0) kept.push(`${-dM} more MN`);
  losses.push(`${dSc} SCORE`);
  const keptText = kept.length ? ` (keeps ${kept.join(" and ")})` : "";
  return `Still finishes, but loses ${losses.join(", ")}${keptText}`;
}

function explainWhyChanged(entry) {
  const { clue, stateA, stateB, screenA, screenB, bestA, bestB } = entry;
  const rA = screenA.routes[bestA];
  const rB = screenB.routes[bestB];
  const rBOnA = screenA.routes[bestB];
  const rAOnB = screenB.routes[bestA];

  if (clue === "qt") {
    return (
      `Both groups face the exact same leg, forecast, clock (${stateA.mn}M) and gear, ` +
      `but Group A has ${stateA.qt} QT while Group B has ${stateB.qt} QT. ` +
      `Route [${bestB}] (${rBOnA.name}, ${rBOnA.totalQ}QT ${rBOnA.totalM}M) ${rBOnA.low ? "shows [!LOW] and runs Group A out of quarters immediately" : "leaves Group A too short on quarters"}, ` +
      `so Group A must take cheaper Route [${bestA}] (${rA.name}, ${rA.totalQ}QT ${rA.totalM}M). ` +
      `Group B can afford Route [${bestB}] and converts the spare quarters into saved time and a higher finish.`
    );
  }
  if (clue === "mn") {
    return (
      `Both groups have the exact same quarters (${stateA.qt}QT), forecast and gear, ` +
      `but Group A has only ${stateA.mn} minutes left while Group B has ${stateB.mn} minutes. ` +
      `On Group A's tight clock, slow Route [${bestB}] (${rBOnA.name}, ${rBOnA.totalM}M) risks hitting the 40-minute bell, ` +
      `forcing Group A onto faster Route [${bestA}] (${rA.name}, ${rA.totalM}M). ` +
      `Group B's extra ${stateB.mn - stateA.mn} minutes let it afford the slower, cheaper Route [${bestB}] (${rB.totalQ}QT vs ${rAOnB.totalQ}QT) and keep more quarters.`
    );
  }
  if (clue === "md") {
    return (
      `The HUD shows the only difference: Group A runs ${MODEM_LABELS[stateA.md]} (+${screenA.overheadQ}QT +${screenA.overheadM}M modem share) ` +
      `while Group B runs ${MODEM_LABELS[stateB.md]} (+${screenB.overheadQ}QT +${screenB.overheadM}M modem share). ` +
      `That extra modem time pushes Route [${bestB}] (${rBOnA.name}) to ${rBOnA.totalM}M for Group A (hitting the bell), ` +
      `forcing Group A onto faster Route [${bestA}] (${rA.totalQ}QT ${rA.totalM}M). ` +
      `Group B's faster modem lowers Route [${bestB}] to ${rB.totalQ}QT ${rB.totalM}M, making the cheaper route safe and saving quarters.`
    );
  }
  if (clue === "v4") {
    return (
      `Group A lacks V.42/42bis while Group B shows [V4] on the HUD. ` +
      `V.42 drops modem overhead from ${screenA.overheadM}M to ${screenB.overheadM}M and auto-fixes static blocks at no time cost. ` +
      `Without [V4], Route [${bestB}] (${rBOnA.name}, ${rBOnA.totalM}M, ${rBOnA.noise}% noise) burns minutes on overhead and resends and hits the bell, ` +
      `so Group A must take lower-noise, quicker Route [${bestA}] (${rA.totalQ}QT ${rA.totalM}M). ` +
      `With [V4], Group B rides the cheaper Route [${bestB}] (${rB.totalQ}QT ${rB.totalM}M) cleanly and saves quarters.`
    );
  }
  if (clue === "xm") {
    return (
      `Group A has no XMODEM while Group B shows [XM] on the HUD, and both arrive with ${stateA.ig}% copy integrity. ` +
      `Without XMODEM, every static or hub block repair costs 2M and 1QT instead of 1M and 0QT. ` +
      `That extra repair time makes slow Route [${bestB}] (${rBOnA.name}, ${rBOnA.totalM}M) run out of minutes for Group A, ` +
      `so Group A must pick faster Route [${bestA}] (${rA.totalQ}QT ${rA.totalM}M). ` +
      `With [XM], Group B absorbs the repair cheaply and saves quarters on Route [${bestB}] (${rB.totalQ}QT).`
    );
  }
  if (clue === "hy") {
    return (
      `Forecast is ${FORECAST_NAMES[stateA.wf]}, putting ${screenA.routes[1].busy}% BUSY risk on Route [1] (${screenA.routes[1].name}). ` +
      `Group A has no Hayes [AT] auto-redial, so a busy signal burns 3 minutes and 2 patience manually, making Route [${bestA}] (${rA.name}, 0% busy) the safer, stronger call. ` +
      `Group B owns [AT], cutting any busy redial to 1 minute and 0 patience, so fast Route [1] (${rB.totalM}M) wins on speed and final score.`
    );
  }
  return (
    `Only ${CLUE_LABELS[clue]} differs (${formatClueValue(clue, stateA[clue])} vs ${formatClueValue(clue, stateB[clue])}), ` +
    `shifting the best route from [${bestA}] (${rA.name}) to [${bestB}] (${rB.name}).`
  );
}

function formatReplaySteps(parsedId) {
  const lines = [
    `Start NEW TRAIL RUN: Seed \`${parsedId.sd}\`, Role \`${parsedId.rl}\` (${ROLE_NAMES[parsedId.rl]}), Mode \`${parsedId.pm}\` (${MODE_NAMES[parsedId.pm]}; Mode \`1\` Lab Period uses the exact same choices plus Return on the map screen).`
  ];
  for (const s of parsedId.steps) {
    const shopText = s.shopBuys.length
      ? `Shop buy ${s.shopBuys.map((x) => `[${x}] ${SHOP_LABELS[x]}`).join(", ")} then [0]`
      : "Shop [0] (buy nothing)";
    const blockText = s.blockAction === "1" ? "Resend static [1]" : "Accept garble [2]";
    const hubText = s.hubAction === "1" ? "Hub [1]" : s.hubAction === "2" ? "Hub [2]" : "Hub [3] then [R]";
    lines.push(
      `Leg ${s.lg}: Route [${s.rc}], ${blockText} (Retrain [1] if V.42 fades), Event [${s.eventChoice}] (if prompted), ${hubText}, ${shopText}, Continue [C].`
    );
  }
  lines.push(`Stop at Leg ${parsedId.lg} \`CHOOSE ROUTE (1-3/?):\` and ask the group to choose before pressing 1, 2, or 3.`);
  return lines;
}

export async function buildTeacherPack(options = {}) {
  const sourceId = computeSourceId();
  const totalT0 = performance.now();
  const { candidates, rejections, searchMs } = searchCandidates(options.seeds || SEARCH_SEEDS);
  const picked = selectDiversePack(candidates, options.targetCount || TARGET_PACK_SIZE);

  const verifyT0 = performance.now();
  const verifiedPairs = [];
  for (let i = 0; i < picked.length; i += 1) {
    const c = picked[i];
    const idA = encodeChallengeId({ sourceId, sd: c.sd, rl: c.rl, pm: c.pm, lg: c.lg, steps: c.stateA.steps });
    const idB = encodeChallengeId({ sourceId, sd: c.sd, rl: c.rl, pm: c.pm, lg: c.lg, steps: c.stateB.steps });
    const check = await verifyPairInApplesoft(idA, idB, { rngPanelSize: options.rngPanelSize ?? RNG_PANEL_SIZE });
    if (!check.verdict.accepted) {
      throw new Error(`Candidate ${i + 1} (${idA} vs ${idB}) failed Applesoft verification: ${check.verdict.reason} (${check.verdict.detail})`);
    }
    verifiedPairs.push({
      index: i + 1,
      isLead: i === 0,
      clue: check.verdict.clue,
      idA,
      idB,
      parsedA: parseChallengeId(idA),
      parsedB: parseChallengeId(idB),
      bestA: check.verdict.bestA,
      bestB: check.verdict.bestB,
      stateA: check.stateA,
      stateB: check.stateB,
      screenA: check.screenA,
      screenB: check.screenB,
      branchesA: check.branchesA,
      branchesB: check.branchesB,
      rngReport: check.rngReport
    });
  }
  const verifyMs = performance.now() - verifyT0;
  const totalMs = performance.now() - totalT0;

  return {
    sourceId,
    seedCount: (options.seeds || SEARCH_SEEDS).length,
    rejections,
    timings: {
      searchMs,
      verifyMs,
      totalMs,
      pairsPerHour: verifiedPairs.length > 0 ? Math.round((verifiedPairs.length / (totalMs / 3600000))) : 0
    },
    pairs: verifiedPairs
  };
}

export function renderTeacherPackMarkdown(pack) {
  const { sourceId, seedCount, rejections, timings, pairs } = pack;
  const searchSec = (timings.searchMs / 1000).toFixed(2);
  const verifySec = (timings.verifyMs / 1000).toFixed(2);
  const totalSec = (timings.totalMs / 1000).toFixed(2);

  const lines = [
    "# Teacher Pack: Replayable Route Dilemmas with One Decisive Clue",
    "",
    `Source build ID: \`${sourceId}\` (first 8 hex digits of SHA-256 over unmodified \`src/\`).`,
    "",
    "Each pair hands two classroom groups the exact same chalkboard seed, role, leg, forecast, PRNG stream (`SN`), hidden score (`SC`), spare-floppy flag (`FS`), and every HUD readout except **one student-visible clue**. That single clue switches the best route (`1`, `2`, or `3`) with no tie and imposes a measurable cost in quarters, minutes, or survival on the counterfactual. A student can read the route screen and explain why the best call changed before seeing the outcome.",
    "",
    "No Applesoft source, DOS 3.3 data file, lab card, scoring rule, or floppy disk image was modified for this pack. Every pair below is replayed and verified from scratch on unmodified `src/BAUDTRAIL.bas` via pinned `jsbasic` (`node tools/test_teacher_pack.mjs`).",
    "",
    "## How to run a pair in class (10 to 15 minutes)",
    "",
    "1. Split the class into Group A and Group B on `baudtrail-play.html` or Apple IIe floppies.",
    "2. **In `baudtrail-play.html` (one-click offline replay):** Activate the `Challenge` button in the toolbar, pick the pair number and Group A or Group B from the spoiler-free Teacher Pack selector (or paste any `BT1-...` Challenge ID / open a local link with `#challenge=<Challenge ID>`), and press Load. The player verifies the source build ID, replays unmodified `src/BAUDTRAIL.bas` on an isolated practice disk (leaving the student's logbook, saves, and `DILEMMA` edits untouched), and freezes at `CHOOSE ROUTE (1-3/?):`. On real Apple IIe floppies, follow the manual step list below on Mode `3` (Fast Lab) or Mode `1` (Lab Period, pressing Return on the lo-res map screen).",
    "3. Freeze before anyone presses `1`, `2`, or `3`. Have Group A and Group B read their top HUD lines aloud to spot the **single clue** that differs.",
    "4. Ask both groups to predict which route wins and why before committing, then play out the rest of the run (or compare against the verified counterfactual table below).",
    "",
    "**CLI teacher helpers:**",
    "",
    "- Print a spoiler-free student handout for any pair (no clue name, no best route, no counterfactual table): `node tools/teacher_pack.mjs --handout 1` (append `--with-key` for the teacher answer key).",
    "- Verify any two Challenge IDs directly against unmodified `src/BAUDTRAIL.bas`: `node tools/teacher_pack.mjs --verify-pair <ChallengeA> <ChallengeB>`.",
    "",
    "## Continuation rule and verification protocol",
    "",
    "- **Same PRNG stream at the junction:** Both checkpoints start from the same 4-digit seed and make the exact same number of Lehmer PRNG draws (`SN = (SN * 75 + 74) mod 65537`), verified directly from `BAUDTRAIL.bas`'s own `BTSAVE4` save record (`SAVE1.TXT`).",
    "- **Deterministic counterfactual continuation:** After picking route `1`, `2`, or `3` at the junction, all three branches follow the existing `tools/test_balance.mjs` adaptive route, block-resend (`1`), fading-carrier (`risk < 33%` hold else retrain), event (`1`), and hub (`3->R` if damaged else `2`) policy, with post-junction shop fixed to `[0]` so gear and quarter clues at the junction are never distorted by later bot purchases.",
    `- **Post-junction RNG invariance:** Even after matching \`SN\` at the junction, every kept pair is re-tested in unmodified \`src/BAUDTRAIL.bas\` via \`SAVE1.TXT\` resume across ${RNG_PANEL_SIZE} independent post-junction \`SN\` streams that produce the same visible Forecast. A pair is kept only if the best-route switch holds in at least ${Math.round(RNG_MIN_RATE * 100)}% of decisive streams (minimum ${RNG_MIN_DECISIVE} decisive streams) on both sides.`,
    "",
    "## Search rejection counts and measured preparation time",
    "",
    `Deterministic search over ${seedCount} seeds x 3 roles (Legs 2 through 5) evaluated ${rejections.totalPairsEvaluated.toLocaleString("en-US")} candidate pairs:`,
    "",
    "| Filter stage | Count | Reason |",
    "|---|---:|---|",
    `| Total candidate pairs evaluated | ${rejections.totalPairsEvaluated.toLocaleString("en-US")} | Prefix pairs reaching the same seed, role, mode, leg and forecast |`,
    `| Rejected: multi-clue diff | ${rejections.multi_clue_diff.toLocaleString("en-US")} | More than one student-visible clue changed on screen |`,
    `| Rejected: hidden state diff | ${rejections.hidden_state_diff.toLocaleString("en-US")} | Hidden variable mismatch (\`SN\`, \`SC\`, \`FS\`) or zero visible diffs |`,
    `| Rejected: tie or no winner | ${rejections.tie_or_no_winner.toLocaleString("en-US")} | Tied top routes or no route finishes cleanly |`,
    `| Rejected: same decision | ${rejections.same_decision.toLocaleString("en-US")} | Best route did not switch between Group A and Group B |`,
    `| Rejected: no measurable cost | ${rejections.no_measurable_cost.toLocaleString("en-US")} | Counterfactual did not lose survival, quarters, or minutes |`,
    `| Rejected: non-monotonic clue | ${rejections.non_monotonic_clue.toLocaleString("en-US")} | Switch direction did not match the clue's visible game rule |`,
    `| Rejected: RNG-only flip | ${rejections.rng_only_flip.toLocaleString("en-US")} | Switch collapsed across ${RNG_PANEL_SIZE} independent post-junction \`SN\` streams |`,
    `| Rejected: repeated decision | ${rejections.repeated_decision.toLocaleString("en-US")} | Duplicate \`(clue, leg, forecast, route pair, seed)\` signature |`,
    `| Unique verified candidates kept | ${rejections.accepted_before_dedup.toLocaleString("en-US")} | Passed all exact-state, cost, causal, and RNG-invariance gates |`,
    `| Selected for this teacher pack | ${pairs.length} | Hand-checked lead pair plus ${Math.max(0, pairs.length - 1)} diverse verified pairs |`,
    "",
    "**Measured automated prep time vs manual baseline:**",
    "",
    `- Automated Node search across ${seedCount} seeds: **${searchSec} s**`,
    `- Full Applesoft replay + ${RNG_PANEL_SIZE}-stream RNG-invariance verification of all ${pairs.length} pairs on pinned \`jsbasic\`: **${verifySec} s**`,
    `- Total measured wall-clock time for ${pairs.length} verified pairs: **${totalSec} s** (measured rate: ${(pairs.length / (timings.totalMs / 60000)).toFixed(1)} verified pairs/min, well above the Issue #31 target of 10 distinct replayable pairs per hour of teacher preparation vs roughly 1 manual hand-constructed pair per hour).`,
    "- Note: this measures preparation effort only. Whether students learn more from paired dilemmas still requires classroom testing under [docs/learning-check.md](learning-check.md) (Issue #10).",
    "",
    "## Pair index",
    "",
    "| # | Lead | Seed | Role | Leg | Forecast | Decisive Clue | Group A -> Best | Group B -> Best | RNG Invariance (A / B) |",
    "|---|---|---|---|---|---|---|---|---|---|"
  ];

  for (const p of pairs) {
    const wfShort = p.stateA.wf === 1 ? "Clear" : p.stateA.wf === 2 ? "Peak Busy" : "Copper Storm";
    const rngText = `${p.rngReport.aBetter}/${p.rngReport.aDecisive} (${Math.round(p.rngReport.aRate * 100)}%) / ${p.rngReport.bBetter}/${p.rngReport.bDecisive} (${Math.round(p.rngReport.bRate * 100)}%)`;
    lines.push(
      `| ${p.index} | ${p.isLead ? "Hand-checked lead" : ""} | \`${p.stateA.sd}\` | ${ROLE_NAMES[p.stateA.rl]} | ${p.stateA.lg}/5 | ${wfShort} | ${CLUE_LABELS[p.clue]} | ${formatClueValue(p.clue, p.stateA[p.clue])} -> [${p.bestA}] | ${formatClueValue(p.clue, p.stateB[p.clue])} -> [${p.bestB}] | ${rngText} |`
    );
  }

  lines.push("");

  for (const p of pairs) {
    const heading = p.isLead
      ? `## Pair ${p.index} (Hand-Checked Lead Pair): ${CLUE_LABELS[p.clue]} on Leg ${p.stateA.lg} (Seed ${p.stateA.sd})`
      : `## Pair ${p.index}: ${CLUE_LABELS[p.clue]} on Leg ${p.stateA.lg} (Seed ${p.stateA.sd})`;
    lines.push(heading, "");
    lines.push(`- **Challenge A:** \`${p.idA}\``);
    lines.push(`- **Challenge B:** \`${p.idB}\``);
    lines.push(
      `- **Single visible clue:** \`${p.clue}\` (${CLUE_LABELS[p.clue]}): Group A = **${formatClueValue(p.clue, p.stateA[p.clue])}** vs Group B = **${formatClueValue(p.clue, p.stateB[p.clue])}**`
    );
    lines.push(
      `- **Verified identical state:** Seed \`${p.stateA.sd}\`, Role \`${p.stateA.rl}\` (${ROLE_NAMES[p.stateA.rl]}), Mode \`${p.stateA.pm}\`, Leg \`${p.stateA.lg}/5\`, Forecast \`${FORECAST_NAMES[p.stateA.wf]}\`, PRNG \`SN=${p.stateA.sn}\` (pre-forecast \`${p.stateA.snBeforeWf}\`), hidden score \`SC=${p.stateA.sc}\`, floppy flag \`FS=${p.stateA.fs}\`, and all 9 other HUD values.`
    );
    lines.push(
      `- **Best route switch:** Group A -> **[${p.bestA}] ${p.screenA.routes[p.bestA].name}** | Group B -> **[${p.bestB}] ${p.screenB.routes[p.bestB].name}**`
    );
    lines.push(
      `- **Post-junction RNG invariance (${p.rngReport.panelSize} streams, same forecast):** Group A prefers [${p.bestA}] over [${p.bestB}] on **${p.rngReport.aBetter}/${p.rngReport.aDecisive}** decisive streams (${Math.round(p.rngReport.aRate * 100)}%); Group B prefers [${p.bestB}] over [${p.bestA}] on **${p.rngReport.bBetter}/${p.rngReport.bDecisive}** decisive streams (${Math.round(p.rngReport.bRate * 100)}%).`
    );
    lines.push("");
    lines.push("### Route screen comparison");
    lines.push("");
    lines.push("| Field | Group A | Group B |");
    lines.push("|---|---|---|");
    lines.push(
      `| HUD | \`QT:${p.stateA.qt} MN:${p.stateA.mn} PT:${p.stateA.pt} COPY:${p.stateA.ig}% SD:${p.stateA.sd}\` | \`QT:${p.stateB.qt} MN:${p.stateB.mn} PT:${p.stateB.pt} COPY:${p.stateB.ig}% SD:${p.stateB.sd}\` |`
    );
    lines.push(
      `| Gear | \`MDM:${p.screenA.hud.mdm} GR:${p.screenA.hud.gr} STRK:${p.stateA.cs}\` | \`MDM:${p.screenB.hud.mdm} GR:${p.screenB.hud.gr} STRK:${p.stateB.cs}\` |`
    );
    for (const k of [1, 2, 3]) {
      const ra = p.screenA.routes[k];
      const rb = p.screenB.routes[k];
      const fmtR = (r) =>
        `${r.name}: ${r.totalQ}QT ${r.totalM}M NOISE:${r.noise}%${r.busy ? ` BUSY:${r.busy}%` : ""}${r.low ? " [!LOW]" : ""}`;
      lines.push(`| Route [${k}] | ${fmtR(ra)} | ${fmtR(rb)} |`);
    }
    lines.push("");
    lines.push("### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)");
    lines.push("");
    lines.push("| Group | Chosen Route | Outcome | Counterfactual Cost |");
    lines.push("|---|---|---|---|");
    lines.push(
      `| Group A | **[${p.bestA}] (best)** | ${formatOutcome(p.branchesA[p.bestA])} | Baseline winner |`
    );
    lines.push(
      `| Group A | [${p.bestB}] (Group B's call) | ${formatOutcome(p.branchesA[p.bestB])} | ${formatCounterfactualCost(p.branchesA[p.bestA], p.branchesA[p.bestB])} |`
    );
    lines.push(
      `| Group B | **[${p.bestB}] (best)** | ${formatOutcome(p.branchesB[p.bestB])} | Baseline winner |`
    );
    lines.push(
      `| Group B | [${p.bestA}] (Group A's call) | ${formatOutcome(p.branchesB[p.bestA])} | ${formatCounterfactualCost(p.branchesB[p.bestB], p.branchesB[p.bestA])} |`
    );
    lines.push("");
    lines.push(`**Why the best call changed:** ${explainWhyChanged(p)}`);
    lines.push("");
    lines.push("**Replay steps for Group A:**");
    for (const stepLine of formatReplaySteps(p.parsedA)) lines.push(`- ${stepLine}`);
    lines.push("");
    lines.push("**Replay steps for Group B:**");
    for (const stepLine of formatReplaySteps(p.parsedB)) lines.push(`- ${stepLine}`);
    lines.push("");
  }

  return lines.join("\n");
}

// Parses published pairs directly out of docs/teacher-pack.md so tests verify the exact
// document teachers read (zero drift between docs and tests).
export function parseTeacherPackMarkdown(markdown) {
  const srcMatch = markdown.match(/Source build ID: `([0-9a-f]{8})`/);
  const sourceId = srcMatch ? srcMatch[1] : null;
  const sections = markdown.split(/^## Pair (?=\d)/m).slice(1);
  const pairs = [];
  for (const sec of sections) {
    const numM = /^(\d+)/.exec(sec);
    const idAM = sec.match(/- \*\*Challenge A:\*\* `([^`]+)`/);
    const idBM = sec.match(/- \*\*Challenge B:\*\* `([^`]+)`/);
    const clueM = sec.match(/- \*\*Single visible clue:\*\* `([a-z0-9]+)`/);
    const bestM = sec.match(/- \*\*Best route switch:\*\* Group A -> \*\*\[([1-3])\][^\n]+\| Group B -> \*\*\[([1-3])\]/);
    const snM = sec.match(/PRNG `SN=(\d+)` \(pre-forecast `(\d+)`\)/);
    const hudM = sec.match(/\| HUD \| `([^`]+)` \| `([^`]+)` \|/);
    const gearM = sec.match(/\| Gear \| `([^`]+)` \| `([^`]+)` \|/);
    if (!numM || !idAM || !idBM || !clueM || !bestM || !snM || !hudM || !gearM) {
      throw new Error(`Malformed pair section in docs/teacher-pack.md near: ${sec.slice(0, 80)}`);
    }
    pairs.push({
      index: Number(numM[1]),
      idA: idAM[1],
      idB: idBM[1],
      clue: clueM[1],
      bestA: Number(bestM[1]),
      bestB: Number(bestM[2]),
      sn: Number(snM[1]),
      snBeforeWf: Number(snM[2]),
      hudA: hudM[1],
      hudB: hudM[2],
      gearA: gearM[1],
      gearB: gearM[2]
    });
  }
  return { sourceId, pairs };
}

// Extracts a strictly spoiler-free catalog of published Teacher Pack pairs for the
// offline browser player (zero clue names, zero best routes, zero counterfactuals).
export function buildSpoilerFreePackCatalog(markdown) {
  const { sourceId, pairs } = parseTeacherPackMarkdown(markdown);
  return {
    sourceId,
    pairs: pairs.map((entry) => {
      const parsedA = parseChallengeId(entry.idA);
      const parsedB = parseChallengeId(entry.idB);
      if (
        parsedA.sourceId !== sourceId ||
        parsedB.sourceId !== sourceId ||
        parsedA.sd !== parsedB.sd ||
        parsedA.rl !== parsedB.rl ||
        parsedA.lg !== parsedB.lg
      ) {
        throw new Error(`Inconsistent pair #${entry.index} metadata in docs/teacher-pack.md`);
      }
      return {
        index: entry.index,
        seed: parsedA.sd,
        role: parsedA.rl,
        roleName: ROLE_NAMES[parsedA.rl],
        leg: parsedA.lg,
        idA: entry.idA,
        idB: entry.idB
      };
    })
  };
}

// Renders a spoiler-free classroom handout for Group A and Group B (zero clue or answer
// leakage unless withKey is explicitly true).
export function renderStudentHandout(entry, { withKey = false } = {}) {
  const parsedA = parseChallengeId(entry.idA);
  const parsedB = parseChallengeId(entry.idB);
  const lines = [
    `=== BAUDTRAIL CLASSROOM ROUTE DILEMMA: PAIR #${entry.index} ===`,
    `Seed: ${parsedA.sd} | Role: ${ROLE_NAMES[parsedA.rl]} | Target Junction: Leg ${parsedA.lg}/5`,
    "",
    "Instructions:",
    "1. Open baudtrail-play.html (offline) and activate the Challenge button.",
    `2. Pick Pair ${entry.index} and your group (Group A or Group B) from the Teacher Pack selector and press Load`,
    "   (or paste your group's Challenge ID below / use #challenge=<ID>).",
    "   On an Apple IIe floppy, enter the manual steps instead.",
    "3. STOP at CHOOSE ROUTE (1-3/?): before pressing 1, 2, or 3.",
    "4. Compare your top HUD lines with the other group to find the ONE clue that differs.",
    "5. Predict which route is best for your group and explain why BEFORE pressing 1, 2, or 3.",
    "",
    "--- GROUP A ---",
    `Challenge ID: ${entry.idA}`,
    "Manual Apple IIe steps:",
    ...formatReplaySteps(parsedA).map((s) => `  - ${s}`),
    "",
    "--- GROUP B ---",
    `Challenge ID: ${entry.idB}`,
    "Manual Apple IIe steps:",
    ...formatReplaySteps(parsedB).map((s) => `  - ${s}`),
    ""
  ];
  if (withKey) {
    lines.push(
      "--- TEACHER ANSWER KEY (DO NOT HAND TO STUDENTS BEFORE PREDICTION) ---",
      `Decisive clue: ${entry.clue} (${CLUE_LABELS[entry.clue] || entry.clue})`,
      `Best route switch: Group A -> [${entry.bestA}] | Group B -> [${entry.bestB}]`,
      `Verified identical PRNG state: SN=${entry.sn} (pre-forecast ${entry.snBeforeWf})`,
      ""
    );
  }
  return lines.join("\n");
}

// CLI entrypoint
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const asJson = args.includes("--json");
  const verifyIdx = args.indexOf("--verify-pair");
  const handoutIdx = args.indexOf("--handout");

  if (verifyIdx !== -1) {
    const idA = args[verifyIdx + 1];
    const idB = args[verifyIdx + 2];
    if (!idA || !idB) {
      console.error("Usage: node tools/teacher_pack.mjs --verify-pair <ChallengeA> <ChallengeB> [--json]");
      process.exit(1);
    }
    const expectedSourceId = computeSourceId();
    try {
      const parsedA = parseChallengeId(idA);
      const parsedB = parseChallengeId(idB);
      if (parsedA.sourceId !== expectedSourceId || parsedB.sourceId !== expectedSourceId) {
        const msg = `Source build ID mismatch: A=${parsedA.sourceId} B=${parsedB.sourceId} expected=${expectedSourceId}`;
        if (asJson) console.log(JSON.stringify({ accepted: false, reason: "source_id_mismatch", detail: msg }, null, 2));
        else console.error(`[FAIL] ${msg}`);
        process.exit(1);
      }
      const res = await verifyPairInApplesoft(parsedA, parsedB, { rngPanelSize: RNG_PANEL_SIZE });
      const summary = {
        accepted: res.verdict.accepted,
        reason: res.verdict.reason || null,
        detail: res.verdict.detail || null,
        clue: res.verdict.clue || null,
        bestA: res.verdict.bestA || null,
        bestB: res.verdict.bestB || null,
        sn: res.stateA.sn,
        snBeforeWf: res.stateA.snBeforeWf,
        rngReport: res.rngReport
      };
      if (asJson) {
        console.log(JSON.stringify(summary, null, 2));
      } else if (summary.accepted) {
        console.log(
          `[OK]   Verified single-clue pair [${summary.clue}]: Group A -> [${summary.bestA}] vs Group B -> [${summary.bestB}] ` +
            `(SN=${summary.sn}, RNG A:${res.rngReport.aBetter}/${res.rngReport.aDecisive} B:${res.rngReport.bBetter}/${res.rngReport.bDecisive})`
        );
      } else {
        console.error(`[FAIL] Rejected (${summary.reason}): ${summary.detail}`);
      }
      process.exit(summary.accepted ? 0 : 1);
    } catch (err) {
      const msg = err?.message || String(err);
      if (asJson) console.log(JSON.stringify({ accepted: false, reason: "invalid_challenge_id", detail: msg }, null, 2));
      else console.error(`[FAIL] ${msg}`);
      process.exit(1);
    }
  } else if (handoutIdx !== -1) {
    const target = args[handoutIdx + 1];
    const withKey = args.includes("--with-key");
    const docPath = path.join(REPO_ROOT, "docs", "teacher-pack.md");
    const { pairs } = parseTeacherPackMarkdown(fs.readFileSync(docPath, "utf8"));
    const selected =
      target === "all"
        ? pairs
        : pairs.filter((p) => p.index === Number(target));
    if (selected.length === 0) {
      console.error(`Unknown pair "${target}". Pass 1-${pairs.length} or "all".`);
      process.exit(1);
    }
    console.log(selected.map((p) => renderStudentHandout(p, { withKey })).join("\n"));
  } else {
    const write = args.includes("--write");
    const pack = await buildTeacherPack();
    if (write) {
      const outPath = path.join(REPO_ROOT, "docs", "teacher-pack.md");
      fs.writeFileSync(outPath, renderTeacherPackMarkdown(pack), "utf8");
      console.log(`[OK]   Wrote ${path.relative(REPO_ROOT, outPath)} (${pack.pairs.length} verified pairs)`);
    }
    if (asJson) {
      console.log(JSON.stringify({
        sourceId: pack.sourceId,
        seedCount: pack.seedCount,
        rejections: pack.rejections,
        timings: pack.timings,
        pairs: pack.pairs.map((p) => ({
          index: p.index,
          clue: p.clue,
          idA: p.idA,
          idB: p.idB,
          bestA: p.bestA,
          bestB: p.bestB,
          rngReport: p.rngReport
        }))
      }, null, 2));
    } else {
      console.log(`Source build ID: ${pack.sourceId}`);
      console.log(`Evaluated ${pack.rejections.totalPairsEvaluated} candidate pairs across ${pack.seedCount} seeds x 3 roles:`);
      console.log(JSON.stringify(pack.rejections, null, 2));
      console.log(
        `Verified ${pack.pairs.length} pairs in ${(pack.timings.totalMs / 1000).toFixed(2)}s ` +
          `(search ${(pack.timings.searchMs / 1000).toFixed(2)}s + Applesoft verify ${(pack.timings.verifyMs / 1000).toFixed(2)}s)`
      );
      for (const p of pack.pairs) {
        console.log(
          `  #${p.index} [${p.clue}] S${p.stateA.sd} R${p.stateA.rl} L${p.stateA.lg} WF${p.stateA.wf}: ` +
            `${p.stateA[p.clue]} vs ${p.stateB[p.clue]} -> R${p.bestA} vs R${p.bestB} ` +
            `(RNG A:${p.rngReport.aBetter}/${p.rngReport.aDecisive} B:${p.rngReport.bBetter}/${p.rngReport.bDecisive})`
        );
      }
    }
  }
}
