# Roadmap

Small waves, each with a runnable exit criterion. All waves follow the language rule in [README.md](README.md) and the architecture in [docs/design.md](docs/design.md).

**Testing approach.** CI never uses Apple ROMs. Automated checks are:
1. `tools/AUDIT.bas` (written in Applesoft) run on the pinned host interpreter (`jsbasic` commit `bff32795f65d19527b8d96f60e22734d119262dd`).
2. Applesoft logic, save/load, card and end-to-end tests in `test/` run on pinned `jsbasic`.
3. History-citation and formatting checks verifying every card and tagged narrative line traces to `docs/history.md`.
4. Hub decision tests and storage fault tests, including a power cut at every byte of a save or logbook write.
5. Tokenize, memory-budget and bit-for-bit deterministic disk-image verification with pinned AppleCommander 16.0 (`ac`).

Emulator and real-hardware playtests happen locally with the tester's own ROMs and machines and are recorded in `docs/playtests.md`.

**CI.** Automated checks run in GitHub Actions on GitHub-hosted `ubuntu-latest` runners (no Apple ROMs, no `cancel-in-progress: true`).

## Wave 0 (Stage 0): docs, research and architecture [DONE]

- Sourced historical table (`H01` through `H16`) in [docs/history.md](docs/history.md).
- Hardware limits, safe `PEEK`/`POKE` list, deterministic PRNG and pinned toolchain in [docs/research.md](docs/research.md).
- Full game design, modular layout and DOS 3.3 data schemas in [docs/design.md](docs/design.md).

**Exit:** every planned feature fits 64K main RAM with DOS 3.3 and every historical fact cites a verified primary or contemporary source.

## Wave 1 (Stage 1): language-rule auditor and pinned host runner [DONE]

- `tools/AUDIT.bas`: pure Applesoft auditor that reads source files via DOS 3.3 `OPEN`/`READ`/`GET` and rejects `CALL`, `&`, `USR`, `BLOAD`, `BRUN`, `SHLOAD`, `POKE` outside the documented allow-list, lines over 239 characters, and `jsbasic` extensions (`:` line continuation, `==`, `$` hex literals, `HSCRN`, string `DEF FN`).
- `tools/run_bas.mjs`: Node.js host runner wrapping pinned `jsbasic` with directory-backed DOS 3.3 VFS and scripted input.
- `test/audit_fixtures/`: planted violation files covering every banned construct.

**Exit:** `AUDIT.bas` passes on itself and all clean sources, and fails on all planted violations.

## Wave 2 (Stage 2): core engine, HUD, data loader and unit tests [DONE]

- `src/BAUDTRAIL.bas`: modular engine with persistent `POKE 34,4` HUD, deterministic chalkboard PRNG, 3 lab roles, route selector, live 8N1 baud and packet transfer simulator, upgrade shop, save/resume (`SAVE.TXT`) and persistent Lab Logbook (`LOG.TXT`) with Codex, 8 Merit Badges and Hall of Sysops.
- Initial DOS 3.3 data files in `src/` (`NODES.TXT`, `CARDS.TXT`, `EVENTS.TXT`).
- Applesoft unit tests in `test/` (`TEST_PRNG.bas`, `TEST_MATH.bas`, `TEST_SAVE.bas`).

**Exit:** all Applesoft unit tests pass on pinned `jsbasic` and match expected arithmetic, PRNG sequences and save/load round-trips.

## Wave 3 (Stage 3): all five eras, sourced lab cards and lo-res phosphor art [DONE]

- Complete 5-leg route table (`src/NODES.TXT`), all 12 sourced lab cards (`src/CARDS.TXT`) and 15 branching era dilemmas (`src/EVENTS.TXT`).
- Lo-res phosphor scenes (`GR` acoustic coupler title and coast-to-coast route map using green, amber, grey and black only).
- History citation checker (`tools/verify_history.mjs`) and end-to-end scripted playthrough tests (`test/TEST_CARDS.bas`, `test/TEST_E2E.bas`) covering both instructive failure and full 5-leg victory.

**Exit:** zero unsourced cards; every card wraps within 40 columns; naive 300-baud daytime run fails instructively; strategic run completes all 5 legs and updates `LOG.TXT`.

## Wave 4 (Stage 4): deterministic 140K DOS 3.3 disk build [DONE]

- `build.sh` and `tools/build.mjs`: tokenize every `.bas` file and pack all data files onto `build/baudtrail.dsk` with pinned AppleCommander 16.0 (`ac -dos140`, `ac -bas`, `ac -ptx`).
- Automated tokenized byte-size check verifying `BAUDTRAIL` fits comfortably under the 24 KB program budget (leaving >12 KB free for variables and strings in 64K main RAM).
- Automated bit-for-bit determinism check verifying two consecutive disk builds produce identical SHA-256 hashes.

**Exit:** `baudtrail.dsk` builds cleanly and deterministically with AppleCommander 16.0, passes `AUDIT.bas`, passes all unit and E2E tests, and stays within the 24 KB tokenized memory budget.

## Wave 5: recoverable saves and hub mechanics [DONE]

- Two checksummed slots each for the saved run and the logbook, staged reads, and read-only opening of every older format ([issue 1](https://github.com/pueo-labs/baudtrail/issues/1)).
- Hubs separate checking from repairing, show a bare HTTP/0.9 reply, and `LABCALC` adds an optional drill on a rejected block and a repeated block ([issue 2](https://github.com/pueo-labs/baudtrail/issues/2)).
- `AUDIT` rejects code after `ONERR GOTO`, which Applesoft never runs.

**Exit:** no cut point in a save or logbook write loads a blended record on the host interpreter; check, resend and keep differ only by the shown cost and repair.

## Wave 7: decisions with teeth and junk-input tests [DONE]

- Every route and all 25 dilemmas now trade something. Before this wave the relay was at least as good as the direct call on every leg, and 7 dilemmas had one answer that was never worse.
- Transfer results and fares stay on screen until the player presses RETURN. They used to be cleared at once.
- Hub text and badge names moved to `PAGES.TXT`, which returned about 700 bytes to the program budget.

**Exit:** in seeded play, brute force never finishes, adapting to the budget finishes at least 80% of games, and repeating one route clearly trails it.

## Wave 8: play by opening one file [DONE]

- `baudtrail-play.html`: the unmodified game source, the pinned interpreter and the CRT player in one file that opens from disk, offline.
- The 40-column screen is mirrored as text for screen readers.

**Exit:** a real browser opens the file from disk, starts a seeded run, keeps the logbook after a reload and makes no network request.

## Wave 9: a post-mortem you can argue with [DONE]

- After a failed run, a ledger shows what each part of the last leg cost (fare, redial, modem time, line noise, event, hub) and the fares that were on offer, then asks what the player would change.
- The status bar no longer flashes more than 100% copy after some events.

**Exit:** in every lost game of the seeded balance test, the rows add up, start from the status bar the player saw and end at the stated cause.

## Wave 10: a way to find out if anyone learns [DONE]

- [docs/learning-check.md](docs/learning-check.md): two matched question forms, a scoring key and an honest map to the 2026 CSTA standards, including what the game does not cover.

**Exit:** a teacher can run it without help from the authors, and no page claims a learning result before one is recorded.

## Wave 11: design a protocol choice yourself [DONE]

- `LABCALC` `[6]` block size lab: pick any block size, see the extra bytes and the resends it causes, and find that a quiet line and a noisy line want different answers.

**Exit:** the averages match an independent calculation, and the best standard size is 256 on the quiet line and 64 on the noisy one.

## Wave 12: packets, authors and codes [DONE]

- `LABCALC` `[7]` packet path drill: packets arrive out of order with one missing, and a second path helps only when it avoids the fault ([issue 11](https://github.com/pueo-labs/baudtrail/issues/11)).
- `DILEMMA`: students write, check and restore lab events ([issue 12](https://github.com/pueo-labs/baudtrail/issues/12)).
- Class codes on the victory screen, read back by `LABCALC` `[8]` ([issue 13](https://github.com/pueo-labs/baudtrail/issues/13)).
- Every lab event is labeled FICTION on screen. The label used to be cut off by the 40-column header.
- The browser version announces only new text, describes its pictures and shows where the keyboard is.

**Exit:** all 309 one-letter slips and neighbor swaps of a sample code are caught; each broken events file gets its own message; a written dilemma shows up in the game; a full or locked disk leaves the old events in place; `1E99` at any prompt never stops a program.

## Wave 13: read it like a first-time player [DONE]

Every screen of a losing and a winning run was read in order, looking for anything a newcomer could not know.

- The first run on a disk explains the job and what `QT`, `MN`, `PT` and `COPY` mean.
- Route prices include the modem's share and show the busy-signal risk. They used to leave out up to 2 quarters and 4 minutes.
- Every event says what it changed, including when a copy bonus is wasted on a perfect copy.
- Shop labels say what each item does.

**Exit:** in 80 seeded games, every price paid and every event result matches what the screen said.

## Wave 14: the chair [DONE]

The old characters were labels, the jokes did not build, and nothing explained why the newsletter mattered. A first rewrite was read cold by five critics with different comic ears, then rebuilt from what they agreed on.

- **One wrong letter drives the story.** A mistake in 1978 grows into a state agency, and how clean a copy the player delivers picks one of three endings.
- Eight characters who each want something and sound different. The message boards are now real threads.
- 25 rewritten events with the same costs as before, 20 announcements in era order, and 17 hidden phrases about this cast instead of film quotes.
- **Losing is part of the story.** Retries open on one of six new scenes, and every way to lose has its own joke above the lesson.
- From leg 3, players with V.42 face a fading carrier that error correction cannot fix ([issue 18](https://github.com/pueo-labs/baudtrail/issues/18)).
- The balance check plays 100 seeds per strategy instead of 20.

**Exit:** tests confirm all three endings, fresh retries, announcements in order, that a lost run spoils nothing, and that no text scrolls away unread. Whether it is funny needs people ([issue 4](https://github.com/pueo-labs/baudtrail/issues/4)).

## Wave 15: bug hunt and security pass [DONE]

Independent code and security reviews found no serious problem. Everything they verified was fixed.

- The game refuses an events file with a hidden DOS command in its text. A shared floppy could have used one to delete saves.
- The test disk cannot delete or write outside its own folder, and follows no links.
- The build checks the SHA-256 of the interpreter and of AppleCommander on every platform, not only in CI.
- The local player answers only to `localhost` and `127.0.0.1`.
- Two routes are 1 minute quicker, so a player who adapts wins about 84% of 300 seeded games, up from 78%. Repeating one route wins at most 57%.
- `PRESS Y` on the message board does what it says.

## Wave 6 (Stage 5): lab playtest and real Apple IIe run [NEXT]

Needs people and hardware, so it cannot be closed by CI. Protocol: [docs/playtests.md](docs/playtests.md).


- Playtests with students or adults who have never seen the code; balance tuning for the "first run fails instructively, second run wins within a class period" goal.
- Measure string garbage-collection pauses and record at least one full game on a real enhanced Apple IIe in `docs/playtests.md`.

**Exit:** at least one full game on a real enhanced IIe recorded with date, setup and GC timing notes.

### Purchase cards in the classroom trial

The shop now shows a sourced card with each of six upgrades using the existing confirmation pause. On 30 fresh disks with seeds 1000 + 37k for k from 0 through 29, the adaptive balance policy produced 302 card displays versus 132 at commit 61bb18e. Both versions won 22 times. Counting every SRC H line includes repeats. The transcript grew by about 1,776 characters per run. The regular 100-seed test still checks all four habits and now checks purchase screens against expected card IDs and sources.

The next [classroom check](https://github.com/pueo-labs/baudtrail/issues/24) needs actual reading times. Whether both runs fit and whether anyone recalls more remain open. No experiment groups or changes to the class code are in this build.

## Next, in order of expected effect

1. One class through the learning check ([issue 10](https://github.com/pueo-labs/baudtrail/issues/10)) and first-time players ([issue 4](https://github.com/pueo-labs/baudtrail/issues/4)). Results here should decide what to build next.
2. A screen reader user plays a leg ([issue 14](https://github.com/pueo-labs/baudtrail/issues/14)).

There is no public site and none is planned. The README and the release are how people find and get the game.

## Later

- Hi-res plates are ruled out for `BAUDTRAIL` itself: hi-res page 1 starts at `$2000`, inside the 24 KB program. A separate title program on the disk remains possible.
- A bootable disk image only if the owner decides how to handle the operating system on it.
