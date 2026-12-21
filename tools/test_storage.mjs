#!/usr/bin/env node
// Host-side fault tests for the two-slot save and logbook store in src/BAUDTRAIL.bas.
// These are pinned-host results. They do not measure a real Disk II drive: a cut
// that damages the DOS 3.3 catalog or VTOC sector is outside what this can show.

import fs from "node:fs";
import path from "node:path";
import { makeTempDiskDir, playScripted } from "./play.mjs";

// Sections are independent. Run one by name, or all of them with no argument.
const SECTIONS = ["states-host", "states-rom", "cuts-0", "cuts-1", "cuts-2", "cuts-3", "faults"];
const only = process.argv[2];
if (only && !SECTIONS.includes(only)) throw new Error(`Unknown section ${only}. Use: ${SECTIONS.join(", ")}`);
const wants = (name) => !only || only === name;

let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  (cond ? console.log : console.error)(`${cond ? "[OK]  " : "[FAIL]"} ${msg}`);
}

function checksum(kind, numbers) {
  return numbers.reduce((ck, x) => (ck * 31 + x + 1) % 65537, kind);
}
function record(kind, gen, fields, header = kind === 1 ? "BTSAVE4" : "BTLOG3") {
  return [header, gen, ...fields, checksum(kind, [gen, ...fields])].join("\n") + "\n";
}
// AC SD SN RL PM LG QT MN PT IG MD XM HY CW V4 HZ SC FS CS
const RUN_A = [1, 1984, 1234, 1, 3, 2, 21, 33, 9, 93, 2, 1, 1, 0, 0, 2, 345, 0, 1];
const RUN_B = [1, 2026, 4321, 3, 3, 4, 8, 12, 5, 79, 3, 0, 1, 1, 1, 6, 1200, 1, 0];
const code = (s) => [...s].reduce((x, c) => x * 64 + c.charCodeAt(0) - 32, 0);
const EMPTY_ROW = [code("---"), 0, 0, 0];
const log = (runs, cards, badges, name) =>
  [runs, cards, badges, code(name), 1500, 93, 1984, ...EMPTY_ROW, ...EMPTY_ROW, ...EMPTY_ROW, ...EMPTY_ROW];
const LOG_A = log(5, 0b111, 1, "AAA");
const LOG_B = log(6, 0b11111, 3, "BBB");

async function withDisk(files, fn) {
  const dir = makeTempDiskDir();
  try {
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
    return await fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const read = (dir, name) => {
  const p = path.join(dir, name);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
};

// Boot, open the Hall, then resume if a run is offered. Returns what the player sees.
async function boot(dir, options = {}) {
  let menus = 0;
  const res = await playScripted(dir, (prompt) => {
    if (prompt.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "4" : menus === 2 ? "2" : "7"; }
    if (prompt.includes("CHOOSE ROUTE")) return undefined;
    return "";
  }, options);
  const o = res.output;
  const hud = o.match(/LEG (\d)\/5[^\n]*\nQT:(\d+) MN:(\d+) PT:(\d+) COPY:(\d+)% SD:(\d+)\nMDM:([^\n]*)/);
  return {
    ok: res.ok, error: res.error, output: o,
    run: hud ? hud.slice(1).join("|") : "none",
    log: [o.match(/RUNS ON DISK: (\d+)/)?.[1], o.match(/CODEX \((\d+)/)?.[1], o.match(/BADGES \((\d)/)?.[1],
      o.match(/^ {2}1 {2}(.{3}) /m)?.[1]].join("|"),
    note: ["CUT SHORT", "UNREADABLE SAVE", "UNREADABLE LOGBOOK"].filter((n) => o.includes(n)).join(",")
  };
}

const SEE_A = "2|21|33|9|93|1984|1200 AT GR:[XM][AT] STRK:1";
const SEE_B = "4|8|12|5|79|2026|9600 V32 GR:[AT][70][V4] STRK:0";
const SEE_LOG_A = "5|3|1|AAA";
const SEE_LOG_B = "6|5|2|BBB";

// ROM and host interpreters resume differently, so check both.
for (const romResume of [false, true]) {
  if (!wants(romResume ? "states-rom" : "states-host")) continue;
  const mode = romResume ? "ROM-style RESUME" : "host RESUME";
  console.log(`=== Storage states (${mode}) ===`);
  const opt = { romResume };

  await withDisk({}, async (dir) => {
    const r = await boot(dir, opt);
    assert(r.ok && r.run === "none" && r.note === "" && r.log === "0|0|0|---", `Fresh disk: no save, no warning (${r.error || "ok"})`);
    assert(!fs.readdirSync(dir).some((f) => /^(SAVE|LOG)/.test(f)), "Fresh disk: looking for saves leaves no stray files");
  });

  await withDisk({ "SAVE1.TXT": record(1, 7, RUN_A), "SAVE2.TXT": record(1, 8, RUN_B), "LOG1.TXT": record(2, 4, LOG_B), "LOG2.TXT": record(2, 3, LOG_A) }, async (dir) => {
    const r = await boot(dir, opt);
    assert(r.run === SEE_B && r.log === SEE_LOG_B && r.note === "", "Newest good slot wins in either position");
  });

  const bad = [
    ["future version", record(1, 9, RUN_B, "BTSAVE5"), "UNREADABLE SAVE"],
    ["wrong checksum", record(1, 9, RUN_B).replace("\n2026\n", "\n2027\n"), "CUT SHORT"],
    ["out-of-range leg", record(1, 9, RUN_B.with(5, 9)), "CUT SHORT"],
    ["negative field", record(1, 9, RUN_B).replace("\n12\n", "\n-12\n"), "CUT SHORT"],
    ["overflowing number", record(1, 9, RUN_B).replace("\n1200\n", "\n9E99\n"), "CUT SHORT"]
  ];
  for (const [name, text, note] of bad) {
    await withDisk({ "SAVE1.TXT": record(1, 8, RUN_A), "SAVE2.TXT": text }, async (dir) => {
      const r = await boot(dir, opt);
      assert(r.ok && r.run === SEE_A && r.note === note, `${name}: previous save loads whole, player is told (${r.note})`);
      assert(read(dir, "SAVE2.TXT") === text, `${name}: the unreadable file is left untouched`);
    });
  }

  const legacy = (v, f) => [`BTSAVE${v}`, ...f.slice(1, 15 + v + 1)].join("\n") + "\n";
  for (const v of [1, 2, 3]) {
    await withDisk({ "SAVE.TXT": legacy(v, RUN_B) }, async (dir) => {
      const r = await boot(dir, opt);
      assert(r.run === SEE_B, `BTSAVE${v} opens with every field`);
      assert(read(dir, "SAVE.TXT") === legacy(v, RUN_B), `BTSAVE${v} original is not modified`);
    });
  }
  await withDisk({ "SAVE.TXT": legacy(3, RUN_B).split("\n").slice(0, 9).join("\n") }, async (dir) => {
    const r = await boot(dir, opt);
    assert(r.ok && r.run === "none" && r.note === "UNREADABLE SAVE", "Truncated BTSAVE3 is reported, never half loaded");
  });
  for (const [v, n] of [[1, 12], [2, 16]]) {
    const cards = Array.from({ length: n }, (_, i) => (i < 5 ? 1 : 0));
    const text = [`BTLOG${v}`, 6, ...cards, 1, 1, 0, 0, 0, 0, 0, 0, "BBB", 1500, 93, 1984,
      ...Array(4).fill(["---", 0, 0, 0]).flat()].join("\n") + "\n";
    await withDisk({ "LOG.TXT": text }, async (dir) => {
      const r = await boot(dir, opt);
      assert(r.log === SEE_LOG_B && r.note === "" && read(dir, "LOG.TXT") === text, `BTLOG${v} opens with runs, cards, badges and Hall`);
    });
  }
}

// Every byte boundary of an in-place overwrite: new bytes, then whatever was there.
{
  let part = 0;
  const cases = [
    { file: "SAVE1.TXT", kind: 1, oldest: record(1, 7, RUN_B.with(6, 99)), prior: { "SAVE2.TXT": record(1, 8, RUN_A) }, next: record(1, 9, RUN_B), pick: "run", before: SEE_A, after: SEE_B },
    { file: "LOG2.TXT", kind: 2, oldest: record(2, 2, LOG_A.with(0, 4)), prior: { "LOG1.TXT": record(2, 3, LOG_A) }, next: record(2, 4, LOG_B), pick: "log", before: SEE_LOG_A, after: SEE_LOG_B }
  ];
  for (const c of cases) {
    for (const existing of [c.oldest, ""]) {
      if (!wants(`cuts-${part++}`)) continue;
      console.log(`=== Cut ${c.file} at every byte, over ${existing ? "an older record" : "a new file"} ===`);
      let before = 0; let after = 0; const wrong = []; let silent = 0;
      for (let cut = 0; cut <= c.next.length; cut += 1) {
        const torn = c.next.slice(0, cut) + existing.slice(cut);
        await withDisk({ ...c.prior, [c.file]: torn }, async (dir) => {
          const r = await boot(dir);
          if (r.ok && r[c.pick] === c.before) before += 1;
          else if (r.ok && r[c.pick] === c.after) after += 1;
          else wrong.push(`${cut}:${r[c.pick]}:${r.error || ""}`);
          if (r[c.pick] === c.before && r.note === "" && torn !== existing) silent += 1;
        });
      }
      assert(wrong.length === 0 && before > 0 && after > 0,
        `${c.file} over ${existing ? "older record" : "new file"}: ${c.next.length + 1} cuts, ${before} load previous, ${after} load new, ${wrong.length} blended ${wrong.slice(0, 3).join(" ")}`);
      assert(silent === 0, `${c.file}: every cut that lost the newest record is announced (${silent} silent)`);
    }
  }
}

// Drive the real save routine and fail it at each stage.
if (wants("faults")) await faults();

async function faults() {
console.log("=== Faults during a real save ===");
const saver = (extra = {}) => {
  let menus = 0; let tries = 0;
  return (prompt) => {
    if (prompt.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "2" : "7"; }
    if (prompt.includes("CHOOSE ROUTE")) return "2";
    if (prompt.includes("(1/2)")) return "1";
    if (prompt.includes("HUB ACTION")) return "1";
    if (prompt.includes("BUY ITEM")) return "0";
    if (prompt.includes("WRITE OVER")) return extra.consent || "N";
    if (prompt.includes("CHOICE (C/S)")) { tries += 1; return tries === 1 ? "S" : undefined; }
    return "";
  };
};
const START = { "SAVE1.TXT": record(1, 7, RUN_B), "SAVE2.TXT": record(1, 8, RUN_A), "LOG1.TXT": record(2, 3, LOG_A) };
const { "SAVE1.TXT": _omit, ...START_NEW } = START;

await withDisk(START, async (dir) => {
  const r = await playScripted(dir, saver());
  assert(r.output.includes("GAME SAVED AND CHECKED!") && read(dir, "SAVE1.TXT").startsWith("BTSAVE4\n9\n"), "Good save lands in the older slot as generation 9");
  assert(read(dir, "SAVE2.TXT") === START["SAVE2.TXT"], "Good save leaves the previous generation byte for byte");
});
for (const [stage, files, cut] of [
  ["create", START_NEW, (next) => (next === "" ? "" : null)],
  ["write", START, (next, prev) => next.slice(0, 40) + prev.slice(40)],
  ["close", START, (next, prev) => next.slice(0, -2) + prev.slice(next.length - 2)]
]) {
  await withDisk(files, async (dir) => {
    let hit = false;
    const r = await playScripted(dir, saver(), {
      onDiskWrite: (name, next, prev) => {
        if (name !== "SAVE1.TXT" || hit) return undefined;
        const torn = cut(next, prev ?? "");
        if (torn === null) return undefined;
        hit = true;
        return torn;
      }
    });
    const again = await boot(dir);
    assert(hit && !r.ok && again.run === SEE_A && again.note.includes("CUT SHORT"), `Power cut at ${stage}: restart loads the previous run whole and says so`);
  });
}
for (const romResume of [false, true]) {
  for (const [name, errCode] of [["write protected", 4], ["disk full", 9], ["I/O error", 8]]) {
    await withDisk(START, async (dir) => {
      const r = await playScripted(dir, saver(), {
        romResume,
        onDiskWrite: (file, next, prev, basic) => {
          if (file === "SAVE1.TXT") throw new basic.RuntimeError(name, errCode);
        }
      });
      assert(r.ok && r.output.includes("DISK WRITE FAILED. PRIOR COPY IS SAFE.") && !r.output.includes("GAME SAVED") && read(dir, "SAVE2.TXT") === START["SAVE2.TXT"],
        `${name} (${romResume ? "ROM" : "host"} RESUME): reported, run continues, prior save intact (${r.error || "ok"})`);
    });
  }
}
for (const consent of ["N", "Y"]) {
  const future = record(1, 9, RUN_B, "BTSAVE5");
  await withDisk({ ...START, "SAVE1.TXT": future }, async (dir) => {
    const r = await playScripted(dir, saver({ consent }));
    const kept = read(dir, "SAVE1.TXT") === future;
    assert(r.output.includes("WRITE OVER IT?") && kept === (consent === "N"), `Newer-version save: asked first, ${consent === "N" ? "kept on N" : "replaced on Y"}`);
  });
}

// Finishing the saved run retires it, and it stays retired after a restart.
await withDisk({ "SAVE1.TXT": record(1, 1, RUN_B.with(6, 200).with(7, 90).with(8, 90).with(9, 100)) }, async (dir) => {
  let menus = 0;
  const r = await playScripted(dir, (prompt) => {
    if (prompt.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "2" : "7"; }
    if (prompt.includes("CHOOSE ROUTE")) return "2";
    if (prompt.includes("(1/2)") || prompt.includes("HUB ACTION")) return "1";
    if (prompt.includes("BUY ITEM")) return "0";
    if (prompt.includes("(C/S)")) return "C";
    return "";
  });
  const again = await boot(dir);
  assert(r.output.slice(r.output.indexOf("CARRIER COMPLETE")).includes("RESUME SAVED RUN (NONE)"), "A finished run leaves the menu at once");
  assert(r.output.includes("CARRIER COMPLETE") && again.run === "none" && again.note === "", "A finished run is no longer offered after a restart");
});
}

if (failures > 0) {
  console.error(`\nStorage suite failed with ${failures} failure(s).`);
  process.exit(1);
}
console.log("\nAll storage fault tests passed.");
