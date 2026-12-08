# baudtrail

**The computer lab has one phone line, a 300-baud modem and forty minutes until the bell.** baudtrail is a trail game for the school computer lab, written in 100% Applesoft BASIC for the enhanced Apple IIe. You carry the club newsletter across the country and across the years, from a hobbyist bulletin board in 1978 to the day the web's software was given away in 1993 and the 56k modems after it. Budget your quarters for long distance, survive busy signals and line noise, and learn why store-and-forward, error checking and faster modems mattered. Every historical fact on screen is sourced in [docs/history.md](docs/history.md).

```
> be Applesoft
> mostly floating point, line numbers, and GOSUB
> boot from a floppy in a school lab
> one phone line, forty minutes
> asked to teach the history of the internet
> mfw the history of the internet is busy signals
```

**Status: docs and research only.** No code yet. Memory figures below are taken from Apple's manuals and are re-checked in [docs/research.md](docs/research.md).

## Why Applesoft

School labs in the 1980s ran educational software on the Apple II, and a lot of it was written in Applesoft: a BASIC that a curious student could `LIST`, read and change. A school-lab game written the same way can be read line by line, which is half the lesson. Turn-based text and simple pictures are what Applesoft does well, so the game is built from those.

## How it plays

- **Five legs.** Each leg is an era: hobbyist boards at 300 baud; a store-and-forward network that moves mail at night; 9600 bit/s modems; the public release of the web's software; 28.8k, 33.6k and 56k modems. Each leg ends at a "node" where the newsletter must arrive.
- **Resources.** Quarters (long-distance money), line time (minutes before somebody needs the phone), patience, and your modem.
- **Hazards.** Busy signals, line noise that garbles your text, a node that is down, a call-waiting click that drops the carrier, a storm.
- **Decisions.** Call direct or wait for the cheap night-time relay; send now at 300 baud or save up for a faster modem; resend or trust a garbled copy.
- **Sourced facts.** Between legs, a short "lab card" tells what really happened, with the source named on screen and linked in [docs/history.md](docs/history.md). Invented characters and events are labeled as fiction.
- **Length.** One run fits a class period. The first run usually fails, instructively, and the failure message is worth reading.

## The language rule

> Applesoft BASIC only. No machine language, no ampersand routines, no libraries.

- **Product:** plain Applesoft source in `src/` as text. No `CALL` to machine code, no `&`, no `USR`, no shape tables loaded from binary files. The game runs on a stock enhanced Apple IIe with a disk drive.
- **Tooling, labeled as tooling:** [AppleCommander](https://github.com/AppleCommander/AppleCommander) (Java) tokenizes the text source with its `bt` tool and writes it onto a 140K DOS 3.3 disk image with `ac`; a host-side Applesoft interpreter runs logic checks in tests (see [ROADMAP.md](ROADMAP.md)). Neither is a dependency of the game.
- **No Apple ROMs anywhere in the repo or in CI.** Emulator and real-hardware playtests happen locally with ROMs and machines the tester already owns.
- **Network:** none. The game is about modems; it does not use one.

## Target machine

An enhanced Apple IIe (65C02 at about 1.02 MHz) with 64K of RAM and one Disk II drive, running DOS 3.3. Facts from Apple's manuals:

- Applesoft program and variable space begins at $0800; DOS 3.3 occupies $9600 to $BFFF; hi-res page 1 is $2000 to $3FFF and page 2 is $4000 to $5FFF ([Applesoft BASIC Programmer's Reference Manual, Volume 2, Appendix H](https://www.apple.asimov.net/documentation/programming/basic/49163108-Apple-II-Applesoft-BASIC-Programmer-s-Reference-Manual-Volume-2.pdf)).
- The 128K configuration needs an extended 80-column card, and Apple's manual says: "Do not attempt to use the auxiliary memory from a BASIC program." ([Apple IIe Technical Reference Manual](https://archive.org/details/Apple_IIe_Technical_Reference_Manual))

So baudtrail targets 64K and uses only main memory. With DOS 3.3 loaded and no hi-res page in use, program, variables and strings share $0801 to $95FF, which is 36,863 bytes. The game uses 40-column text and lo-res graphics, which live in the text page at $0400 and cost no program space. Hi-res pictures are a later decision because they would cut the space to 22,015 bytes with the program moved above page 1 (see [docs/research.md](docs/research.md)).

## The disk

The build produces `baudtrail.dsk`, a 140K DOS 3.3 data disk holding the tokenized program and its data files. To play, boot your own DOS 3.3 system disk, put in the baudtrail disk and type `RUN BAUDTRAIL`. A bootable image would need an Apple operating system on the disk; that is left to the owner to decide and is not done here. Disk images are built, never committed.

Toolchain pins: AppleCommander 16.0 (released Dec 5, 2026, [release](https://github.com/AppleCommander/AppleCommander/releases/tag/16.0)); Java runtime as AppleCommander requires. The host interpreter is pinned by commit when the first test lands.

## Docs

- [PRINCIPLES.md](PRINCIPLES.md): goals and non-goals.
- [ROADMAP.md](ROADMAP.md): staged plan with exit criteria.
- [docs/history.md](docs/history.md): every historical fact the game states, with its source.
- [docs/research.md](docs/research.md): machine facts and toolchain.
- [docs/prior-art.md](docs/prior-art.md): what exists and what is new.

## License

Apache-2.0. See [LICENSE](LICENSE).

No neon, no magenta: the screen is green or amber phosphor, as the lab monitors were.
