// Prompt-aware scripted player for src/*.bas on pinned jsbasic, shared by the test suites.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { diskPath, resolveJsbasicDir } from "./run_bas.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = path.join(REPO_ROOT, "src");
const BAUDTRAIL_BAS = path.join(SRC_DIR, "BAUDTRAIL.bas");

const compiled = new Map();

// Tests delete their folders as they go. This catches the ones a failed test leaves.
const made = [];
process.on("exit", () => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

export function makeTempDiskDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-vfs-"));
  made.push(dir);
  for (const fname of ["NODES.TXT", "CARDS.TXT", "EVENTS.TXT", "STORY.TXT", "SECRETS.TXT", "PAGES.TXT"]) {
    fs.copyFileSync(path.join(SRC_DIR, fname), path.join(dir, fname));
  }
  fs.copyFileSync(path.join(SRC_DIR, "EVENTS.TXT"), path.join(dir, "EVENTS.ORG"));
  return dir;
}

// Helper for prompt-aware scripted playtesting of BAUDTRAIL.bas (simulates a real player reading prompts!)
//
// options.romResume: the ROM RESUME runs the failed statement again ($F318); the
//   host interpreter steps past it. true patches the host to match the ROM.
// options.onDiskWrite(name, next, prev, basic): called before each file reaches the
//   disk. Return a string to store that instead and cut the power, or throw
//   new basic.RuntimeError(message, code) to raise a DOS error.
// options.onDiskDelete(name, basic): called before a file is deleted; throw to refuse.
// A strategy that returns undefined switches the machine off at that prompt.
export async function playScripted(vfsDir, strategyFn, options = {}) {
  const jsbasicDir = resolveJsbasicDir();
  let basicCode = fs.readFileSync(path.join(jsbasicDir, "basic.js"), "utf8");
  // ROM VAL stops with OVERFLOW past about 1.7E38. The host returns the number.
  const hostVal = "return isFinite(n) ? n : 0;";
  if (!basicCode.includes(hostVal)) throw new Error("jsbasic VAL changed: update the overflow patch");
  basicCode = basicCode.replace(hostVal, `if (Math.abs(n) > 1.7e38) { runtime_error(ERRORS.OVERFLOW); } ${hostVal}`);
  if (options.romResume) {
    const hostLine = "state.stmt_index = stack_record.resume_stmt_index;";
    if (!basicCode.includes(hostLine)) throw new Error("jsbasic RESUME changed: update romResume");
    basicCode = basicCode.replace(hostLine, "state.stmt_index = stack_record.resume_stmt_index - 1;");
  }
  const dosCode = fs.readFileSync(path.join(jsbasicDir, "dos.js"), "utf8");
  const code = fs.readFileSync(options.program || BAUDTRAIL_BAS, "utf8");
  let powerCut = false;
  let powerOff = null;

  let out = "";
  let loresDraws = 0;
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
      if (options.onDiskWrite && key.startsWith(PREFIX)) {
        const prev = storage.getItem(key);
        const torn = options.onDiskWrite(
          key.slice(PREFIX.length), decodeURIComponent(String(val)),
          prev === null ? null : decodeURIComponent(prev), sandbox.basic
        );
        if (typeof torn === "string") {
          powerCut = true;
          val = encodeURIComponent(torn);
        }
      }
      // The interpreter "saves" a file on every CLOSE, even after a read. Skip those.
      if (!powerCut && mem.get(key) === String(val)) return;
      mem.set(key, String(val));
      if (key.startsWith(PREFIX)) {
        const p = diskPath(vfsDir, key.slice(PREFIX.length));
        fs.writeFileSync(p, decodeURIComponent(String(val)).replace(/\r/g, "\n"), "utf8");
      }
      if (powerCut) throw new Error("POWER CUT");
    },
    removeItem(key) {
      if (options.onDiskDelete && key.startsWith(PREFIX)) options.onDiskDelete(key.slice(PREFIX.length), sandbox.basic);
      mem.delete(key);
      if (key.startsWith(PREFIX)) {
        const p = diskPath(vfsDir, key.slice(PREFIX.length));
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
    }
  };

  let cx = 0; let cy = 0; let keys = [];
  // Text printed since the last prompt that was cleared or scrolled away before
  // the player got a chance to read it.
  let fresh = [""]; const unread = new Set();
  const lose = (lines) => lines.filter((l) => l.trim()).forEach((l) => unread.add(l));
  const textWindow = { left: 0, width: 40, top: 0, height: 24 };
  const tty = {
    TEXT_STYLE_NORMAL: 0, TEXT_STYLE_INVERSE: 1, TEXT_STYLE_FLASH: 2,
    autoScroll: true, textWindow,
    reset() { cx = 0; cy = 0; },
    clearScreen() { cx = 0; cy = 0; out += "\n"; lose(fresh); fresh = [""]; },
    clearEOL() {}, clearEOS() {}, setFirmwareActive() {},
    isFirmwareActive() { return false; }, isAltCharset() { return false; },
    scrollScreen() {}, setTextStyle() {}, cursorDown() {}, cursorLeft() {},
    cursorUp() {}, cursorRight() {},
    writeChar(c) {
      if (c === "\r") { out += "\n"; cx = 0; cy = Math.min(23, cy + 1); fresh.push(""); }
      else if (c.charCodeAt(0) !== 7) { out += c; cx += 1; fresh[fresh.length - 1] += c; }
      const rows = 24 - tty.textWindow.top;
      if (fresh.length > rows) lose(fresh.splice(0, fresh.length - rows));
    },
    writeString(s) { for (let i = 0; i < s.length; i += 1) tty.writeChar(s.charAt(i)); },
    getScreenSize() { return { width: 40, height: 24 }; },
    getCursorPosition() { return { x: cx, y: cy }; },
    setCursorPosition(x, y) { if (x !== undefined) cx = x; if (y !== undefined) cy = y; },
    showCursor() {}, hideCursor() {}, splitScreen() {}, getButtonState() { return 0; },
    focus() {}, getKeyboardRegister() { return 0; }, clearKeyboardStrobe() { return 0; },
    readLine(callback, prompt) {
      if (prompt) tty.writeString(prompt);
      const reply = strategyFn(prompt || "", out);
      if (reply === undefined) { powerOff(); return; }
      fresh = [""];
      tty.writeString(reply + "\r");
      fresh = [""]; // The echoed reply is the player's own text
      setImmediate(() => callback(reply));
    },
    // GET at the keyboard: ask for a whole line once, then hand it over key by key.
    readChar(callback) {
      if (keys.length === 0) {
        const reply = strategyFn(fresh.filter((l) => l.trim()).slice(-2).join(" "), out);
        if (reply === undefined) { powerOff(); return; }
        keys = [...reply, "\r"];
        fresh = [""];
      }
      const key = keys.shift();
      setImmediate(() => callback(key));
    }
  };

  const lores = {
    clear() {}, setColor() {},
    plot() { loresDraws += 1; },
    hlin(x1, x2) { loresDraws += Math.abs(x2 - x1) + 1; },
    vlin(y1, y2) { loresDraws += Math.abs(y2 - y1) + 1; },
    show() {}, getPixel() { return 0; }, getScreenSize() { return { width: 40, height: 48 }; }
  };
  const hires = { clear() {}, setColor() {}, plot() {}, line() {}, show() {}, getPixel() { return 0; }, getScreenSize() { return { width: 280, height: 192 }; } };
  const display = { state: { graphics: false, full: true, page1: true, lores: true }, hires_plotting_page: 1, setState() {}, getState() { return { ...this.state }; } };
  class StubXHR { open() {} send() { this.status = 404; this.responseText = ""; } }

  // Parsing is most of a game's run time, so each worker process parses a program once.
  // program.init() rebuilds all BASIC state, and the disk and screen are new each game.
  // Games in one process must therefore run one after another.
  const cacheKey = `${options.romResume ? "rom" : "host"}\n${code}`;
  const cached = options.noCache ? undefined : compiled.get(cacheKey);
  const sandbox = cached ? cached.sandbox : {
    console, setTimeout: (fn, ms, ...r) => (!ms ? setImmediate(fn, ...r) : setTimeout(fn, ms, ...r)),
    clearTimeout, Math, Date, Number, String, Array, Object, RegExp, Error,
    encodeURIComponent, decodeURIComponent, XMLHttpRequest: StubXHR, window: { localStorage: storage }
  };
  if (cached) {
    sandbox.window.localStorage = storage;
  } else {
    sandbox.self = sandbox; sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(basicCode, ctx);
    vm.runInContext(dosCode, ctx);
  }
  const dos = new sandbox.DOS(tty);
  const program = cached ? cached.program : sandbox.basic.compile(code);
  if (!cached && !options.noCache) compiled.set(cacheKey, { sandbox, program });
  program.init({ tty, hires, hires2: hires, lores, display, paddle: () => 0 });

  return await new Promise((resolve) => {
    let steps = 0; let done = false;
    powerOff = () => finish(true);
    function finish(ok, error = null) {
      if (done) return;
      done = true; dos.reset();
      resolve({ ok, error, output: out, steps, loresDraws, unread: [...unread] });
    }
    function driver() {
      if (done) return;
      let st = sandbox.basic.STATE_RUNNING;
      let b = 500;
      while (st === sandbox.basic.STATE_RUNNING && b > 0) {
        steps += 1;
        if (steps > 5000000) { finish(false, "maxSteps exceeded"); return; }
        try { st = program.step(driver); } catch (e) { finish(false, e.message || String(e)); return; }
        b -= 1;
      }
      if (st === sandbox.basic.STATE_STOPPED) finish(true);
      else if (st !== sandbox.basic.STATE_BLOCKED) setImmediate(driver);
    }
    setImmediate(driver);
  });
}
