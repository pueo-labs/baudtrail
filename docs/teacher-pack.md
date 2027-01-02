# Teacher Pack: Replayable Route Dilemmas with One Decisive Clue

Source build ID: `56fc9f37` (first 8 hex digits of SHA-256 over unmodified `src/`).

Each pair hands two classroom groups the exact same chalkboard seed, role, leg, forecast, PRNG stream (`SN`), hidden score (`SC`), spare-floppy flag (`FS`), and every HUD readout except **one student-visible clue**. That single clue switches the best route (`1`, `2`, or `3`) with no tie and imposes a measurable cost in quarters, minutes, or survival on the counterfactual. A student can read the route screen and explain why the best call changed before seeing the outcome.

No Applesoft source, DOS 3.3 data file, lab card, scoring rule, or floppy disk image was modified for this pack. Every pair below is replayed and verified from scratch on unmodified `src/BAUDTRAIL.bas` via pinned `jsbasic` (`node tools/test_teacher_pack.mjs`).

## How to run a pair in class (10 to 15 minutes)

1. Split the class into Group A and Group B on `baudtrail-play.html` or Apple IIe floppies.
2. **In `baudtrail-play.html` (one-click offline replay):** Activate the `Challenge` button in the toolbar, pick the pair number and Group A or Group B from the spoiler-free Teacher Pack selector (or paste any `BT1-...` Challenge ID / open a local link with `#challenge=<Challenge ID>`), and press Load. The player verifies the source build ID, replays unmodified `src/BAUDTRAIL.bas` on an isolated practice disk (leaving the student's logbook, saves, and `DILEMMA` edits untouched), and freezes at `CHOOSE ROUTE (1-3/?):`. On real Apple IIe floppies, follow the manual step list below on Mode `3` (Fast Lab) or Mode `1` (Lab Period, pressing Return on the lo-res map screen).
3. Freeze before anyone presses `1`, `2`, or `3`. Have Group A and Group B read their top HUD lines aloud to spot the **single clue** that differs.
4. Ask both groups to predict which route wins and why before committing, then play out the rest of the run (or compare against the verified counterfactual table below).

**CLI teacher helpers:**

- Print a spoiler-free student handout for any pair (no clue name, no best route, no counterfactual table): `node tools/teacher_pack.mjs --handout 1` (append `--with-key` for the teacher answer key).
- Verify any two Challenge IDs directly against unmodified `src/BAUDTRAIL.bas`: `node tools/teacher_pack.mjs --verify-pair <ChallengeA> <ChallengeB>`.

## Continuation rule and verification protocol

- **Same PRNG stream at the junction:** Both checkpoints start from the same 4-digit seed and make the exact same number of Lehmer PRNG draws (`SN = (SN * 75 + 74) mod 65537`), verified directly from `BAUDTRAIL.bas`'s own `BTSAVE4` save record (`SAVE1.TXT`).
- **Deterministic counterfactual continuation:** After picking route `1`, `2`, or `3` at the junction, all three branches follow the existing `tools/test_balance.mjs` adaptive route, block-resend (`1`), fading-carrier (`risk < 33%` hold else retrain), event (`1`), and hub (`3->R` if damaged else `2`) policy, with post-junction shop fixed to `[0]` so gear and quarter clues at the junction are never distorted by later bot purchases.
- **Post-junction RNG invariance:** Even after matching `SN` at the junction, every kept pair is re-tested in unmodified `src/BAUDTRAIL.bas` via `SAVE1.TXT` resume across 25 independent post-junction `SN` streams that produce the same visible Forecast. A pair is kept only if the best-route switch holds in at least 80% of decisive streams (minimum 15 decisive streams) on both sides.

## Search rejection counts and measured preparation time

Deterministic search over 20 seeds x 3 roles (Legs 2 through 5) evaluated 691,219 candidate pairs:

| Filter stage | Count | Reason |
|---|---:|---|
| Total candidate pairs evaluated | 691,219 | Prefix pairs reaching the same seed, role, mode, leg and forecast |
| Rejected: multi-clue diff | 5,445 | More than one student-visible clue changed on screen |
| Rejected: hidden state diff | 389,109 | Hidden variable mismatch (`SN`, `SC`, `FS`) or zero visible diffs |
| Rejected: tie or no winner | 232,370 | Tied top routes or no route finishes cleanly |
| Rejected: same decision | 56,263 | Best route did not switch between Group A and Group B |
| Rejected: no measurable cost | 587 | Counterfactual did not lose survival, quarters, or minutes |
| Rejected: non-monotonic clue | 1,548 | Switch direction did not match the clue's visible game rule |
| Rejected: RNG-only flip | 5,705 | Switch collapsed across 25 independent post-junction `SN` streams |
| Rejected: repeated decision | 129 | Duplicate `(clue, leg, forecast, route pair, seed)` signature |
| Unique verified candidates kept | 63 | Passed all exact-state, cost, causal, and RNG-invariance gates |
| Selected for this teacher pack | 10 | Hand-checked lead pair plus 9 diverse verified pairs |

**Measured automated prep time vs manual baseline:**

- Automated Node search across 20 seeds: **12.05 s**
- Full Applesoft replay + 25-stream RNG-invariance verification of all 10 pairs on pinned `jsbasic`: **49.53 s**
- Total measured wall-clock time for 10 verified pairs: **61.58 s** (measured rate: 9.7 verified pairs/min, well above the Issue #31 target of 10 distinct replayable pairs per hour of teacher preparation vs roughly 1 manual hand-constructed pair per hour).
- Note: this measures preparation effort only. Whether students learn more from paired dilemmas still requires classroom testing under [docs/learning-check.md](learning-check.md) (Issue #10).

## Pair index

| # | Lead | Seed | Role | Leg | Forecast | Decisive Clue | Group A -> Best | Group B -> Best | RNG Invariance (A / B) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Hand-checked lead | `1978` | Editor | 3/5 | Peak Busy | Quarters (QT) | 6 QT -> [2] | 12 QT -> [1] | 18/18 (100%) / 22/25 (88%) |
| 2 |  | `1998` | Wirehead | 5/5 | Clear | Minutes (MN) | 5 MN -> [3] | 9 MN -> [2] | 23/23 (100%) / 25/25 (100%) |
| 3 |  | `1998` | Wirehead | 5/5 | Clear | Modem Speed (MDM) | 300 AC -> [3] | 9600 V32 -> [2] | 23/23 (100%) / 24/25 (96%) |
| 4 |  | `1234` | Wirehead | 5/5 | Clear | V.42/42bis Error Control ([V4]) | no [V4] -> [3] | [V4] owned -> [2] | 17/17 (100%) / 23/25 (92%) |
| 5 |  | `1984` | Night Owl | 5/5 | Peak Busy | XMODEM Protocol ([XM]) | no [XM] -> [3] | [XM] owned -> [2] | 19/20 (95%) / 20/25 (80%) |
| 6 |  | `3456` | Editor | 5/5 | Peak Busy | Hayes Auto-Redial ([AT]) | no [AT] -> [2] | [AT] owned -> [1] | 22/25 (88%) / 20/25 (80%) |
| 7 |  | `1984` | Editor | 5/5 | Peak Busy | Quarters (QT) | 4 QT -> [2] | 5 QT -> [3] | 25/25 (100%) / 20/25 (80%) |
| 8 |  | `1993` | Wirehead | 4/5 | Copper Storm | Minutes (MN) | 8 MN -> [1] | 14 MN -> [2] | 19/20 (95%) / 24/25 (96%) |
| 9 |  | `1988` | Night Owl | 4/5 | Copper Storm | Quarters (QT) | 2 QT -> [2] | 6 QT -> [1] | 25/25 (100%) / 24/25 (96%) |
| 10 |  | `1978` | Wirehead | 4/5 | Clear | XMODEM Protocol ([XM]) | no [XM] -> [1] | [XM] owned -> [2] | 24/24 (100%) / 23/24 (96%) |

## Pair 1 (Hand-Checked Lead Pair): Quarters (QT) on Leg 3 (Seed 1978)

- **Challenge A:** `BT1-56fc9f37-S1978-R2-M3-L3:1.R1.B1.E2.H2.S3/2.R1.B1.E2.H2.S25`
- **Challenge B:** `BT1-56fc9f37-S1978-R2-M3-L3:1.R1.B1.E2.H2.S3/2.R2.B1.E2.H2.S25`
- **Single visible clue:** `qt` (Quarters (QT)): Group A = **6 QT** vs Group B = **12 QT**
- **Verified identical state:** Seed `1978`, Role `2` (Editor), Mode `3`, Leg `3/5`, Forecast `PEAK TRAFFIC (HIGH BUSY)`, PRNG `SN=48643` (pre-forecast `33853`), hidden score `SC=475`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[2] NIGHT RELAY WITH ERROR CHECK** | Group B -> **[1] DIRECT TRUNK BURST CALL**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [2] over [1] on **18/18** decisive streams (100%); Group B prefers [1] over [2] on **22/25** decisive streams (88%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:6 MN:13 PT:6 COPY:100% SD:1978` | `QT:12 MN:13 PT:6 COPY:100% SD:1978` |
| Gear | `MDM:1200 AT GR:[AT][70][V4] STRK:2` | `MDM:1200 AT GR:[AT][70][V4] STRK:2` |
| Route [1] | DIRECT TRUNK BURST CALL: 7QT 2M NOISE:60% BUSY:70% [!LOW] | DIRECT TRUNK BURST CALL: 7QT 2M NOISE:60% BUSY:70% |
| Route [2] | NIGHT RELAY WITH ERROR CHECK: 3QT 6M NOISE:40% | NIGHT RELAY WITH ERROR CHECK: 3QT 6M NOISE:40% |
| Route [3] | REGIONAL PACKET GATEWAY: 5QT 4M NOISE:25% | REGIONAL PACKET GATEWAY: 5QT 4M NOISE:25% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[2] (best)** | WIN (SCORE 2987, 18QT 1M 8PT 100% COPY) | Baseline winner |
| Group A | [1] (Group B's call) | CARRIER LOST on Leg 3 (JAR OF QUARTERS HIT ZERO!; LEG END -1QT 12M 6PT 100%) | Loses run on Leg 3 (JAR OF QUARTERS HIT ZERO!; -1QT 12M at failure vs 18QT 1M on win) |
| Group B | **[1] (best)** | WIN (SCORE 3187, 22QT 4M 8PT 100% COPY) | Baseline winner |
| Group B | [2] (Group A's call) | WIN (SCORE 3175, 24QT 1M 8PT 100% COPY) | Still finishes, but loses 3 MN, 12 SCORE (keeps 2 more QT) |

**Why the best call changed:** Both groups face the exact same leg, forecast, clock (13M) and gear, but Group A has 6 QT while Group B has 12 QT. Route [1] (DIRECT TRUNK BURST CALL, 7QT 2M) shows [!LOW] and runs Group A out of quarters immediately, so Group A must take cheaper Route [2] (NIGHT RELAY WITH ERROR CHECK, 3QT 6M). Group B can afford Route [1] and converts the spare quarters into saved time and a higher finish.

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1978`, Role `2` (Editor), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [3] *70 then [0], Continue [C].
- Leg 2: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [2] HAYES 1200, [5] V.42/42BIS then [0], Continue [C].
- Stop at Leg 3 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1978`, Role `2` (Editor), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [3] *70 then [0], Continue [C].
- Leg 2: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [2] HAYES 1200, [5] V.42/42BIS then [0], Continue [C].
- Stop at Leg 3 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 2: Minutes (MN) on Leg 5 (Seed 1998)

- **Challenge A:** `BT1-56fc9f37-S1998-R1-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E2.H2.S5/3.R2.B1.E1.H2.S0/4.R2.B1.E2.H1.S4`
- **Challenge B:** `BT1-56fc9f37-S1998-R1-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E2.H2.S5/3.R2.B1.E1.H2.S4/4.R3.B1.E2.H1.S0`
- **Single visible clue:** `mn` (Minutes (MN)): Group A = **5 MN** vs Group B = **9 MN**
- **Verified identical state:** Seed `1998`, Role `1` (Wirehead), Mode `3`, Leg `5/5`, Forecast `CLEAR SKIES (-10% NOISE)`, PRNG `SN=2742` (pre-forecast `53339`), hidden score `SC=843`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[3] REGIONAL BACKUP POP** | Group B -> **[2] DIGITAL TRUNK ISP NUMBER**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [3] over [2] on **23/23** decisive streams (100%); Group B prefers [2] over [3] on **25/25** decisive streams (100%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:7 MN:5 PT:8 COPY:76% SD:1998` | `QT:7 MN:9 PT:8 COPY:76% SD:1998` |
| Gear | `MDM:9600 V32 GR:[V4] STRK:2` | `MDM:9600 V32 GR:[V4] STRK:2` |
| Route [1] | DIRECT COASTAL ISP DIAL-IN: 7QT 1M NOISE:30% BUSY:45% | DIRECT COASTAL ISP DIAL-IN: 7QT 1M NOISE:30% BUSY:45% |
| Route [2] | DIGITAL TRUNK ISP NUMBER: 3QT 4M NOISE:10% | DIGITAL TRUNK ISP NUMBER: 3QT 4M NOISE:10% |
| Route [3] | REGIONAL BACKUP POP: 5QT 2M NOISE:10% | REGIONAL BACKUP POP: 5QT 2M NOISE:10% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[3] (best)** | WIN (SCORE 1836, 5QT 0M 11PT 88% COPY) | Baseline winner |
| Group A | [2] (Group B's call) | CARRIER LOST on Leg 5 (THE 40-MINUTE LAB BELL RANG!; LEG END 3QT -2M 11PT 88%) | Loses run on Leg 5 (THE 40-MINUTE LAB BELL RANG!; 3QT -2M at failure vs 5QT 0M on win) |
| Group B | **[2] (best)** | WIN (SCORE 1926, 7QT 2M 11PT 88% COPY) | Baseline winner |
| Group B | [3] (Group A's call) | WIN (SCORE 1916, 5QT 4M 11PT 88% COPY) | Still finishes, but loses 2 QT, 10 SCORE (keeps 2 more MN) |

**Why the best call changed:** Both groups have the exact same quarters (7QT), forecast and gear, but Group A has only 5 minutes left while Group B has 9 minutes. On Group A's tight clock, slow Route [2] (DIGITAL TRUNK ISP NUMBER, 4M) risks hitting the 40-minute bell, forcing Group A onto faster Route [3] (REGIONAL BACKUP POP, 2M). Group B's extra 4 minutes let it afford the slower, cheaper Route [2] (3QT vs 5QT) and keep more quarters.

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1998`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 4: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [1], Shop buy [4] V.32 9600 then [0], Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1998`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [4] V.32 9600 then [0], Continue [C].
- Leg 4: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [1], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 3: Modem Speed (MDM) on Leg 5 (Seed 1998)

- **Challenge A:** `BT1-56fc9f37-S1998-R1-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E2.H2.S5/3.R2.B1.E1.H2.S0/4.R1.B1.E2.H1.S0`
- **Challenge B:** `BT1-56fc9f37-S1998-R1-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E2.H2.S5/3.R2.B1.E1.H2.S4/4.R2.B1.E2.H1.S0`
- **Single visible clue:** `md` (Modem Speed (MDM)): Group A = **300 AC** vs Group B = **9600 V32**
- **Verified identical state:** Seed `1998`, Role `1` (Wirehead), Mode `3`, Leg `5/5`, Forecast `CLEAR SKIES (-10% NOISE)`, PRNG `SN=2742` (pre-forecast `53339`), hidden score `SC=843`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[3] REGIONAL BACKUP POP** | Group B -> **[2] DIGITAL TRUNK ISP NUMBER**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [3] over [2] on **23/23** decisive streams (100%); Group B prefers [2] over [3] on **24/25** decisive streams (96%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:8 MN:8 PT:8 COPY:76% SD:1998` | `QT:8 MN:8 PT:8 COPY:76% SD:1998` |
| Gear | `MDM:300 AC GR:[V4] STRK:2` | `MDM:9600 V32 GR:[V4] STRK:2` |
| Route [1] | DIRECT COASTAL ISP DIAL-IN: 8QT 4M NOISE:30% BUSY:45% | DIRECT COASTAL ISP DIAL-IN: 7QT 1M NOISE:30% BUSY:45% |
| Route [2] | DIGITAL TRUNK ISP NUMBER: 4QT 7M NOISE:10% | DIGITAL TRUNK ISP NUMBER: 3QT 4M NOISE:10% |
| Route [3] | REGIONAL BACKUP POP: 6QT 5M NOISE:10% | REGIONAL BACKUP POP: 5QT 2M NOISE:10% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[3] (best)** | WIN (SCORE 1836, 5QT 0M 11PT 88% COPY) | Baseline winner |
| Group A | [2] (Group B's call) | CARRIER LOST on Leg 5 (THE 40-MINUTE LAB BELL RANG!; LEG END 3QT -2M 11PT 88%) | Loses run on Leg 5 (THE 40-MINUTE LAB BELL RANG!; 3QT -2M at failure vs 5QT 0M on win) |
| Group B | **[2] (best)** | WIN (SCORE 1931, 8QT 1M 11PT 88% COPY) | Baseline winner |
| Group B | [3] (Group A's call) | WIN (SCORE 1921, 6QT 3M 11PT 88% COPY) | Still finishes, but loses 2 QT, 10 SCORE (keeps 2 more MN) |

**Why the best call changed:** The HUD shows the only difference: Group A runs 300 AC (+1QT +3M modem share) while Group B runs 9600 V32 (+0QT +0M modem share). That extra modem time pushes Route [2] (DIGITAL TRUNK ISP NUMBER) to 7M for Group A (hitting the bell), forcing Group A onto faster Route [3] (6QT 5M). Group B's faster modem lowers Route [2] to 3QT 4M, making the cheaper route safe and saving quarters.

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1998`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 4: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [1], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1998`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [4] V.32 9600 then [0], Continue [C].
- Leg 4: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [1], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 4: V.42/42bis Error Control ([V4]) on Leg 5 (Seed 1234)

- **Challenge A:** `BT1-56fc9f37-S1234-R1-M3-L5:1.R2.B1.E1.H2.S0/2.R3.B1.E1.H2.S4/3.R3.B1.E2.H3R.S6/4.R1.B1.E2.H3R.S0`
- **Challenge B:** `BT1-56fc9f37-S1234-R1-M3-L5:1.R2.B1.E1.H2.S0/2.R3.B1.E1.H2.S4/3.R3.B1.E2.H3R.S6/4.R3.B1.E2.H3R.S5`
- **Single visible clue:** `v4` (V.42/42bis Error Control ([V4])): Group A = **no [V4]** vs Group B = **[V4] owned**
- **Verified identical state:** Seed `1234`, Role `1` (Wirehead), Mode `3`, Leg `5/5`, Forecast `CLEAR SKIES (-10% NOISE)`, PRNG `SN=47439` (pre-forecast `48692`), hidden score `SC=1024`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[3] REGIONAL BACKUP POP** | Group B -> **[2] DIGITAL TRUNK ISP NUMBER**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [3] over [2] on **17/17** decisive streams (100%); Group B prefers [2] over [3] on **23/25** decisive streams (92%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:10 MN:5 PT:13 COPY:100% SD:1234` | `QT:10 MN:5 PT:13 COPY:100% SD:1234` |
| Gear | `MDM:28.8 V34 GR:[NONE] STRK:4` | `MDM:28.8 V34 GR:[V4] STRK:4` |
| Route [1] | DIRECT COASTAL ISP DIAL-IN: 7QT 2M NOISE:30% BUSY:45% | DIRECT COASTAL ISP DIAL-IN: 7QT 1M NOISE:30% BUSY:45% |
| Route [2] | DIGITAL TRUNK ISP NUMBER: 3QT 5M NOISE:10% | DIGITAL TRUNK ISP NUMBER: 3QT 4M NOISE:10% |
| Route [3] | REGIONAL BACKUP POP: 5QT 3M NOISE:10% | REGIONAL BACKUP POP: 5QT 2M NOISE:10% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[3] (best)** | WIN (SCORE 2354, 13QT 1M 14PT 100% COPY) | Baseline winner |
| Group A | [2] (Group B's call) | CARRIER LOST on Leg 5 (THE 40-MINUTE LAB BELL RANG!; LEG END 7QT -1M 14PT 100%) | Loses run on Leg 5 (THE 40-MINUTE LAB BELL RANG!; 7QT -1M at failure vs 13QT 1M on win) |
| Group B | **[2] (best)** | WIN (SCORE 2384, 15QT 0M 14PT 100% COPY) | Baseline winner |
| Group B | [3] (Group A's call) | WIN (SCORE 2374, 13QT 2M 14PT 100% COPY) | Still finishes, but loses 2 QT, 10 SCORE (keeps 2 more MN) |

**Why the best call changed:** Group A lacks V.42/42bis while Group B shows [V4] on the HUD. V.42 drops modem overhead from 1M to 0M and auto-fixes static blocks at no time cost. Without [V4], Route [2] (DIGITAL TRUNK ISP NUMBER, 5M, 10% noise) burns minutes on overhead and resends and hits the bell, so Group A must take lower-noise, quicker Route [3] (5QT 3M). With [V4], Group B rides the cheaper Route [2] (3QT 4M) cleanly and saves quarters.

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1234`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [4] V.32 9600 then [0], Continue [C].
- Leg 3: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [3] then [R], Shop buy [6] V.34 28.8K then [0], Continue [C].
- Leg 4: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [3] then [R], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1234`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [4] V.32 9600 then [0], Continue [C].
- Leg 3: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [3] then [R], Shop buy [6] V.34 28.8K then [0], Continue [C].
- Leg 4: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [3] then [R], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 5: XMODEM Protocol ([XM]) on Leg 5 (Seed 1984)

- **Challenge A:** `BT1-56fc9f37-S1984-R3-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E1.H2.S5/3.R1.B1.E2.H2.S0/4.R3.B1.E1.H3R.S0`
- **Challenge B:** `BT1-56fc9f37-S1984-R3-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E1.H2.S5/3.R1.B1.E2.H2.S1/4.R2.B1.E1.H3R.S0`
- **Single visible clue:** `xm` (XMODEM Protocol ([XM])): Group A = **no [XM]** vs Group B = **[XM] owned**
- **Verified identical state:** Seed `1984`, Role `3` (Night Owl), Mode `3`, Leg `5/5`, Forecast `PEAK TRAFFIC (HIGH BUSY)`, PRNG `SN=7507` (pre-forecast `35926`), hidden score `SC=798`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[3] REGIONAL BACKUP POP** | Group B -> **[2] DIGITAL TRUNK ISP NUMBER**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [3] over [2] on **19/20** decisive streams (95%); Group B prefers [2] over [3] on **20/25** decisive streams (80%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:6 MN:9 PT:6 COPY:79% SD:1984` | `QT:6 MN:9 PT:6 COPY:79% SD:1984` |
| Gear | `MDM:300 AC GR:[V4] STRK:2` | `MDM:300 AC GR:[XM][V4] STRK:2` |
| Route [1] | DIRECT COASTAL ISP DIAL-IN: 8QT 4M NOISE:55% BUSY:70% [!LOW] | DIRECT COASTAL ISP DIAL-IN: 8QT 4M NOISE:55% BUSY:70% [!LOW] |
| Route [2] | DIGITAL TRUNK ISP NUMBER: 3QT 7M NOISE:35% | DIGITAL TRUNK ISP NUMBER: 3QT 7M NOISE:35% |
| Route [3] | REGIONAL BACKUP POP: 6QT 5M NOISE:25% | REGIONAL BACKUP POP: 6QT 5M NOISE:25% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[3] (best)** | WIN (SCORE 1727, 6QT 2M 6PT 79% COPY) | Baseline winner |
| Group A | [2] (Group B's call) | CARRIER LOST on Leg 5 (THE 40-MINUTE LAB BELL RANG!; LEG END 1QT -1M 6PT 94%) | Loses run on Leg 5 (THE 40-MINUTE LAB BELL RANG!; 1QT -1M at failure vs 6QT 2M on win) |
| Group B | **[2] (best)** | WIN (SCORE 1827, 8QT 0M 6PT 94% COPY) | Baseline winner |
| Group B | [3] (Group A's call) | WIN (SCORE 1699, 4QT 1M 6PT 86% COPY) | Still finishes, but loses 4 QT, 128 SCORE (keeps 1 more MN) |

**Why the best call changed:** Group A has no XMODEM while Group B shows [XM] on the HUD, and both arrive with 79% copy integrity. Without XMODEM, every static or hub block repair costs 2M and 1QT instead of 1M and 0QT. That extra repair time makes slow Route [2] (DIGITAL TRUNK ISP NUMBER, 7M) run out of minutes for Group A, so Group A must pick faster Route [3] (6QT 5M). With [XM], Group B absorbs the repair cheaply and saves quarters on Route [2] (3QT).

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1984`, Role `3` (Night Owl), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 4: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [3] then [R], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1984`, Role `3` (Night Owl), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [1] XMODEM then [0], Continue [C].
- Leg 4: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [3] then [R], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 6: Hayes Auto-Redial ([AT]) on Leg 5 (Seed 3456)

- **Challenge A:** `BT1-56fc9f37-S3456-R2-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E1.H2.S5/3.R1.B1.E2.H2.S0/4.R2.B1.E1.H2.S4`
- **Challenge B:** `BT1-56fc9f37-S3456-R2-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E1.H2.S5/3.R1.B1.E1.H2.S24/4.R3.B1.E1.H2.S0`
- **Single visible clue:** `hy` (Hayes Auto-Redial ([AT])): Group A = **no [AT]** vs Group B = **[AT] owned**
- **Verified identical state:** Seed `3456`, Role `2` (Editor), Mode `3`, Leg `5/5`, Forecast `PEAK TRAFFIC (HIGH BUSY)`, PRNG `SN=2710` (pre-forecast `41105`), hidden score `SC=776`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[2] DIGITAL TRUNK ISP NUMBER** | Group B -> **[1] DIRECT COASTAL ISP DIAL-IN**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [2] over [1] on **22/25** decisive streams (88%); Group B prefers [1] over [2] on **20/25** decisive streams (80%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:7 MN:7 PT:5 COPY:72% SD:3456` | `QT:7 MN:7 PT:5 COPY:72% SD:3456` |
| Gear | `MDM:9600 V32 GR:[V4] STRK:2` | `MDM:9600 V32 GR:[AT][V4] STRK:2` |
| Route [1] | DIRECT COASTAL ISP DIAL-IN: 7QT 1M NOISE:55% BUSY:70% | DIRECT COASTAL ISP DIAL-IN: 7QT 1M NOISE:55% BUSY:70% |
| Route [2] | DIGITAL TRUNK ISP NUMBER: 3QT 4M NOISE:35% | DIGITAL TRUNK ISP NUMBER: 3QT 4M NOISE:35% |
| Route [3] | REGIONAL BACKUP POP: 5QT 2M NOISE:25% | REGIONAL BACKUP POP: 5QT 2M NOISE:25% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[2] (best)** | WIN (SCORE 1705, 7QT 0M 5PT 84% COPY) | Baseline winner |
| Group A | [1] (Group B's call) | WIN (SCORE 1648, 6QT 2M 3PT 77% COPY) | Still finishes, but loses 1 QT, 57 SCORE (keeps 2 more MN) |
| Group B | **[1] (best)** | WIN (SCORE 1718, 6QT 4M 5PT 77% COPY) | Baseline winner |
| Group B | [2] (Group A's call) | WIN (SCORE 1705, 7QT 0M 5PT 84% COPY) | Still finishes, but loses 4 MN, 13 SCORE (keeps 1 more QT) |

**Why the best call changed:** Forecast is PEAK TRAFFIC (HIGH BUSY), putting 70% BUSY risk on Route [1] (DIRECT COASTAL ISP DIAL-IN). Group A has no Hayes [AT] auto-redial, so a busy signal burns 3 minutes and 2 patience manually, making Route [2] (DIGITAL TRUNK ISP NUMBER, 0% busy) the safer, stronger call. Group B owns [AT], cutting any busy redial to 1 minute and 0 patience, so fast Route [1] (1M) wins on speed and final score.

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `3456`, Role `2` (Editor), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 4: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [4] V.32 9600 then [0], Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `3456`, Role `2` (Editor), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [2] HAYES 1200, [4] V.32 9600 then [0], Continue [C].
- Leg 4: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 7: Quarters (QT) on Leg 5 (Seed 1984)

- **Challenge A:** `BT1-56fc9f37-S1984-R2-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E1.H2.S5/3.R1.B1.E2.H2.S2/4.R2.B1.E1.H1.S4`
- **Challenge B:** `BT1-56fc9f37-S1984-R2-M3-L5:1.R1.B1.E1.H2.S0/2.R1.B2.E1.H2.S5/3.R1.B1.E1.H2.S24/4.R1.B1.E1.H1.S0`
- **Single visible clue:** `qt` (Quarters (QT)): Group A = **4 QT** vs Group B = **5 QT**
- **Verified identical state:** Seed `1984`, Role `2` (Editor), Mode `3`, Leg `5/5`, Forecast `PEAK TRAFFIC (HIGH BUSY)`, PRNG `SN=7507` (pre-forecast `35926`), hidden score `SC=841`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[2] DIGITAL TRUNK ISP NUMBER** | Group B -> **[3] REGIONAL BACKUP POP**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [2] over [3] on **25/25** decisive streams (100%); Group B prefers [3] over [2] on **20/25** decisive streams (80%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:4 MN:8 PT:7 COPY:72% SD:1984` | `QT:5 MN:8 PT:7 COPY:72% SD:1984` |
| Gear | `MDM:9600 V32 GR:[AT][V4] STRK:2` | `MDM:9600 V32 GR:[AT][V4] STRK:2` |
| Route [1] | DIRECT COASTAL ISP DIAL-IN: 7QT 1M NOISE:55% BUSY:70% [!LOW] | DIRECT COASTAL ISP DIAL-IN: 7QT 1M NOISE:55% BUSY:70% [!LOW] |
| Route [2] | DIGITAL TRUNK ISP NUMBER: 3QT 4M NOISE:35% | DIGITAL TRUNK ISP NUMBER: 3QT 4M NOISE:35% |
| Route [3] | REGIONAL BACKUP POP: 5QT 2M NOISE:25% [!LOW] | REGIONAL BACKUP POP: 5QT 2M NOISE:25% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[2] (best)** | WIN (SCORE 1811, 6QT 3M 7PT 80% COPY) | Baseline winner |
| Group A | [3] (Group B's call) | CARRIER LOST on Leg 5 (JAR OF QUARTERS HIT ZERO!; LEG END -1QT 6M 7PT 72%) | Loses run on Leg 5 (JAR OF QUARTERS HIT ZERO!; -1QT 6M at failure vs 6QT 3M on win) |
| Group B | **[3] (best)** | WIN (SCORE 1783, 6QT 4M 7PT 72% COPY) | Baseline winner |
| Group B | [2] (Group A's call) | WIN (SCORE 1763, 4QT 1M 7PT 87% COPY) | Still finishes, but loses 2 QT, 3 MN, 20 SCORE |

**Why the best call changed:** Both groups face the exact same leg, forecast, clock (8M) and gear, but Group A has 4 QT while Group B has 5 QT. Route [3] (REGIONAL BACKUP POP, 5QT 2M) shows [!LOW] and runs Group A out of quarters immediately, so Group A must take cheaper Route [2] (DIGITAL TRUNK ISP NUMBER, 3QT 4M). Group B can afford Route [3] and converts the spare quarters into saved time and a higher finish.

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1984`, Role `2` (Editor), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [2] HAYES 1200 then [0], Continue [C].
- Leg 4: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [1], Shop buy [4] V.32 9600 then [0], Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1984`, Role `2` (Editor), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [2] HAYES 1200, [4] V.32 9600 then [0], Continue [C].
- Leg 4: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [1], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 5 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 8: Minutes (MN) on Leg 4 (Seed 1993)

- **Challenge A:** `BT1-56fc9f37-S1993-R1-M3-L4:1.R2.B1.E2.H3R.S3/2.R3.B1.E1.H2.S5/3.R3.B1.E2.H3R.S2`
- **Challenge B:** `BT1-56fc9f37-S1993-R1-M3-L4:1.R2.B1.E2.H3R.S3/2.R3.B1.E1.H2.S5/3.R1.B1.E1.H2.S2`
- **Single visible clue:** `mn` (Minutes (MN)): Group A = **8 MN** vs Group B = **14 MN**
- **Verified identical state:** Seed `1993`, Role `1` (Wirehead), Mode `3`, Leg `4/5`, Forecast `COPPER STORM (+15% NOISE)`, PRNG `SN=11223` (pre-forecast `63938`), hidden score `SC=743`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[1] DIRECT DIAL TO CAMPUS SERVER** | Group B -> **[2] OFF-PEAK UNIVERSITY RELAY**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [1] over [2] on **19/20** decisive streams (95%); Group B prefers [2] over [1] on **24/25** decisive streams (96%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:7 MN:8 PT:14 COPY:100% SD:1993` | `QT:7 MN:14 PT:14 COPY:100% SD:1993` |
| Gear | `MDM:1200 AT GR:[AT][70][V4] STRK:3` | `MDM:1200 AT GR:[AT][70][V4] STRK:3` |
| Route [1] | DIRECT DIAL TO CAMPUS SERVER: 6QT 2M NOISE:50% BUSY:45% | DIRECT DIAL TO CAMPUS SERVER: 6QT 2M NOISE:50% BUSY:45% |
| Route [2] | OFF-PEAK UNIVERSITY RELAY: 3QT 5M NOISE:35% | OFF-PEAK UNIVERSITY RELAY: 3QT 5M NOISE:35% |
| Route [3] | LOCAL LIBRARY SLIP GATEWAY: 4QT 4M NOISE:25% | LOCAL LIBRARY SLIP GATEWAY: 4QT 4M NOISE:25% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[1] (best)** | WIN (SCORE 2343, 11QT 1M 17PT 100% COPY) | Baseline winner |
| Group A | [2] (Group B's call) | CARRIER LOST on Leg 5 (THE 40-MINUTE LAB BELL RANG!; LEG END 5QT -1M 16PT 100%) | Loses run on Leg 5 (THE 40-MINUTE LAB BELL RANG!; 5QT -1M at failure vs 11QT 1M on win) |
| Group B | **[2] (best)** | WIN (SCORE 2488, 16QT 2M 17PT 100% COPY) | Baseline winner |
| Group B | [1] (Group A's call) | WIN (SCORE 2473, 13QT 5M 17PT 100% COPY) | Still finishes, but loses 3 QT, 15 SCORE (keeps 3 more MN) |

**Why the best call changed:** Both groups have the exact same quarters (7QT), forecast and gear, but Group A has only 8 minutes left while Group B has 14 minutes. On Group A's tight clock, slow Route [2] (OFF-PEAK UNIVERSITY RELAY, 5M) risks hitting the 40-minute bell, forcing Group A onto faster Route [1] (DIRECT DIAL TO CAMPUS SERVER, 2M). Group B's extra 6 minutes let it afford the slower, cheaper Route [2] (3QT vs 6QT) and keep more quarters.

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1993`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [3] then [R], Shop buy [3] *70 then [0], Continue [C].
- Leg 2: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [3] then [R], Shop buy [2] HAYES 1200 then [0], Continue [C].
- Stop at Leg 4 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1993`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [3] then [R], Shop buy [3] *70 then [0], Continue [C].
- Leg 2: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [2] HAYES 1200 then [0], Continue [C].
- Stop at Leg 4 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 9: Quarters (QT) on Leg 4 (Seed 1988)

- **Challenge A:** `BT1-56fc9f37-S1988-R3-M3-L4:1.R1.B1.E1.H2.S0/2.R1.B2.E2.H2.S5/3.R3.B1.E2.H2.S2`
- **Challenge B:** `BT1-56fc9f37-S1988-R3-M3-L4:1.R1.B1.E1.H2.S0/2.R1.B2.E2.H2.S25/3.R2.B1.E2.H2.S0`
- **Single visible clue:** `qt` (Quarters (QT)): Group A = **2 QT** vs Group B = **6 QT**
- **Verified identical state:** Seed `1988`, Role `3` (Night Owl), Mode `3`, Leg `4/5`, Forecast `COPPER STORM (+15% NOISE)`, PRNG `SN=57350` (pre-forecast `24357`), hidden score `SC=481`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[2] OFF-PEAK UNIVERSITY RELAY** | Group B -> **[1] DIRECT DIAL TO CAMPUS SERVER**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [2] over [1] on **25/25** decisive streams (100%); Group B prefers [1] over [2] on **24/25** decisive streams (96%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:2 MN:20 PT:4 COPY:43% SD:1988` | `QT:6 MN:20 PT:4 COPY:43% SD:1988` |
| Gear | `MDM:1200 AT GR:[AT][V4] STRK:1` | `MDM:1200 AT GR:[AT][V4] STRK:1` |
| Route [1] | DIRECT DIAL TO CAMPUS SERVER: 6QT 2M NOISE:65% BUSY:45% [!LOW] | DIRECT DIAL TO CAMPUS SERVER: 6QT 2M NOISE:65% BUSY:45% |
| Route [2] | OFF-PEAK UNIVERSITY RELAY: 2QT 5M NOISE:50% | OFF-PEAK UNIVERSITY RELAY: 2QT 5M NOISE:50% |
| Route [3] | LOCAL LIBRARY SLIP GATEWAY: 4QT 4M NOISE:40% [!LOW] | LOCAL LIBRARY SLIP GATEWAY: 4QT 4M NOISE:40% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[2] (best)** | WIN (SCORE 1502, 4QT 6M 4PT 58% COPY) | Baseline winner |
| Group A | [1] (Group B's call) | CARRIER LOST on Leg 4 (JAR OF QUARTERS HIT ZERO!; LEG END -4QT 19M 4PT 43%) | Loses run on Leg 4 (JAR OF QUARTERS HIT ZERO!; -4QT 19M at failure vs 4QT 6M on win) |
| Group B | **[1] (best)** | WIN (SCORE 1542, 4QT 8M 4PT 58% COPY) | Baseline winner |
| Group B | [2] (Group A's call) | WIN (SCORE 1536, 5QT 4M 4PT 65% COPY) | Still finishes, but loses 4 MN, 6 SCORE (keeps 1 more QT) |

**Why the best call changed:** Both groups face the exact same leg, forecast, clock (20M) and gear, but Group A has 2 QT while Group B has 6 QT. Route [1] (DIRECT DIAL TO CAMPUS SERVER, 6QT 2M) shows [!LOW] and runs Group A out of quarters immediately, so Group A must take cheaper Route [2] (OFF-PEAK UNIVERSITY RELAY, 2QT 5M). Group B can afford Route [1] and converts the spare quarters into saved time and a higher finish.

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1988`, Role `3` (Night Owl), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [2] HAYES 1200 then [0], Continue [C].
- Stop at Leg 4 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1988`, Role `3` (Night Owl), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [2] HAYES 1200, [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Stop at Leg 4 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

## Pair 10: XMODEM Protocol ([XM]) on Leg 4 (Seed 1978)

- **Challenge A:** `BT1-56fc9f37-S1978-R1-M3-L4:1.R1.B1.E2.H2.S0/2.R1.B2.E2.H2.S5/3.R2.B1.E2.H2.S2`
- **Challenge B:** `BT1-56fc9f37-S1978-R1-M3-L4:1.R1.B1.E2.H2.S0/2.R1.B2.E2.H2.S25/3.R3.B1.E1.H2.S1`
- **Single visible clue:** `xm` (XMODEM Protocol ([XM])): Group A = **no [XM]** vs Group B = **[XM] owned**
- **Verified identical state:** Seed `1978`, Role `1` (Wirehead), Mode `3`, Leg `4/5`, Forecast `CLEAR SKIES (-10% NOISE)`, PRNG `SN=18530` (pre-forecast `10732`), hidden score `SC=529`, floppy flag `FS=0`, and all 9 other HUD values.
- **Best route switch:** Group A -> **[1] DIRECT DIAL TO CAMPUS SERVER** | Group B -> **[2] OFF-PEAK UNIVERSITY RELAY**
- **Post-junction RNG invariance (25 streams, same forecast):** Group A prefers [1] over [2] on **24/24** decisive streams (100%); Group B prefers [2] over [1] on **23/24** decisive streams (96%).

### Route screen comparison

| Field | Group A | Group B |
|---|---|---|
| HUD | `QT:6 MN:15 PT:7 COPY:67% SD:1978` | `QT:6 MN:15 PT:7 COPY:67% SD:1978` |
| Gear | `MDM:1200 AT GR:[AT][V4] STRK:1` | `MDM:1200 AT GR:[XM][AT][V4] STRK:1` |
| Route [1] | DIRECT DIAL TO CAMPUS SERVER: 6QT 2M NOISE:25% BUSY:45% | DIRECT DIAL TO CAMPUS SERVER: 6QT 2M NOISE:25% BUSY:45% |
| Route [2] | OFF-PEAK UNIVERSITY RELAY: 3QT 5M NOISE:10% | OFF-PEAK UNIVERSITY RELAY: 3QT 5M NOISE:10% |
| Route [3] | LOCAL LIBRARY SLIP GATEWAY: 4QT 4M NOISE:10% | LOCAL LIBRARY SLIP GATEWAY: 4QT 4M NOISE:10% |

### Counterfactual outcomes (verified in `src/BAUDTRAIL.bas`)

| Group | Chosen Route | Outcome | Counterfactual Cost |
|---|---|---|---|
| Group A | **[1] (best)** | WIN (SCORE 1843, 5QT 4M 11PT 87% COPY) | Baseline winner |
| Group A | [2] (Group B's call) | CARRIER LOST on Leg 5 (THE 40-MINUTE LAB BELL RANG!; LEG END 1QT -1M 11PT 94%) | Loses run on Leg 5 (THE 40-MINUTE LAB BELL RANG!; 1QT -1M at failure vs 5QT 4M on win) |
| Group B | **[2] (best)** | WIN (SCORE 1932, 9QT 1M 11PT 94% COPY) | Baseline winner |
| Group B | [1] (Group A's call) | WIN (SCORE 1917, 6QT 4M 11PT 94% COPY) | Still finishes, but loses 3 QT, 15 SCORE (keeps 3 more MN) |

**Why the best call changed:** Group A has no XMODEM while Group B shows [XM] on the HUD, and both arrive with 67% copy integrity. Without XMODEM, every static or hub block repair costs 2M and 1QT instead of 1M and 0QT. That extra repair time makes slow Route [2] (OFF-PEAK UNIVERSITY RELAY, 5M) run out of minutes for Group A, so Group A must pick faster Route [1] (6QT 2M). With [XM], Group B absorbs the repair cheaply and saves quarters on Route [2] (3QT).

**Replay steps for Group A:**
- Start NEW TRAIL RUN: Seed `1978`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [2], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [2] HAYES 1200 then [0], Continue [C].
- Stop at Leg 4 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.

**Replay steps for Group B:**
- Start NEW TRAIL RUN: Seed `1978`, Role `1` (Wirehead), Mode `3` (Fast Lab; Mode `1` Lab Period uses the exact same choices plus Return on the map screen).
- Leg 1: Route [1], Resend static [1] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop [0] (buy nothing), Continue [C].
- Leg 2: Route [1], Accept garble [2] (Retrain [1] if V.42 fades), Event [2] (if prompted), Hub [2], Shop buy [2] HAYES 1200, [5] V.42/42BIS then [0], Continue [C].
- Leg 3: Route [3], Resend static [1] (Retrain [1] if V.42 fades), Event [1] (if prompted), Hub [2], Shop buy [1] XMODEM then [0], Continue [C].
- Stop at Leg 4 `CHOOSE ROUTE (1-3/?):` and ask the group to choose before pressing 1, 2, or 3.
