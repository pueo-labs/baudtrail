#!/usr/bin/env node
// Packs tools/lab_crt.html, src/ and pinned jsbasic into build/baudtrail-play.html.
// The file opens from disk with no server, install, network access or Apple ROM.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PINNED_JSBASIC_COMMIT, resolveJsbasicDir } from "./run_bas.mjs";
import { buildSpoilerFreePackCatalog } from "./teacher_pack.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8").replace(/\r\n/g, "\n");
const NAMES = ["BAUDTRAIL.bas", "LABCALC.bas", "DILEMMA.bas", "NODES.TXT", "CARDS.TXT", "EVENTS.TXT", "STORY.TXT", "SECRETS.TXT", "PAGES.TXT"];

let html = read(REPO_ROOT, "tools", "lab_crt.html");
function swap(from, to) {
  if (html.split(from).length !== 2) throw new Error(`Expected exactly one: ${from}`);
  html = html.replace(from, () => to);
}
function inline(name) {
  const js = read(resolveJsbasicDir(), name);
  if (/<\/script/i.test(js)) throw new Error(`${name} cannot be inlined`);
  return `<script>\n${js}\n</script>`;
}

const files = JSON.stringify(Object.fromEntries(NAMES.map((n) => [n, read(REPO_ROOT, "src", n)]))).replace(/</g, "\\u003c");
const packCatalog = buildSpoilerFreePackCatalog(read(REPO_ROOT, "docs", "teacher-pack.md"));
const packJson = JSON.stringify(packCatalog).replace(/</g, "\\u003c");
if (packCatalog.pairs.length < 1) throw new Error("Teacher Pack catalog is empty");
if (/("clue"|"bestA"|"bestB"|Counterfactual|TEACHER ANSWER KEY)/i.test(packJson)) {
  throw new Error("Teacher Pack browser bundle contains forbidden spoiler metadata");
}
swap("<title>baudtrail - Room 204 CRT Lab Player (Tooling)</title>", `<title>baudtrail</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'">`);
swap('<script src="/jsbasic/basic.js"></script>', `<script type="application/json" id="bundledFiles">${files}</script>
<script type="application/json" id="bundledTeacherPack">${packJson}</script>
<script type="text/plain" id="licenses">
baudtrail and the jsbasic interpreter are both under the Apache License 2.0, copied below.
jsbasic commit ${PINNED_JSBASIC_COMMIT}, unmodified. Its notice:

${read(resolveJsbasicDir(), "LICENSE.md")}

${read(REPO_ROOT, "LICENSE")}
</script>
<script>
// jsbasic asks a server for files it does not hold. There is no server here, so
// answer "not found", which DOS programs already handle (a first run has no log).
window.XMLHttpRequest = class {
  open() {}
  send() { this.status = 404; this.responseText = ""; }
};
</script>
${inline("basic.js")}`);
swap('<script src="/jsbasic/dos.js"></script>', inline("dos.js"));

const target = path.join(REPO_ROOT, "build", "baudtrail-play.html");
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, html);
console.log(`[OK]   build/baudtrail-play.html (${Buffer.byteLength(html)} bytes)`);
