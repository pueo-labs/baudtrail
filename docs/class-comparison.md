# Measured Class-Period Comparison Protocol (Issue #24)

This document defines the offline, aggregate-only measurement protocol for checking whether showing sourced lab cards at upgrade purchase improves student recall inside a 40-minute class period, without distorting the result through selective exposure, survivor bias, or single-class confounding.

**Current status: exploratory only.** No live classroom sessions have been run under this protocol yet, so baudtrail makes no claim that purchase cards improve recall or learning. No experiment toggle, extra collection, or change to `src/BAUDTRAIL.bas`, `src/LABCALC.bas`, class codes, or `build/baudtrail.dsk` is included.

## Boundaries

- **100% Applesoft and offline:** All measurement helpers live in `tools/class_comparison.mjs` (Node.js standard library tooling). The floppy disk (`build/baudtrail.dsk`) and `baudtrail-play.html` remain untouched and make zero network requests.
- **Class-period aggregate totals only:** Never record student names, initials, student IDs, seat numbers, or individual retained score tables. `tools/class_comparison.mjs` rejects inputs containing personal or per-student keys (`privacy_violation`).
- **Retain `#10`'s transfer check:** Every class period retains the before-and-after Form A / Form B swapped transfer check from [docs/learning-check.md](learning-check.md) as class totals.
- **Exploratory gate:** If pilot evidence has fewer than 2 matched even/odd class groups, keep the result exploratory rather than extending the in-game score path or claiming a causal effect.

## Controlling Selective Exposure (Primary ITT Analysis)

Which cards a student actually sees in `BAUDTRAIL` depends on what they buy, how well they budget, and whether they survive to later eras:

- A student who fails on Leg 2 or Leg 3 never sees Era 4 or Era 5 cards, nor later shop upgrades (`V.34 28.8K`, `V.90 56K`).
- Even within an era they reach, a student who skips an upgrade never sees that upgrade's purchase card.

Counting only readers or survivors biases the apparent effect upward. The protocol therefore enforces three accounting rules:

1. **Primary analysis is Intent-to-Treat (ITT) by assigned seed parity:**
   - **Even chalkboard seeds** (for example `1978`, `1984`, `1988`) assign unlock-card focus to **Eras 1, 3, 5** and codex-only to **Eras 2, 4**.
   - **Odd chalkboard seeds** (for example `1979`, `1985`, `1989`) invert the split (**Eras 2, 4** unlock-card; **Eras 1, 3, 5** codex-only).
   - Every student/run in the class stays in the assigned denominator for all 5 eras. Early failures (`notReachedCount`) and skipped responses (`missingResponses`) are counted separately and are never silently dropped (`dropped_run_violation`).
2. **Unseen cards are never counted as recalled from display:**
   - `recalledFromShown <= shownCount <= reachedCount <= assignedCount` is strictly enforced (`unseen_recall_violation`, `exposure_violation`).
   - Any correct answer when a card was not seen (prior knowledge or guessing) is recorded separately in `recalledFromUnseen`.
3. **Secondary exposure diagnostics and naive-bias check:**
   - `reachedCount`, `offeredCount`, `shownCount`, and `validAnswers` are reported as secondary aggregate diagnostics.
   - A naive survivor-only rate (`recalledFromShown / shownCount`) is computed strictly as a diagnostic contrast to show the upward selective-exposure inflation over primary ITT.

## Clustered Class/Seed Parity Comparison

Because every student in a period shares the same chalkboard seed, room discussion, and bell schedule, students inside one class are **not** independent trials.

- The unit of assignment is the **class/seed group** (`classGroupId`).
- Both even and odd seed parities must be observed over matched class groups before interpreting any era contrast (otherwise era difficulty and survival differences look like a card effect).
- Reports always state the number of class/seed groups (`totalClassGroups`, `evenParityGroups`, `oddParityGroups`, `matchedParityPairs`) and group-level spread (`min`, `median`, `max`, `spread`).

## First Small Fixture (Live Applesoft Replay on Unmodified `src/BAUDTRAIL.bas`)

Run the offline verification fixture directly on unmodified `src/BAUDTRAIL.bas` via pinned `jsbasic`:

```bash
node tools/class_comparison.mjs
node tools/test_class_comparison.mjs
```

The fixture replays **one early failure** (daytime direct brute-force habit, no shop upgrades) and **one full winning run** (adaptive budget habit, buying all 6 card-bearing upgrades) in **each** seed parity (even seed `1978` and odd seed `1979`, Role 2 Editor, Mode 3 Fast Lab):

| Parity | Seed | Policy | Outcome | Max Era | Era Cards | Purchase Cards | Purchase Card Words | Est. Reading Overhead (150 / 200 WPM) |
|---|---|---|---|---:|---:|---:|---:|---:|
| Even | `1978` | `early_failure` | FAIL (`THE 40-MINUTE LAB BELL RANG!`) | 3/5 | 2 (`H01`, `H04`) | 0 | 0 | 0.00 / 0.00 min |
| Even | `1978` | `full_run` | WIN (score `2862`, copy `100%`) | 5/5 | 5 | 6 (`H02`, `H03`, `H08`, `H07`, `H12`, `H12`) | 287 | 1.91 / 1.44 min |
| Odd | `1979` | `early_failure` | FAIL (`THE 40-MINUTE LAB BELL RANG!`) | 3/5 | 2 (`H01`, `H04`) | 0 | 0 | 0.00 / 0.00 min |
| Odd | `1979` | `full_run` | WIN (score `3231`, copy `100%`) | 5/5 | 5 | 6 (`H02`, `H03`, `H08`, `H07`, `H12`, `H12`) | 287 | 1.91 / 1.44 min |

Under a null-effect calibration (every actually-shown card recalled, zero unseen cards counted as recalled):

- **Even group (`1978`):** `unlock_card` primary ITT = `4/6` (`0.6667`, `notReached = 1`) vs naive survivor-only `4/4` (`1.0000`, upward inflation `+0.3333`); `codex_only` primary ITT = `3/4` (`0.7500`, `notReached = 1`). Single-parity contrast = `-0.0833`.
- **Odd group (`1979`):** `unlock_card` primary ITT = `3/4` (`0.7500`, `notReached = 1`) vs naive survivor-only `3/3` (`1.0000`, upward inflation `+0.2500`); `codex_only` primary ITT = `4/6` (`0.6667`, `notReached = 1`). Single-parity contrast = `+0.0833`.
- **Balanced parity mean:** `(-0.0833 + 0.0833) / 2 = 0.0000` (spread `0.1666`), demonstrating directly why both parities are required to cancel era-survival confounding.

## 40-Minute Class-Period Time Budget

Displaying all 6 purchase cards adds `287` words (`2,260` screen characters including headers and prompts), or roughly `1.44` to `1.91` minutes of reading at `200` to `150` WPM. Combined with two runs, `LABCALC` drills, and `#10`'s swapped Form A / Form B transfer check, the 40-minute margin is tight:

| Segment | Target Budget (min) | Notes |
|---|---:|---|
| Chalkboard seed setup | 3.0 | Write one even or odd seed on board |
| First run (instructive failure) | 9.0 | Free play; record post-mortem ledger cause |
| Second run (adaptive strategy) | 11.0 | Apply ledger lesson and buy upgrades |
| Extra purchase-card reading overhead | 1.9 | Estimated at 150 WPM for 6 purchase cards; replace with live stopwatch timing in class |
| `LABCALC` drills | 5.0 | Repair, block size, or packet path drill |
| `#10` Form A / Form B transfer check | 7.0 | Swapped pre/post class totals (no names) |
| Debrief | 3.0 | Compare class ledger causes and card sources |
| **Total** | **39.9** | **0.1 min slack against 40-minute bell** |

Live classroom sessions should record actual elapsed minutes per segment in [docs/playtests.md](playtests.md) alongside aggregate totals. If live timing consistently pushes past 40 minutes, trim the schedule or split `LABCALC` drills into a follow-up period rather than cutting the transfer check or skipping post-mortem discussion.

## Five-Minute Teacher Tally Sheet and Logging Workflow

All five era card-recall items below are strictly separate from `#10`'s novel-situation transfer questions in [docs/learning-check.md](learning-check.md), and every numeric or historical claim is checked against `src/CARDS.TXT` and [docs/history.md](history.md) by `tools/test_class_comparison.mjs`:

| Era | Year | Card | Recall Prompt Focus | Exposure Channel |
|---:|---:|---|---|---|
| 1 | 1978 | `H02` | XMODEM receiver reply (`NAK`) requesting resend of a damaged 128-byte block | Purchase card |
| 2 | 1984 | `H08` | ITU-T V.42 (`11/88`) moving error checks and frame retransmission into modem hardware | Purchase card |
| 3 | 1988 | `H07` | ITU-T V.32 (`9600` bit/s full duplex) cutting a `2000`-char transfer from `67` s to about `2` s | Era and purchase card |
| 4 | 1993 | `H10` | CERN (`30` April `1993`) placing its client, server and code library in the public domain | Era card |
| 5 | 1998 | `H12` | ITU-T V.90 (`09/98`) pairing up to `56K` downstream with `33.6K` upstream | Era and purchase card |

Before and after class, run three offline commands (no student names, initials, or per-student rows):

```bash
# 1. Print a spoiler-free tally sheet for the period's chalkboard seed
#    (append --with-key for the teacher answer key; includes matching #31 warmup pairs)
node tools/class_comparison.mjs --tally-sheet --seed 1978

# 2. Generate a schema-valid, aggregate-only JSON template for one class period
node tools/class_comparison.mjs --template --seed 1978 --class-id period-1-even --runs 24 > period-1-even.json

# 3. After pairing at least one even and one odd period, validate and format a docs/playtests.md row
node tools/class_comparison.mjs --evaluate period-1-even.json period-2-odd.json
node tools/class_comparison.mjs --evaluate period-1-even.json period-2-odd.json --playtest-row --date YYYY-MM-DD --version vX.Y
```

`--evaluate` fails closed on personal keys or email-like strings (`privacy_violation`), silently dropped runs (`dropped_run_violation`), unseen cards declared recalled (`unseen_recall_violation`), impossible exposure counts (`shownCount > reachedCount`, `offeredCount > reachedCount`, or `offeredCount > 0` in Era 5, which has no shop), and malformed JSON. `--playtest-row` refuses synthetic host fixtures so only live classroom totals can be formatted for [docs/playtests.md](playtests.md).

