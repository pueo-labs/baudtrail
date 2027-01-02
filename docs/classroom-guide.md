# Classroom and computer lab guide

baudtrail is designed to fit inside a single 40-minute school computer lab period on a 64K enhanced Apple IIe running DOS 3.3 (or a local emulator / host runner).

Open `baudtrail-play.html` on a lab machine the day before class. If the player warns that browser storage is unavailable, keep the page open between runs. Reloading or closing it clears saves, edits and the logbook.

## 40-minute lesson outline

1. **Minutes 0 to 5: Chalkboard seed setup.** Write one 4-digit seed on the board (for example, `1978`, `1984`, `1988` or `1993`). Every student enters the same seed so the entire room faces the exact same line forecasts, busy signals and historical dilemmas.
2. **Minutes 5 to 15: First run (instructive failure).** Let students play freely on Lab Period mode without hints. The first run on a disk opens with a one-screen briefing. Most first-time players try daytime direct long-distance calls at 300 baud and run out of quarters or hit the 40-minute bell by Leg 3 or 4. Ask students to read their Post-Mortem screen, inspect the static-scarred `CLUB.TXT` printout, and copy down the largest cost in the `WHERE LEG n WENT` ledger. That number is what the second run should attack.
3. **Minutes 15 to 30: Second run (strategy and upgrades).** Students switch roles (Wirehead, Editor or Night Owl), read the Line Forecast before picking routes, invest early in XMODEM (`H02`), Hayes AT (`H03`), V.32 9600 (`H07`) and V.42/V.42bis (`H08`/`H09`), and aim to reach the Pacific Gateway with a clean newsletter and a letter grade (`S`, `A`, `B`, `C`, `D`).
   When XMODEM is installed, ask which reply requests a resend and point to the source at the foot of H02. Return continues shopping. V.42 shows H08 and also unlocks H09 on compression. Both V.34 and V.90 show H12, and V.90 also unlocks H16 on V.92. A card unlocked in the Codex may still be unread.
4. **Minutes 30 to 40: Debrief and `LIST` exploration.** Compare Hall of Sysops scores for the chalkboard seed, open the Lab Card Codex (`H01` through `H16`), and have students inspect the live Applesoft code on the floppy.

## Curated chalkboard seeds

For paired classroom warmups where two groups share the same seed, role, leg, forecast and PRNG stream and differ in only one HUD clue, see [docs/teacher-pack.md](teacher-pack.md) (10 verified pairs with shareable Challenge IDs built directly into the spoiler-free `Challenge` pair picker in `baudtrail-play.html` on an isolated practice disk, or loaded via `#challenge=<ID>`, plus `node tools/teacher_pack.mjs --handout <1-10>` for spoiler-free student sheets and `--verify-pair` for custom pairs, all verified in unmodified `src/BAUDTRAIL.bas`). For the exploratory class-period card-comparison protocol (selective-exposure ITT rules, matched even/odd seeds, 40-minute budget tracking, `#10` transfer-check retention, and `node tools/class_comparison.mjs --tally-sheet` / `--template` / `--evaluate --playtest-row`), see [docs/class-comparison.md](class-comparison.md).

| Seed | Suggested classroom focus |
|---|---|
| `1978` | Classic balanced run: tests early 300-baud static and XMODEM value |
| `1984` | Store-and-forward showcase: rewards Night Owl relay discounts |
| `1988` | High-noise trunk test: highlights V.42 error control and Wirehead perk |
| `1993` | Tight-budget web run: rewards careful quarter management into Leg 4-5 |

## Chalkboard-seed competition (one 40-minute period)

1. Write one seed, one role and `LAB PERIOD` mode on the board. Same seed, role and choices give the same trip on every machine.
2. **Practice, 12 minutes.** Everyone plays the seed once. Nobody shares routes.
3. **Final, 20 minutes.** Everyone plays the same seed again. Only this score counts.
4. **Rank by** score, then copy percent, then minutes left. Read them from the victory screen, since the Hall of Sysops on each floppy may hold older runs. A class code read by `LABCALC` `[8]` carries the score and copy percent, but not the minutes.
5. **Debrief, 8 minutes.** The winner and one player who stopped early each name the decision that mattered most.

## Discussion: one flipped bit (spoiler)

Use this after someone reaches an ending.

1. In `LABCALC` option 3, type `V`, then `W`. Which bit changed? (The lowest one, so it is sent first.)
2. The 1978 printout said `SAWED`. The master disk says `SAVED`. How could Terry have known the copy was wrong? (Ask for it again, run a checksum, or look at the chair.)
3. Would XMODEM have caught it? (Yes. One changed character changes the block's checksum, so the receiver asks for the block again.)
4. Which other one-letter changes turn a sentence into a different, believable one? Those are the errors nobody reports.

## Hands-on Applesoft `LIST` exercises

Because both `BAUDTRAIL` and `LABCALC` are plain, student-readable Applesoft BASIC programs with `REM` section headers and a variable dictionary at the top:

1. **Read the PRNG:** `LIST 1300-1340` in `BAUDTRAIL`. Ask students why a custom integer-safe Lehmer generator (`SN = (SN * 75 + 74) mod 65537`) is used instead of `RND(1)` so every machine in the room gets the exact same chalkboard seed.
2. **Inspect 8N1 wire framing:** `RUN LABCALC`, pick `[3] ASCII 8N1 SERIAL WIRE VIEWER`, then `LIST 3000-3150`. Have students verify why sending 1 ASCII character takes 10 bits on an asynchronous serial line (1 start bit + 8 data bits LSB-first + 1 stop bit).
3. **Audit a modification:** Have students make a small edit to a copy of `LABCALC`, save it to a scratch disk, and `RUN AUDIT` to verify their code obeys the pure-Applesoft language rules.
4. **Find it or fix it:** `RUN LABCALC`, pick `[5] BLOCK REPAIR DRILL`. Let students play both faults, then ask why the two copies ended as they did. Do not explain first.
5. **Design the protocol:** `RUN LABCALC`, pick `[6] BLOCK SIZE LAB`. Pairs race to the lowest average on the quiet line, then the noisy one, and explain why one size does not win both. `LIST 6000-6250` shows the arithmetic. Extension: change `1000` in line 6030 and predict the new best size before running it.
6. **Send it another way:** `RUN LABCALC`, pick `[7] PACKET PATH DRILL`. Ask why path B saved only one of the two notes, and what they would build so that it saves both.
7. **Write a dilemma:** `RUN DILEMMA`, pick `[2]`. Pairs write one trade-off from their own school day, choose `[A]` so every run meets it, and swap floppies. The program refuses a choice that is never worse, which is the whole design lesson. Before playing a classmate's `EVENTS.TXT`, check it with option `[1]`. Use a copy of the disk; option `[3]` puts the original events back.
8. **Read the primary sources:** Pair each unlocked Lab Card ID (`H01` through `H16`) with its full citation in [docs/history.md](history.md).
