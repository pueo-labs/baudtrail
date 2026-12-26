import assert from "node:assert/strict";
import fs from "node:fs";
import { historyRows, numbers, unsupported } from "./card_history.mjs";
import { narratives, verifyNarratives } from "./narrative_history.mjs";

const history = fs.readFileSync(new URL("../docs/history.md", import.meta.url), "utf8").replaceAll("\r", "");
const rows = historyRows(history);
assert.deepEqual(unsupported("H01", "13 DAYS IN 1979", rows), ["13", "1979"]);
assert.deepEqual(unsupported("H02", "512-BYTE BLOCKS", rows), ["512"]);
assert.deepEqual(unsupported("H05", "2 MIN AT 4AM", rows), []);
assert.deepEqual(unsupported("H07", "2000 CHAR 67 SECONDS TO 2 SECONDS", rows), []);
assert.deepEqual(unsupported("H07", "66 SECONDS", rows), ["66"]);
assert.deepEqual(unsupported("H12", "V.90 (09/98) 33.6K 56K", rows), []);
assert.deepEqual(unsupported("H12", "V.92 (09/94) 28.9K", rows), ["V.92", "28900"]);
assert.deepEqual(numbers("HTTP/0.9 AND HTTP/1.0"), ["0.9", "1.0"]);
const isolated = historyRows("### H01: a [link](https://example.com/1979)\n## Leg 3\n### H02: 1979");
assert.deepEqual(unsupported("H01", "1979 3 1", isolated), ["1979", "3", "1"]);
assert.throws(() => historyRows("### H01: A\n### H01: B"), /Duplicate/);
console.log("Card history checks reject altered dates, counts, standards and rates.");

const files = new Map(narratives.map(name => [name,
  fs.readFileSync(new URL("../src/" + name, import.meta.url), "utf8").trimEnd().split(/\r?\n/)
]));
assert(verifyNarratives(history, rows, files) > 0);
function change(file, line, before, after, error) {
  const edited = structuredClone(files);
  const lines = edited.get(file);
  assert(lines[line - 1].includes(before));
  lines[line - 1] = lines[line - 1].replace(before, after);
  assert.throws(() => verifyNarratives(history, rows, edited), error);
}
change("EVENTS.TXT", 295, "1993", "1994", /EVENTS.TXT:295 H10 unsupported number 1994/);
change("EVENTS.TXT", 395, "56K", "57K", /H12 unsupported number 57000/);
change("STORY.TXT", 43, "CERN", "NCSA", /review its H10/);
change("PAGES.TXT", 17, "9600", "9601", /unsupported number 9601/);
change("PAGES.TXT", 41, "200 OK", "201 OK", /H15 unsupported number 201/);
change("STORY.TXT", 226, "1984", "1994", /review its FICTION/);
for (const year of ["1975", "1989", "2000"]) {
  change("PAGES.TXT", 4, "RON", year, /untagged year/);
}

const notice = "EVENTS.TXT 295 H10 SHOW THE APRIL 1993 CERN NOTICE";
function editTag(replacement, error) {
  const edited = history.replace(notice, replacement);
  assert.throws(() => verifyNarratives(edited, historyRows(edited), files), error);
}
editTag(notice.replace("H10", "H12"), /H12 unsupported number 1993/);
editTag(notice.replace("H10", "H99"), /unknown source H99/);
editTag(notice.replace("295", "999"), /Missing narrative line/);
editTag(notice + "\n" + notice, /Duplicate narrative entry/);
editTag("typo", /Invalid narrative entry/);
assert.throws(() => verifyNarratives(history.replace(notice + "\n", ""), rows, files),
  /EVENTS.TXT:295 untagged year/);
console.log("Narrative checks reject unsupported facts, stale tags and unreviewed dates.");
