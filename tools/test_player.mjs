#!/usr/bin/env node
// Opens build/baudtrail-play.html from disk in headless Chrome or Edge and plays it.
// Skipped with a notice when no browser is installed, except in CI, where that fails.

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const page = pathToFileURL(path.join(REPO_ROOT, "build", "baudtrail-play.html")).href;
const browser = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => p && fs.existsSync(p));
if (!browser) {
  console.log("[SKIP] No Chrome or Edge found; the browser version was not opened.");
  process.exit(process.env.CI ? 1 : 0);
}

let failures = 0;
function assert(cond, msg) {
  if (!cond) failures += 1;
  (cond ? console.log : console.error)(`${cond ? "[OK]  " : "[FAIL]"} ${msg}`);
}
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "baudtrail-browser-"));
const blocked = process.argv.includes("--blocked-storage");
if (blocked) {
  fs.mkdirSync(path.join(profile, "Default"));
  fs.writeFileSync(path.join(profile, "Default", "Preferences"), JSON.stringify({
    profile: { default_content_setting_values: { cookies: 2 } }
  }));
}
const child = spawn(browser, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
  "--no-first-run", "--disable-background-networking", "--mute-audio", ...(process.env.CI ? ["--no-sandbox"] : []), "about:blank"]);
// Ask the browser to close, so its helper processes let go of the profile, then delete the profile.
let closeBrowser = () => child.kill();
async function cleanUp() {
  const gone = child.exitCode !== null ? null : new Promise((r) => child.on("exit", r));
  closeBrowser();
  await Promise.race([gone, new Promise((r) => setTimeout(r, 5000))]);
  child.kill();
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { assert(false, `Could not delete the temporary profile ${profile}`); }
}
const giveUp = setTimeout(async () => { console.error("[FAIL] Browser test timed out"); await cleanUp(); process.exit(1); }, 45000);

try {
  const browserUrl = await new Promise((resolve, reject) => {
    let log = "";
    child.stderr.on("data", (d) => { log += d; const m = log.match(/ws:\/\/\S+/); if (m) resolve(m[0]); });
    child.on("error", reject);
    child.on("exit", () => reject(new Error(`Browser exited early: ${log.slice(-500)}`)));
  });
  const tabs = await (await fetch(`http://${new URL(browserUrl).host}/json/list`)).json();
  const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  const waiting = new Map(); let id = 0; const problems = []; const requests = new Set();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { waiting.get(m.id)(m.result); return; }
    if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === "Network.requestWillBeSent") requests.add(m.params.request.url);
  });
  const send = (method, params = {}) => new Promise((r) => { id += 1; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;
  const screen = () => evaluate('document.getElementById("screenText")?.textContent || ""');
  async function until(text) {
    let now = "";
    for (let i = 0; i < 160; i += 1) {
      now = await screen();
      if (now.includes(text)) return now;
      await new Promise((r) => setTimeout(r, 50));
    }
    const status = await evaluate('document.getElementById("status")?.textContent');
    throw new Error(`Never saw "${text}". Status: ${status}. Script errors: ${problems.join("; ") || "none"}. Screen:\n${now}`);
  }
  const answer = (text) => evaluate(`(() => { const i = document.getElementById("cmdInput"); i.value = ${JSON.stringify(text)}; document.getElementById("inputForm").requestSubmit(); })()`);

  closeBrowser = () => send("Browser.close");
  await send("Runtime.enable"); await send("Network.enable"); await send("Page.enable");
  await send("Page.navigate", { url: page });
  const title = await until("PRESS RETURN TO DIAL IN");
  assert(title.startsWith("Picture: a telephone handset"), "The title picture has a text description");
  const status = await evaluate('document.getElementById("status").textContent');
  assert(status.includes("this page") === blocked, "Storage warning matches the browser settings");
  await answer("");
  const menu = await until("TOTAL LAB RUNS ON DISK: 0");
  assert(!menu.includes("DIAL IN"), "Screen readers hear only the new text, not the last screen again");
  assert(true, "Opens from disk, draws the title and reaches the menu");
  await answer("1"); await until("\nSEED:"); await answer("1978");
  await until("ROLE (1-3)"); await answer("2");
  await until("MODE (1-3)"); await answer("3");
  await until("FIRST RUNS OFTEN FAIL"); await answer("");
  await until("MORNING ANNOUNCEMENTS"); await answer("");
  const route = await until("CHOOSE ROUTE");
  assert(route.includes("QT:22 MN:40") && route.includes("SD:1978"), "Starts a seeded run and exposes the screen as text for screen readers");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "After an answer the keyboard is still in the answer box");
  const names = await evaluate('[...document.querySelectorAll("input,select,button")].filter((e) => !(e.getAttribute("aria-label") || e.textContent).trim()).length');
  assert(names === 0, "Every control has a name");
  // Only persistent storage should retain the student edit across reloads.
  await evaluate('localStorage.setItem("vfs/EVENTS.TXT", localStorage.getItem("vfs/EVENTS.TXT").replace("BUSY%20SIGNAL", "MY%20OWN"))');
  await send("Page.reload");
  await until("PRESS RETURN TO DIAL IN"); await answer("");
  await until("TOTAL LAB RUNS ON DISK: " + (blocked ? 0 : 1));
  if (blocked) {
    assert(!await evaluate('localStorage.getItem("vfs/EVENTS.TXT").includes("MY%20OWN")'), "Temporary edits end on reload");
  } else {
    assert(true, "The logbook survives closing and reopening the page");
    assert(await evaluate('localStorage.getItem("vfs/EVENTS.TXT").includes("MY%20OWN") && !localStorage.getItem("vfs/EVENTS.ORG").includes("MY%20OWN")'), "Student events survive a reload, with the original kept beside them");
  }
  // DILEMMA reads the keyboard with GET, one key at a time.
  await evaluate('(() => { const s = document.getElementById("progSel"); s.value = "DILEMMA.bas"; s.dispatchEvent(new Event("change")); })()');
  await until("SELECT (1-3/Q)"); await answer("2"); await until("WHICH LEG"); await answer("1");
  await until("EVENT (1-5/A"); await answer("A"); await until("TITLE:"); await answer("Coach, wait");
  await until("HAS A COMMA"); await answer("Coach waits");
  assert((await until("STORY LINE 1:")).includes("STORY LINE 1:"), "Typed lines reach a program that reads one key at a time");
  await answer(""); await until("SELECT (1-3/Q)"); await answer("Q");
  assert((await until("DILEMMA CLOSED.")).includes("DILEMMA CLOSED."), "The last words of a program are announced too");
  assert(problems.length === 0, `No script errors ${problems.join("; ")}`);
  const outside = [...requests].filter((u) => !u.startsWith("file:") && !u.startsWith("data:"));
  assert(outside.length === 0, `Makes no network requests ${outside.join(" ")}`);
} catch (e) {
  assert(false, e.message);
} finally {
  clearTimeout(giveUp);
  await cleanUp();
}
if (!blocked && !failures) {
  const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--blocked-storage"], { stdio: "inherit" });
  if (result.status !== 0) failures += 1;
}
process.exit(failures > 0 ? 1 : 0);
