import assert from "node:assert/strict";
import fs from "node:fs";
import { historyRows, numbers, unsupported } from "./card_history.mjs";

const history = fs.readFileSync(new URL("../docs/history.md", import.meta.url), "utf8");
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
