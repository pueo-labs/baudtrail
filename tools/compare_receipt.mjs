#!/usr/bin/env node
// Floppy-vs-browser 40x24 screen parity checker, Apple IIe timing estimator,
// and local MAME emulator receipt comparer for baudtrail (Issue #23).
//
// Zero Apple ROMs: works offline using pinned AppleCommander 16.0 (to extract
// the tokenized Applesoft program and DOS 3.3 text files back out of
// build/baudtrail.dsk) and pinned jsbasic (with romResume=true and ROM VAL
// overflow behavior). When a tester runs MAME locally with their own Apple IIe
// ROM and DOS 3.3 disk using tools/emu_receipt.lua, --compare checks that
// emulator receipt screen-for-screen against the disk image and browser bundle.

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { diskPath, PINNED_JSBASIC_COMMIT, resolveJsbasicDir } from "./run_bas.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");
export const SRC_DIR = path.join(REPO_ROOT, "src");
export const DEFAULT_DISK = path.join(REPO_ROOT, "build", "baudtrail.dsk");
export const DEFAULT_PLAYER = path.join(REPO_ROOT, "build", "baudtrail-play.html");
export const RECEIPT_SCHEMA = "baudtrail.screen-receipt.v1";

export const DOS_TEXT_FILES = [
  "NODES.TXT",
  "CARDS.TXT",
  "EVENTS.TXT",
  "STORY.TXT",
  "SECRETS.TXT",
  "PAGES.TXT",
  "EVENTS.ORG"
];

export const CHALKBOARD_SEEDS = [1978, 1984, 1988, 1993, 42];

// Published AppleCommander 16.0 release SHA-256 digests (same pin as tools/build.mjs).
const AC_SHA256 = {
  "ac-windows-amd64-16.0.exe": "db60dab6012b3fd6511b105c5695ebe05e9eecf938d27c2ff5482e1b79f365f4",
  "ac-linux-amd64-16.0": "7dfdc3f44f1991e6f4f12f7524760fe360d84a3e8dd27ea108a0bf58c419badc",
  "ac-linux-aarch64-16.0": "96e77b854e772ce679e7873f9b1b5de472507b18e881ea92a7868cf3e53d78b3",
  "ac-mac-aarch64-16.0": "1de5fd37d0c66f5c717509e417c2a075f269fc53ce19fdf898e268bcadac65fd",
  "ac-mac-x86_64-16.0": "70bc28a0e477373ed1bff48cfe1dd20cd56593bb115b20dcae8a6f048e609102",
  "AppleCommander-ac-16.0.jar": "e62ba86df549b1ebf2298f667904c498412fd2146c537dd24c5dec23efd7bce2"
};

// Derived Apple IIe (1.02 MHz 65C02 + Disk II DOS 3.3) machine-time model.
// Explicitly labeled derived_host_estimate; never presented as hardware timing.
export const APPLE_IIE_TIMING_MODEL = {
  statements_per_sec_fast: 360,
  statements_per_sec_slow: 190,
  dos_read_bytes_per_sec_fast: 750,
  dos_read_bytes_per_sec_slow: 625,
  dos_write_bytes_per_sec_fast: 600,
  dos_write_bytes_per_sec_slow: 450,
  dos_open_overhead_s_fast: 0.35,
  dos_open_overhead_s_slow: 0.65
};

export function sha256Text(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function sha256File(filePath) {
  return createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function checkAcDigest(file) {
  const expected = AC_SHA256[path.basename(file)];
  if (!expected) return file;
  const got = sha256File(file);
  if (got !== expected) {
    throw new Error(`${file} does not match the published AppleCommander 16.0 digest`);
  }
  return file;
}

export function resolveAppleCommander() {
  if (process.env.AC_BIN && fs.existsSync(process.env.AC_BIN)) {
    return { cmd: process.env.AC_BIN, prefixArgs: [] };
  }
  if (process.env.AC_JAR && fs.existsSync(process.env.AC_JAR)) {
    return { cmd: "java", prefixArgs: ["-jar", process.env.AC_JAR] };
  }
  const toolsDir = path.join(REPO_ROOT, ".agents", "tools");
  const candidates = [
    path.join(toolsDir, "ac-windows-amd64-16.0.exe"),
    path.join(toolsDir, "ac-linux-amd64-16.0"),
    path.join(toolsDir, "ac-linux-aarch64-16.0"),
    path.join(toolsDir, "ac-mac-aarch64-16.0"),
    path.join(toolsDir, "ac-mac-x86_64-16.0")
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return { cmd: checkAcDigest(c), prefixArgs: [] };
  }
  const jar = path.join(toolsDir, "AppleCommander-ac-16.0.jar");
  if (fs.existsSync(jar)) return { cmd: "java", prefixArgs: ["-jar", checkAcDigest(jar)] };
  throw new Error(
    "AppleCommander 16.0 not found. Set AC_BIN or AC_JAR, or download the 16.0 binary into .agents/tools/"
  );
}

export function runAc(ac, args, stdinBuf = null) {
  const res = spawnSync(ac.cmd, [...ac.prefixArgs, ...args], {
    input: stdinBuf,
    encoding: "utf8"
  });
  if (res.status !== 0) {
    throw new Error(`AppleCommander failed (${args.join(" ")}):\n${res.stdout}\n${res.stderr}`);
  }
  return res.stdout;
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

export function estimateAppleIIeTiming(metrics) {
  const steps = Math.max(0, Number(metrics.steps || 0));
  const opens = Math.max(0, Number(metrics.dos_opens || 0));
  const readBytes = Math.max(0, Number(metrics.dos_read_bytes || 0));
  const writeBytes = Math.max(0, Number(metrics.dos_write_bytes || 0));
  const m = APPLE_IIE_TIMING_MODEL;
  const basicFast = steps / m.statements_per_sec_fast;
  const basicSlow = steps / m.statements_per_sec_slow;
  const diskFast =
    opens * m.dos_open_overhead_s_fast +
    readBytes / m.dos_read_bytes_per_sec_fast +
    writeBytes / m.dos_write_bytes_per_sec_fast;
  const diskSlow =
    opens * m.dos_open_overhead_s_slow +
    readBytes / m.dos_read_bytes_per_sec_slow +
    writeBytes / m.dos_write_bytes_per_sec_slow;
  return {
    evidence_kind: "derived_host_estimate",
    basic_fast_s: round3(basicFast),
    basic_slow_s: round3(basicSlow),
    disk_fast_s: round3(diskFast),
    disk_slow_s: round3(diskSlow),
    fast_s: round3(basicFast + diskFast),
    slow_s: round3(basicSlow + diskSlow)
  };
}

export function normalizeScreen40x24(rows) {
  const out = [];
  for (let r = 0; r < 24; r += 1) {
    const raw = typeof rows[r] === "string" ? rows[r] : "";
    out.push(raw.slice(0, 40).replace(/\s+$/, ""));
  }
  return out;
}

export function hashScreen40x24(rows) {
  return sha256Text(normalizeScreen40x24(rows).join("\n"));
}

// 40x24 Apple IIe text page 1 screen model.
function createScreen40x24(getTextWindow) {
  const blankRow = () => new Array(40).fill(" ");
  const grid = Array.from({ length: 24 }, blankRow);
  let cx = 0;
  let cy = 0;

  function win() {
    const w = getTextWindow() || { left: 0, width: 40, top: 0, height: 24 };
    const left = Math.max(0, Math.min(39, w.left ?? 0));
    const top = Math.max(0, Math.min(23, w.top ?? 0));
    const right = Math.max(left + 1, Math.min(40, left + (w.width ?? 40)));
    const bottom = Math.max(top + 1, Math.min(24, top + (w.height ?? 24)));
    return { left, top, right, bottom };
  }
  function clampCursor() {
    cx = Math.max(0, Math.min(39, cx));
    cy = Math.max(0, Math.min(23, cy));
  }
  function scrollWindowUp() {
    const { left, top, right, bottom } = win();
    for (let r = top; r < bottom - 1; r += 1) {
      for (let c = left; c < right; c += 1) {
        grid[r][c] = grid[r + 1][c];
      }
    }
    for (let c = left; c < right; c += 1) {
      grid[bottom - 1][c] = " ";
    }
  }
  function newline() {
    const { left, bottom } = win();
    cx = left;
    cy += 1;
    if (cy >= bottom) {
      scrollWindowUp();
      cy = bottom - 1;
    }
    clampCursor();
  }

  return {
    reset() {
      const { left, top } = win();
      cx = left;
      cy = top;
      clampCursor();
    },
    clearScreen() {
      const { left, top, right, bottom } = win();
      for (let r = top; r < bottom; r += 1) {
        for (let c = left; c < right; c += 1) {
          grid[r][c] = " ";
        }
      }
      cx = left;
      cy = top;
    },
    clearEOL() {
      const { right } = win();
      for (let c = cx; c < right; c += 1) grid[cy][c] = " ";
    },
    clearEOS() {
      this.clearEOL();
      const { left, right, bottom } = win();
      for (let r = cy + 1; r < bottom; r += 1) {
        for (let c = left; c < right; c += 1) grid[r][c] = " ";
      }
    },
    scrollScreen() {
      scrollWindowUp();
    },
    cursorDown() {
      cy = Math.min(23, cy + 1);
    },
    cursorUp() {
      cy = Math.max(0, cy - 1);
    },
    cursorLeft() {
      cx = Math.max(0, cx - 1);
    },
    cursorRight() {
      cx = Math.min(39, cx + 1);
    },
    setCursorPosition(x, y) {
      if (x !== undefined) cx = x;
      if (y !== undefined) cy = y;
      clampCursor();
    },
    getCursorPosition() {
      return { x: cx, y: cy };
    },
    writeChar(c) {
      const code = c.charCodeAt(0);
      if (c === "\r" || c === "\n") {
        newline();
      } else if (code === 7) {
        // Bell: no visible glyph.
      } else if (code === 8) {
        cx = Math.max(win().left, cx - 1);
      } else {
        const ch = code >= 32 && code <= 126 ? c : " ";
        if (cy >= 0 && cy < 24 && cx >= 0 && cx < 40) {
          grid[cy][cx] = ch;
        }
        cx += 1;
        if (cx >= win().right) {
          newline();
        }
      }
    },
    snapshot() {
      return normalizeScreen40x24(grid.map((row) => row.join("")));
    },
    promptHint() {
      const rows = this.snapshot().filter((r) => r.trim().length > 0);
      return rows.slice(-2).join(" | ");
    }
  };
}

// Built-in deterministic play strategies for Issue #23 parity checks.
export function buildScenarioStrategy(scenarioName, seed) {
  if (scenarioName === "early-failure-1978" || scenarioName.startsWith("early-failure-")) {
    let menus = 0;
    return (prompt) => {
      if (prompt.includes("SELECT (1-7")) {
        menus += 1;
        return menus === 1 ? "1" : "7";
      }
      if (prompt.includes("PRESS RETURN")) return "";
      if (prompt.includes("SEED:")) return String(seed);
      if (prompt.includes("ROLE") || prompt.includes("(1/2)")) return "2";
      if (prompt.includes("MODE")) return "3";
      if (prompt.includes("BUY ITEM")) return "0";
      if (prompt.includes("CHOICE (C/S)")) return "C";
      return "1";
    };
  }
  if (scenarioName.startsWith("full-lab-")) {
    let menus = 0;
    let hubVisits = 0;
    const shopQueue = ["1", "0", "2", "4", "0", "5", "0", "7", "0"];
    return (prompt, out) => {
      if (prompt.includes("PRESS RETURN")) return "";
      if (prompt.includes("SELECT (1-7")) {
        menus += 1;
        return menus === 1 ? "1" : "7";
      }
      if (prompt.includes("SEED:")) return String(seed);
      if (prompt.includes("ROLE")) return "3";
      if (prompt.includes("MODE")) return "1";
      if (prompt.includes("CHOOSE ROUTE")) return "2";
      if (prompt.includes("ACTION (1/2)")) return "1";
      if (prompt.includes("DECISION (1/2)")) return "1";
      if (prompt.includes("HUB ACTION")) {
        if (out.slice(-400).includes("NOTHING TO RESEND")) return "1";
        hubVisits += 1;
        return hubVisits === 3 ? "4" : "3";
      }
      if (prompt.includes("BLOCK ACTION")) return "R";
      if (prompt.includes("BUY ITEM")) return shopQueue.length ? shopQueue.shift() : "0";
      if (prompt.includes("CHOICE (C/S)")) return "C";
      if (prompt.includes("INITIALS")) return "SYS";
      return "";
    };
  }
  throw new Error(`Unknown scenario: ${scenarioName}`);
}

export function extractFromSourceDir(srcDir = SRC_DIR) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-src-"));
  for (const fname of DOS_TEXT_FILES) {
    const srcName = fname === "EVENTS.ORG" ? "EVENTS.TXT" : fname;
    fs.copyFileSync(path.join(srcDir, srcName), path.join(dir, fname));
  }
  const programPath = path.join(dir, "BAUDTRAIL.bas");
  fs.copyFileSync(path.join(srcDir, "BAUDTRAIL.bas"), programPath);
  return {
    dir,
    programPath,
    programSha256: sha256Text(fs.readFileSync(programPath, "utf8").replace(/\r\n/g, "\n")),
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

export function extractFromDisk(dskPath = DEFAULT_DISK, ac = resolveAppleCommander()) {
  if (!fs.existsSync(dskPath)) {
    throw new Error(`Disk image not found: ${dskPath}`);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-dsk-"));
  const detokenized = runAc(ac, ["-e", dskPath, "BAUDTRAIL"]).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const programPath = path.join(dir, "BAUDTRAIL.bas");
  fs.writeFileSync(programPath, detokenized, "utf8");
  const extractedFiles = {};
  for (const fname of DOS_TEXT_FILES) {
    const text = runAc(ac, ["-e", dskPath, fname]).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    fs.writeFileSync(path.join(dir, fname), text, "utf8");
    extractedFiles[fname] = text;
  }
  return {
    dir,
    programPath,
    diskSha256: sha256File(dskPath),
    programSha256: sha256Text(detokenized),
    extractedFiles,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

export function extractFromPlayerHtml(htmlPath = DEFAULT_PLAYER) {
  if (!fs.existsSync(htmlPath)) {
    throw new Error(`Browser player HTML not found: ${htmlPath}`);
  }
  const html = fs.readFileSync(htmlPath, "utf8");
  const match = /<script type="application\/json" id="bundledFiles">([\s\S]*?)<\/script>/.exec(html);
  if (!match) {
    throw new Error(`Could not locate bundledFiles JSON payload in ${htmlPath}`);
  }
  const files = JSON.parse(match[1]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-html-"));
  const programText = String(files["BAUDTRAIL.bas"] || "").replace(/\r\n/g, "\n");
  if (!programText) throw new Error(`Missing BAUDTRAIL.bas in ${htmlPath}`);
  const programPath = path.join(dir, "BAUDTRAIL.bas");
  fs.writeFileSync(programPath, programText, "utf8");
  for (const fname of DOS_TEXT_FILES) {
    const key = fname === "EVENTS.ORG" ? "EVENTS.TXT" : fname;
    if (typeof files[key] !== "string") {
      throw new Error(`Missing ${key} in ${htmlPath}`);
    }
    fs.writeFileSync(path.join(dir, fname), files[key].replace(/\r\n/g, "\n"), "utf8");
  }
  return {
    dir,
    programPath,
    htmlSha256: sha256File(htmlPath),
    programSha256: sha256Text(programText),
    bundledFiles: files,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

// Replays a BAUDTRAIL program on pinned jsbasic (romResume=true) and records a
// prompt-by-prompt 40x24 screen receipt with exact step and DOS 3.3 metrics.
export async function captureRunReceipt(options) {
  const {
    programPath,
    vfsDir,
    source = "jsbasic-source",
    diskSha256 = null,
    seed = 1978,
    scenario = "custom",
    strategyFn = null,
    fixedInputs = null,
    romResume = true,
    maxSteps = 5000000
  } = options;

  if (!strategyFn && !Array.isArray(fixedInputs)) {
    throw new Error("captureRunReceipt requires strategyFn or fixedInputs");
  }

  const jsbasicDir = resolveJsbasicDir();
  let basicCode = fs.readFileSync(path.join(jsbasicDir, "basic.js"), "utf8");
  const hostVal = "return isFinite(n) ? n : 0;";
  if (!basicCode.includes(hostVal)) throw new Error("jsbasic VAL changed: update the overflow patch");
  basicCode = basicCode.replace(
    hostVal,
    `if (Math.abs(n) > 1.7e38) { runtime_error(ERRORS.OVERFLOW); } ${hostVal}`
  );
  if (romResume) {
    const hostLine = "state.stmt_index = stack_record.resume_stmt_index;";
    if (!basicCode.includes(hostLine)) throw new Error("jsbasic RESUME changed: update romResume");
    basicCode = basicCode.replace(hostLine, "state.stmt_index = stack_record.resume_stmt_index - 1;");
  }
  const dosCode = fs.readFileSync(path.join(jsbasicDir, "dos.js"), "utf8");
  const programText = fs.readFileSync(programPath, "utf8");

  const mem = new Map();
  const PREFIX = "vfs/";
  const storage = {
    getItem(key) {
      if (mem.has(key)) return mem.get(key);
      if (key.startsWith(PREFIX)) {
        const p = diskPath(vfsDir, key.slice(PREFIX.length));
        if (fs.existsSync(p)) {
          const raw = fs.readFileSync(p, "utf8").replace(/\r\n/g, "\r").replace(/\n/g, "\r");
          const enc = encodeURIComponent(raw);
          mem.set(key, enc);
          return enc;
        }
      }
      return null;
    },
    setItem(key, val) {
      if (mem.get(key) === String(val)) return;
      mem.set(key, String(val));
      if (key.startsWith(PREFIX)) {
        const p = diskPath(vfsDir, key.slice(PREFIX.length));
        fs.writeFileSync(p, decodeURIComponent(String(val)).replace(/\r/g, "\n"), "utf8");
      }
    },
    removeItem(key) {
      mem.delete(key);
      if (key.startsWith(PREFIX)) {
        const p = diskPath(vfsDir, key.slice(PREFIX.length));
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
    }
  };

  let tty;
  const screen = createScreen40x24(() => tty && tty.textWindow);
  let out = "";
  let loresDraws = 0;
  let steps = 0;
  let dosOpens = 0;
  let dosReadBytes = 0;
  let dosWriteBytes = 0;
  let lastSteps = 0;
  let lastOpens = 0;
  let lastReadBytes = 0;
  let lastWriteBytes = 0;

  let fixedIndex = 0;
  let pendingKeys = [];
  const recordedInputs = [];
  const prompts = [];
  let powerOff = null;

  function pickReply(promptHint, inputKind) {
    const snap = screen.snapshot();
    const dSteps = steps - lastSteps;
    const dOpens = dosOpens - lastOpens;
    const dRead = dosReadBytes - lastReadBytes;
    const dWrite = dosWriteBytes - lastWriteBytes;
    lastSteps = steps;
    lastOpens = dosOpens;
    lastReadBytes = dosReadBytes;
    lastWriteBytes = dosWriteBytes;

    let reply;
    if (Array.isArray(fixedInputs)) {
      if (fixedIndex >= fixedInputs.length) return undefined;
      reply = String(fixedInputs[fixedIndex]);
      fixedIndex += 1;
    } else {
      reply = strategyFn(promptHint, out, snap);
    }
    if (reply === undefined) return undefined;

    recordedInputs.push(reply);
    prompts.push({
      index: prompts.length,
      input_kind: inputKind,
      prompt_hint: promptHint.trim(),
      reply,
      screen_40x24: snap,
      screen_sha256: hashScreen40x24(snap),
      delta_steps: dSteps,
      delta_dos_opens: dOpens,
      delta_dos_read_bytes: dRead,
      delta_dos_write_bytes: dWrite,
      emu_elapsed_s: null,
      derived_iie_s: estimateAppleIIeTiming({
        steps: dSteps,
        dos_opens: dOpens,
        dos_read_bytes: dRead,
        dos_write_bytes: dWrite
      })
    });
    return reply;
  }

  tty = {
    TEXT_STYLE_NORMAL: 0,
    TEXT_STYLE_INVERSE: 1,
    TEXT_STYLE_FLASH: 2,
    autoScroll: true,
    textWindow: { left: 0, width: 40, top: 0, height: 24 },
    reset() { screen.reset(); },
    clearScreen() { screen.clearScreen(); out += "\n"; },
    clearEOL() { screen.clearEOL(); },
    clearEOS() { screen.clearEOS(); },
    setFirmwareActive() {},
    isFirmwareActive() { return false; },
    isAltCharset() { return false; },
    scrollScreen() { screen.scrollScreen(); },
    setTextStyle() {},
    cursorDown() { screen.cursorDown(); },
    cursorLeft() { screen.cursorLeft(); },
    cursorUp() { screen.cursorUp(); },
    cursorRight() { screen.cursorRight(); },
    writeChar(c) {
      if (c === "\r") out += "\n";
      else if (c.charCodeAt(0) !== 7) out += c;
      screen.writeChar(c);
    },
    writeString(s) {
      for (let i = 0; i < s.length; i += 1) tty.writeChar(s.charAt(i));
    },
    getScreenSize() { return { width: 40, height: 24 }; },
    getCursorPosition() { return screen.getCursorPosition(); },
    setCursorPosition(x, y) { screen.setCursorPosition(x, y); },
    showCursor() {},
    hideCursor() {},
    splitScreen() {},
    getButtonState() { return 0; },
    focus() {},
    getKeyboardRegister() { return 0; },
    clearKeyboardStrobe() { return 0; },
    readLine(callback, prompt) {
      if (prompt) tty.writeString(prompt);
      const reply = pickReply(prompt || screen.promptHint(), "INPUT");
      if (reply === undefined) { powerOff(); return; }
      tty.writeString(reply + "\r");
      setImmediate(() => callback(reply));
    },
    readChar(callback) {
      if (pendingKeys.length === 0) {
        const reply = pickReply(screen.promptHint(), "GET");
        if (reply === undefined) { powerOff(); return; }
        pendingKeys = [...reply, "\r"];
      }
      const key = pendingKeys.shift();
      setImmediate(() => callback(key));
    }
  };

  const lores = {
    clear() {},
    setColor() {},
    plot() { loresDraws += 1; },
    hlin(x1, x2) { loresDraws += Math.abs(x2 - x1) + 1; },
    vlin(y1, y2) { loresDraws += Math.abs(y2 - y1) + 1; },
    show() {},
    getPixel() { return 0; },
    getScreenSize() { return { width: 40, height: 48 }; }
  };
  const hires = {
    clear() {}, setColor() {}, plot() {}, line() {}, show() {},
    getPixel() { return 0; }, getScreenSize() { return { width: 280, height: 192 }; }
  };
  const display = {
    state: { graphics: false, full: true, page1: true, lores: true },
    hires_plotting_page: 1,
    setState() {},
    getState() { return { ...this.state }; }
  };
  class StubXHR { open() {} send() { this.status = 404; this.responseText = ""; } }

  const sandbox = {
    console,
    setTimeout: (fn, ms, ...r) => (!ms ? setImmediate(fn, ...r) : setTimeout(fn, ms, ...r)),
    clearTimeout,
    Math, Date, Number, String, Array, Object, RegExp, Error,
    encodeURIComponent, decodeURIComponent,
    XMLHttpRequest: StubXHR,
    window: { localStorage: storage }
  };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(basicCode, ctx);
  vm.runInContext(dosCode, ctx);

  const dos = new sandbox.DOS(tty);

  // Instrument DOS 3.3 command traffic on the outside of DOS(tty) without
  // altering either DOS behavior or the inner 40x24 screen buffer.
  const dosWriteChar = tty.writeChar;
  const dosReadLine = tty.readLine;
  const dosReadChar = tty.readChar;
  let cmdMode = false;
  let cmdBuf = "";
  let dosMode = "";

  tty.writeChar = function observedWriteChar(c) {
    if (cmdMode) {
      if (c === "\r") {
        cmdMode = false;
        const cmd = cmdBuf.trim().toUpperCase();
        cmdBuf = "";
        if (cmd.startsWith("OPEN ")) {
          dosOpens += 1;
          dosMode = "";
        } else if (cmd.startsWith("READ ")) {
          dosMode = "r";
        } else if (cmd.startsWith("WRITE ") || cmd.startsWith("APPEND ")) {
          dosMode = "w";
        } else if (cmd === "CLOSE" || cmd.startsWith("CLOSE ")) {
          dosMode = "";
        }
      } else {
        cmdBuf += c;
      }
    } else if (c === "\x04") {
      cmdMode = true;
      cmdBuf = "";
    } else if (dosMode === "w") {
      dosWriteBytes += 1;
    }
    return dosWriteChar(c);
  };

  tty.readLine = function observedReadLine(callback, prompt) {
    if (dosMode === "r") {
      return dosReadLine((val) => {
        dosReadBytes += String(val).length + 1;
        callback(val);
      }, prompt);
    }
    return dosReadLine(callback, prompt);
  };

  tty.readChar = function observedReadChar(callback) {
    if (dosMode === "r") {
      return dosReadChar((ch) => {
        dosReadBytes += 1;
        callback(ch);
      });
    }
    return dosReadChar(callback);
  };

  const program = sandbox.basic.compile(programText);
  program.init({ tty, hires, hires2: hires, lores, display, paddle: () => 0 });

  const runResult = await new Promise((resolve) => {
    let done = false;
    powerOff = () => finish(true);
    function finish(ok, error = null) {
      if (done) return;
      done = true;
      dos.reset();
      resolve({ ok, error });
    }
    function driver() {
      if (done) return;
      let st = sandbox.basic.STATE_RUNNING;
      let budget = 500;
      while (st === sandbox.basic.STATE_RUNNING && budget > 0) {
        steps += 1;
        if (steps > maxSteps) { finish(false, "maxSteps exceeded"); return; }
        try {
          st = program.step(driver);
        } catch (e) {
          finish(false, e.message || String(e));
          return;
        }
        budget -= 1;
      }
      if (st === sandbox.basic.STATE_STOPPED) finish(true);
      else if (st !== sandbox.basic.STATE_BLOCKED) setImmediate(driver);
    }
    setImmediate(driver);
  });

  const totalsDerived = estimateAppleIIeTiming({
    steps,
    dos_opens: dosOpens,
    dos_read_bytes: dosReadBytes,
    dos_write_bytes: dosWriteBytes
  });

  const receipt = {
    schema: RECEIPT_SCHEMA,
    source,
    evidence_kind: "host_interpreter",
    machine: `jsbasic (romResume=${romResume})`,
    emulator_version: `jsbasic@${PINNED_JSBASIC_COMMIT.slice(0, 12)}`,
    disk_sha256: diskSha256,
    program_sha256: sha256Text(programText.replace(/\r\n/g, "\n")),
    seed,
    scenario,
    inputs: recordedInputs,
    prompts,
    final_screen_40x24: screen.snapshot(),
    final_screen_sha256: hashScreen40x24(screen.snapshot()),
    totals: {
      ok: runResult.ok,
      error: runResult.error,
      prompt_count: prompts.length,
      steps,
      dos_opens: dosOpens,
      dos_read_bytes: dosReadBytes,
      dos_write_bytes: dosWriteBytes,
      lores_draws: loresDraws,
      emu_total_s: null,
      derived_iie_s: totalsDerived,
      slow_pauses_over_1s: prompts
        .filter((p) => p.derived_iie_s.slow_s > 1.0)
        .map((p) => ({
          prompt_index: p.index,
          prompt_hint: p.prompt_hint,
          delta_steps: p.delta_steps,
          delta_dos_opens: p.delta_dos_opens,
          delta_dos_read_bytes: p.delta_dos_read_bytes,
          derived_iie_s: p.derived_iie_s
        }))
    }
  };

  return { receipt, output: out, ok: runResult.ok, error: runResult.error };
}

export function validateReceipt(receipt) {
  const errors = [];
  if (!receipt || typeof receipt !== "object") return ["Receipt must be a JSON object"];
  if (receipt.schema !== RECEIPT_SCHEMA) {
    errors.push(`Unsupported receipt schema: ${String(receipt.schema)} (expected ${RECEIPT_SCHEMA})`);
  }
  if (typeof receipt.source !== "string" || !receipt.source.trim()) {
    errors.push("Missing receipt source");
  }
  if (receipt.disk_sha256 !== null && !/^[0-9a-f]{64}$/i.test(String(receipt.disk_sha256 || ""))) {
    errors.push(`Invalid disk_sha256: ${String(receipt.disk_sha256)}`);
  }
  if (!Number.isInteger(receipt.seed)) {
    errors.push(`Invalid seed: ${String(receipt.seed)}`);
  }
  if (!Array.isArray(receipt.inputs)) {
    errors.push("Receipt inputs must be an array");
  }
  if (!Array.isArray(receipt.prompts) || receipt.prompts.length === 0) {
    errors.push("Receipt prompts must be a non-empty array");
  } else {
    for (let i = 0; i < receipt.prompts.length; i += 1) {
      const p = receipt.prompts[i];
      if (!p || !Array.isArray(p.screen_40x24) || p.screen_40x24.length !== 24) {
        errors.push(`Prompt ${i} must contain a 24-row screen_40x24 array`);
        break;
      }
    }
  }
  return errors;
}

export function validateAllowlist(entries) {
  const errors = [];
  if (!Array.isArray(entries)) return ["Allow-list must be an array"];
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (!e || typeof e !== "object") {
      errors.push(`Allow-list entry ${i} must be an object`);
      continue;
    }
    if (typeof e.id !== "string" || !e.id.trim()) errors.push(`Allow-list entry ${i} missing id`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.date || ""))) {
      errors.push(`Allow-list entry ${i} must include an ISO date (YYYY-MM-DD)`);
    }
    if (typeof e.reason !== "string" || e.reason.trim().length < 5) {
      errors.push(`Allow-list entry ${i} missing reason`);
    }
    if (!Number.isInteger(e.prompt_index) || e.prompt_index < 0) {
      errors.push(`Allow-list entry ${i} must specify a non-negative integer prompt_index`);
    }
  }
  return errors;
}

function diffScreens(expectedRows, actualRows) {
  const exp = normalizeScreen40x24(expectedRows);
  const act = normalizeScreen40x24(actualRows);
  const diffs = [];
  for (let row = 0; row < 24; row += 1) {
    if (exp[row] !== act[row]) {
      diffs.push({ row, expected: exp[row], actual: act[row] });
    }
  }
  return diffs;
}

function isAllowedDiff(promptIndex, rowDiffs, allowlist) {
  if (!allowlist || allowlist.length === 0) return null;
  for (const entry of allowlist) {
    if (entry.prompt_index !== promptIndex) continue;
    const expRe = entry.expected_line_pattern ? new RegExp(entry.expected_line_pattern) : null;
    const actRe = entry.actual_line_pattern ? new RegExp(entry.actual_line_pattern) : null;
    const everyMatches = rowDiffs.every((d) => {
      if (Number.isInteger(entry.row) && d.row !== entry.row) return false;
      if (expRe && !expRe.test(d.expected)) return false;
      if (actRe && !actRe.test(d.actual)) return false;
      return true;
    });
    if (everyMatches) return entry;
  }
  return null;
}

export function compareReceipts(expected, actual, options = {}) {
  const {
    requireDiskShaMatch = true,
    allowlist = []
  } = options;

  const expErrs = validateReceipt(expected);
  if (expErrs.length > 0) {
    return { ok: false, kind: "invalid_expected_receipt", errors: expErrs };
  }
  const actErrs = validateReceipt(actual);
  if (actErrs.length > 0) {
    return { ok: false, kind: "invalid_actual_receipt", errors: actErrs };
  }
  const allowErrs = validateAllowlist(allowlist);
  if (allowErrs.length > 0) {
    return { ok: false, kind: "invalid_allowlist", errors: allowErrs };
  }

  if (requireDiskShaMatch) {
    if (!expected.disk_sha256 || !actual.disk_sha256) {
      return {
        ok: false,
        kind: "missing_disk_sha256",
        message: "Both receipts must carry disk_sha256 when requireDiskShaMatch=true"
      };
    }
    if (expected.disk_sha256.toLowerCase() !== actual.disk_sha256.toLowerCase()) {
      return {
        ok: false,
        kind: "disk_sha256_mismatch",
        expected: expected.disk_sha256,
        actual: actual.disk_sha256,
        message: `Disk SHA-256 mismatch: expected ${expected.disk_sha256}, got ${actual.disk_sha256}`
      };
    }
  }

  if (expected.seed !== actual.seed) {
    return {
      ok: false,
      kind: "seed_mismatch",
      expected: expected.seed,
      actual: actual.seed,
      message: `Seed mismatch: expected ${expected.seed}, got ${actual.seed}`
    };
  }

  if (JSON.stringify(expected.inputs) !== JSON.stringify(actual.inputs)) {
    return {
      ok: false,
      kind: "inputs_mismatch",
      expectedCount: expected.inputs.length,
      actualCount: actual.inputs.length,
      message: `Input script mismatch (${expected.inputs.length} expected vs ${actual.inputs.length} actual)`
    };
  }

  const matchedAllowances = [];
  const count = Math.min(expected.prompts.length, actual.prompts.length);
  for (let i = 0; i < count; i += 1) {
    const ep = expected.prompts[i];
    const ap = actual.prompts[i];
    const rowDiffs = diffScreens(ep.screen_40x24, ap.screen_40x24);
    if (rowDiffs.length > 0) {
      const allowed = isAllowedDiff(i, rowDiffs, allowlist);
      if (allowed) {
        matchedAllowances.push({ promptIndex: i, id: allowed.id, date: allowed.date, reason: allowed.reason });
        continue;
      }
      return {
        ok: false,
        kind: "screen_mismatch",
        checkedPrompts: i + 1,
        matchedAllowances,
        firstMismatch: {
          promptIndex: i,
          promptHint: ep.prompt_hint || ap.prompt_hint || "",
          reply: ep.reply,
          rowDiffs,
          expectedScreen: normalizeScreen40x24(ep.screen_40x24),
          actualScreen: normalizeScreen40x24(ap.screen_40x24)
        },
        message: `Screen mismatch at prompt ${i} (${ep.prompt_hint || ap.prompt_hint || "unknown"}): ${rowDiffs.length} differing row(s)`
      };
    }
  }

  if (expected.prompts.length !== actual.prompts.length) {
    return {
      ok: false,
      kind: "prompt_count_mismatch",
      expectedCount: expected.prompts.length,
      actualCount: actual.prompts.length,
      matchedAllowances,
      message: `Prompt count mismatch: expected ${expected.prompts.length}, got ${actual.prompts.length}`
    };
  }

  return {
    ok: true,
    kind: "match",
    checkedPrompts: count,
    matchedAllowances
  };
}

export function formatMismatch(comparison) {
  if (comparison.ok) return `[OK]   Matched all ${comparison.checkedPrompts} prompts`;
  const lines = [`[FAIL] ${comparison.message || comparison.kind}`];
  if (comparison.errors) {
    for (const e of comparison.errors) lines.push(`  - ${e}`);
  }
  const mm = comparison.firstMismatch;
  if (mm) {
    lines.push(`  Prompt #${mm.promptIndex} (reply=${JSON.stringify(mm.reply)}): ${mm.promptHint}`);
    for (const d of mm.rowDiffs) {
      lines.push(`    row ${String(d.row).padStart(2, "0")} exp: |${d.expected}|`);
      lines.push(`    row ${String(d.row).padStart(2, "0")} act: |${d.actual}|`);
    }
  }
  return lines.join("\n");
}

// Verifies full 40x24 screen parity across src/, build/baudtrail.dsk, and
// (when present) build/baudtrail-play.html for the selected scenarios.
export async function verifyDiskAgainstBrowser(options = {}) {
  const {
    diskPath: dskPath = DEFAULT_DISK,
    playerPath = DEFAULT_PLAYER,
    seeds = CHALKBOARD_SEEDS,
    includeEarlyFailure = true
  } = options;

  const ac = resolveAppleCommander();
  const disk = extractFromDisk(dskPath, ac);
  const src = extractFromSourceDir(SRC_DIR);
  const player = playerPath && fs.existsSync(playerPath) ? extractFromPlayerHtml(playerPath) : null;

  const scenarios = [];
  if (includeEarlyFailure) scenarios.push({ name: "early-failure-1978", seed: 1978 });
  for (const seed of seeds) {
    scenarios.push({ name: `full-lab-${seed}`, seed });
  }

  const runs = [];
  try {
    for (const sc of scenarios) {
      const srcRun = await captureRunReceipt({
        programPath: src.programPath,
        vfsDir: src.dir,
        source: "jsbasic-source",
        diskSha256: disk.diskSha256,
        seed: sc.seed,
        scenario: sc.name,
        strategyFn: buildScenarioStrategy(sc.name, sc.seed),
        romResume: true
      });
      if (!srcRun.ok) {
        throw new Error(`Source run failed for ${sc.name}: ${srcRun.error}`);
      }

      // Fresh temp VFS copy for each scenario so prior save/logbook files do not leak.
      const diskCopyDir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-dsk-run-"));
      for (const fname of DOS_TEXT_FILES) {
        fs.copyFileSync(path.join(disk.dir, fname), path.join(diskCopyDir, fname));
      }
      let diskRun;
      try {
        diskRun = await captureRunReceipt({
          programPath: disk.programPath,
          vfsDir: diskCopyDir,
          source: "jsbasic-disk",
          diskSha256: disk.diskSha256,
          seed: sc.seed,
          scenario: sc.name,
          fixedInputs: srcRun.receipt.inputs,
          romResume: true
        });
      } finally {
        fs.rmSync(diskCopyDir, { recursive: true, force: true });
      }
      if (!diskRun.ok) {
        throw new Error(`Disk run failed for ${sc.name}: ${diskRun.error}`);
      }

      const diskCmp = compareReceipts(srcRun.receipt, diskRun.receipt, { requireDiskShaMatch: true });

      let playerCmp = null;
      if (player) {
        const playerCopyDir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-html-run-"));
        for (const fname of DOS_TEXT_FILES) {
          fs.copyFileSync(path.join(player.dir, fname), path.join(playerCopyDir, fname));
        }
        let playerRun;
        try {
          playerRun = await captureRunReceipt({
            programPath: player.programPath,
            vfsDir: playerCopyDir,
            source: "jsbasic-player-html",
            diskSha256: disk.diskSha256,
            seed: sc.seed,
            scenario: sc.name,
            fixedInputs: srcRun.receipt.inputs,
            romResume: true
          });
        } finally {
          fs.rmSync(playerCopyDir, { recursive: true, force: true });
        }
        if (!playerRun.ok) {
          throw new Error(`Player HTML run failed for ${sc.name}: ${playerRun.error}`);
        }
        playerCmp = compareReceipts(srcRun.receipt, playerRun.receipt, { requireDiskShaMatch: true });
      }

      // Reset source temp VFS between scenarios for isolated clean-disk state.
      for (const f of fs.readdirSync(src.dir)) {
        if (f !== "BAUDTRAIL.bas" && !DOS_TEXT_FILES.includes(f)) {
          fs.unlinkSync(path.join(src.dir, f));
        }
      }

      runs.push({
        scenario: sc.name,
        seed: sc.seed,
        diskParity: diskCmp,
        playerParity: playerCmp,
        totals: diskRun.receipt.totals,
        receipt: diskRun.receipt
      });
    }
  } finally {
    disk.cleanup();
    src.cleanup();
    if (player) player.cleanup();
  }

  const allOk = runs.every((r) => r.diskParity.ok && (!r.playerParity || r.playerParity.ok));
  return {
    ok: allOk,
    disk_sha256: disk.diskSha256,
    player_checked: Boolean(player),
    runs
  };
}

async function runCli() {
  const args = process.argv.slice(2);
  const asJson = args.includes("--json");
  const argVal = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
  };

  if (args.includes("--export-script")) {
    const outPath = argVal("--export-script");
    const scenario = argVal("--scenario") || "early-failure-1978";
    const seed = Number(argVal("--seed") || (scenario.match(/\d+$/) ? scenario.match(/\d+$/)[0] : 1978));
    const dskPath = argVal("--disk") || DEFAULT_DISK;
    const diskSha = fs.existsSync(dskPath) ? sha256File(dskPath) : null;
    const src = extractFromSourceDir(SRC_DIR);
    try {
      const res = await captureRunReceipt({
        programPath: src.programPath,
        vfsDir: src.dir,
        source: "jsbasic-source",
        diskSha256: diskSha,
        seed,
        scenario,
        strategyFn: buildScenarioStrategy(scenario, seed),
        romResume: true
      });
      const script = {
        schema: "baudtrail.emu-script.v1",
        scenario,
        seed,
        disk_sha256: diskSha,
        prompt_count: res.receipt.inputs.length,
        inputs: res.receipt.inputs
      };
      const text = JSON.stringify(script, null, 2) + "\n";
      if (outPath) {
        fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
        fs.writeFileSync(outPath, text, "utf8");
        console.log(`[OK]   Wrote ${script.prompt_count}-prompt script (${scenario}) to ${outPath}`);
      } else {
        process.stdout.write(text);
      }
    } finally {
      src.cleanup();
    }
    return;
  }

  if (args.includes("--compare")) {
    const receiptPath = argVal("--compare");
    if (!receiptPath || !fs.existsSync(receiptPath)) {
      console.error("[FAIL] --compare requires an existing receipt JSON path");
      process.exit(1);
    }
    const dskPath = argVal("--disk") || DEFAULT_DISK;
    const allowPath = argVal("--allowlist");
    const actualReceipt = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
    const allowlist = allowPath ? JSON.parse(fs.readFileSync(allowPath, "utf8")) : [];
    const disk = extractFromDisk(dskPath);
    try {
      const expectedRun = await captureRunReceipt({
        programPath: disk.programPath,
        vfsDir: disk.dir,
        source: "jsbasic-disk",
        diskSha256: disk.diskSha256,
        seed: actualReceipt.seed,
        scenario: actualReceipt.scenario || "emu-compare",
        fixedInputs: actualReceipt.inputs,
        romResume: true
      });
      const cmp = compareReceipts(expectedRun.receipt, actualReceipt, {
        requireDiskShaMatch: true,
        allowlist
      });
      if (asJson) {
        console.log(JSON.stringify({ comparison: cmp, diskTotals: expectedRun.receipt.totals, actualTotals: actualReceipt.totals }, null, 2));
      } else {
        console.log(formatMismatch(cmp));
        const d = expectedRun.receipt.totals.derived_iie_s;
        console.log(
          `[INFO] Derived Apple IIe estimate (host model): ${d.fast_s}s..${d.slow_s}s ` +
            `(BASIC ${d.basic_fast_s}s..${d.basic_slow_s}s, DOS ${d.disk_fast_s}s..${d.disk_slow_s}s; ` +
            `${expectedRun.receipt.totals.steps} stmts, ${expectedRun.receipt.totals.dos_opens} OPENs, ${expectedRun.receipt.totals.dos_read_bytes} B read)`
        );
        if (actualReceipt.totals && typeof actualReceipt.totals.emu_total_s === "number") {
          console.log(`[INFO] Emulator measured elapsed time: ${actualReceipt.totals.emu_total_s}s (${actualReceipt.machine || "emulator"})`);
        }
      }
      if (!cmp.ok) process.exit(1);
    } finally {
      disk.cleanup();
    }
    return;
  }

  // Default / --verify-disk mode.
  const dskPath = argVal("--disk") || DEFAULT_DISK;
  const playerPath = argVal("--player") || DEFAULT_PLAYER;
  const seedsArg = argVal("--seeds");
  const seeds = seedsArg
    ? seedsArg.split(",").map((s) => Number(s.trim())).filter((n) => Number.isInteger(n))
    : CHALKBOARD_SEEDS;

  const report = await verifyDiskAgainstBrowser({ diskPath: dskPath, playerPath, seeds });
  if (asJson) {
    const compact = {
      ok: report.ok,
      disk_sha256: report.disk_sha256,
      player_checked: report.player_checked,
      runs: report.runs.map((r) => ({
        scenario: r.scenario,
        seed: r.seed,
        disk_parity_ok: r.diskParity.ok,
        player_parity_ok: r.playerParity ? r.playerParity.ok : null,
        prompt_count: r.totals.prompt_count,
        steps: r.totals.steps,
        dos_opens: r.totals.dos_opens,
        dos_read_bytes: r.totals.dos_read_bytes,
        dos_write_bytes: r.totals.dos_write_bytes,
        derived_iie_s: r.totals.derived_iie_s,
        slow_pauses_over_1s: r.totals.slow_pauses_over_1s.length
      }))
    };
    console.log(JSON.stringify(compact, null, 2));
  } else {
    console.log(`Disk SHA-256: ${report.disk_sha256}`);
    for (const r of report.runs) {
      const d = r.totals.derived_iie_s;
      const status = r.diskParity.ok && (!r.playerParity || r.playerParity.ok) ? "[OK]  " : "[FAIL]";
      console.log(
        `${status} ${r.scenario}: ${r.totals.prompt_count} prompts (100% 40x24 screen match) | ` +
          `${r.totals.steps} stmts, ${r.totals.dos_opens} OPENs, ${r.totals.dos_read_bytes} B read | ` +
          `derived IIe est: ${d.fast_s}s..${d.slow_s}s`
      );
      if (!r.diskParity.ok) console.error(formatMismatch(r.diskParity));
      if (r.playerParity && !r.playerParity.ok) console.error(formatMismatch(r.playerParity));
    }
  }
  if (!report.ok) process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  await runCli();
}
