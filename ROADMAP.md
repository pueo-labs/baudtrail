# Roadmap

Small stages, each with an exit criterion that can be run. This is a plan, not a promise. All stages follow the language rule in the [README](README.md).

**Testing approach.** CI never uses Apple ROMs. Automated checks are (1) a tokenize-and-lint step with AppleCommander's `bt` tool, and (2) logic checks that run Applesoft test programs on a host-side Applesoft interpreter. Both are tooling, never dependencies. Emulator and real-hardware playtests are local, with the tester's own ROMs and machines, and are recorded in `docs/playtests.md` when they happen.

**CI.** No workflow is committed at the docs stage. When CI arrives it runs on the owner's private self-hosted runners with user-space installs only (Java and AppleCommander unpacked under the runner user, no root).

## Stage 0: docs and research (this commit)

**Exit:** the owner has reviewed the docs.

## Stage 1: language-rule auditor

- The first code milestone: `AUDIT`, an Applesoft program that reads each source file as a DOS text file and fails on `CALL`, `&`, `USR`, `POKE` to addresses outside an allow-list (text, lo-res and soft-switch locations listed in the auditor), `BLOAD`, `BRUN`, and lines over 239 characters.
- Choose and pin the host interpreter. Candidate: [jsbasic](https://github.com/inexorabletash/jsbasic) (Apache-2.0), whose README says it implements "only a subset of DOS 3.3 and ProDOS useful for basic file I/O". Whether that subset covers the auditor's text-file reads is checked here; if not, the auditor runs in a local emulator and CI runs only the tokenize step until a fit is found.

**Exit:** the auditor passes on the tree and fails on five planted violations; `bt` tokenizes every source file without error.

## Stage 2: engine skeleton

- Main loop, resources, one leg, one hazard, lab-card display, save and load to a DOS text file.
- Test programs for resource arithmetic and event selection, run on the host interpreter.

**Exit:** a scripted run of one leg on the host interpreter matches the expected resource totals.

## Stage 3: five legs and the history pass

- All legs, event decks, lab cards. Every card cites a row in [docs/history.md](docs/history.md); a test checks every card ID has a source row.

**Exit:** no card without a source; a full run fits in 30 minutes for a first-time player.

## Stage 4: the disk

- Build script (tooling) creating `baudtrail.dsk` with AppleCommander.

**Exit:** the disk image is rebuilt bit-for-bit from the same sources; a local emulator run loads and plays it.

## Stage 5: lab test

- Playtests with students or adults who never saw the code; tuning for the "first run fails instructively" goal; a real Apple IIe run recorded in `docs/playtests.md`.

**Exit:** at least one full game on a real enhanced IIe, recorded with date and setup.

## Later

- Hi-res pictures for each leg if memory allows (see [docs/research.md](docs/research.md)).
- A bootable disk image, if the owner decides how to handle the operating system on it.
