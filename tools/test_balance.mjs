#!/usr/bin/env node
// "Decisions with teeth" (PRINCIPLES.md), checked two ways: no choice may be at least as
// good as another on every number, and seeded play must reward adapting over one habit.

import { fork } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeClassCode } from "./class_code.mjs";
import { makeTempDiskDir, playScripted } from "./play.mjs";

const SRC = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "src");
// 20 seeds could swing by 4 wins on luck alone, too coarse to judge an 80% bar.
const SEEDS = 100;
const seedOf = (k) => 1 + k * 97;
let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  if (cond && process.argv[2]) return; // A habit process only speaks up when something is wrong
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
// The post-mortem ledger must add up, start where the leg started and end at the stated cause.
const CAUSES = { "JAR OF QUARTERS": (e) => e[0] < 0, "LAB BELL RANG": (e) => e[1] < 0, "PATIENCE HIT ZERO": (e) => e[2] <= 0, "GARBLED PAST": (e) => e[3] <= 35 };
const ledgers = { checked: 0, wrong: [] };
function checkLedger(out, legStart, where) {
  const shown = out.slice(out.indexOf(" WHERE LEG "));
  const rows = [...shown.matchAll(/^([A-Z][A-Z ]{11})((?: +[+-]?\d+){4})$/gm)].map((m) => [m[1].trim(), m[2].trim().split(/ +/).map(Number)]);
  const [start, end] = [rows[0]?.[1], rows.at(-1)?.[1]];
  const sums = start?.map((x, i) => x + rows.slice(1, -1).reduce((t, r) => t + r[1][i], 0));
  const cause = Object.keys(CAUSES).find((c) => out.includes(`CAUSE - `) && out.slice(out.lastIndexOf("CAUSE - ")).includes(c));
  const right = rows.length >= 3 && rows[0][0] === "LEG START" && rows.at(-1)[0] === "LEG END"
    && String(sums) === String(end) && String(start) === String(legStart) && CAUSES[cause]?.(end)
    && (shown.match(/<- YOU/g) || []).length === 1;
  ledgers.checked += 1;
  if (!right) ledgers.wrong.push(`${where}: ${JSON.stringify(rows)} from ${legStart}, ${cause}`);
}
// What the screen promises must be what happens: route prices, and what an event changed.
const promises = { prices: 0, events: 0, wrong: [] };
// The V.90 purchase unlocks H16 as further reading. H12 actually covers V.90.
const gear = {
  1: ["H02", "XMODEM"], 2: ["H03", "HAYES 1200"], 4: ["H07", "V.32 9600"],
  5: ["H08", "V.42/42BIS (+H09)"], 6: ["H12", "V.34 28.8K"], 7: ["H12", "V.90 56K (+H16)"]
};
const receipts = {};
function checkPromises(out, where) {
  let shown = 0;
  for (const m of out.matchAll(/BUY ITEM \(0-8\): ([1-8])\n([\s\S]*?)\[PRESS RETURN TO CONTINUE\]/g)) {
    const [, item, screen] = m;
    if (!gear[item] || screen.includes("NOT AVAILABLE")) {
      if (screen.includes("LAB CARD ")) promises.wrong.push(where + " unexpected purchase card");
      continue;
    }
    const [id, label] = gear[item];
    if (!screen.includes("LAB CARD " + id + " ") || !screen.includes("INSTALLED " + label + "\n") ||
        !screen.includes("SRC " + id + " - ")) promises.wrong.push(where + " wrong purchase card for " + label);
    receipts[item] = (receipts[item] || 0) + 1;
    shown += 1;
  }
  if ((out.match(/^INSTALLED /gm) || []).length !== shown) promises.wrong.push(where + " stale receipt");
  for (const m of out.matchAll(/CHOOSE ROUTE \(1-3\/\?\): (\d)\n[\s\S]*?PAID (\d+)QT AND (\d+)M\.([\s\S]*?)BLK 1-4/g)) {
    const menu = out.slice(0, m.index);
    const row = menu.slice(menu.lastIndexOf(` [${m[1]}] `)).match(/\n {5}(\d+)QT (\d+)M/);
    const modem = m[4].match(/TRANSFER COST: (\d+)QT {2}(\d+) MIN/) || [0, 0, 0];
    promises.prices += 1;
    if (+row[1] !== +m[2] + +modem[1] || +row[2] !== +m[3] + +modem[2]) promises.wrong.push(`${where} price ${row[0].trim()}`);
  }
  const hud = "QT:(-?\\d+) MN:(-?\\d+) PT:(-?\\d+) COPY:(\\d+)%[^\\n]*\\n";
  for (const m of out.matchAll(new RegExp(`${hud}(?:(?!QT:)[\\s\\S])*?CHANGED - QT (-?\\d+) {2}MN (-?\\d+) {2}PT (-?\\d+) {2}COPY (-?\\d+)%(?:(?!QT:|CARRIER LOST)[\\s\\S])*${hud}`, "g"))) {
    const n = m.slice(1).map(Number);
    promises.events += 1;
    if ([0, 1, 2, 3].some((i) => n[i] + n[i + 4] !== n[i + 8])) promises.wrong.push(`${where} event ${n}`);
  }
}
// The fading carrier: a sure point of patience against a gamble at the noise rate of the chosen route.
const fades = { retrain: 0, held: 0, lost: 0, risks: new Set() };
const wins = {};
async function playHabit(name) {
  const habit = HABITS[name];
  wins[name] = 0;
  for (let k = 0; k < SEEDS; k += 1) {
    const dir = makeTempDiskDir();
    let menus = 0; let shop = []; let legStart = null;
    const hud = (out) => {
      const m = [...out.slice(-3000).matchAll(/LEG (\d)\/5[^\n]*\nQT:(-?\d+) MN:(-?\d+) PT:(\d+) COPY:(\d+)/g)].pop();
      return { leg: +m[1], qt: +m[2], mn: +m[3], pt: +m[4], copy: +m[5] };
    };
    const res = await playScripted(dir, (p, out) => {
      if (p.includes("SELECT (1-7")) { menus += 1; return menus === 1 ? "1" : undefined; }
      if (p.includes("SEED:")) return String(seedOf(k));
      if (p.includes("ROLE")) return String(1 + (k % 3));
      if (p.includes("MODE")) return "3";
      if (p.includes("CHOOSE ROUTE")) {
        shop = [...(habit.shop || ["1", "2", "5", "4", "7", "6", "0"])];
        const h = hud(out);
        legStart = [h.qt, h.mn, h.pt, h.copy];
        return habit.route(h.qt, h.mn, h.leg);
      }
      if (p.includes("(1/2)")) {
        const risk = out.slice(-200).match(/HOLD ON \((\d+)% RISK/);
        return risk && +risk[1] < 33 ? "2" : "1";
      }
      if (p.includes("HUB ACTION")) return hud(out).copy === 100 || /NOTHING TO|NOT ENOUGH/.test(out.slice(-400)) ? "2" : "3";
      if (p.includes("BLOCK ACTION")) return "R";
      if (p.includes("BUY ITEM")) return shop.shift() ?? "0";
      if (p.includes("(C/S)")) return "C";
      return "";
    });
    if (/COPY:(10[1-9]|1[1-9]\d)%/.test(res.output)) assert(false, `${name}, seed ${seedOf(k)}: HUD shows more than 100% copy`);
    for (const m of res.output.matchAll(/HOLD ON \((\d+)% RISK[\s\S]*?(RETRAINED|IT HELD|CARRIER LOST)/g)) {
      fades.risks.add(+m[1]);
      fades[{ RETRAINED: "retrain", "IT HELD": "held", "CARRIER LOST": "lost" }[m[2]]] += 1;
    }
    checkPromises(res.output, `${name}, seed ${seedOf(k)}`);
    if (!res.ok) assert(false, `${name}, seed ${seedOf(k)}: ${res.error}`);
    if (res.output.includes("CARRIER COMPLETE - PACIFIC GATEWAY!")) {
      wins[name] += 1;
      const m = res.output.match(/SCORE: (\d+) .*\nLEFT: .*COPY:(\d+)%/);
      const code = res.output.match(/CLASS CODE: (\S+)/)?.[1];
      const want = makeClassCode({ seed: seedOf(k), role: 1 + (k % 3), mode: 3, score: +m[1], copy: +m[2] });
      if (code !== want) assert(false, `${name}, seed ${seedOf(k)}: class code ${code}, expected ${want}`);
    } else checkLedger(res.output, legStart, `${name}, seed ${seedOf(k)}`);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
// Each habit is independent, so each plays in its own process and sends back its counts.
const only = process.argv[2];
if (only) {
  await playHabit(only);
  process.send({ name: only, wins: wins[only], ledgers, promises, receipts, fades: { ...fades, risks: [...fades.risks] }, failures });
  process.disconnect();
} else {
  const queue = Object.keys(HABITS);
  const runNext = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const part = await new Promise((resolve, reject) => {
        let got = null;
        const child = fork(fileURLToPath(import.meta.url), [name]);
        child.on("message", (m) => { got = m; });
        child.on("close", (code) => (got && code === 0 ? resolve(got) : reject(new Error(`${name} stopped with code ${code}`))));
      });
      for (const [item, count] of Object.entries(part.receipts)) receipts[item] = (receipts[item] || 0) + count;
      wins[name] = part.wins; failures += part.failures;
      ledgers.checked += part.ledgers.checked; ledgers.wrong.push(...part.ledgers.wrong);
      promises.prices += part.promises.prices; promises.events += part.promises.events; promises.wrong.push(...part.promises.wrong);
      for (const k of ["retrain", "held", "lost"]) fades[k] += part.fades[k];
      part.fades.risks.forEach((x) => fades.risks.add(x));
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.availableParallelism() - 1)) }, runNext));
  report();
}
function report() {
  console.log(`Wins in ${SEEDS} seeded games: ${Object.entries(wins).map(([n, w]) => `${n} ${w}`).join(", ")}`);
  assert(ledgers.checked > SEEDS * 1.5 && ledgers.wrong.length === 0, `The ledger adds up in all ${ledgers.checked} lost games ${ledgers.wrong.slice(0, 3).join(" | ")}`);
  assert(Object.keys(gear).every(item => receipts[item] > 0), "Every card-bearing purchase exercised " + JSON.stringify(receipts));
  assert(promises.prices > SEEDS * 5 && promises.events > SEEDS * 5 && promises.wrong.length === 0, `Purchase cards, route prices and event changes match what happened (${promises.prices} prices, ${promises.events} events) ${promises.wrong.slice(0, 3).join(" | ")}`);
  assert(fades.retrain > 0 && fades.held > 0 && fades.lost > 0 && Math.min(...fades.risks) < 33 && Math.max(...fades.risks) > 33, `Fading carriers make both answers right on some routes (${fades.retrain} retrained, ${fades.held} held, ${fades.lost} lost)`);
  assert(wins["brute force"] === 0, "Brute force never finishes");
  assert(wins["adapts to budget"] >= SEEDS * 0.8, "Adapting to the budget finishes at least 80% of games");
  assert(wins["adapts to budget"] >= Math.max(wins["always relay"], wins["always careful"]) + SEEDS * 0.15, "Adapting clearly beats repeating one route");
  process.exit(failures > 0 ? 1 : 0);
}
