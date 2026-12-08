# Apple IIe research

Facts read from the linked primary sources on Dec 7, 2026 (PT).

## CPU and memory

- "The CPU is a 65C02 microprocessor ... In the Apple IIe, the 65C02 runs at 1.02 MHz" ([Apple IIe Technical Reference Manual](https://archive.org/details/Apple_IIe_Technical_Reference_Manual), chapter 1). The original IIe used the 6502; baudtrail needs no 65C02 features because Applesoft is the same on both.
- The 128K configuration adds 64K of auxiliary memory on an extended 80-column card, and the same manual warns: "Do not attempt to use the auxiliary memory from a BASIC program."
- Apple IIe memory map ([Applesoft BASIC Programmer's Reference Manual, Volume 2](https://www.apple.asimov.net/documentation/programming/basic/49163108-Apple-II-Applesoft-BASIC-Programmer-s-Reference-Manual-Volume-2.pdf), Appendix H.1): text and lo-res page 1 at $0400 to $07FF; Applesoft program and variable space from $0800 up to the setting of `HIMEM:`; hi-res page 1 at $2000 to $3FFF; hi-res page 2 at $4000 to $5FFF; DOS at $9600 to $BFFF; Applesoft in ROM at $D000 to $F7FF.
- Program start pointer at $67-$68 (103-104), `LOMEM:` at $69-$6A (105-106) (same manual, Appendix H.2).
- A single program line can hold up to 239 characters (same manual).

## Memory budget **[derived]**

From the map above, with DOS 3.3 resident:

| layout | free range | bytes for program, variables and strings |
|---|---|---|
| text and lo-res only (baudtrail's plan) | $0801 to $95FF | 36,863 |
| hi-res page 1, program left at $0801 | $0801 to $1FFF | 6,143 |
| hi-res page 1, program moved to start at $4001 | $4001 to $95FF | 22,015 |

The first program byte sits at $0801 because Applesoft keeps a zero byte at $0800. The plan budgets at most 24K for the tokenized program, leaving more than 12K for variables, arrays and strings, so string garbage collection pauses stay short. The pause length is measured in Stage 2, not assumed.

## Toolchain

- **AppleCommander 16.0**, released Dec 5, 2026 ([releases](https://github.com/AppleCommander/AppleCommander/releases)), GPL-2.0, a Java tool set. `bt` "Transforms an AppleSoft program from text back to its tokenized state" ([bt](https://applecommander.github.io/cli/bt/)); `ac -dos140` "creates an empty 140K DOS 3.3 disk image" and `ac -bas` imports an Applesoft program from text ([ac](https://applecommander.github.io/cli/ac/)).
- **Host interpreter candidate: jsbasic** ([inexorabletash/jsbasic](https://github.com/inexorabletash/jsbasic), Apache-2.0, 210 stars, last push Oct 2024). Its README warns that it compiles BASIC to JavaScript (so syntax errors appear before run time), implements "only a subset of DOS 3.3 and ProDOS useful for basic file I/O", supports only common `PEEK`, `POKE` and `CALL` locations, and adds extensions beyond Applesoft. The auditor must therefore reject those extensions so that a program passing on jsbasic also runs on a real IIe.

## Unverified

- Whether jsbasic's DOS subset can read the source files the auditor needs (Stage 1 decides).
- Applesoft string garbage collection timing for the planned string sizes (Stage 2 measures).
- Whether `bt` output is byte-identical to a program typed and saved on a real IIe (Stage 4 compares).
