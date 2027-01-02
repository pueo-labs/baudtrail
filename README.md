# baudtrail

[![CI](https://github.com/pueo-labs/baudtrail/actions/workflows/ci.yml/badge.svg)](https://github.com/pueo-labs/baudtrail/actions/workflows/ci.yml)
[![Latest Release](https://img.shields.io/github/v/release/pueo-labs/baudtrail)](https://github.com/pueo-labs/baudtrail/releases/latest)

**The computer lab has one phone line, a 300-baud modem and forty minutes until the bell.** baudtrail is a trail and network-strategy game for the school computer lab, written in 100% Applesoft BASIC for the enhanced Apple IIe. You carry the club newsletter (`CLUB.TXT`) across the country and across the years, from a hobbyist bulletin board in 1978 to FidoNet store-and-forward in 1984, 9600 bit/s error-correcting modems in 1988, the public release of the web's software in 1993 and V.90 56k modems in 1998. Budget your quarters for long distance, survive busy signals and line noise, and learn why protocols, routing and faster modems mattered. Every historical fact on screen is sourced in [docs/history.md](docs/history.md).

**To play,** download `baudtrail-play.html` from the [latest release](https://github.com/pueo-labs/baudtrail/releases/latest) and open it. It is one offline file that runs the same Applesoft source as the floppy, with no emulator or Apple ROM.

```
> be Applesoft
> mostly floating point, line numbers, and GOSUB
> boot from a floppy in a school lab
> one phone line, forty minutes
> asked to teach the history of the internet
> mfw the history of the internet is busy signals
```

## Screens

Captured directly from live execution of `src/BAUDTRAIL.bas` on the pinned host interpreter (40-column text and 40x40 lo-res graphics, green and amber phosphor):

| Title screen (lo-res acoustic coupler) | Route map and carrier wave |
|---|---|
| ![baudtrail lo-res title screen in green phosphor](docs/screenshots/01-title-lores.png) | ![baudtrail lo-res route map and carrier waveform in green phosphor](docs/screenshots/02-route-map.png) |
| **A 300-baud transfer hits static** | **A sourced lab card** |
| ![transfer screen asking whether to resend a damaged block](docs/screenshots/03-transfer-hud.png) | ![baudtrail sourced lab card H01 in amber phosphor](docs/screenshots/04-lab-card.png) |
| **The story opens** | **A lab event** |
| ![opening scene set in Room 204 in 1978, with a morning announcement](docs/screenshots/09-story.png) | ![lab event with two choices, each with a cost](docs/screenshots/10-event.png) |
| **An era hub** | **After a failed run: where the leg went** |
| ![hub terminal with four choices in green phosphor](docs/screenshots/05-hub-terminal.png) | ![ledger of quarters, minutes, patience and copy lost in each part of the leg](docs/screenshots/06-ledger.png) |
| **`LABCALC`: find the lost packet and a path for it** | **`DILEMMA`: write your own event** |
| ![packet path drill with packets out of order and one missing](docs/screenshots/07-packet-paths.png) | ![preview of a student-written dilemma in amber phosphor](docs/screenshots/08-dilemma.png) |

## Why Applesoft

School labs in the 1980s ran educational software on the Apple II, and much of it was written in Applesoft: a BASIC that a curious student could `LIST`, read and modify. A school-lab game written the same way can be inspected line by line, which is half the lesson. Turn-based strategy, 40-column phosphor text, lo-res route maps and DOS 3.3 text data files are what Applesoft does well, so the game is built entirely from those.

## How it plays

In 1978 Terry got a copy of the club newsletter by modem. It said `WE SAWED YOUR CHAIR`. Nobody did. The chair is right there. Terry quit anyway, and it gets worse for twenty years. You carry the true copy through five eras of modems, one leg per era, and how clean it arrives decides the ending.

Four things can run out: quarters, minutes, patience and the text itself.

1. **Pick a route.** The direct call is fast, costly and may be busy. The relay is cheap and slow. The careful route is the least noisy. The screen shows the full price and the risks first.
2. **Send the file.** When static hits a block, pay to resend it or keep the damage.
3. **Face an event.** Every choice gives something up, and the game shows what yours changed.
4. **Stop at the hub, then shop.** Checking your copy finds damage. Only a clean resend repairs it. Better modems and error correction make the next era easier.

A first run usually fails, on purpose. A ledger then shows where that leg's budget went and what the other routes would have cost. A run fits one class period.

**Also on the disk**

- **16 lab cards** of modem history, each with its source in [docs/history.md](docs/history.md). The shop shows the relevant card on the installation screen for XMODEM, Hayes and four modem or protocol upgrades. The Codex counts unlocked cards, including extra reading. Invented people, clubs and boards are labeled `FICTION`; their story is in [docs/lore.md](docs/lore.md), which spoils the ending.
- **`LABCALC`**: hands-on tools for speed tables, 128-byte blocks, bits on the wire and toll costs, plus three drills on repairing a block, choosing a block size and routing around a fault.
- **`DILEMMA`**: students write their own events, check a classmate's file and put the originals back. It refuses a choice that is never worse than the other.
- **Class play**: everyone who enters the same 4-digit seed, role and choices gets the same trip. Finishing shows a 10-letter code with the score, which `LABCALC` reads back. It catches typing slips, not cheating.
- **Three roles, three pacing modes, eight badges** and a top-five board. Save between legs; an interrupted write falls back to the last complete copy ([design](docs/design.md#save-and-logbook-store)).
- **A Hayes `AT` command bench**, optional speaker sounds and 17 hidden phrases.

## The language rule

> Applesoft BASIC only. No machine language, no ampersand routines, no libraries.

- **Product:** plain Applesoft source in `src/` as text, plus DOS 3.3 text data files. No `CALL`, no `&`, no `USR`, no `BLOAD`/`BRUN`, no shape tables loaded from binary files, no host-interpreter extensions. Enforced by [tools/AUDIT.bas](tools/AUDIT.bas), itself written in Applesoft.
- **Tooling, labeled as tooling:** [AppleCommander 16.0](https://github.com/AppleCommander/AppleCommander/releases/tag/16.0) (`ac`) tokenizes the text source and builds the 140K DOS 3.3 disk image; [jsbasic](https://github.com/inexorabletash/jsbasic) (pinned to commit `bff32795f65d19527b8d96f60e22734d119262dd`) runs automated Applesoft tests on the host. Neither is a dependency of the game.
- **No Apple ROMs anywhere in the repo, CI or releases.** Emulator and real-hardware playtests happen locally with ROMs and machines the tester already owns.
- **Network:** none. The game is about modems; it does not use one.

## Target machine

An enhanced Apple IIe (65C02 at about 1.02 MHz) with 64K of RAM and one Disk II drive, running DOS 3.3.

- Applesoft program and variable space begins at `$0800`; DOS 3.3 occupies `$9600` to `$BFFF`; text and lo-res page 1 sits at `$0400` to `$07FF` ([Applesoft BASIC Programmer's Reference Manual, Volume 2, Appendix H](https://www.apple.asimov.net/documentation/programming/basic/49163108-Apple-II-Applesoft-BASIC-Programmer-s-Reference-Manual-Volume-2.pdf)).
- Auxiliary memory on a 128K card is never used ([Apple IIe Technical Reference Manual](https://archive.org/details/Apple_IIe_Technical_Reference_Manual)).
- With DOS 3.3 resident and no hi-res page in use, `$0801` to `$95FF` gives 36,863 bytes. The build fails if the tokenized `BAUDTRAIL` program passes 24,576 bytes, which leaves at least 12,287 bytes free for variables, arrays and strings while chapters, lab cards, events, nodes, secrets and help pages stream from DOS 3.3 text files on disk.

## The disk, local CRT player and build

Grab `baudtrail.dsk` from the [latest release](https://github.com/pueo-labs/baudtrail/releases/latest) or build it deterministically from source. The 140K DOS 3.3 data disk holds four tokenized Applesoft programs (`BAUDTRAIL`, `LABCALC`, `DILEMMA` and `AUDIT`) plus six text data files (`NODES.TXT`, `CARDS.TXT`, `EVENTS.TXT`, `STORY.TXT`, `SECRETS.TXT`, `PAGES.TXT`) and `EVENTS.ORG`, a spare copy of the shipped events. To play on an emulator or real IIe, boot your own DOS 3.3 system disk, insert the baudtrail disk and type `RUN BAUDTRAIL` (or `RUN LABCALC`). Disk images are built, never committed. Keep each DATA statement on its own numbered line and quote fields containing spaces. The build extracts all four programs from the disk and compares their DATA lines with the source.

`baudtrail-play.html` holds the player below, the game source and the pinned interpreter in one file. Its page policy blocks network requests, and the logbook stays in that browser on that computer. Screen readers get each new line as text and a description of the two pictures, and everything works from the keyboard. No screen reader user has tested it yet.

To run the same player from a source checkout (tooling only, runs unmodified `src/BAUDTRAIL.bas` on pinned `jsbasic` with selectable Green P31 / Amber P3 / Paper P4 phosphor, 3 period fonts, scanlines, procedural WebAudio DTMF/Bell 103/V.90 modem SFX and an offline Echo-II formant retro computer voice):

```bash
node tools/serve_crt.mjs
# open http://127.0.0.1:4178/
```

Run the full verification and disk-build pipeline:

```bash
./build.sh
# or directly with Node:
node tools/build.mjs
```

Individual tools:
- `node tools/verify_history.mjs` (verifies all 16 lab cards and tagged narrative lines against `docs/history.md`, DOS 3.3 `INPUT` safety, 40-column wrap and pure ASCII)
- `node tools/run_audit.mjs` (runs `tools/AUDIT.bas` on pinned `jsbasic` against all clean `.bas` files and 11 planted violation fixtures)
- `node tools/run_tests.mjs` (runs Applesoft unit tests, scripted E2E playthroughs, 39-column layout checks and VFS security checks on pinned `jsbasic`)
- `node tools/test_hub.mjs` (hub check, resend and keep from one frozen state, the HTTP/0.9 reply and every `LABCALC` drill, including all 309 one-letter slips and swaps of a class code)
- `node tools/test_balance.mjs` (no dilemma or route may be one-sided; seeded play must reward adapting to the budget; the post-mortem ledger must add up in every lost game; route prices and event results on screen must match what happens)
- `node tools/teacher_pack.mjs` / `node tools/test_teacher_pack.mjs` (searches and verifies paired one-clue route dilemmas in unmodified `src/BAUDTRAIL.bas`, checks exact PRNG stream equality, counterfactual cost, 25-stream post-junction RNG invariance, determinism, negative-control rejection filters, `--verify-pair <idA> <idB>`, and spoiler-free `--handout <1-10>` sheets; all 10 verified pairs also load directly in `baudtrail-play.html` via the spoiler-free `Challenge` pair picker or `#challenge=<ID>` on an isolated practice disk)
- `node tools/class_comparison.mjs` / `node tools/test_class_comparison.mjs` (offline class-period comparison harness and verifier for Issue #24: replays early-failure and full runs in even and odd seed parities on unmodified `src/BAUDTRAIL.bas`, enforces primary ITT denominators, unseen-card recall and exposure guards, privacy checks, 40-minute budget tracking, and `#10` transfer-check retention, plus `--tally-sheet`, `--template`, and `--evaluate --playtest-row` for logging live classroom totals in `docs/playtests.md`)
- `node tools/test_dilemma.mjs` (one broken events file per rule, a written dilemma met in the game, restore, and a full or locked disk)
- `node tools/test_fuzz.mjs [lane]` (junk answers at every prompt: no crash, no overlong line, no text wiped before it can be read)
- `node tools/test_storage.mjs [section]` (old save formats, damaged files, disk errors and a power cut at every byte of a save or logbook write; host results, not real floppy results)
- `node tools/build_player.mjs` (packs the one-file browser version into `build/`)
- `node tools/test_player.mjs` (opens that file from disk in headless Chrome or Edge, starts a run, reopens it and checks that nothing touched the network)
- `node tools/compare_receipt.mjs` / `node tools/test_parity.mjs` (extracts tokenized `BAUDTRAIL` and DOS 3.3 data files back out of `build/baudtrail.dsk`, verifies 100% prompt-by-prompt 40x24 screen parity against `src/` and `build/baudtrail-play.html` with planted disk-bug negative controls, estimates Apple IIe run time from exact statement and DOS read counts, and compares optional local MAME receipts produced with `tools/emu_receipt.lua`)
- `node tools/render_screenshots.mjs` (regenerates the phosphor CRT screenshots in `docs/screenshots/` directly from live execution)

Toolchain pins:
- AppleCommander `16.0` (released Dec 5, 2026, [release](https://github.com/AppleCommander/AppleCommander/releases/tag/16.0))
- Host interpreter: `inexorabletash/jsbasic` commit `bff32795f65d19527b8d96f60e22734d119262dd`

## Docs

- [PRINCIPLES.md](PRINCIPLES.md): goals and non-goals.
- [ROADMAP.md](ROADMAP.md): wave-by-wave plan with runnable exit criteria.
- [docs/design.md](docs/design.md): gameplay systems, modern features and DOS 3.3 data schemas.
- [docs/lore.md](docs/lore.md): story, cast and writing rules (FICTION, with spoilers).
- [docs/classroom-guide.md](docs/classroom-guide.md): 40-minute teacher lesson outline, chalkboard seeds and `LIST` exercises.
- [docs/teacher-pack.md](docs/teacher-pack.md): 10 verified, replayable one-clue route dilemma pairs with shareable Challenge IDs, counterfactual costs and rejection counts.
- [docs/class-comparison.md](docs/class-comparison.md): exploratory class-period comparison protocol with selective-exposure ITT controls, matched seed-parity clustering, 40-minute timing budget and `#10` transfer-check retention.
- [docs/learning-check.md](docs/learning-check.md): before-and-after questions, scoring key and 2026 CSTA standards fit.
- [docs/playtests.md](docs/playtests.md): protocol and log for real-hardware and first-time-player sessions.
- [docs/history.md](docs/history.md): every historical fact the game states (`H01` through `H16`), with its source.
- [docs/research.md](docs/research.md): Apple IIe hardware facts, memory budget and toolchain pins.
- [docs/prior-art.md](docs/prior-art.md): what exists and what is new.

## License

Apache-2.0. See [LICENSE](LICENSE).

No neon, no magenta: the screen is green or amber phosphor, as the lab monitors were.
