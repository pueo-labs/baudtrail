# Game design and architecture

baudtrail is a turn-based trail and network-strategy game written in 100% Applesoft BASIC for a 64K enhanced Apple IIe with DOS 3.3. It combines authentic 1980s school-lab presentation with modern tactical roguelite design: deterministic class seeds, distinct playstyles, branching routes, risk/reward protocol upgrades, live transfer simulation, persistent cross-run archive, merit badges and save/resume.

## Premise (FICTION)

You are the student sysop of the Creekside High Computer Club. Your club has one shared phone line, a jar of quarters from the bake sale, forty minutes before the lab bell rings, and a 2,000-character newsletter (`CLUB.TXT`) that must reach the coastal hub across five eras of networking history (1978, 1984, 1988, 1993 and 1998).

## Modern features in a 64K retro system

1. **Deterministic chalkboard seeds.** A pure-Applesoft PRNG (`SN = (SN * 75 + 74) mod 65537`) lets an entire computer lab enter the same 4-digit seed and play the exact same weather, busy signals and event sequence.
2. **Three club roles (FICTION).** Distinct loadouts change starting quarters, line minutes, patience and passive bonuses:
   - **WIREHEAD:** 16 quarters, 40 min, 12 patience. Hardware tinkerer: -15% line noise and -1 quarter discount on hardware upgrades.
   - **EDITOR:** 22 quarters, 40 min, 10 patience. Newsletter chief: starts at 100% copy integrity, +25% bonus score for clean delivery.
   - **NIGHT OWL:** 18 quarters, 46 min, 11 patience. Janitor's hall pass: extra lab minutes and -1 quarter discount on off-peak store-and-forward hops.
3. **Three pacing modes.**
   - **LAB PERIOD (Standard):** Tuned so a naive 300-baud daytime run fails instructively, while a thoughtful second run finishes in 15 to 25 minutes.
   - **STRICT TOLL (Hard):** Tighter quarters, heavier static and more busy signals.
   - **CLASSROOM FAST (Demo):** Shorter transfer pacing for quick demonstrations and automated end-to-end runs.
4. **Persistent split-screen HUD.** Uses documented Apple IIe text window margin `POKE 34,4` to pin a 4-line status header (Era/Year, Quarters, Minutes, Patience, Modem/Gear, Copy Integrity) above a clean scrolling 20-line terminal log. Resets `POKE 34,0` for full-screen graphics and exit.
5. **Lo-res phosphor visuals (zero extra RAM).** Uses Apple II `GR` 40x40 lo-res mode in the existing text page (`$0400-$07FF`) for:
   - An acoustic-coupler and carrier-wave title graphic.
   - A coast-to-coast route map showing your hop progress across the country.
   - Strictly green, amber, grey and black phosphor colors (`0, 4, 5, 10, 12, 13, 15`). No neon, no magenta.
6. **Branching route strategy per era.** At each leg, players pick among three connection routes with distinct quarter cost, minute cost, busy-signal risk and static risk:
   - **Direct long-distance call:** fewest minutes, most quarters, most noise, and the only route that can hit a busy signal.
   - **Off-peak store-and-forward relay:** fewest quarters, most minutes.
   - **Careful local hub / protocol link:** least noise, with a middling price in quarters and minutes.

   `tools/test_balance.mjs` fails if any route or dilemma answer is at least as good as another on every number.
7. **Live baud-rate and packet transfer simulator.** Shows real 8N1 transfer physics derived in [history.md](history.md). At 300 baud, characters and 128-byte blocks crawl across the screen; when static hits a block mid-transfer, the player chooses live:
   - **NAK / RESEND:** spend extra time and toll to repair the block (much cheaper and cleaner once XMODEM or V.42 is installed).
   - **ACCEPT GARBLE:** keep moving, losing Copy Integrity %; the final printed excerpt of `CLUB.TXT` visibly displays static scars matching any lost integrity.
8. **Hardware and protocol upgrade shelf.** Between legs, spend saved quarters on era-authentic upgrades tied to [history.md](history.md):
   - `XMODEM` software disk (H02): cuts packet retransmit penalty and garble damage in half.
   - `HAYES AT` 1200-baud smart modem (H03): 4x faster than 300 baud and auto-redials busy lines (halves busy-signal patience loss).
   - `*70` call-waiting blocker: blocks mid-call call-waiting carrier drops.
   - `V.32 9600` modem (H07): 9600 bit/s transfer speed (Leg 3+).
   - `V.42/42BIS` error control and compression (H08, H09): absorbs line noise automatically and compresses text transfer time (Leg 3+).
   - `V.34 28.8K` / `V.90 56K` modem (H12): peak dial-up speeds for the web era (Leg 4-5).
9. **Save and resume.** Save between legs if the real school bell rings; resume from the title screen. See [Save and logbook store](#save-and-logbook-store).
10. **Persistent Lab Logbook, Codex and Merit Badges.** Saved to the DOS 3.3 floppy across runs:
    - **Lab Card Codex:** browse all 16 sourced historical cards (`H01`-`H16`) unlocked across runs, complete with source citations and completion count.
    - **8 Sysop Merit Badges:**
      1. `FIRST POST-MORTEM` (learn from an instructive first failure)
      2. `CLEAN COPY` (finish with 100% newsletter integrity)
      3. `QUARTER KEEPER` (finish with 8 or more quarters left)
      4. `BELL BEATER` (finish with 10 or more minutes left)
      5. `STATIC SURVIVOR` (survive 3 or more line hazards in one run)
      6. `PROTOCOL NERD` (equip XMODEM and V.42/42BIS in one run)
      7. `PEAK DIAL-UP` (reach V.90 56K in Leg 5)
      8. `FULL ARCHIVE` (unlock all 16 historical lab cards)
    - **Hall of Sysops:** top 5 completed runs stored on disk with initials, seed, role, score and integrity.

## Five-leg progression

| Leg | Year | Era | Destination Node (FICTION) | Sourced Cards | Core Strategic Lesson |
|---|---|---|---|---|---|
| 1 | 1978 | Hobbyist Board | MIDWEST CACHE HUB (Chicago) | H01, H02, H03 | One line means busy signals; XMODEM repairs noise |
| 2 | 1984 | Store and Forward | GATEWAY RELAY (St. Louis) | H04, H05, H06 | Night relays beat toll costs; bad node lists dial 4 AM |
| 3 | 1988 | 9600 bit/s Era | ROCKY BACKBONE (Denver) | H07, H08, H09 | V.32 speed plus V.42/V.42bis crush noise and toll time |
| 4 | 1993 | Public Web | PRAIRIE CAMPUS (Urbana) | H10, H11 | Open web code and browsers turn text files into pages |
| 5 | 1998 | Peak Dial-Up | PACIFIC GATEWAY (Bay Area) | H12 | V.34 and V.90 push copper lines to their asymmetric limit |

## Program structure (`src/BAUDTRAIL.bas`)

Numbered cleanly by functional blocks so a student typing `LIST 1000-1999` can read one module at a time:

- `10-299`: Header, variable dictionary (`REM`), initialization, logbook load, title screen and main menu.
- `300-699`: New-run setup (seed, role, mode), main 5-leg loop, end-of-leg flow and victory/post-mortem router.
- `1000-1999`: Persistent split-screen HUD, input helpers, deterministic PRNG and optional speaker clicks.
- `1480-1485`: Ledger. Notes what is left after each part of a leg. It restarts every leg, and saves only happen between legs, so the save format does not carry it.
- `1500-1799`: Between-leg save prompt and `[H]` Room 204 Lore & Strategy Card.
- `2000-2999`: Lo-res phosphor art (title acoustic coupler, sculpted US route map and live carrier-frequency oscilloscope).
- `3000-3999`: Node loader (`NODES.TXT`), route selection with modem overhead/`[!LOW]` warnings, and inline `?` Sysop Tactical Card.
- `4000-4999`: Live baud-rate and packet transfer simulator (8N1 physics, static hits, NAK/resend vs accept, Clean Streak momentum bonus).
- `4500-4550`: Fading carrier. Once per leg from leg 3, a player with V.42 pays 1 patience to retrain or risks 2 minutes and 1 patience at the noise rate of the route they chose. Error correction cannot repair a lost line, so later transfers keep a decision.
- `5000-5599`: Era dilemma and hazard deck engine (`EVENTS.TXT`, 25 dilemmas, 5 per era).
  Event text that starts with a control character is refused, since DOS 3.3 would run it as a command.
- `5600-5799`: Live era hub terminal sessions (CBBS, FidoNet, V.42 backbone, HTTP/0.9, V.90 ISP) with rival taunts and push-your-luck challenge (`[4]`).
- `5800-5899`: Hub copy check, one-block resend or keep, and the HTTP/0.9 exchange. Checking is free and changes nothing. A resend comes from the Room 204 master disk, repairs one block (7%) and costs 1 minute with XMODEM or 2 minutes and 1 quarter without.
- `6000-6999`: Hardware and protocol upgrade shop with inline perk hints plus emergency floppy swap.
- `7000-7999`: Lab card display (`CARDS.TXT`, 16 cards `H01`-`H16`) and 2-page Lab Card Codex browser.
- `1800-1845`: Page printer for help, hub and post-mortem text (`PAGES.TXT`) and for scenes, announcements and endings (`STORY.TXT`).
- `8000-8899`: Two-slot save and logbook store (`BTSAVE4`, `BTLOG3`) and read-only support for older formats.
- `8900-8999`: Merit Badges and Hall of Sysops viewer.
- `9000-9799`: Instructive post-mortem, victory report card with letter grade (`S` to `D`), the newsletter as it arrived, one of three endings chosen by copy and clean exit.
- `9790-9797`: Easter Egg lookup engine (`SECRETS.TXT`, 17 hidden phrases and secret Chalkboard Seeds with retro voice cues).
- `9800-9992`: Interactive Hayes AT Command Bench (`AT`, `ATI`, `ATDT`, `AT*70`, `ATH`, `CALC`, `HELP` and secret phrases).

Companion disk and local tooling:
- `src/LABCALC.bas` (`RUN LABCALC`): standalone Applesoft telecom lab tool with an 8N1 baud table (including V.22bis 2400), XMODEM 128-byte packet planner, ASCII 8N1 LSB-first serial wire inspector, long-distance quarter estimator, block repair drill and block size lab (average bytes sent for any block size on a quiet and a noisy line), packet path drill and class code reader. The repair drill shows the same terminal line for a rejected block and for a stored block whose ACK was lost, then compares blocks held and copy percent before and after.
- `src/DILEMMA.bas` (`RUN DILEMMA`): checks an events file line by line, writes a new dilemma into `EVENTS.TXT` and restores the shipped events. It writes `EVENTS.NEW`, reads it back, and only then deletes `EVENTS.TXT` and renames. Between that delete and rename a power cut leaves no `EVENTS.TXT`; option 3 rebuilds it from `EVENTS.ORG`. It checks the whole file before writing, and reads typed text with `GET`, because `INPUT` drops whatever follows a comma or colon. The check reads one character at a time; its speed on a real IIe has not been measured.
- `tools/lab_crt.html` + `tools/serve_crt.mjs` (local tooling only, localhost `127.0.0.1`): browser CRT runner executing unmodified `src/BAUDTRAIL.bas` on pinned `jsbasic` with Green P31 / Amber P3 / Paper P4 phosphor themes, 3 period fonts (Apple IIe 40-Col, TI Silent 700 Thermal, Bold Lab CRT), scanlines, procedural WebAudio modem SFX (DTMF, Bell 103, V.32/V.90 training burst, 480+620 Hz busy signal, static) and an offline Echo-II formant retro computer voice.

## DOS 3.3 data file schemas

All files live in `src/` as plain ASCII text and are written to `baudtrail.dsk` with `ac -ptx`. Fields never contain unquoted commas or colons so DOS 3.3 `INPUT` reads them reliably without splitting:

- `NODES.TXT`: `count` followed by 5 era records (era number, year, era title, hub name, direct quarters/mins/noise, relay quarters/mins/noise, careful quarters/mins/noise).
- `CARDS.TXT`: `count` followed by 16 lab card records (card ID `H01`-`H16`, leg, year, title, 4 wrapped lines <= 38 chars, source citation line <= 38 chars).
- `EVENTS.TXT`: `count` followed by 25 era dilemmas (5 per leg: leg, event title, 2 prompt lines, choice A label + deltas + outcome line, choice B label + deltas + outcome line, hazard tag). The game prints `(FICTION)` above every event, so titles do not carry it.
- `EVENTS.ORG`: the same file, written at build time so `DILEMMA` can restore it.
- `PAGES.TXT`: page count, then for each page a line count and its lines (five hub screens and a damaged HTTP reply, the lore card, four post-mortem lessons, the badge names, the role, pacing and hub menus, the first-run briefing and the save prompt).
- `STORY.TXT`: the same page layout. Pages 1 to 5 are the opening scenes, 6 to 8 the fading-carrier lines (early, since they are read in the middle of a transfer), 9 to 14 the openings for a retry, 15 the newsletter, 16 to 18 the endings and 19 to 38 the morning announcements, four per era. Retry openings and announcements depend on the number of runs on the disk, so a retry reads differently while the game itself stays the same.
- `SAVE1.TXT`, `SAVE2.TXT`: `BTSAVE4`, generation, 19 whole numbers, checksum.
- `LOG1.TXT`, `LOG2.TXT`: `BTLOG3`, generation, 23 whole numbers, checksum. Cards and badges are bit fields; Hall initials are packed three characters to a number.

## Class code

Ten letters, `XXXX-XXXXX-X`, from an alphabet of 31 that leaves out `0 1 I L O`.

- Letters 1 to 4: `seed * 9 + (role - 1) * 3 + (mode - 1)`. Letters 5 to 9: `score * 101 + copy`. Both are base 31, lowest digit first.
- Letter 10: the sum of each digit times its position, mod 31. Since 31 is prime and every weight differs, any one wrong letter and any swap of neighbors changes it.
- It carries no name. Anyone who reads this section can forge one, so it finds slips, not cheating.

## Save and logbook store

**Goal:** a write that stops partway must never cost the player the last complete record.

1. **Write the older slot.** The newest good slot is not opened for writing. Each record is under 256 bytes, so its data fits one disk sector.
2. **Overwrite in place.** Nothing is deleted first. Bytes left over from a longer old record sit after the checksum and are ignored.
3. **Check before trusting.** After `CLOSE`, the slot is read back. Only then does it become the newest.
4. **Stage, then commit.** Reads go into `V()`. Live variables change only after the header, field count, checksum and ranges all pass.
5. **Say what happened.** The menu separates no save, a save that was cut short (prior copy used) and an unreadable or newer-version file. A cut-short slot is reused by the next save. If no good copy exists, or a file came from a newer version, the game asks before writing over it.

The checksum is `CK = (CK * 31 + X + 1) mod 65537` over the generation and every field, starting from the store number. It finds damage; it is not a defense against deliberate edits.

`SAVE.TXT` (`BTSAVE1` to `BTSAVE3`) and `LOG.TXT` (`BTLOG1`, `BTLOG2`) are still read when no new slot exists, and are never modified. They carry no checksum, so only field count and ranges are checked.

**Error trapping without `CALL`.** Applesoft does not reset the stack when `ONERR` fires, so a handler that ends in `RETURN` can fail. The usual cure is `CALL -3288`, which the language rule bans. `RESUME` resets the stack too ([ROM listing, `$F318`](https://www.txbobsc.com/scsc/scdocumentor/F1D5.html)), but runs the failed statement again. The handler therefore makes that statement harmless first: it blanks the DOS command in `C$`, or points `INPUT` at `NODES.TXT`, and sets `XE`.

**Numbers from people and files.** ROM `VAL` stops the program with `OVERFLOW` on text like `1E99`; the host interpreter does not. Every program limits the text before calling `VAL`, and `tools/play.mjs` patches the host to overflow the same way so the junk-input tests can catch a missed one.

**Limits.** DOS 3.3 also updates shared catalog and VTOC sectors. A cut that damages those can affect any file on the disk, and no Applesoft program can prevent it. Behavior on a real Disk II drive has not been measured.
