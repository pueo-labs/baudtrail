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
| **An era hub** | **After a failed run: where the leg went** |
| ![hub terminal with four choices in green phosphor](docs/screenshots/05-hub-terminal.png) | ![ledger of quarters, minutes, patience and copy lost in each part of the leg](docs/screenshots/06-ledger.png) |
| **`LABCALC`: find the lost packet and a path for it** | **`DILEMMA`: write your own event** |
| ![packet path drill with packets out of order and one missing](docs/screenshots/07-packet-paths.png) | ![preview of a student-written dilemma in amber phosphor](docs/screenshots/08-dilemma.png) |

## Why Applesoft

School labs in the 1980s ran educational software on the Apple II, and much of it was written in Applesoft: a BASIC that a curious student could `LIST`, read and modify. A school-lab game written the same way can be inspected line by line, which is half the lesson. Turn-based strategy, 40-column phosphor text, lo-res route maps and DOS 3.3 text data files are what Applesoft does well, so the game is built entirely from those.

## How it plays

- **The Signal of Room 204 (FICTION).** Across five generations of Creekside High students, carry Marisol Vega's 1978 `CLUB.TXT` newsletter coast to coast while Mr. Takahashi watches the 40-minute bell and rival sysop "Tube-Sock" Terry taunts you from Oakridge Prep. Read the full cast and chapter arc in [docs/lore.md](docs/lore.md).
- **Five eras (five legs).** 1978 hobbyist boards at 300 baud; 1984 store-and-forward relays; 1988 9600 bit/s modems with V.42/V.42bis; 1993 open web software and Mosaic; 1998-2000 V.34, V.90 and V.92 modems.
- **Modern QoL in 40 columns.** Deterministic chalkboard seeds, dynamic per-leg Line Forecasts, pre-route modem overhead previews with `[!LOW]` bankruptcy/bell warnings, inline `?` Sysop Tactical Card, `[H]` Lore & Strategy Card, Clean Streak momentum bonuses (`STRK`), and plain-English shop perk tags.
- **Three student roles (FICTION).** Play as the Wirehead (noise immunity and cheaper hardware), the Editor (extra quarters and clean-copy bonus) or the Night Owl (extra lab minutes and cheaper relays).
- **Live transfer simulation, hub terminals & reactive epilogues.** Watch the 2,000-character newsletter crawl at 300 baud and fly at 56k, make live NAK/resend decisions to protect your Clean Streak, log into each decade's terminal UI (CBBS, FidoNet, V.42 backbone, HTTP/0.9, V.90 ISP), gamble on Terry's rival challenge, and unlock one of three integrity-driven story epilogues. At a hub, checking your copy shows the damage for free; only a clean resend repairs it.
- **Real gear progression & emergency floppy swap.** Spend saved quarters on XMODEM software, a Hayes 1200 smart modem, a `*70` call-waiting blocker, V.32 9600, V.42/V.42bis error control and compression, and V.34/V.90 upgrades.
- **Period-accurate SFX, retro voice cues & pop-culture Easter Eggs.** Toggle 3 audio modes inside `BAUDTRAIL` (`OFF`, 5-cue Apple IIe 1-bit `$C030` speaker SFX, or `SFX + RETRO VOICE CUES`). Discover 14 "if you know, you know" nods to classic 1980s and 1990s computing/telecom culture hidden in the AT Command Bench and secret Chalkboard Seeds (`SECRETS.TXT`).
- **Interactive Hayes AT Command Bench & standalone `LABCALC`.** Practice `AT`, `ATI`, `ATDT`, `AT*70`, `ATH`, `CALC` and secret phrases from the main menu, or `RUN LABCALC` on the floppy for an 8N1 speed table, XMODEM 128-byte packet planner, ASCII serial wire bit inspector, long-distance toll estimator, a two-fault block repair drill, a block size lab where the best answer changes with the line noise, and a packet path drill where a second path helps only if it avoids the fault.
- **Write your own dilemmas.** `RUN DILEMMA` asks for each line, refuses a choice that is never worse than the other, and puts the event in the game. It can check a classmate's file and put the original events back.
- **Class codes.** Finishing shows a 10-letter code with the seed, role, mode, score and copy. `LABCALC` reads it back and catches any single wrong letter or swapped pair. It finds typing slips; it does not prove who played.
- **Persistent disk Lab Logbook.** Unlock all 16 sourced Lab Cards into a 2-page Codex, earn 8 Sysop Merit Badges, receive a letter grade (`S` to `D`), record runs in the Hall of Sysops and save/resume mid-run when the class bell rings. Saves and the logbook each keep two checksummed copies, so an interrupted write falls back to the last complete one ([design](docs/design.md#save-and-logbook-store)).
- **Sourced facts, labeled fiction.** Every lab card cites a verified primary or contemporary source ID (`H01` through `H16`) in [docs/history.md](docs/history.md). Invented people, clubs and boards are labeled `FICTION`.
- **Instructive first failure.** One run fits a 40-minute class period. Trying to brute-force daytime long distance at 300 baud usually fails instructively, with a deadpan post-mortem and a preview of your static-scarred newsletter. A ledger then shows where that leg's quarters, minutes, patience and copy went, next to the fares you could have picked.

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
- With DOS 3.3 resident and no hi-res page in use, `$0801` to `$95FF` gives 36,863 bytes. The tokenized `BAUDTRAIL` program measures 24,473 bytes (inside the 24 KB / 24,576-byte budget), leaving 12,390 bytes free for variables, arrays and strings while chapters, lab cards, events, nodes, secrets and help pages stream from DOS 3.3 text files on disk.

## The disk, local CRT player and build

Grab `baudtrail.dsk` from the [latest release](https://github.com/pueo-labs/baudtrail/releases/latest) or build it deterministically from source. The 140K DOS 3.3 data disk holds four tokenized Applesoft programs (`BAUDTRAIL`, `LABCALC`, `DILEMMA` and `AUDIT`) plus six text data files (`NODES.TXT`, `CARDS.TXT`, `EVENTS.TXT`, `STORY.TXT`, `SECRETS.TXT`, `PAGES.TXT`) and `EVENTS.ORG`, a spare copy of the shipped events. To play on an emulator or real IIe, boot your own DOS 3.3 system disk, insert the baudtrail disk and type `RUN BAUDTRAIL` (or `RUN LABCALC`). Disk images are built, never committed.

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
- `node tools/verify_history.mjs` (verifies all 16 lab cards against `docs/history.md`, DOS 3.3 `INPUT` safety, 40-column wrap and pure ASCII)
- `node tools/run_audit.mjs` (runs `tools/AUDIT.bas` on pinned `jsbasic` against all clean `.bas` files and 11 planted violation fixtures)
- `node tools/run_tests.mjs` (runs Applesoft unit tests, scripted E2E playthroughs, 39-column layout checks and VFS security checks on pinned `jsbasic`)
- `node tools/test_hub.mjs` (hub check, resend and keep from one frozen state, the HTTP/0.9 reply and every `LABCALC` drill, including all 309 one-letter slips and swaps of a class code)
- `node tools/test_balance.mjs` (no dilemma or route may be one-sided; seeded play must reward adapting to the budget; the post-mortem ledger must add up in every lost game)
- `node tools/test_dilemma.mjs` (one broken events file per rule, a written dilemma met in the game, restore, and a full or locked disk)
- `node tools/test_fuzz.mjs [lane]` (junk answers at every prompt: no crash, no overlong line, no text wiped before it can be read)
- `node tools/test_storage.mjs [section]` (old save formats, damaged files, disk errors and a power cut at every byte of a save or logbook write; host results, not real floppy results)
- `node tools/build_player.mjs` (packs the one-file browser version into `build/`)
- `node tools/test_player.mjs` (opens that file from disk in headless Chrome or Edge, starts a run, reopens it and checks that nothing touched the network)
- `node tools/render_screenshots.mjs` (regenerates the phosphor CRT screenshots in `docs/screenshots/` directly from live execution)

Toolchain pins:
- AppleCommander `16.0` (released Dec 5, 2026, [release](https://github.com/AppleCommander/AppleCommander/releases/tag/16.0))
- Host interpreter: `inexorabletash/jsbasic` commit `bff32795f65d19527b8d96f60e22734d119262dd`

## Docs

- [PRINCIPLES.md](PRINCIPLES.md): goals and non-goals.
- [ROADMAP.md](ROADMAP.md): wave-by-wave plan with runnable exit criteria.
- [docs/design.md](docs/design.md): gameplay systems, modern features and DOS 3.3 data schemas.
- [docs/lore.md](docs/lore.md): the Signal of Room 204 cast, chapter arc and reactive epilogues (FICTION).
- [docs/classroom-guide.md](docs/classroom-guide.md): 40-minute teacher lesson outline, chalkboard seeds and `LIST` exercises.
- [docs/learning-check.md](docs/learning-check.md): before-and-after questions, scoring key and 2026 CSTA standards fit.
- [docs/playtests.md](docs/playtests.md): protocol and log for real-hardware and first-time-player sessions.
- [docs/history.md](docs/history.md): every historical fact the game states (`H01` through `H16`), with its source.
- [docs/research.md](docs/research.md): Apple IIe hardware facts, memory budget and toolchain pins.
- [docs/prior-art.md](docs/prior-art.md): what exists and what is new.

## License

Apache-2.0. See [LICENSE](LICENSE).

No neon, no magenta: the screen is green or amber phosphor, as the lab monitors were.
