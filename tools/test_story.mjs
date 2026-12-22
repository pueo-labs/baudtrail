#!/usr/bin/env node
// The story turns on one flipped bit, so the bit must be real, the copy must pick the
// ending, and every scene must fit on a screen a player gets to read.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeTempDiskDir, playScripted } from "./play.mjs";

const SRC = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "src");
let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  (cond ? console.log : console.error)(`${cond ? "[OK]  " : "[FAIL]"} ${msg}`);
}

// The status bar is drawn again on every screen, so losing one copy loses nothing.
const lostText = (r) => r.unread.filter((l) => !/^( LEG \d\/5 |QT:-?\d+ MN:|MDM:|-{39}$)/.test(l));

const raw = fs.readFileSync(path.join(SRC, "STORY.TXT"), "utf8").trim().split("\n");
const pages = [];
for (let i = 1; i < raw.length; i += Number(raw[i]) + 1) pages.push(raw.slice(i + 1, i + 1 + Number(raw[i])));
const announcements = pages.slice(18).map((p) => p[0]);

const flips = (a, b) => (a.charCodeAt(0) ^ b.charCodeAt(0)).toString(2).replace(/0/g, "").length;
assert(flips("V", "W") === 1, "V and W are one bit apart in ASCII, as the ending says");
assert(pages.length === Number(raw[0]) && announcements.length === 20 && new Set(announcements).size === 20, "Every page is where the program looks, with 20 different announcements");
assert(pages.slice(0, 5).concat(pages.slice(8, 14), pages.slice(15, 18)).every((p) => p.join("\n").includes("(FICTION)")), "Every scene and ending is labeled FICTION");

// AC SD SN RL PM LG QT MN PT IG MD XM HY CW V4 HZ SC FS CS: start at leg 5 with a chosen copy.
async function finish(copy) {
  const f = [1, 1993, 5150, 2, 3, 5, 40, 40, 12, copy, 3, 1, 1, 1, 1, 0, 300, 0, 0];
  const ck = [1, ...f].reduce((c, x) => (c * 31 + x + 1) % 65537, 1);
  const dir = makeTempDiskDir();
  try {
    fs.writeFileSync(path.join(dir, "SAVE1.TXT"), ["BTSAVE4", 1, ...f, ck].join("\n") + "\n");
    let menus = 0;
    const r = await playScripted(dir, (p) => {
      if (p.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "2" : "7"; }
      return p.includes("CHOOSE ROUTE") ? "2" : p.includes("INITIALS") ? "SYS" : p.includes("PRESS") ? "" : "1";
    });
    const end = r.output.slice(r.output.indexOf("CARRIER COMPLETE"));
    return { r, end, copy: Number((/COPY:(\d+)%/.exec(end) || [])[1]) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const LAST = { 1: "WE SAVED YOUR CHAIR.", 2: "WE SA#ED YOUR CHAIR.", 3: "WE SAWED Y%UR CH$IR." };
const seen = new Set();
const wrong = [];
for (const start of [100, 90, 85, 70, 64, 60, 45]) {
  const { r, end, copy } = await finish(start);
  const want = copy >= 95 ? 1 : copy >= 70 ? 2 : 3;
  const shown = Object.keys(LAST).filter((k) => end.includes(LAST[k])).map(Number);
  seen.add(want);
  if (!r.ok || lostText(r).length || shown.length !== 1 || shown[0] !== want) wrong.push(`${start}->${copy}: ${shown} want ${want} ${r.error || ""} ${lostText(r).slice(0, 2)}`);
  if (copy === 100) assert(end.includes("LOST - ONE RETAINER. IT IS RONS."), "A perfect copy prints the newsletter with no static");
}
assert(wrong.length === 0 && seen.size === 3, `The delivered copy picks each of the three endings ${wrong.join(" | ")}`);

// Lose three times on one disk with one seed: a retry must open on a scene not seen yet.
const dir = makeTempDiskDir();
try {
  let menus = 0;
  const r = await playScripted(dir, (p) => {
    if (p.includes("SELECT (1-7")) { menus += 1; return menus <= 3 ? "1" : "7"; }
    if (p.includes("SEED:")) return "1978";
    if (p.includes("PRESS")) return "";
    if (p.includes("MODE")) return "3";
    if (p.includes("BUY")) return "0";
    return p.includes("(C/S)") ? "C" : p.includes("(1/2)") ? "2" : "1";
  });
  const lines = r.output.split("\n");
  const openings = [pages[0], ...pages.slice(8, 14)].map((p) => p[0]);
  const first = lines.filter((l) => openings.includes(l));
  assert(r.ok && first.length === 3 && first[0] === openings[0] && new Set(first).size === 3, `The first run gets the full opening, retries get new ones ${JSON.stringify(first)}`);
  const eraOf = lines.flatMap((l, i) => (announcements.includes(l) ? [[Math.floor(announcements.indexOf(l) / 4) + 1, Number(/LEG (\d)/.exec(lines.slice(0, i).reverse().find((x) => x.startsWith(" LEG ")))[1])]] : []));
  assert(eraOf.length > 5 && eraOf.every(([a, b]) => a === b), "Announcements stay in their own era, so running stories happen in order");
  const lost = r.output.split("CARRIER LOST").slice(1);
  assert(lost.length === 3 && lost.every((t) => t.includes("P.S. TERRY - WE\nNO CARRIER")) && !/SAVED YOUR|CLICK WAS ME/.test(r.output), "A lost run stops at the last line and does not say who did it or what she wrote");
  assert(lostText(r).length === 0, `Nothing scrolls away unread ${lostText(r).slice(0, 3)}`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exit(failures > 0 ? 1 : 0);
