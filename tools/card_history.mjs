import assert from "node:assert/strict";

// Keep standards and edition dates whole. A bare 90 cannot justify V.90,
// and a number in a link target is never evidence.
export function numbers(text) {
  const plain = text.toUpperCase().replace(/HTTPS?:\/\/[^\s)]+/g, "")
    .replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\bTWO MINUTES\b/g, "2 MINUTES");
  return (plain.match(/V\.\d+(?:BIS)?|\d{2}\/\d{2}\b|\d+(?:\.\d+)?K?/g) ?? [])
    .map(value => value.endsWith("K") ? String(Number(value.slice(0, -1)) * 1000) : value);
}

export function historyRows(text) {
  const rows = new Map();
  for (const section of text.split(/(?=^#{1,3} )/m)) {
    const match = /^### (H\d{2}):/.exec(section);
    if (!match) continue;
    const id = match[1];
    assert(!rows.has(id), "Duplicate history row " + id);
    rows.set(id, new Set(numbers(section.slice(match[0].length))));
  }
  return rows;
}

export function unsupported(id, text, rows) {
  // H07 uses the classroom transfer example with 8N1 framing.
  const source = rows.get(id) ?? new Set();
  const allowed = new Set(source);
  if (id === "H07") {
    const chars = 2000;
    allowed.add(String(chars));
    for (const rate of [300, 9600]) {
      if (source.has(String(rate))) allowed.add(String(Math.round(chars * 10 / rate)));
    }
  }
  return numbers(text).filter(value => !allowed.has(value));
}
