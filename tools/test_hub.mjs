#!/usr/bin/env node
// Frozen-route tests for the Era Hub: check, resend and keep, from one identical state.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeTempDiskDir, playScripted } from "./play.mjs";
import { ALPHABET, makeClassCode } from "./class_code.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  (cond ? console.log : console.error)(`${cond ? "[OK]  " : "[FAIL]"} ${msg}`);
}

// AC SD SN RL PM LG QT MN PT IG MD XM HY CW V4 HZ SC FS CS
// Leg 4 (HTTP/0.9), Classroom Fast. Every static hit is resent, so the only damage is what we load.
// The seeded leg event adds 5% before the hub: atHub is the copy wanted there.
const EVENT_BONUS = 5;
async function hub({ atHub: copyAtHub = 93, xmodem = 1, quarters = 20, leg = 4, actions }) {
  const copy = Math.min(100, copyAtHub - EVENT_BONUS);
  const f = [1, 1993, 5150, 2, 3, leg, quarters, 40, 12, copy, 3, xmodem, 1, 1, 1, 0, 300, 0, 0];
  const ck = [1, ...f].reduce((c, x) => (c * 31 + x + 1) % 65537, 1);
  const dir = makeTempDiskDir();
  try {
    fs.writeFileSync(path.join(dir, "SAVE1.TXT"), ["BTSAVE4", 1, ...f, ck].join("\n") + "\n");
    const queue = [...actions];
    let inHub = false;
    const res = await playScripted(dir, (prompt, out) => {
      if (prompt.includes("SELECT (1-7")) return "2";
      if (prompt.includes("CHOOSE ROUTE")) return "2";
      if (prompt.includes("(1/2)")) return "1";
      if (prompt.includes("HUB ACTION") || prompt.includes("BLOCK ACTION")) {
        inHub = true;
        return queue.length ? queue.shift() : undefined;
      }
      if (inHub && prompt.includes("PRESS RETURN") && out.includes(" DELIVERED!")) return undefined;
      return "";
    });
    const all = res.output;
    const at = all.indexOf("HUB TERMINAL");
    const huds = [...all.matchAll(/QT:(\d+) MN:(\d+) PT:(\d+) COPY:(\d+)%/g)]
      .map((m) => ({ i: m.index, qt: +m[1], mn: +m[2], pt: +m[3], copy: +m[4] }));
    const before = huds.filter((h) => h.i < at).pop();
    const after = huds.find((h) => h.i > at) || null;
    return { ok: res.ok, error: res.error, text: all.slice(at, after ? after.i : undefined), before, after };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

console.log("=== One damaged block at the Leg 4 hub ===");
const check = await hub({ actions: ["3", "K", "3", "K", "1"] });
const skip = await hub({ actions: ["1"] });
const retry = await hub({ actions: ["3", "R"] });
const raw = await hub({ xmodem: 0, actions: ["3", "R"] });

// Cost against the skip run, which cancels the delivery stipend both runs receive.
const spent = (r) => `${r.after.qt - r.before.qt - (skip.after.qt - skip.before.qt)}QT ${r.after.mn - r.before.mn}M copy ${r.before.copy}->${r.after.copy}`;

assert([check, skip, retry, raw].every((r) => r.ok), `All four runs reach the hub (${[check, skip, retry, raw].map((r) => r.error || "ok").join(",")})`);
assert([check, skip, retry].every((r) => JSON.stringify([r.before.qt, r.before.mn, r.before.pt, r.before.copy]) === JSON.stringify([skip.before.qt, skip.before.mn, skip.before.pt, 93])), "Check, skip and retry start from the same visible state at 93%");
assert(check.text.split("CHECK: 15/16 BLOCKS MATCH. COPY 93%").length === 3, "Checking twice reports the same 15/16 and 93%");
assert(spent(check) === spent(skip) && check.after.copy === 93, `Checking costs nothing and repairs nothing (${spent(check)})`);
assert(skip.after.copy === 93, "Skipping keeps the damage");
assert(spent(retry) === "0QT -1M copy 93->100", `A clean resend repairs the block and costs time (${spent(retry)})`);
assert(spent(raw) === "-1QT -2M copy 93->100", `Without XMODEM the same resend costs more (${spent(raw)})`);
assert(retry.text.includes("ROOM 204 MASTER DISK SENT 1 CLEAN BLOCK") && retry.text.includes("COPY 93% -> 100%"), "The screen names the clean source and the change");

const clean = await hub({ atHub: 105, actions: ["3", "1"] });
assert(clean.text.includes("CHECK: 16/16") && clean.text.includes("NOTHING TO RESEND.") && clean.after.copy === 100, "An intact copy offers no repair");
const pressed = await hub({ actions: ["Y", "1"] });
assert(pressed.text.includes("YOU PRESSED Y.") && spent(pressed) === spent(skip), "PRESS Y on the board works, and costs nothing");
const worse = await hub({ atHub: 79, actions: ["3", "R"] });
assert(worse.text.includes("CHECK: 13/16") && worse.after.copy === 86, "One resend repairs one block, not the whole copy");
const used = 20 - raw.before.qt;
const broke = await hub({ xmodem: 0, quarters: used, actions: ["3", "R", "1"] });
assert(broke.before.qt === 0 && broke.text.includes("NOT ENOUGH QUARTERS TO RESEND.") && broke.after.copy === 93, "With no quarters left a paid resend is refused and the copy is unchanged");

console.log("=== HTTP/0.9 reply ===");
const body = (r) => r.text.split("\n").slice(r.text.split("\n").findIndex((l) => l.startsWith("> GET")), undefined).slice(0, 4);
assert(body(clean)[0].startsWith("> GET /CLUB.HTML") && body(clean)[1] === "<H1>CREEKSIDE NEWS</H1>", "The HTTP/0.9 reply starts with the page body");
assert(!/200 OK/.test(body(clean).slice(0, 3).join("\n")), "No status line appears in the 0.9 exchange");
assert(body(skip)[1] === "<H1>CREEKS#DE N%WS</H1>", "A damaged copy shows its damage in the body");
for (const leg of [2, 3, 5]) {
  const r = await hub({ leg, actions: ["1"] });
  assert(r.ok && r.text.includes("POSTED TO BOARD!") && !r.text.includes("GET /CLUB"), `Leg ${leg} hub offers its actions and no HTTP text`);
}

console.log("=== LABCALC block repair drill ===");
async function drill(actions) {
  const dir = makeTempDiskDir();
  const queue = [...actions];
  let menus = 0;
  try {
    const r = await playScripted(dir, (prompt) => {
      if (prompt.includes("SELECT (1-8")) { menus += 1; return menus === 1 ? "5" : "Q"; }
      if (prompt.includes("DRILL ACTION")) return queue.shift() ?? "K";
      return "";
    }, { program: path.join(REPO_ROOT, "src", "LABCALC.bas") });
    const held = [...r.output.matchAll(/BLOCKS HELD: +(\d+) BEFORE +(\d+) AFTER/g)].map((m) => `${m[1]}>${m[2]}`);
    const pct = [...r.output.matchAll(/COPY PERCENT: (\d+) BEFORE +(\d+) AFTER/g)].map((m) => `${m[1]}>${m[2]}`);
    const mins = [...r.output.matchAll(/MINUTES USED: (\d+)/g)].map((m) => m[1]);
    return { ok: r.ok, out: r.output, sum: held.map((h, i) => `${h} ${pct[i]} ${mins[i]}M`).join(" | ") };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const d1 = await drill(["R", "K", "R", "R", "K"]);
assert(d1.ok && d1.sum === "15>16 93>100 1M | 16>16 100>100 2M", `Resend stores the rejected block once and never counts a repeat (${d1.sum})`);
const d2 = await drill(["C", "K", "C", "K"]);
assert(d2.sum === "15>15 93>93 0M | 16>16 100>100 0M", `Checking alone changes neither copy (${d2.sum})`);
const same = d1.out.split("BLK 09 SENT ... NO ACK HEARD").length === 3;
assert(same && !/LOST ACK|DUPLICATE/i.test(d1.out), "Both faults look alike and the drill does not name the answer");
const wide = [check, skip, retry, raw, clean, worse].flatMap((r) => r.text.split("\n")).concat(d1.out.split("\n"), d2.out.split("\n")).filter((l) => l.length > 39);
assert(wide.length === 0, `Hub and drill screens fit 39 columns ${wide.slice(0, 3).join(" / ")}`);

console.log("=== LABCALC block size lab ===");
{
  const SIZES = [32, 64, 128, 256, 512, 1024];
  const expected = (size, oneIn) => {
    const cost = Math.ceil(2048 / size) * (size + 4);
    return Math.round(cost / (1 - 1 / oneIn) ** (size + 4));
  };
  const dir = makeTempDiskDir();
  let menus = 0;
  const queue = [...SIZES, 0, ...SIZES, 4, 0].map(String);
  const r = await playScripted(dir, (p) => {
    if (p.includes("SELECT (1-8")) { menus += 1; return menus === 1 ? "6" : "Q"; }
    return p.includes("SIZE 8-2048") ? queue.shift() : "";
  }, { program: path.join(REPO_ROOT, "src", "LABCALC.bas") });
  fs.rmSync(dir, { recursive: true, force: true });
  const got = [...r.output.matchAll(/AVERAGE SENT (\d+)/g)].map((m) => +m[1]);
  const want = [20000, 1000].flatMap((n) => SIZES.map((s) => expected(s, n)));
  assert(r.ok && String(got) === String(want), `Average bytes sent match an independent calculation (${got})`);
  assert(r.output.includes("YOUR BEST SIZE: QUIET 256  NOISY 64"), "The best block is smaller on the noisy line");
  const long = r.output.split("\n").filter((l) => l.length > 39);
  assert(long.length === 0 && r.unread.length === 0, `Block size screens fit and stay readable ${[...long, ...r.unread].slice(0, 3).join(" / ")}`);
}

async function labcalc(item, replies) {
  const dir = makeTempDiskDir();
  let menus = 0;
  const queue = [...replies];
  const r = await playScripted(dir, (p) => {
    if (p.includes("SELECT (1-8")) { menus += 1; return menus === 1 ? item : "Q"; }
    return queue.shift() ?? "";
  }, { program: path.join(REPO_ROOT, "src", "LABCALC.bas") });
  fs.rmSync(dir, { recursive: true, force: true });
  const long = r.output.split("\n").filter((l) => l.length > 39);
  assert(r.ok && queue.length === 0 && long.length === 0 && r.unread.length === 0, `Item ${item} uses every answer, fits 39 columns and stays readable ${[r.error, ...queue, ...long, ...r.unread].filter(Boolean).slice(0, 3).join(" / ")}`);
  return r.output;
}

console.log("=== LABCALC packet path drill ===");
{
  // Wrong packet, wrong order, dead path A, then path B. Then both paths fail until the bridge is back.
  const out = await labcalc("7", ["2", "5", "21463", "12346", "A", "W", "A", "B", "", "4", "12356", "A", "B", "W", "B", ""]);
  assert(out.includes("#2 IS THERE. LOOK AGAIN.") && out.includes("NOT IN ORDER YET."), "Wrong answers are shown their consequence");
  assert((out.match(/NO REPLY FROM DENVER\./g) || []).length === 2 && out.includes("#5 ARRIVED. SENDS: 3  WAITED: 10M"), "Note 1: waiting does not help, the other path does");
  assert((out.match(/NO REPLY FROM BRIDGE\./g) || []).length === 2 && out.includes("#4 ARRIVED. SENDS: 3  WAITED: 10M"), "Note 2: the other path shares the fault, waiting helps");
  assert(out.includes("MEET AT ROOM 204 AFTER THE\nLAST BELL FOR THE NEW DISK") && out.includes("BRING ONE QUARTER AND YOUR\nCLUB CARD TO THE BUS STOP"), "Both notes come back whole");
}

console.log("=== Class codes ===");
{
  const good = makeClassCode({ seed: 9999, role: 3, mode: 3, score: 99999, copy: 100 });
  const low = makeClassCode({ seed: 1, role: 1, mode: 1, score: 0, copy: 0 });
  const mid = makeClassCode({ seed: 1978, role: 2, mode: 1, score: 2310, copy: 93 });
  const seen = await labcalc("8", [good, low.toLowerCase(), mid.replaceAll("-", ""), ""]);
  assert(["SEED 9999  SCORE 99999  COPY 100%", "ROLE: NIGHT OWL  MODE: CLASSROOM FAST", "SEED 1  SCORE 0  COPY 0%", "ROLE: WIREHEAD  MODE: LAB PERIOD", "SEED 1978  SCORE 2310  COPY 93%", "ROLE: EDITOR"].every((t) => seen.includes(t)), "Codes read back at both limits, in small letters and without dashes");
  const plain = mid.replaceAll("-", "");
  const slips = new Set();
  for (let i = 0; i < 10; i += 1) {
    for (const c of ALPHABET) if (c !== plain[i]) slips.add(plain.slice(0, i) + c + plain.slice(i + 1));
    if (i < 9 && plain[i] !== plain[i + 1]) slips.add(plain.slice(0, i) + plain[i + 1] + plain[i] + plain.slice(i + 2));
  }
  const out = await labcalc("8", [...slips, ""]);
  const caught = (out.match(/CHECK FAILED/g) || []).length;
  assert(caught === slips.size && !out.includes("SCORE "), `Every wrong letter and every swapped pair is caught (${caught} of ${slips.size})`);
}

console.log("=== Empty answers ===");
{
  const dir = makeTempDiskDir();
  let menus = 0;
  const r = await playScripted(dir, (p) => {
    if (p.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "5" : "7"; }
    return "";
  });
  fs.rmSync(dir, { recursive: true, force: true });
  assert(r.ok && menus === 2, `RETURN at the MODEM> prompt goes back to the menu (${r.error || "ok"})`);
}

if (failures > 0) {
  console.error(`\nHub suite failed with ${failures} failure(s).`);
  process.exit(1);
}
console.log("\nAll hub tests passed.");
