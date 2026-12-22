#!/usr/bin/env node
// Captures authentic green/amber phosphor CRT PNG screenshots directly from
// live execution of src/BAUDTRAIL.bas on the pinned jsbasic host interpreter.
// Zero external dependencies (uses node:zlib for PNG encoding); no Apple ROMs.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { resolveJsbasicDir } from "./run_bas.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(REPO_ROOT, "src");
const OUT_DIR = path.join(REPO_ROOT, "docs", "screenshots");

// Original 5x7 uppercase/ASCII pixel font (each char is 7 rows of 5 bits)
const FONT_5X7 = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "!": [4, 4, 4, 4, 4, 0, 4],
  '"': [10, 10, 0, 0, 0, 0, 0],
  "#": [10, 31, 10, 10, 31, 10, 0],
  "$": [4, 15, 20, 14, 5, 30, 4],
  "%": [24, 25, 2, 4, 8, 19, 3],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "'": [4, 4, 0, 0, 0, 0, 0],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "*": [0, 4, 21, 14, 21, 4, 0],
  "+": [0, 4, 4, 31, 4, 4, 0],
  ",": [0, 0, 0, 0, 4, 4, 8],
  "-": [0, 0, 0, 31, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 12, 12],
  "/": [1, 1, 2, 4, 8, 16, 16],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  ":": [0, 12, 12, 0, 12, 12, 0],
  ";": [0, 12, 12, 0, 4, 4, 8],
  "<": [2, 4, 8, 16, 8, 4, 2],
  "=": [0, 0, 31, 0, 31, 0, 0],
  ">": [8, 4, 2, 1, 2, 4, 8],
  "?": [14, 17, 1, 6, 4, 0, 4],
  "@": [14, 17, 23, 21, 23, 16, 14],
  "A": [14, 17, 17, 31, 17, 17, 17],
  "B": [30, 17, 17, 30, 17, 17, 30],
  "C": [14, 17, 16, 16, 16, 17, 14],
  "D": [28, 18, 17, 17, 17, 18, 28],
  "E": [31, 16, 16, 30, 16, 16, 31],
  "F": [31, 16, 16, 30, 16, 16, 16],
  "G": [14, 17, 16, 23, 17, 17, 15],
  "H": [17, 17, 17, 31, 17, 17, 17],
  "I": [14, 4, 4, 4, 4, 4, 14],
  "J": [7, 2, 2, 2, 2, 18, 12],
  "K": [17, 18, 20, 24, 20, 18, 17],
  "L": [16, 16, 16, 16, 16, 16, 31],
  "M": [17, 27, 21, 21, 17, 17, 17],
  "N": [17, 25, 21, 19, 17, 17, 17],
  "O": [14, 17, 17, 17, 17, 17, 14],
  "P": [30, 17, 17, 30, 16, 16, 16],
  "Q": [14, 17, 17, 17, 21, 18, 13],
  "R": [30, 17, 17, 30, 20, 18, 17],
  "S": [15, 16, 16, 14, 1, 1, 30],
  "T": [31, 4, 4, 4, 4, 4, 4],
  "U": [17, 17, 17, 17, 17, 17, 14],
  "V": [17, 17, 17, 17, 17, 10, 4],
  "W": [17, 17, 17, 21, 21, 27, 17],
  "X": [17, 17, 10, 4, 10, 17, 17],
  "Y": [17, 17, 10, 4, 4, 4, 4],
  "Z": [31, 1, 2, 4, 8, 16, 31],
  "[": [14, 8, 8, 8, 8, 8, 14],
  "\\": [16, 16, 8, 4, 2, 1, 1],
  "]": [14, 2, 2, 2, 2, 2, 14],
  "^": [4, 10, 17, 0, 0, 0, 0],
  "_": [0, 0, 0, 0, 0, 0, 31]
};

// Minimal CRC32 + PNG encoder (RGB24)
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}
function encodePng(width, height, rgb) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 2; // Truecolor RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0;
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

const THEMES = {
  green: {
    bezel: [18, 22, 18],
    bg: [7, 18, 9],
    fg: [62, 236, 98],
    dim: [24, 118, 46],
    mid: [42, 178, 72],
    accent: [186, 224, 112],
    lores: {
      0: [7, 18, 9],
      4: [20, 104, 42],
      5: [38, 152, 66],
      10: [38, 152, 66],
      12: [68, 242, 104],
      13: [192, 228, 116],
      15: [215, 255, 222]
    }
  },
  amber: {
    bezel: [24, 19, 14],
    bg: [20, 12, 4],
    fg: [255, 182, 54],
    dim: [128, 82, 20],
    mid: [196, 132, 34],
    accent: [255, 218, 118],
    lores: {
      0: [20, 12, 4],
      4: [110, 68, 16],
      5: [168, 108, 26],
      10: [168, 108, 26],
      12: [255, 182, 54],
      13: [255, 224, 128],
      15: [255, 242, 196]
    }
  }
};

function renderScreenPng(screen, themeName, fontStyle = "iie") {
  const theme = THEMES[themeName];
  const pad = 20;
  const innerW = 560; // 40 cols * 14px
  const innerH = 384; // 24 rows * 16px
  const W = innerW + pad * 2;
  const H = innerH + pad * 2;
  const rgb = Buffer.alloc(W * H * 3);

  function setPx(x, y, col) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const idx = (y * W + x) * 3;
    rgb[idx] = col[0];
    rgb[idx + 1] = col[1];
    rgb[idx + 2] = col[2];
  }

  function fillRect(x0, y0, w, h, col) {
    for (let y = y0; y < y0 + h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) setPx(x, y, col);
    }
  }

  // Monitor bezel + inner border + phosphor glass
  fillRect(0, 0, W, H, theme.bezel);
  fillRect(pad - 3, pad - 3, innerW + 6, innerH + 6, theme.dim);
  fillRect(pad, pad, innerW, innerH, theme.bg);

  // Lo-res 40x40 graphics if graphics mode active
  if (screen.graphics) {
    for (let ly = 0; ly < 40; ly += 1) {
      for (let lx = 0; lx < 40; lx += 1) {
        const ci = screen.lores[ly * 40 + lx];
        const col = theme.lores[ci] || theme.mid;
        fillRect(pad + lx * 14, pad + ly * 8, 14, 8, col);
      }
    }
  }

  // Text layer: rows 20..23 in GR split mode, or 0..23 in TEXT mode
  const startRow = screen.graphics ? 20 : 0;
  for (let row = startRow; row < 24; row += 1) {
    for (let col = 0; col < 40; col += 1) {
      const ch = screen.chars[row * 40 + col] || " ";
      const inv = screen.styles[row * 40 + col] === 1;
      const cellX = pad + col * 14;
      const cellY = pad + row * 16;
      const fg = inv ? theme.bg : theme.fg;
      const bg = inv ? theme.fg : theme.bg;
      fillRect(cellX, cellY, 14, 16, bg);
      const glyph = FONT_5X7[ch.toUpperCase()] || FONT_5X7[" "];
      for (let gy = 0; gy < 7; gy += 1) {
        const bits = glyph[gy];
        for (let gx = 0; gx < 5; gx += 1) {
          if (bits & (1 << (4 - gx))) {
            if (fontStyle === "silent700") {
              fillRect(cellX + 2 + gx * 2, cellY + 2 + gy * 2, 1, 2, fg);
            } else if (fontStyle === "boldcrt") {
              fillRect(cellX + 1 + gx * 2, cellY + 2 + gy * 2, 3, 2, fg);
            } else {
              fillRect(cellX + 2 + gx * 2, cellY + 2 + gy * 2, 2, 2, fg);
            }
          }
        }
      }
    }
  }

  // Subtle CRT phosphor scanlines on every odd pixel row inside screen
  for (let y = pad + 1; y < pad + innerH; y += 2) {
    for (let x = pad; x < pad + innerW; x += 1) {
      const idx = (y * W + x) * 3;
      rgb[idx] = Math.floor(rgb[idx] * 0.84);
      rgb[idx + 1] = Math.floor(rgb[idx + 1] * 0.84);
      rgb[idx + 2] = Math.floor(rgb[idx + 2] * 0.84);
    }
  }

  return encodePng(W, H, rgb);
}

async function captureAll() {
  const jsbasicDir = resolveJsbasicDir();
  const basicCode = fs.readFileSync(path.join(jsbasicDir, "basic.js"), "utf8");
  const dosCode = fs.readFileSync(path.join(jsbasicDir, "dos.js"), "utf8");
  const code = fs.readFileSync(path.join(SRC_DIR, "BAUDTRAIL.bas"), "utf8");

  const vfsDir = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-shot-"));
  process.on("exit", () => fs.rmSync(vfsDir, { recursive: true, force: true }));
  for (const f of ["NODES.TXT", "CARDS.TXT", "EVENTS.TXT", "STORY.TXT", "SECRETS.TXT", "PAGES.TXT"]) {
    fs.copyFileSync(path.join(SRC_DIR, f), path.join(vfsDir, f));
  }
  fs.copyFileSync(path.join(SRC_DIR, "EVENTS.TXT"), path.join(vfsDir, "EVENTS.ORG"));

  const mem = new Map();
  const PREFIX = "vfs/";
  const storage = {
    getItem(k) {
      if (mem.has(k)) return mem.get(k);
      if (k.startsWith(PREFIX)) {
        const p = path.join(vfsDir, path.basename(k.slice(PREFIX.length)));
        if (fs.existsSync(p)) {
          const enc = encodeURIComponent(fs.readFileSync(p, "utf8").replace(/\r\n/g, "\r").replace(/\n/g, "\r"));
          mem.set(k, enc);
          return enc;
        }
      }
      return null;
    },
    setItem(k, v) { mem.set(k, String(v)); },
    removeItem(k) { mem.delete(k); }
  };

  // True 40x24 Apple IIe screen buffer + text window scroll + 40x40 lores grid
  const chars = new Array(40 * 24).fill(" ");
  const styles = new Array(40 * 24).fill(0);
  const loresPixels = new Uint8Array(40 * 48);
  let curStyle = 0;
  let cx = 0;
  let cy = 0;
  let loresColor = 0;
  const textWindow = { left: 0, width: 40, top: 0, height: 24 };
  const dispState = { graphics: false, full: false, page1: true, lores: true };

  function scrollWindow() {
    const tw = tty.textWindow;
    const top = tw.top;
    const bottom = Math.min(24, tw.top + tw.height);
    for (let r = top; r < bottom - 1; r += 1) {
      for (let c = tw.left; c < Math.min(40, tw.left + tw.width); c += 1) {
        chars[r * 40 + c] = chars[(r + 1) * 40 + c];
        styles[r * 40 + c] = styles[(r + 1) * 40 + c];
      }
    }
    for (let c = tw.left; c < Math.min(40, tw.left + tw.width); c += 1) {
      chars[(bottom - 1) * 40 + c] = " ";
      styles[(bottom - 1) * 40 + c] = 0;
    }
  }

  function newline() {
    const tw = tty.textWindow;
    cx = tw.left;
    cy += 1;
    const bottom = Math.min(24, tw.top + tw.height);
    if (cy >= bottom) {
      scrollWindow();
      cy = bottom - 1;
    }
  }

  function snapshot() {
    return {
      graphics: dispState.graphics && dispState.lores,
      chars: [...chars],
      styles: [...styles],
      lores: Uint8Array.from(loresPixels)
    };
  }

  const shots = {};
  let menuCount = 0;
  let capturedTransfer = false;
  let capturedHub = false;
  let capturedCard = false;

  let keys = [];
  let session = null; // set while capture() below runs a scripted session
  const tty = {
    TEXT_STYLE_NORMAL: 0, TEXT_STYLE_INVERSE: 1, TEXT_STYLE_FLASH: 2,
    autoScroll: true, textWindow,
    reset() { tty.clearScreen(); },
    clearScreen() {
      const tw = tty.textWindow;
      const top = tw.top;
      const bottom = Math.min(24, tw.top + tw.height);
      for (let r = top; r < bottom; r += 1) {
        for (let c = tw.left; c < Math.min(40, tw.left + tw.width); c += 1) {
          chars[r * 40 + c] = " ";
          styles[r * 40 + c] = 0;
        }
      }
      cx = tw.left;
      cy = tw.top;
    },
    clearEOL() {}, clearEOS() {}, setFirmwareActive() {},
    isFirmwareActive() { return false; }, isAltCharset() { return false; },
    scrollScreen() { scrollWindow(); },
    setTextStyle(s) { curStyle = s; },
    cursorDown() { newline(); }, cursorLeft() { cx = Math.max(0, cx - 1); },
    cursorUp() { cy = Math.max(0, cy - 1); }, cursorRight() { cx = Math.min(39, cx + 1); },
    writeChar(c) {
      const tw = tty.textWindow;
      if (c === "\r") { newline(); return; }
      if (c.charCodeAt(0) === 7) return;
      if (cy >= 0 && cy < 24 && cx >= 0 && cx < 40) {
        chars[cy * 40 + cx] = c;
        styles[cy * 40 + cx] = curStyle;
      }
      cx += 1;
      if (cx >= Math.min(40, tw.left + tw.width)) newline();
    },
    writeString(s) { for (let i = 0; i < s.length; i += 1) tty.writeChar(s.charAt(i)); },
    getScreenSize() { return { width: 40, height: 24 }; },
    getCursorPosition() { return { x: cx, y: cy }; },
    setCursorPosition(x, y) {
      if (x !== undefined) cx = x;
      if (y !== undefined) cy = y;
    },
    showCursor() {}, hideCursor() {}, splitScreen() {},
    getButtonState() { return 0; }, focus() {},
    getKeyboardRegister() { return 0; }, clearKeyboardStrobe() { return 0; },
    readLine(callback, prompt) {
      if (session) { session(callback, prompt); return; }
      if (prompt) tty.writeString(prompt);
      const screenText = chars.join("");
      if (prompt && prompt.includes("DIAL IN")) {
        shots["01-title-lores.png"] = { snap: snapshot(), theme: "green" };
      } else if (prompt && prompt.includes("ROUTE OPTIONS") && !shots["02-route-map.png"]) {
        shots["02-route-map.png"] = { snap: snapshot(), theme: "green" };
      } else if (prompt && prompt.includes("ACTION (1/2)") && !capturedTransfer) {
        capturedTransfer = true;
        shots["03-transfer-hud.png"] = { snap: snapshot(), theme: "green" };
      } else if (prompt && prompt.includes("HUB ACTION") && !capturedHub) {
        capturedHub = true;
        shots["05-hub-terminal.png"] = { snap: snapshot(), theme: "green" };
      } else if (screenText.includes("LAB CARD H01") && !capturedCard) {
        capturedCard = true;
        shots["04-lab-card.png"] = { snap: snapshot(), theme: "amber" };
      }

      if (prompt && prompt.includes("PRESS RETURN") && screenText.includes("MORNING ANNOUNCEMENTS") && !shots["09-story.png"]) {
        shots["09-story.png"] = { snap: snapshot(), theme: "green" };
      } else if (prompt && prompt.includes("DECISION") && !shots["10-event.png"]) {
        shots["10-event.png"] = { snap: snapshot(), theme: "amber" };
      }

      let reply = "";
      if (prompt.includes("SELECT (1-7")) {
        menuCount += 1;
        reply = menuCount === 1 ? "1" : "7";
      } else if (prompt.includes("SEED:")) reply = "1978";
      else if (prompt.includes("ROLE")) reply = "2";
      else if (prompt.includes("MODE")) reply = "1";
      else if (prompt.includes("CHOOSE ROUTE")) reply = "1";
      else if (prompt.includes("ACTION (1/2)")) reply = "1";
      else if (prompt.includes("DECISION (1/2)")) reply = "1";
      else if (prompt.includes("HUB ACTION")) reply = "1";
      else if (prompt.includes("BUY ITEM")) reply = "0";
      else if (prompt.includes("CHOICE (C/S)")) reply = "S";

      tty.writeString(reply + "\r");
      setImmediate(() => callback(reply));
    },
    // GET takes one key: fetch a whole scripted line once, then hand it over key by key.
    readChar(cb) {
      const next = () => { const key = keys.shift(); setImmediate(() => cb(key)); };
      if (keys.length > 0 || !session) { if (!session) keys = ["\r"]; next(); return; }
      session((line) => { keys = [...line, "\r"]; next(); }, "", true);
    }
  };

  const lores = {
    clear() { loresPixels.fill(0); },
    setColor(c) { loresColor = Math.floor(c) & 15; },
    plot(x, y) { if (x >= 0 && x < 40 && y >= 0 && y < 48) loresPixels[y * 40 + x] = loresColor; },
    hlin(x1, x2, y) { for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x += 1) this.plot(x, y); },
    vlin(y1, y2, x) { for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y += 1) this.plot(x, y); },
    show() {}, getPixel(x, y) { return loresPixels[y * 40 + x] || 0; },
    getScreenSize() { return { width: 40, height: 48 }; }
  };
  const hires = { clear() {}, setColor() {}, plot() {}, line() {}, show() {}, getPixel() { return 0; }, getScreenSize() { return { width: 280, height: 192 }; } };
  const display = {
    hires_plotting_page: 1,
    setState(...args) { for (let i = 0; i < args.length; i += 2) dispState[args[i]] = args[i + 1]; },
    getState() { return { ...dispState }; }
  };
  class StubXHR { open() {} send() { this.status = 404; this.responseText = ""; } }

  const sandbox = {
    console, setTimeout: (fn, ms, ...r) => (!ms ? setImmediate(fn, ...r) : setTimeout(fn, ms, ...r)),
    clearTimeout, Math, Date, Number, String, Array, Object, RegExp, Error,
    encodeURIComponent, decodeURIComponent, XMLHttpRequest: StubXHR, window: { localStorage: storage }
  };
  sandbox.self = sandbox; sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(basicCode, ctx);
  vm.runInContext(dosCode, ctx);
  const dos = new sandbox.DOS(tty);
  const program = sandbox.basic.compile(code);
  program.init({ tty, hires, hires2: hires, lores, display, paddle: () => 0 });

  await new Promise((resolve, reject) => {
    let steps = 0;
    function driver() {
      let st = sandbox.basic.STATE_RUNNING;
      let batch = 500;
      while (st === sandbox.basic.STATE_RUNNING && batch > 0) {
        steps += 1;
        if (steps > 3000000) { reject(new Error("maxSteps exceeded")); return; }
        try { st = program.step(driver); } catch (e) { reject(e); return; }
        batch -= 1;
      }
      if (st === sandbox.basic.STATE_STOPPED) { dos.reset(); resolve(); }
      else if (st !== sandbox.basic.STATE_BLOCKED) setImmediate(driver);
    }
    setImmediate(driver);
  });

  // One short scripted session per remaining picture. seen(prompt, screen) says when to take it.
  async function capture(file, name, theme, seen, reply) {
    chars.fill(" "); styles.fill(0); dispState.graphics = false;
    tty.textWindow = { left: 0, width: 40, top: 0, height: 24 };
    cx = 0; cy = 0;
    const program = sandbox.basic.compile(fs.readFileSync(path.join(SRC_DIR, file), "utf8"));
    await new Promise((resolve, reject) => {
      let steps = 0;
      session = (callback, prompt, echoed = false) => {
        tty.writeString(prompt || "");
        const screen = Array.from({ length: 24 }, (_, y) => chars.slice(y * 40, y * 40 + 40).join("")).join("\n");
        if (seen(prompt || "", screen)) {
          shots[name] = { snap: snapshot(), theme };
          dos.reset();
          session = null;
          resolve();
          return;
        }
        const r = reply(prompt || "");
        if (r === undefined) { reject(new Error(`${name}: no reply for ${prompt}`)); return; }
        if (!echoed) tty.writeString(r + "\r");
        setImmediate(() => callback(r));
      };
      program.init({ tty, hires, hires2: hires, lores, display, paddle: () => 0 });
      function drv() {
        let st = sandbox.basic.STATE_RUNNING;
        for (let batch = 500; st === sandbox.basic.STATE_RUNNING && batch > 0; batch -= 1) {
          steps += 1;
          if (steps > 3000000) { reject(new Error(`${name}: maxSteps`)); return; }
          try { st = program.step(drv); } catch (e) { reject(e); return; }
        }
        if (st === sandbox.basic.STATE_STOPPED) reject(new Error(`${name}: ended before the picture`));
        else if (st !== sandbox.basic.STATE_BLOCKED) setImmediate(drv);
      }
      setImmediate(drv);
    });
  }
  const script = (...replies) => () => replies.shift();
  const paused = (text) => (prompt, screen) => prompt.includes("PRESS RETURN") && screen.includes(text);
  await capture("BAUDTRAIL.bas", "06-ledger.png", "green", paused("WHERE LEG"), (p) => {
    if (p.includes("SEED")) return "1978";
    if (p.includes("MODE")) return "3";
    if (p.includes("BUY")) return "0";
    return p.includes("(C/S)") ? "C" : "1";
  });
  await capture("LABCALC.bas", "07-packet-paths.png", "green", paused("ARRIVED. SENDS"), script("7", "5", "12346", "A", "B"));
  await capture("DILEMMA.bas", "08-dilemma.png", "amber", (p) => p.includes("SAVE IT"), script("2", "1", "A",
    "THE COACH NEEDS THE PHONE", "GAME NIGHT. COACH TAPS HIS WATCH.", "YOUR FILE IS HALF SENT.",
    "FINISH THE FILE FIRST", "0", "0", "-2", "0", "COACH SIGHS LOUDLY.",
    "HANG UP AND CALL BACK", "-1", "-2", "0", "0", "POLITE BUT PRICEY.", "0"));

  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const [name, item] of Object.entries(shots)) {
    const png = renderScreenPng(item.snap, item.theme, item.font || "iie");
    const target = path.join(OUT_DIR, name);
    fs.writeFileSync(target, png);
    console.log(`[OK] Wrote ${path.relative(REPO_ROOT, target)} (${png.length} bytes)`);
  }
  if (Object.keys(shots).length < 8) {
    throw new Error(`Expected 8 screenshots, captured ${Object.keys(shots).length}: ${Object.keys(shots).join(", ")}`);
  }
}

await captureAll();
