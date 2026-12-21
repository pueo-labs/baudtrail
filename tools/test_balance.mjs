#!/usr/bin/env node
// "Decisions with teeth" (PRINCIPLES.md), checked two ways: no choice may be at least as
// good as another on every number, and seeded play must reward adapting over one habit.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeTempDiskDir, playScripted } from "./play.mjs";

const SRC = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "src");
const SEEDS = 20;
let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  (cond ? console.log : console.error)(`${cond ? "[OK]  " : "[FAIL]"} ${msg}`);
}
const lines = (name) => fs.readFileSync(path.join(SRC, name), "utf8").replace(/\r/g, "").split("\n");
const covers = (a, b) => a.every((x, i) => x >= b[i]);

const ev = lines("EVENTS.TXT");
const oneSided = [];
for (let e = 0; e < Number(ev[0]); e += 1) {
  const r = ev.slice(1 + e * 17, 18 + e * 17);
  const a = r.slice(5, 9).map(Number);
  const b = r.slice(11, 15).map(Number);
  if (covers(a, b) || covers(b, a)) oneSided.push(r[1]);
}
assert(oneSided.length === 0, `All ${ev[0]} dilemmas trade something ${oneSided.join(", ")}`);

const nodes = lines("NODES.TXT");
const beaten = [];
for (let leg = 0; leg < Number(nodes[0]); leg += 1) {
  // quarters, minutes, noise: lower is better, so negate
  const routes = [0, 1, 2].map((k) => nodes.slice(2 + leg * 16 + 4 + k * 4, 5 + leg * 16 + 4 + k * 4).map((x) => -Number(x)));
  routes.forEach((r, i) => routes.forEach((o, j) => { if (i !== j && covers(o, r)) beaten.push(`leg ${leg + 1} route ${i + 1}`); }));
}
assert(beaten.length === 0, `Every route on every leg has a reason to be picked ${beaten.join(", ")}`);

// route(quarters, minutes, leg) returns the route key
const HABITS = {
  "brute force": { route: () => "1", shop: ["0"] },
  "always relay": { route: () => "2" },
  "always careful": { route: () => "3" },
  "adapts to budget": {
    route: (qt, mn, leg) => {
      const pace = mn / (6 - leg);
      if (pace < 6 && qt > 9) return "1";
      return qt < 8 || pace > 7 ? "2" : "3";
    }
  }
};
const wins = {};
for (const [name, habit] of Object.entries(HABITS)) {
  wins[name] = 0;
  for (let k = 0; k < SEEDS; k += 1) {
    const dir = makeTempDiskDir();
    let menus = 0; let shop = [];
    const hud = (out) => {
      const m = [...out.slice(-3000).matchAll(/LEG (\d)\/5[^\n]*\nQT:(-?\d+) MN:(-?\d+) PT:\d+ COPY:(\d+)/g)].pop();
      return { leg: +m[1], qt: +m[2], mn: +m[3], copy: +m[4] };
    };
    const res = await playScripted(dir, (p, out) => {
      if (p.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "1" : undefined; }
      if (p.includes("SEED:")) return String(1 + k * 331);
      if (p.includes("ROLE")) return String(1 + (k % 3));
      if (p.includes("MODE")) return "3";
      if (p.includes("CHOOSE ROUTE")) {
        shop = [...(habit.shop || ["1", "2", "5", "4", "7", "6", "0"])];
        const h = hud(out);
        return habit.route(h.qt, h.mn, h.leg);
      }
      if (p.includes("(1/2)")) return "1";
      if (p.includes("HUB ACTION")) return hud(out).copy === 100 || /NOTHING TO|NOT ENOUGH/.test(out.slice(-400)) ? "2" : "3";
      if (p.includes("BLOCK ACTION")) return "R";
      if (p.includes("BUY ITEM")) return shop.shift() ?? "0";
      if (p.includes("(C/S)")) return "C";
      return "";
    });
    if (!res.ok) assert(false, `${name}, seed ${1 + k * 331}: ${res.error}`);
    if (res.output.includes("CARRIER COMPLETE - PACIFIC GATEWAY!")) wins[name] += 1;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
console.log(`Wins in ${SEEDS} seeded games: ${Object.entries(wins).map(([n, w]) => `${n} ${w}`).join(", ")}`);
assert(wins["brute force"] === 0, "Brute force never finishes");
assert(wins["adapts to budget"] >= SEEDS * 0.8, "Adapting to the budget finishes at least 80% of games");
assert(wins["adapts to budget"] >= Math.max(wins["always relay"], wins["always careful"]) + 3, "Adapting clearly beats repeating one route");
process.exit(failures > 0 ? 1 : 0);
