#!/usr/bin/env node
// Seeded junk-input games: no crash, no line past column 39, no text the player never
// had a chance to read. Usage: node tools/test_fuzz.mjs [lane] (0 to 4; default all)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeTempDiskDir, playScripted } from "./play.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAMES = 25;
const JUNK = ["", "0", "1", "2", "3", "4", "5", "6", "7", "8", "-1", "1.5", "1E9", "1E99", "9E9999", "99999999999", "65536", "R", "K", "C", "S", "N", "Y",
  "H", "?", "y", " ", ",", "A,B", "1:2", "\"", "ABC", "HELP", "ATDT", "CALC", "x".repeat(200)];
// Redrawn on every screen, so losing one copy loses nothing.
const REDRAWN = /^( LEG \d\/5 |QT:-?\d+ MN:|MDM:|-{39}$|\?REENTER|\?EXTRA IGNORED|\?+$)/;

let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  (cond ? console.log : console.error)(`${cond ? "[OK]  " : "[FAIL]"} ${msg}`);
}

const lanes = process.argv[2] === undefined ? [0, 1, 2, 3, 4] : [Number(process.argv[2])];
for (const lane of lanes) {
  const tool = { 3: "LABCALC", 4: "DILEMMA" }[lane];
  const crashes = new Map(); const wide = new Set(); const unread = new Set();
  let prompts = 0;
  for (let game = 0; game < GAMES; game += 1) {
    let seed = (lane * 7919 + game * 104729 + 1) % 65537;
    const pick = (n) => { seed = (seed * 75 + 74) % 65537; return seed % n; };
    const care = pick(3); // 0 mostly junk, 2 mostly sensible
    const dir = makeTempDiskDir();
    let steps = 0; let last = 0; let trail = [];
    try {
      const res = await playScripted(dir, (prompt, out) => {
        for (const line of out.slice(last).split("\n")) {
          if (line.length > 39 && !/xxxx/i.test(line) && !/[:?>] /.test(line)) wide.add(line);
        }
        last = out.length;
        steps += 1;
        if (steps > 220) return undefined;
        let reply = JUNK[pick(JUNK.length)];
        if (pick(3) < care) {
          reply = prompt.includes("SELECT") ? (tool ? String(1 + pick(tool === "LABCALC" ? 8 : 3)) : "1")
            : prompt.includes("(C/S)") ? "C" : prompt.includes("BUY") ? "0" : String(1 + pick(3));
        }
        trail = [...trail.slice(-3), `${prompt.trim()}${reply.slice(0, 12)}`];
        return reply;
      }, tool ? { program: path.join(REPO_ROOT, "src", `${tool}.bas`) } : {});
      if (!res.ok) crashes.set(res.error, trail.join(" | "));
      res.unread.filter((l) => !REDRAWN.test(l)).forEach((l) => unread.add(l));
      prompts += steps;
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  const name = `${tool || "BAUDTRAIL"} lane ${lane}`;
  assert(crashes.size === 0, `${name}: ${GAMES} games, ${prompts} prompts, no crash ${JSON.stringify([...crashes])}`);
  assert(wide.size === 0, `${name}: every line fits 39 columns ${JSON.stringify([...wide].slice(0, 5))}`);
  assert(unread.size === 0, `${name}: no text is wiped or scrolled off unread ${JSON.stringify([...unread].slice(0, 30))}`);
}
process.exit(failures > 0 ? 1 : 0);
