#!/usr/bin/env node
// Opens build/baudtrail-play.html from disk in headless Chrome or Edge and plays it.
// Skipped with a notice when no browser is installed, except in CI, where that fails.

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseTeacherPackMarkdown } from "./teacher_pack.mjs";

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
  async function pressKey(key, code, windowsVirtualKeyCode, modifiers = 0, text = "") {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode, modifiers, ...(text ? { text, unmodifiedText: text } : {}) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode, modifiers });
  }
  async function typeAndEnter(text) {
    for (const ch of text) {
      await send("Input.dispatchKeyEvent", { type: "char", text: ch, unmodifiedText: ch });
    }
    await pressKey("Enter", "Enter", 13, 0, "\r");
  }

  closeBrowser = () => send("Browser.close");
  await send("Runtime.enable"); await send("Network.enable"); await send("Page.enable");
  await send("Page.navigate", { url: page });
  const title = await until("PRESS RETURN TO DIAL IN");
  assert(title.startsWith("Picture: a telephone handset"), "The title picture has a text description");
  const status = await evaluate('document.getElementById("status").textContent');
  assert(status.includes("this page") === blocked, "Storage warning matches the browser settings");

  // Landmarks, live-region contract, skip link, keyboard focus ring, and toolbar toggles (Issue #14).
  const a11y = await evaluate(`(() => {
    const sr = document.getElementById("screenText");
    const inp = document.getElementById("cmdInput");
    return {
      header: !!document.querySelector("header"),
      h1: !!document.querySelector("h1"),
      main: !!document.querySelector("main"),
      footer: !!document.querySelector("footer"),
      toolbar: !!document.querySelector('[role="toolbar"]'),
      skipLink: document.getElementById("skipLink")?.getAttribute("href") === "#cmdInput",
      liveRole: sr?.getAttribute("role"),
      liveMode: sr?.getAttribute("aria-live"),
      liveAtomic: sr?.getAttribute("aria-atomic"),
      describedBy: inp?.getAttribute("aria-describedby"),
      hintText: document.getElementById("inputHint")?.textContent?.trim() || "",
      positiveTabindex: document.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])').length
    };
  })()`);
  assert(a11y.header && a11y.h1 && a11y.main && a11y.footer && a11y.toolbar && a11y.skipLink, "Semantic landmarks, heading, toolbar, and skip link are present");
  assert(a11y.liveRole === "log" && a11y.liveMode === "polite" && a11y.liveAtomic === "true", "Screen live region uses polite atomic log announcements");
  assert(a11y.describedBy === "inputHint" && a11y.hintText.length > 0 && a11y.positiveTabindex === 0, "Answer input has keyboard hint and natural tab order");

  // Keyboard-only skip link and toolbar toggle check without any mouse clicks.
  await evaluate('document.getElementById("skipLink").focus()');
  assert(await evaluate('document.activeElement.id') === "skipLink", "Skip link can receive keyboard focus");
  await pressKey("Enter", "Enter", 13, 0, "\r");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "Activating skip link moves keyboard focus to the answer input");

  await evaluate('document.getElementById("scanBtn").focus()');
  await pressKey("Tab", "Tab", 9);
  assert(await evaluate('document.activeElement.id') === "sfxBtn", "Tab advances across toolbar controls");
  const focusRing = await evaluate('(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2; })()');
  assert(focusRing, "Keyboard-focused toolbar controls show a visible focus outline");
  assert(await evaluate('document.getElementById("sfxBtn").getAttribute("aria-pressed")') === "true", "Modem SFX toggle exposes aria-pressed=true initially");
  await pressKey(" ", "Space", 32, 0, " ");
  assert(await evaluate('document.getElementById("sfxBtn").getAttribute("aria-pressed")') === "false", "Pressing Space toggles Modem SFX aria-pressed to false");
  await pressKey(" ", "Space", 32, 0, " ");
  assert(await evaluate('document.getElementById("sfxBtn").getAttribute("aria-pressed")') === "true", "Pressing Space restores Modem SFX aria-pressed to true");

  // Alt+R pulses the live region and re-announces the current screen without advancing the prompt.
  await pressKey("r", "KeyR", 82, 1);
  const repeated = await until("PRESS RETURN TO DIAL IN");
  assert(repeated.startsWith("Picture: a telephone handset"), "Alt+R repeats the current screen without advancing the game");

  // Return focus to answer box and play Leg 1 purely with real keyboard events (Mode 2 shows the route map!).
  await evaluate('document.getElementById("cmdInput").focus()');
  await typeAndEnter("");
  const menu = await until("TOTAL LAB RUNS ON DISK: 0");
  assert(!menu.includes("DIAL IN"), "Screen readers hear only the new text, not the last screen again");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "Focus stays in the answer box after pressing Enter on the title");
  await typeAndEnter("1"); await until("\nSEED:");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "Focus stays in the answer box at SEED prompt");
  await typeAndEnter("1978");
  await until("ROLE (1-3)"); await typeAndEnter("2");
  await until("MODE (1-3)"); await typeAndEnter("2");
  await until("FIRST RUNS OFTEN FAIL"); await typeAndEnter("");
  const routeMap = await until("PRESS RETURN FOR ROUTE OPTIONS");
  assert(routeMap.startsWith("Picture: a map of the United States"), "The route map picture has a text description");
  assert(!routeMap.includes("FIRST RUNS OFTEN FAIL"), "Route map announces only new text, not the previous intro screen");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "Focus stays in the answer box on the route map screen");
  await typeAndEnter("");
  const story = await until("MORNING ANNOUNCEMENTS");
  assert(!story.includes("Picture: a map of the United States"), "Opening story does not re-read the prior route map description");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "Focus stays in the answer box on the opening story");
  await typeAndEnter("");
  const route = await until("CHOOSE ROUTE");
  assert(route.includes("QT:19 MN:36") && route.includes("SD:1978"), "Starts a seeded run and exposes the screen as text for screen readers");
  assert(!route.includes("MORNING ANNOUNCEMENTS"), "Route selection does not re-read the prior story screen");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "After an answer the keyboard is still in the answer box");

  // Play through Leg 1 purely with keyboard input and verify focus + non-repeating live updates on every prompt.
  let legSteps = 0;
  let reachedLegOutcome = false;
  let allPromptsKeptFocus = true;
  await typeAndEnter("2");
  let prevScreen = route;
  for (let step = 0; step < 30; step += 1) {
    let cur = prevScreen;
    for (let w = 0; w < 120; w += 1) {
      cur = await screen();
      if (cur && cur !== prevScreen) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    if (!cur || cur === prevScreen) break;
    legSteps += 1;
    if (await evaluate('document.activeElement.id') !== "cmdInput") allPromptsKeptFocus = false;
    prevScreen = cur;
    if (cur.includes("HUB") && cur.includes("[1]") && cur.includes("SHOP")) {
      reachedLegOutcome = true;
      break;
    }
    if (cur.includes("CLASS CODE:") || cur.includes("WHERE THE LEG WENT") || cur.includes("LEG 2")) {
      reachedLegOutcome = true;
      break;
    }
    if (cur.includes("(R)ESEND") || cur.includes("RESEND")) await typeAndEnter("R");
    else if (cur.includes("(1-2)") || cur.includes("CHOICE (1-2)")) await typeAndEnter("1");
    else if (cur.includes("CHOOSE ROUTE")) await typeAndEnter("2");
    else await typeAndEnter("");
  }
  assert(legSteps >= 3 && reachedLegOutcome, `Keyboard-only playthrough completed Leg 1 (${legSteps} prompts)`);
  assert(allPromptsKeptFocus, "Keyboard focus remained in the answer box across every Leg 1 prompt");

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

  // Offline Challenge ID replay in the browser player (Issue #31): keyboard open, fail-closed checks, Group A & Group B parity.
  const leadPair = parseTeacherPackMarkdown(fs.readFileSync(path.join(REPO_ROOT, "docs", "teacher-pack.md"), "utf8")).pairs[0];
  await evaluate('document.getElementById("challengeBtn").focus()');
  await pressKey("Enter", "Enter", 13, 0, "\r");
  assert(
    await evaluate('!document.getElementById("challengeBar").hidden && document.getElementById("challengeBtn").getAttribute("aria-expanded") === "true" && document.activeElement.id === "challengeInput"'),
    "Challenge button opens the Challenge ID bar via keyboard and focuses the input"
  );
  // Planted negative controls: malformed ID and mismatched build ID fail closed.
  await evaluate('(() => { document.getElementById("challengeInput").value = "BT1-bad"; document.getElementById("challengeBar").requestSubmit(); })()');
  assert((await evaluate('document.getElementById("status").textContent')).includes("Challenge error:"), "Malformed Challenge ID fails closed in browser player");
  const badBuildId = leadPair.idA.replace(/^BT1-[0-9a-f]{8}/, "BT1-deadbeef");
  await evaluate(`(() => { document.getElementById("challengeInput").value = ${JSON.stringify(badBuildId)}; document.getElementById("challengeBar").requestSubmit(); })()`);
  await new Promise((r) => setTimeout(r, 150));
  assert((await evaluate('document.getElementById("status").textContent')).includes("build ID mismatch"), "Mismatched build ID fails closed in browser player");

  // Positive control A: replay Pair 1 Group A to exact Leg 3 junction.
  await evaluate(`(() => { document.getElementById("challengeInput").value = ${JSON.stringify(leadPair.idA)}; document.getElementById("challengeBar").requestSubmit(); })()`);
  const chA = await until("QT:6 MN:13 PT:6 COPY:100% SD:1978");
  assert(chA.includes("LEG 3/5") && chA.includes("[!LOW]") && chA.includes("CHOOSE ROUTE"), "Challenge ID replays Pair 1 Group A to exact Leg 3 route prompt with QT:6 and [!LOW]");
  assert((await evaluate('document.getElementById("status").textContent')).includes("Challenge ready: Leg 3/5"), "Browser status confirms Challenge A is ready at Leg 3/5");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "Focus returns to answer box after Challenge A reaches the junction");

  // Positive control B: replay Pair 1 Group B via #challenge=<ID> URL hash.
  await evaluate(`window.location.hash = "challenge=" + encodeURIComponent(${JSON.stringify(leadPair.idB)})`);
  const chB = await until("QT:12 MN:13 PT:6 COPY:100% SD:1978");
  assert(chB.includes("LEG 3/5") && !chB.includes("[!LOW]") && chB.includes("CHOOSE ROUTE"), "URL #challenge hash replays Pair 1 Group B to exact Leg 3 route prompt with QT:12 and no [!LOW]");
  assert(await evaluate('document.activeElement.id') === "cmdInput", "Focus returns to answer box after Challenge B reaches the junction");
  await evaluate('window.location.hash = ""');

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
