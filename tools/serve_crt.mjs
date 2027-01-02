#!/usr/bin/env node
// Localhost-only server for tools/lab_crt.html (Room 204 CRT Lab Player).
// Serves unmodified src/*.bas, src/*.TXT and pinned jsbasic from 127.0.0.1.
// Tooling only; zero Apple ROMs, zero external requests, zero telemetry.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveJsbasicDir } from "./run_bas.mjs";
import { buildSpoilerFreePackCatalog } from "./teacher_pack.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(REPO_ROOT, "src");
const JSBASIC_DIR = resolveJsbasicDir();
const PORT = Number(process.env.PORT || 4178);

const ALLOWED_SRC = new Set([
  "BAUDTRAIL.bas",
  "LABCALC.bas",
  "DILEMMA.bas",
  "NODES.TXT",
  "CARDS.TXT",
  "EVENTS.TXT",
  "STORY.TXT",
  "SECRETS.TXT",
  "PAGES.TXT"
]);
const ALLOWED_JSBASIC = new Set(["basic.js", "dos.js"]);

function send(res, status, contentType, body) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'"
  });
  res.end(body);
}

// A web page can point its own domain at 127.0.0.1, so answer only to local names.
const LOCAL = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

const server = http.createServer((req, res) => {
  if (!LOCAL.has(req.headers.host)) return send(res, 403, "text/plain", "Forbidden");
  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, "text/plain", "Method Not Allowed");
  }
  const urlPath = (req.url || "/").split("?")[0];
  if (urlPath === "/" || urlPath === "/index.html") {
    return send(res, 200, "text/html; charset=utf-8", fs.readFileSync(path.join(__dirname, "lab_crt.html")));
  }
  if (urlPath === "/teacher-pack.json") {
    const packMd = fs.readFileSync(path.join(REPO_ROOT, "docs", "teacher-pack.md"), "utf8");
    const catalog = buildSpoilerFreePackCatalog(packMd);
    return send(res, 200, "application/json; charset=utf-8", JSON.stringify(catalog));
  }
  if (urlPath.startsWith("/src/")) {
    const name = urlPath.slice(5);
    if (ALLOWED_SRC.has(name)) {
      return send(res, 200, "text/plain; charset=utf-8", fs.readFileSync(path.join(SRC_DIR, name)));
    }
    return send(res, 404, "text/plain", "Not Found");
  }
  if (urlPath.startsWith("/jsbasic/")) {
    const name = urlPath.slice(9);
    if (ALLOWED_JSBASIC.has(name)) {
      return send(res, 200, "application/javascript; charset=utf-8", fs.readFileSync(path.join(JSBASIC_DIR, name)));
    }
    return send(res, 404, "text/plain", "Not Found");
  }
  return send(res, 404, "text/plain", "Not Found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`baudtrail Room 204 CRT Player listening on http://127.0.0.1:${PORT}/`);
});
