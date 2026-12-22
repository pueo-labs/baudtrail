#!/usr/bin/env node
// Host test runner for Applesoft BASIC programs using pinned inexorabletash/jsbasic.
// Pinned jsbasic commit: bff32795f65d19527b8d96f60e22734d119262dd
// Tooling only; never a runtime dependency of the Apple IIe product.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
export const PINNED_JSBASIC_COMMIT = "bff32795f65d19527b8d96f60e22734d119262dd";

// SHA-256 of the pinned files with LF line endings, so "pinned" is checked, not assumed.
const JSBASIC_SHA256 = {
  "basic.js": "b235a7b44556a284fe0569300e329af011da8f52a166bf7c443b79de17760364",
  "dos.js": "e7ab43927fc9ddf6860871c46ba466d9797c08318803a35553b3945ae0dbb6f3"
};
const checkedDirs = new Set();
export function checkJsbasic(dir) {
  if (checkedDirs.has(dir)) return dir;
  for (const [name, want] of Object.entries(JSBASIC_SHA256)) {
    const text = fs.readFileSync(path.join(dir, name), "utf8").replace(/\r\n/g, "\n");
    if (createHash("sha256").update(text).digest("hex") !== want) {
      throw new Error(`${path.join(dir, name)} is not the file from jsbasic commit ${PINNED_JSBASIC_COMMIT}`);
    }
  }
  checkedDirs.add(dir);
  return dir;
}

export function resolveJsbasicDir() {
  const candidates = [
    process.env.JSBASIC_DIR,
    path.join(REPO_ROOT, ".agents", "tools", "jsbasic"),
    path.join(REPO_ROOT, "vendor", "jsbasic")
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "basic.js")) && fs.existsSync(path.join(dir, "dos.js"))) {
      return checkJsbasic(dir);
    }
  }
  throw new Error(
    "jsbasic not found. Set JSBASIC_DIR or clone https://github.com/inexorabletash/jsbasic.git " +
      `at commit ${PINNED_JSBASIC_COMMIT} into .agents/tools/jsbasic`
  );
}

// A BASIC program picks these names, so none may reach outside the virtual disk folder.
export function validateDosFilename(name) {
  if (!name || typeof name !== "string") return null;
  if (/[\/\\:\0]/.test(name) || name.includes("..") || name === "." || path.basename(name) !== name) {
    throw new Error(`VFS rejected unsafe DOS 3.3 filename: ${name}`);
  }
  return name;
}

// The real path of a file on the virtual disk. A link could point anywhere, so links are refused.
export function diskPath(root, name) {
  const full = path.join(path.resolve(root), validateDosFilename(name) || "");
  if (fs.lstatSync(full, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error(`VFS rejected unsafe DOS 3.3 filename: ${name} is a link`);
  }
  return full;
}

function createVfsStorage(vfsDir, writeThrough) {
  const mem = new Map();
  const PREFIX = "vfs/";
  const resolvedRoot = vfsDir ? path.resolve(vfsDir) : null;

  function findRealFile(name) {
    if (!resolvedRoot || !fs.existsSync(resolvedRoot)) return null;
    const safe = validateDosFilename(name);
    const direct = diskPath(resolvedRoot, safe);
    if (path.dirname(direct) !== resolvedRoot) {
      throw new Error(`VFS path traversal blocked: ${name}`);
    }
    if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
    const upper = safe.toUpperCase();
    for (const entry of fs.readdirSync(resolvedRoot)) {
      if (entry.toUpperCase() === upper) {
        const full = diskPath(resolvedRoot, entry);
        if (path.dirname(full) === resolvedRoot && fs.statSync(full).isFile()) return full;
      }
    }
    return null;
  }

  return {
    getItem(key) {
      if (key.startsWith(PREFIX)) validateDosFilename(key.slice(PREFIX.length));
      if (mem.has(key)) return mem.get(key);
      if (key.startsWith(PREFIX)) {
        const fname = key.slice(PREFIX.length);
        const real = findRealFile(fname);
        if (real) {
          const raw = fs.readFileSync(real, "utf8").replace(/\r\n/g, "\r").replace(/\n/g, "\r");
          const encoded = encodeURIComponent(raw);
          mem.set(key, encoded);
          return encoded;
        }
      }
      return null;
    },
    setItem(key, val) {
      if (key.startsWith(PREFIX)) validateDosFilename(key.slice(PREFIX.length));
      mem.set(key, String(val));
      if (writeThrough && resolvedRoot && key.startsWith(PREFIX)) {
        const fname = validateDosFilename(key.slice(PREFIX.length));
        const target = diskPath(resolvedRoot, fname);
        if (path.dirname(target) !== resolvedRoot) {
          throw new Error(`VFS path traversal blocked: ${fname}`);
        }
        const decoded = decodeURIComponent(String(val)).replace(/\r/g, "\n");
        fs.mkdirSync(resolvedRoot, { recursive: true });
        fs.writeFileSync(target, decoded, "utf8");
      }
    },
    removeItem(key) {
      if (key.startsWith(PREFIX)) validateDosFilename(key.slice(PREFIX.length));
      mem.delete(key);
      if (writeThrough && resolvedRoot && key.startsWith(PREFIX)) {
        const real = findRealFile(key.slice(PREFIX.length));
        if (real) fs.unlinkSync(real);
      }
    },
    snapshot() {
      const out = {};
      for (const [k, v] of mem.entries()) {
        if (k.startsWith(PREFIX)) {
          out[k.slice(PREFIX.length)] = decodeURIComponent(v).replace(/\r/g, "\n");
        }
      }
      return out;
    }
  };
}

function createHeadlessTty(inputQueue) {
  let out = "";
  let cx = 0;
  let cy = 0;
  let kbdReg = 0;
  const textWindow = { left: 0, width: 40, top: 0, height: 24 };
  const queue = [...inputQueue];

  function popInputLine() {
    if (queue.length === 0) return null;
    const item = queue.shift();
    return String(item);
  }

  function popInputChar() {
    if (queue.length === 0) return null;
    const head = String(queue[0]);
    if (head.length <= 1) {
      queue.shift();
      return head.length === 1 ? head : "\r";
    }
    queue[0] = head.slice(1);
    return head[0];
  }

  const tty = {
    TEXT_STYLE_NORMAL: 0,
    TEXT_STYLE_INVERSE: 1,
    TEXT_STYLE_FLASH: 2,
    autoScroll: true,
    textWindow,
    reset() {
      cx = textWindow.left;
      cy = textWindow.top;
    },
    clearScreen() {
      cx = textWindow.left;
      cy = textWindow.top;
      out += "\n";
    },
    clearEOL() {},
    clearEOS() {},
    setFirmwareActive() {},
    isFirmwareActive() { return false; },
    isAltCharset() { return false; },
    scrollScreen() {},
    setTextStyle() {},
    cursorDown() { cy = Math.min(23, cy + 1); },
    cursorLeft() { cx = Math.max(0, cx - 1); },
    cursorUp() { cy = Math.max(0, cy - 1); },
    cursorRight() { cx = Math.min(39, cx + 1); },
    writeChar(c) {
      if (c === "\r") {
        out += "\n";
        cx = textWindow.left;
        cy = Math.min(23, cy + 1);
      } else if (c.charCodeAt(0) === 7) {
        // Bell
      } else {
        out += c;
        cx += 1;
        if (cx >= textWindow.left + textWindow.width) {
          cx = textWindow.left;
          cy = Math.min(23, cy + 1);
        }
      }
    },
    writeString(s) {
      for (let i = 0; i < s.length; i += 1) {
        tty.writeChar(s.charAt(i));
      }
    },
    getScreenSize() { return { width: 40, height: 24 }; },
    getCursorPosition() { return { x: cx, y: cy }; },
    setCursorPosition(x, y) {
      if (x !== undefined) cx = x;
      if (y !== undefined) cy = y;
    },
    showCursor() {},
    hideCursor() {},
    splitScreen() {},
    getButtonState() { return 0; },
    focus() {},
    getKeyboardRegister() { return kbdReg; },
    clearKeyboardStrobe() { kbdReg = 0; return 0; },
    readLine(callback, prompt) {
      if (prompt) tty.writeString(prompt);
      const line = popInputLine();
      if (line === null) {
        throw new Error("Input queue exhausted while waiting for INPUT");
      }
      tty.writeString(line + "\r");
      setTimeout(() => callback(line), 0);
    },
    readChar(callback) {
      const ch = popInputChar();
      if (ch === null) {
        throw new Error("Input queue exhausted while waiting for GET");
      }
      setTimeout(() => callback(ch), 0);
    },
    getOutput() { return out; }
  };

  return tty;
}

function createHeadlessLores() {
  const pixels = new Uint8Array(40 * 48);
  let color = 0;
  let drawCount = 0;
  return {
    clear() { pixels.fill(0); },
    setColor(c) { color = Math.floor(c) & 15; },
    plot(x, y) {
      if (x >= 0 && x < 40 && y >= 0 && y < 48) {
        pixels[y * 40 + x] = color;
        drawCount += 1;
      }
    },
    hlin(x1, x2, y) {
      const a = Math.min(x1, x2);
      const b = Math.max(x1, x2);
      for (let x = a; x <= b; x += 1) this.plot(x, y);
    },
    vlin(y1, y2, x) {
      const a = Math.min(y1, y2);
      const b = Math.max(y1, y2);
      for (let y = a; y <= b; y += 1) this.plot(x, y);
    },
    show() {},
    getPixel(x, y) {
      if (x >= 0 && x < 40 && y >= 0 && y < 48) return pixels[y * 40 + x];
      return 0;
    },
    getScreenSize() { return { width: 40, height: 48 }; },
    getDrawCount() { return drawCount; }
  };
}

function createHeadlessHires() {
  return {
    clear() {},
    setColor() {},
    plot() {},
    line() {},
    show() {},
    getPixel() { return 0; },
    getScreenSize() { return { width: 280, height: 192 }; }
  };
}

export async function runBas({
  sourcePath,
  sourceText,
  vfsDir = REPO_ROOT,
  writeThrough = false,
  inputs = [],
  maxSteps = 5000000
}) {
  const jsbasicDir = resolveJsbasicDir();
  const basicCode = fs.readFileSync(path.join(jsbasicDir, "basic.js"), "utf8");
  const dosCode = fs.readFileSync(path.join(jsbasicDir, "dos.js"), "utf8");

  const code = sourceText !== undefined ? sourceText : fs.readFileSync(sourcePath, "utf8");
  const storage = createVfsStorage(vfsDir, writeThrough);
  const tty = createHeadlessTty(inputs);
  const lores = createHeadlessLores();
  const hires = createHeadlessHires();
  const hires2 = createHeadlessHires();

  const display = {
    state: { graphics: false, full: true, page1: true, lores: true },
    hires_plotting_page: 1,
    setState(...args) {
      for (let i = 0; i < args.length; i += 2) {
        this.state[args[i]] = args[i + 1];
      }
    },
    getState() { return { ...this.state }; }
  };

  class StubXMLHttpRequest {
    open() {}
    send() { this.status = 404; this.responseText = ""; }
  }

  const fastSetTimeout = (fn, ms, ...rest) => {
    if (!ms || ms <= 0) return setImmediate(fn, ...rest);
    return setTimeout(fn, ms, ...rest);
  };

  const sandbox = {
    console,
    setTimeout: fastSetTimeout,
    clearTimeout,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Error,
    encodeURIComponent,
    decodeURIComponent,
    XMLHttpRequest: StubXMLHttpRequest,
    window: { localStorage: storage }
  };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(basicCode, ctx, { filename: "basic.js" });
  vm.runInContext(dosCode, ctx, { filename: "dos.js" });

  const dos = new sandbox.DOS(tty);
  let program;
  try {
    program = sandbox.basic.compile(code);
  } catch (err) {
    return {
      ok: false,
      error: `Compile error: ${err.message || err}`,
      output: tty.getOutput(),
      steps: 0,
      loresDraws: 0,
      vfs: storage.snapshot()
    };
  }

  program.init({
    tty,
    hires,
    hires2,
    lores,
    display,
    paddle: () => 0
  });

  return await new Promise((resolve) => {
    let steps = 0;
    let done = false;

    function finish(ok, error = null) {
      if (done) return;
      done = true;
      dos.reset();
      resolve({
        ok,
        error,
        output: tty.getOutput(),
        steps,
        loresDraws: lores.getDrawCount(),
        vfs: storage.snapshot()
      });
    }

    function driver() {
      if (done) return;
      let state = sandbox.basic.STATE_RUNNING;
      let batch = 500;
      while (state === sandbox.basic.STATE_RUNNING && batch > 0) {
        steps += 1;
        if (steps > maxSteps) {
          finish(false, `Exceeded maxSteps (${maxSteps})`);
          return;
        }
        try {
          state = program.step(driver);
        } catch (err) {
          finish(false, `Runtime error: ${err.message || err}`);
          return;
        }
        batch -= 1;
      }

      if (state === sandbox.basic.STATE_STOPPED) {
        finish(true);
      } else if (state === sandbox.basic.STATE_BLOCKED) {
        // Waiting for async readLine / readChar callback
      } else {
        setImmediate(driver);
      }
    }

    setImmediate(driver);
  });
}

// CLI entrypoint
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let sourcePath = null;
  let vfsDir = REPO_ROOT;
  let writeThrough = false;
  let maxSteps = 5000000;
  let expectText = null;
  let failOnText = null;
  const inputs = [];

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--vfs") { vfsDir = path.resolve(args[++i]); }
    else if (a === "--write-vfs") { writeThrough = true; }
    else if (a === "--input") { inputs.push(args[++i]); }
    else if (a === "--input-file") {
      const lines = fs.readFileSync(args[++i], "utf8").replace(/\r\n/g, "\n").split("\n");
      inputs.push(...lines);
    }
    else if (a === "--max-steps") { maxSteps = Number(args[++i]); }
    else if (a === "--expect") { expectText = args[++i]; }
    else if (a === "--fail-on") { failOnText = args[++i]; }
    else if (!sourcePath) { sourcePath = path.resolve(a); }
  }

  if (!sourcePath) {
    console.error("Usage: node tools/run_bas.mjs <file.bas> [--vfs dir] [--input line] [--expect str] [--fail-on str]");
    process.exit(2);
  }

  const res = await runBas({ sourcePath, vfsDir, writeThrough, inputs, maxSteps });
  process.stdout.write(res.output);
  if (!res.ok) {
    console.error(`\n[run_bas] ${res.error}`);
    process.exit(1);
  }
  if (expectText && !res.output.includes(expectText)) {
    console.error(`\n[run_bas] Expected output to contain: ${expectText}`);
    process.exit(1);
  }
  if (failOnText && res.output.includes(failOnText)) {
    console.error(`\n[run_bas] Output contained forbidden text: ${failOnText}`);
    process.exit(1);
  }
}
