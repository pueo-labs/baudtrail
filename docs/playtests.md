# Playtests

**No sessions are recorded yet.** Host-interpreter tests are not playtests and do not belong here.

## Real enhanced Apple IIe

Use a scratch copy of the disk. Record date, machine, drive, DOS 3.3 source and release version.

1. `RUN BAUDTRAIL` on a disk with no save files. It should reach the menu without an error.
2. Play one full game. Time any pause longer than one second that is not disk access, and note the screen (string garbage collection).
3. Save between legs, restart, and resume. Compare every number in the status lines.
4. Save again and switch the machine off while the drive light is on. Restart and note what the menu says and which run loads. Repeat ten times.
5. Cover the write-protect notch and save. The game should report the failure and continue.
6. `RUN DILEMMA`, pick `[1]` and time the check of `EVENTS.TXT`. Then write one dilemma and meet it in the game.
7. `LOAD BAUDTRAIL`, `LIST`, and look for lines that differ from `src/BAUDTRAIL.bas`.

## First-time players

Players who have not seen the code, on a 40-column screen. Ask the questions without hinting at the answers, and write down their words.

1. First run with no hints. Did it end early, and can they say why?
2. Second run on the same seed. Did they finish inside one class period?
3. At a hub with a damaged copy: "What changed your copy, and what did not?"
4. When the shop shows a card, record whether the player reads it, how long they pause and whether they use the example on a later leg. Count this time in the two-run class period.
5. After the `LABCALC` drill: "Why did the two copies end as they did?"
6. Ask them to repeat the repair on a new run without help.

For a class, use the matched question forms in [learning-check.md](learning-check.md) and log class totals only.

## Browser screen reader and keyboard only

Test `build/baudtrail-play.html` opened from disk with a screen reader (NVDA, JAWS, VoiceOver or Orca) and no mouse. Record date, screen reader and version, browser, OS and release version.

1. Tab to the skip link and activate it; confirm focus lands in the answer box and Tab / Shift+Tab moves cleanly across all toolbar controls without focus being stolen back during a prompt.
2. Confirm the title screen announces the short acoustic-modem picture description once, and that advancing to the menu reads only the new menu lines in order.
3. Play Leg 1 in Mode 1 or Mode 2 using keyboard only. Confirm the route map announces the US map picture description once before route selection, and that every prompt keeps focus in the answer box.
4. Trigger `Alt+R` (or the Repeat control) mid-leg and confirm the current screen is re-read without advancing the game.
5. Toggle Scanlines and Modem SFX from the keyboard and confirm pressed state changes are announced.

## Local MAME emulator screen-parity receipt

Run this locally with your own enhanced Apple IIe ROM and DOS 3.3 system disk (never in CI):

1. Build the disk image and export a deterministic scripted input file:
   ```bash
   node tools/build.mjs --skip-checks
   node tools/compare_receipt.mjs --export-script build/script-1978.json --scenario early-failure-1978
   ```
2. Boot MAME locally with your DOS 3.3 system disk in drive 1, `build/baudtrail.dsk` in drive 2, and `tools/emu_receipt.lua`:
   ```bash
   BAUDTRAIL_SCRIPT=build/script-1978.json \
   BAUDTRAIL_RECEIPT_OUT=build/mame-receipt-1978.json \
   mame apple2ee -sl6 diskii -flop1 /path/to/dos33.dsk -flop2 build/baudtrail.dsk \
     -nothrottle -autoboot_script tools/emu_receipt.lua
   ```
3. Compare the emulator receipt against `build/baudtrail.dsk` and inspect measured emulated seconds vs host estimates:
   ```bash
   node tools/compare_receipt.mjs --compare build/mame-receipt-1978.json
   ```
4. Repeat with `--scenario full-lab-1978` to time a complete five-leg run and check whether any single pause exceeds one second. Record MAME version, DOS 3.3 source, disk SHA-256, and measured times in the log below once run.

## Class-period card comparison (Issue #24)

Follow [docs/class-comparison.md](class-comparison.md) for matched even and odd chalkboard seeds (class aggregate totals only; never record student names, initials, or individual scores):

1. Print a spoiler-free tally sheet before class:
   ```bash
   node tools/class_comparison.mjs --tally-sheet --seed 1978
   ```
2. Record class totals into a generated template (`--template --seed 1978 --runs N`) alongside `#10` Form A / Form B totals and stopwatch minutes for the 40-minute period.
3. Validate the period JSON files and emit a ready-to-paste row for the log below (`--playtest-row` refuses synthetic fixtures and personal data):
   ```bash
   node tools/class_comparison.mjs --evaluate period-even.json period-odd.json --playtest-row --date YYYY-MM-DD --version <release>
   ```

## Log

| date | who or what | version | setup | result |
|---|---|---|---|---|
| none yet | | | | |
