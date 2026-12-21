# Apple IIe research

Facts verified from primary manuals and tool sources on Dec 7 and Dec 8, 2026 (PT).

## CPU and memory

- "The CPU is a 65C02 microprocessor ... In the Apple IIe, the 65C02 runs at 1.02 MHz" ([Apple IIe Technical Reference Manual](https://archive.org/details/Apple_IIe_Technical_Reference_Manual), chapter 1). The original IIe used the 6502; baudtrail needs no 65C02 features because Applesoft is the same on both.
- The 128K configuration adds 64K of auxiliary memory on an extended 80-column card, and the same manual warns: "Do not attempt to use the auxiliary memory from a BASIC program."
- Apple IIe memory map ([Applesoft BASIC Programmer's Reference Manual, Volume 2](https://www.apple.asimov.net/documentation/programming/basic/49163108-Apple-II-Applesoft-BASIC-Programmer-s-Reference-Manual-Volume-2.pdf), Appendix H.1):
  - Text and lo-res page 1: `$0400` to `$07FF`
  - Applesoft program and variable space: `$0800` up to `HIMEM:`
  - Hi-res page 1: `$2000` to `$3FFF`
  - Hi-res page 2: `$4000` to `$5FFF`
  - DOS 3.3: `$9600` to `$BFFF`
  - Applesoft in ROM: `$D000` to `$F7FF`
- Program start pointer at `$67-$68` (103-104), `LOMEM:` at `$69-$6A` (105-106) (same manual, Appendix H.2).
- A single program line can hold up to 239 characters (same manual).

## Memory budget **[derived]**

From the map above, with DOS 3.3 resident:

| layout | free range | bytes for program, variables and strings |
|---|---|---|
| text and lo-res only (baudtrail's layout) | `$0801` to `$95FF` | 36,863 |
| hi-res page 1, program left at `$0801` | `$0801` to `$1FFF` | 6,143 |
| hi-res page 1, program moved to start at `$4001` | `$4001` to `$95FF` | 22,015 |

The first program byte sits at `$0801` because Applesoft keeps a zero byte at `$0800`. baudtrail targets at most 24,576 bytes (24 KB) for the tokenized `BAUDTRAIL` program so more than 12 KB stays free for variables, arrays and string space. Keeping large narrative prose (lab cards, event decks and node lists) in DOS 3.3 text files on disk rather than `DATA` lines in RAM keeps program size lean and garbage-collection pauses short.

## Safe POKE and PEEK locations (verified on IIe and jsbasic)

To keep the program 100% Applesoft without machine language, `AUDIT` permits `POKE` only to documented Apple IIe text-window, error-handler and soft-switch locations that also work on the pinned host interpreter:

| decimal | signed | hex | purpose |
|---|---|---|---|
| 32 | 32 | `$20` | Text window left margin |
| 33 | 33 | `$21` | Text window width |
| 34 | 34 | `$22` | Text window top margin (used for persistent split-screen HUD) |
| 35 | 35 | `$23` | Text window bottom margin |
| 36 | 36 | `$24` | Horizontal cursor position |
| 37 | 37 | `$25` | Vertical cursor position |
| 216 | 216 | `$D8` | `ONERR` active flag (`POKE 216,0` clears error trap) |
| 49168 | -16368 | `$C010` | Clear keyboard strobe |
| 49200 | -16336 | `$C030` | Speaker click toggle (no-op in headless tests) |
| 49232 to 49239 | -16304 to -16297 | `$C050-$C057` | Display soft switches (text, graphics, full, mixed, page 1/2, lo-res) |

Read-only `PEEK` additionally reads `222` (`$DE`, last `ONERR` error code, where `5` is DOS End of Data and `6` is File Not Found) and `49152` / `-16384` (`$C000`, keyboard latch).

## Deterministic cross-platform PRNG **[derived]**

Applesoft's built-in `RND(1)` differs in sequence between ROM Applesoft and JavaScript host interpreters. To give teachers deterministic "chalkboard seeds" that produce identical routes and hazards on both a real IIe and `jsbasic`, baudtrail uses a pure-Applesoft Lehmer/LCG step over integers well below Applesoft's 31-bit exact mantissa ceiling:

```basic
SN = SN * 75 + 74
SN = SN - INT(SN / 65537) * 65537
```

Maximum intermediate value: `65536 * 75 + 74 = 4,915,274`, which fits cleanly inside both Applesoft 40-bit floating point (exact integer precision up to 2^31 - 1) and IEEE-754 double precision. Every random draw produces the exact same sequence across platforms.

## DOS 3.3 data file design

Verified by reading `dos.js` in the pinned `jsbasic` commit:

- Supported DOS 3.3 commands in both real DOS 3.3 and `jsbasic`: `OPEN`, `APPEND`, `CLOSE`, `POSITION`, `READ`, `WRITE`, `DELETE`, `RENAME`, `MON`, `NOMON`, and null `CHR$(4)`.
- Not supported in `jsbasic`: `CHR$(4);"RUN ..."` program chaining. Therefore, `BAUDTRAIL` is kept as one modular program under 24 KB tokenized, and all large text assets live in DOS 3.3 sequential text files.
- Real DOS 3.3 `INPUT` splits lines on commas and colons. Data files therefore avoid unquoted commas and colons in fields read with `INPUT`, while `AUDIT` reads arbitrary Applesoft source lines character-by-character with `GET` until `CHR$(13)` so colons and commas in source code are preserved verbatim.
- `ONERR GOTO` skips the rest of its own line (`$F2E3 JSR REMN` in the [Applesoft ROM listing](https://www.txbobsc.com/scsc/scdocumentor/F1D5.html); the pinned interpreter does the same). Through v0.4.0 the `DELETE` before each save sat on that line and never ran. `AUDIT` now rejects the pattern.
- `RESUME` differs between the two: the ROM runs the failed statement again, the pinned interpreter continues after it. Storage tests run in both modes.
- DOS 3.3 text files imported with AppleCommander use `ac -ptx` (7-bit ASCII with `$0D` carriage-return line endings).

## Toolchain pins

- **AppleCommander 16.0**, released Dec 5, 2026 ([releases](https://github.com/AppleCommander/AppleCommander/releases/tag/16.0)), GPL-2.0. Release 16.0 ships native standalone `ac` binaries (`ac-linux-amd64-16.0`, `ac-windows-amd64-16.0.exe`, `ac-mac-aarch64-16.0`) as well as `AppleCommander-ac-16.0.jar`. `ac -dos140` creates an empty 140K DOS 3.3 disk image; `ac -bas` tokenizes and imports Applesoft text source directly onto the disk image; `ac -ptx` imports plain-text DOS files; `ac -ll` prints exact tokenized byte sizes.
- **Host interpreter: jsbasic** ([inexorabletash/jsbasic](https://github.com/inexorabletash/jsbasic), Apache-2.0), pinned to commit `bff32795f65d19527b8d96f60e22734d119262dd`.
- **jsbasic extensions rejected by `AUDIT`:** leading `:` line continuation, `==`, hexadecimal `$` literals, `HSCRN(`, and string `DEF FN` (`DEF FN ..$`).

## Still to verify on real hardware

- Save, resume and a power cut during a save on a real Disk II drive.
- Applesoft string garbage-collection pause duration on a real 1.02 MHz 65C02 Apple IIe across a full 5-leg playthrough (Stage 5 playtest).
- Byte-level check of `ac -bas` tokenized file loaded and `LIST`ed on a real IIe running DOS 3.3 (Stage 5 playtest).
