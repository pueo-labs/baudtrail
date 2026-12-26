import assert from "node:assert/strict";
import { unsupported } from "./card_history.mjs";

export const narratives = ["EVENTS.TXT", "STORY.TXT", "PAGES.TXT"];

export function verifyNarratives(history, rows, files) {
  const table = /^## Narrative sources\n[^#]*?^```text\n([^]*?)\n```$/m.exec(history.replaceAll("\r", ""));
  assert(table, "Missing narrative source table");
  const seen = new Set();
  for (const entry of table[1].split("\n")) {
    const parsed = /^(\w+\.TXT) ([1-9]\d*) (FICTION|MODEL|H\d{2}(?:\+H\d{2})?) (.+)$/.exec(entry);
    assert(parsed, "Invalid narrative entry " + entry);
    const [, file, line, tag, expected] = parsed;
    const key = file + ":" + line;
    assert(!seen.has(key), "Duplicate narrative entry " + key);
    seen.add(key);
    const text = files.get(file)?.[line - 1];
    assert(text, "Missing narrative line " + key);
    if (tag.startsWith("H")) {
      const ids = tag.split("+");
      for (const id of ids) assert(rows.has(id), key + " unknown source " + id);
      // A value needs support from at least one cited row on mixed lines.
      const missing = ids.map(id => unsupported(id, text, rows))
        .reduce((a, b) => a.filter(value => b.includes(value)));
      assert(!missing.length, key + " " + tag + " unsupported number " + missing.join(", "));
    }
    assert.equal(text, expected, key + " changed, review its " + tag + " entry in docs/history.md");
  }

  for (const [file, lines] of files) {
    lines.forEach((line, index) => {
      if (!/(?<!\d)(?:197[5-9]|19[89]\d|2000)(?!\d)/.test(line)) return;
      if (file === "STORY.TXT" && line.endsWith("(FICTION)")) return;
      const key = file + ":" + (index + 1);
      assert(seen.has(key), key + " untagged year in " + line);
    });
  }
  return seen.size;
}
