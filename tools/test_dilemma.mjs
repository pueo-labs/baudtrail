#!/usr/bin/env node
// DILEMMA: one broken file per rule, a dilemma written and then met in the game,
// restore, and disk errors. Each disk test runs with host and ROM-style RESUME.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeTempDiskDir, playScripted } from "./play.mjs";

const SRC = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "src");
const program = path.join(SRC, "DILEMMA.bas");
const shipped = fs.readFileSync(path.join(SRC, "EVENTS.TXT"), "utf8").replace(/\r\n/g, "\n");
let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  (cond ? console.log : console.error)(`${cond ? "[OK]  " : "[FAIL]"} ${msg}`);
}
const read = (dir, name) => fs.readFileSync(path.join(dir, name), "utf8").replace(/\r\n/g, "\n");

async function run(dir, replies, options = {}) {
  const queue = [...replies];
  const r = await playScripted(dir, (p) => queue.shift() ?? (p.includes("SELECT") ? "Q" : ""), { program, ...options });
  const long = r.output.split("\n").filter((l) => l.length > 39 && !/: /.test(l));
  if (!r.ok || long.length || r.unread.length) assert(false, `Runs clean: ${r.error} ${long.slice(0, 2)} ${r.unread.slice(0, 2)}`);
  return r.output;
}

// line is counted from 1, as DILEMMA reports it. Event 1 starts at line 2.
const edit = (line, text) => { const l = shipped.split("\n"); l[line - 1] = text; return l.join("\n"); };
const FILES = {
  "GOOD FILE. 25 EVENTS. NO RULE BROKEN.": shipped,
  "LINE 1 MUST BE A COUNT 1 TO 25": edit(1, "LOTS"),
  "LINE 2 LEG MUST BE 1 TO 5": edit(2, "6"),
  "LEG 1 HAS 4 EVENTS. IT NEEDS 5": edit(2, "2"),
  "LINE 4 HAS A COMMA COLON OR QUOTE": edit(4, "WAIT, WHAT"),
  "LINE 5 IS EMPTY": edit(5, ""),
  "LINE 5 NEEDS PLAIN CAPITAL LETTERS": edit(5, "Quiet line"),
  "LINE 4 IS 40 LONG. MOST IS 39": edit(4, "X".repeat(40)),
  "LINE 6 IS 35 LONG. MOST IS 34": edit(6, "X".repeat(35)),
  "LINE 7 MUST BE A WHOLE NUMBER": edit(7, "1.5"),
  "LINE 8 MUST BE -20 TO 20": edit(8, "-21"),
  "LINE 18 IS NOT A GEAR WORD": edit(18, "TOASTER"),
  "LINE 18 CHOICE 2 IS NEVER WORSE": edit(8, "-9"),
  "LINE 7 MUST BE A WHOLE NUMBER ": edit(7, "1E99"),
  "LINE 1 MUST BE A COUNT 1 TO 25 ": edit(1, "1E99"),
  "LINE 4 STARTS WITH A SPACE": edit(4, "  "),
  "LINE 426 NEEDS A RETURN AT THE END": shipped.trimEnd(),
  "FILE ENDS TOO SOON": shipped.split("\n").slice(0, 400).join("\n"),
  "MORE LINES THAN THE COUNT SAYS": `${shipped}EXTRA\n`,
  "NO SUCH FILE, OR IT IS EMPTY.": null
};
// Line 8 is minutes for choice 1 of event 1. Make every number of choice 1 no better.
FILES["LINE 18 CHOICE 2 IS NEVER WORSE"] = (() => {
  const l = shipped.split("\n");
  ["-1", "-4", "0", "0"].forEach((x, i) => { l[6 + i] = x; });
  ["0", "-4", "0", "0"].forEach((x, i) => { l[12 + i] = x; });
  return l.join("\n");
})();
console.log("=== Checking files ===");
for (const romResume of [false, true]) {
  const missed = [];
  for (const [message, text] of Object.entries(FILES)) {
    const dir = makeTempDiskDir();
    if (text !== null) fs.writeFileSync(path.join(dir, "MINE.TXT"), text);
    const out = await run(dir, ["1", "MINE.TXT", "", "Q"], { romResume });
    if (!out.includes(message.trim()) || !out.includes("DILEMMA CLOSED.")) missed.push(`${message} -> ${out.slice(out.indexOf("READING"), out.indexOf("READING") + 300)}`);
    if (read(dir, "EVENTS.TXT") !== shipped) missed.push(`${message} changed EVENTS.TXT`);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert(missed.length === 0, `${romResume ? "ROM" : "Host"} RESUME: all ${Object.keys(FILES).length} files get the right report ${missed.join(" | ")}`);
}

const MINE = ["2", "1", "A", "the coach needs the phone", "GAME NIGHT. COACH TAPS HIS WATCH.", "YOUR FILE IS HALF SENT.",
  "FINISH THE FILE FIRST", "0", "0", "-2", "0", "COACH SIGHS LOUDLY.",
  "HANG UP AND CALL BACK", "-1", "-2", "0", "0", "POLITE BUT PRICEY.", "0", "Y", "", "Q"];

console.log("=== Writing a dilemma ===");
for (const romResume of [false, true]) {
  const dir = makeTempDiskDir();
  const out = await run(dir, MINE, { romResume });
  const lines = read(dir, "EVENTS.TXT").trim().split("\n");
  const same = lines.length === 426 && lines.slice(86).join() === shipped.trim().split("\n").slice(86).join();
  assert(out.includes("SAVED. RUN BAUDTRAIL") && same && lines.filter((l) => l === "THE COACH NEEDS THE PHONE").length === 5, "Fills all 5 spots of leg 1 and leaves the other legs alone");
  assert(!fs.existsSync(path.join(dir, "EVENTS.NEW")), "Leaves no work file behind");
  assert((await run(dir, ["1", "", "", "Q"], { romResume })).includes("NO RULE BROKEN"), "The checker accepts what the writer saved");
  let menus = 0;
  const game = await playScripted(dir, (p) => {
    if (p.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "1" : undefined; }
    if (p.includes("DECISION")) return undefined;
    if (p.includes("MODE")) return "3";
    return p.includes("SEED") ? "1978" : "2";
  });
  assert(game.ok && /LAB EVENT \(FICTION\) +\nTHE COACH NEEDS THE PHONE\nGAME NIGHT\./.test(game.output), "The game shows it, labeled FICTION");
  const back = await run(dir, ["3", "Y", "", "Q"], { romResume });
  assert(back.includes("ORIGINAL EVENTS ARE BACK.") && read(dir, "EVENTS.TXT").trim() === shipped.trim(), "Restore brings the shipped events back");
  fs.rmSync(dir, { recursive: true, force: true });
}
{
  const dir = makeTempDiskDir();
  const oneSided = [...MINE]; oneSided.splice(9, 1, "0"); // choice 1 now costs nothing
  oneSided.splice(oneSided.length - 4, 0, "");
  const out = await run(dir, oneSided.slice(0, 19).concat(["", "", "", "Q"]));
  assert(out.includes("CHOICE 1 IS NEVER WORSE") && read(dir, "EVENTS.TXT") === shipped, "A one-sided dilemma is sent back, and stopping saves nothing");
  // INPUT would keep only the text before the comma, and see ", THEN" as an empty line.
  const commas = [...MINE]; commas.splice(3, 0, "COACH, NEEDS IT", ", THEN", "GAME: NIGHT");
  const kept = await run(dir, commas.map((x) => (x === "Y" ? "N" : x)));
  assert((kept.match(/HAS A COMMA COLON OR QUOTE/g) || []).length === 3 && kept.includes("LAB EVENT (FICTION)                   \nTHE COACH NEEDS THE PHONE\n"), "A comma or colon is refused with a reason, not cut off");
  const erased = [...MINE]; erased[3] = "XY\b\b\bTHE COACHX\x7f NEEDS THE PHONE";
  assert((await run(dir, erased.map((x) => (x === "Y" ? "N" : x)))).includes("\nTHE COACH NEEDS THE PHONE\n"), "The left arrow and DELETE keys erase");
  const odd = await run(dir, ["2", "1E99", "2", "1", "1E99", "2", "1", "A", "T", "S", "S", "C", "1E99", "", "", "Q"]);
  assert(odd.includes("DILEMMA CLOSED."), "1E99 at any number prompt is refused, not a crash");
  const bad = edit(100, "WAIT, WHAT");
  fs.writeFileSync(path.join(dir, "EVENTS.TXT"), bad);
  const refused = await run(dir, ["2", "", "Q"]);
  assert(refused.includes("IT HAS PROBLEMS.") && read(dir, "EVENTS.TXT") === bad, "A damaged file is not written over");
  fs.writeFileSync(path.join(dir, "EVENTS.TXT"), shipped);
  const no = await run(dir, MINE.map((x) => (x === "Y" ? "N" : x)));
  assert(no.includes("NOTHING SAVED.") && read(dir, "EVENTS.TXT") === shipped, "Answering N saves nothing");
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log("=== Disk errors while saving ===");
for (const romResume of [false, true]) {
  const dir = makeTempDiskDir();
  const out = await run(dir, MINE, {
    romResume,
    onDiskWrite(name, next, prev, basic) {
      if (name === "EVENTS.NEW" && next.length > 100) throw new basic.RuntimeError("Disk full", 9);
      return undefined;
    }
  });
  assert(out.includes("DISK ERROR 9") && out.includes("EVENTS.TXT IS UNCHANGED.") && read(dir, "EVENTS.TXT") === shipped && !fs.existsSync(path.join(dir, "EVENTS.NEW")), `${romResume ? "ROM" : "Host"} RESUME: a full disk leaves EVENTS.TXT alone and no partial file`);
  const locked = await run(dir, MINE, {
    romResume,
    onDiskDelete(name, basic) { if (name === "EVENTS.TXT") throw new basic.RuntimeError("File locked", 10); }
  });
  assert(locked.includes("TYPE UNLOCK EVENTS.TXT") && locked.includes("EVENTS.TXT IS UNCHANGED.") && read(dir, "EVENTS.TXT") === shipped && !fs.existsSync(path.join(dir, "EVENTS.NEW")), "A locked file gets the right advice");
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exit(failures > 0 ? 1 : 0);
