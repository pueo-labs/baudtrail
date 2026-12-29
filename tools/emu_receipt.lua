-- Optional local-only MAME Lua autoboot script for baudtrail (Issue #23).
-- NEVER invoked by tools/build.mjs or CI. Contains zero Apple ROMs or paths.
--
-- Usage on a machine with your own enhanced Apple IIe ROM and DOS 3.3 disk:
--   1. Export a deterministic input script:
--        node tools/compare_receipt.mjs --export-script build/script-1978.json --scenario early-failure-1978
--   2. Run MAME locally (headless or windowed) against your own DOS 3.3 disk
--      in drive 1 and build/baudtrail.dsk in drive 2:
--        BAUDTRAIL_SCRIPT=build/script-1978.json \
--        BAUDTRAIL_RECEIPT_OUT=build/mame-receipt-1978.json \
--        mame apple2ee -sl6 diskii -flop1 /path/to/dos33.dsk -flop2 build/baudtrail.dsk \
--          -nothrottle -autoboot_script tools/emu_receipt.lua
--   3. Compare the resulting 40x24 screen receipt against the disk and browser:
--        node tools/compare_receipt.mjs --compare build/mame-receipt-1978.json

-- Enhanced Apple IIe 40-column Text Page 1 ($0400-$07FF) interleaved row bases.
local ROW_BASES = {
  0x0400, 0x0480, 0x0500, 0x0580, 0x0600, 0x0680, 0x0700, 0x0780,
  0x0428, 0x04A8, 0x0528, 0x05A8, 0x0628, 0x06A8, 0x0728, 0x07A8,
  0x0450, 0x04D0, 0x0550, 0x05D0, 0x0650, 0x06D0, 0x0750, 0x07D0
}

local PROMPT_PATTERNS = {
  "PRESS RETURN",
  "SELECT %(1%-7",
  "SEED:",
  "ROLE",
  "MODE",
  "CHOOSE ROUTE",
  "ACTION %(1/2%)",
  "DECISION %(1/2%)",
  "HUB ACTION",
  "BLOCK ACTION",
  "BUY ITEM",
  "CHOICE %(C/S%)",
  "INITIALS",
  "MODEM>",
  "READ CARD"
}

local function json_escape(s)
  return (s:gsub("\\", "\\\\")
           :gsub('"', '\\"')
           :gsub("\r", "\\r")
           :gsub("\n", "\\n")
           :gsub("\t", "\\t"))
end

local function json_string_array(arr)
  local parts = {}
  for i = 1, #arr do
    parts[i] = '"' .. json_escape(arr[i]) .. '"'
  end
  return "[" .. table.concat(parts, ",") .. "]"
end

-- Decode a single Apple IIe Text Page 1 byte to printable ASCII.
local function decode_apple2_char(b)
  local v = b & 0xFF
  if v >= 0xA0 and v <= 0xFF then
    local ch = v & 0x7F
    if ch >= 0x20 and ch <= 0x7E then return string.char(ch) end
    return " "
  end
  if v >= 0x00 and v <= 0x3F then
    local ch = v < 0x20 and (v + 0x40) or v
    return string.char(ch)
  end
  if v >= 0x40 and v <= 0x7F then
    local ch = v < 0x60 and (v + 0x00) or (v - 0x40)
    if ch >= 0x20 and ch <= 0x7E then return string.char(ch) end
    return " "
  end
  return " "
end

local function read_screen_40x24(mem)
  local rows = {}
  for r = 1, 24 do
    local base = ROW_BASES[r]
    local chars = {}
    for c = 0, 39 do
      chars[c + 1] = decode_apple2_char(mem:read_u8(base + c))
    end
    rows[r] = table.concat(chars):gsub("%s+$", "")
  end
  return rows
end

local function screen_text(rows)
  return table.concat(rows, "\n")
end

local function last_nonempty_hint(rows)
  local keep = {}
  for r = 1, #rows do
    if rows[r]:match("%S") then
      keep[#keep + 1] = rows[r]
    end
  end
  if #keep == 0 then return "" end
  if #keep == 1 then return keep[1] end
  return keep[#keep - 1] .. " | " .. keep[#keep]
end

local function has_prompt(rows)
  local joined = screen_text(rows)
  for i = 1, #PROMPT_PATTERNS do
    if joined:find(PROMPT_PATTERNS[i]) then
      return true
    end
  end
  local hint = last_nonempty_hint(rows)
  return hint:sub(-1) == "?"
end

-- Minimal parser for the flat JSON produced by compare_receipt.mjs --export-script.
local function load_script(path)
  local f = assert(io.open(path, "r"), "Cannot open BAUDTRAIL_SCRIPT: " .. tostring(path))
  local raw = f:read("*a")
  f:close()
  local scenario = raw:match('"scenario"%s*:%s*"([^"]*)"') or "mame-run"
  local seed = tonumber(raw:match('"seed"%s*:%s*(%d+)')) or 1978
  local disk_sha = raw:match('"disk_sha256"%s*:%s*"([0-9a-fA-F]+)"')
  local inputs_block = raw:match('"inputs"%s*:%s*%[(.-)%]') or ""
  local inputs = {}
  for item in inputs_block:gmatch('"(([^"\\]|\\.)*)"') do
    inputs[#inputs + 1] = item:gsub('\\"', '"'):gsub("\\\\", "\\")
  end
  return { scenario = scenario, seed = seed, disk_sha256 = disk_sha, inputs = inputs }
end

local function write_receipt(out_path, script, prompts, final_rows, total_s)
  local lines = {}
  lines[#lines + 1] = "{"
  lines[#lines + 1] = '  "schema": "baudtrail.screen-receipt.v1",'
  lines[#lines + 1] = '  "source": "mame-apple2ee",'
  lines[#lines + 1] = '  "evidence_kind": "mame_emulator",'
  lines[#lines + 1] = '  "machine": "apple2ee",'
  lines[#lines + 1] = '  "emulator_version": "' .. json_escape("MAME " .. tostring(emu.app_version())) .. '",'
  if script.disk_sha256 then
    lines[#lines + 1] = '  "disk_sha256": "' .. json_escape(script.disk_sha256) .. '",'
  else
    lines[#lines + 1] = '  "disk_sha256": null,'
  end
  lines[#lines + 1] = '  "seed": ' .. tostring(script.seed) .. ","
  lines[#lines + 1] = '  "scenario": "' .. json_escape(script.scenario) .. '",'
  lines[#lines + 1] = '  "inputs": ' .. json_string_array(script.inputs) .. ","
  lines[#lines + 1] = '  "prompts": ['
  for i = 1, #prompts do
    local p = prompts[i]
    local comma = (i < #prompts) and "," or ""
    lines[#lines + 1] = "    {"
    lines[#lines + 1] = '      "index": ' .. tostring(i - 1) .. ","
    lines[#lines + 1] = '      "input_kind": "EMU",'
    lines[#lines + 1] = '      "prompt_hint": "' .. json_escape(p.prompt_hint) .. '",'
    lines[#lines + 1] = '      "reply": "' .. json_escape(p.reply) .. '",'
    lines[#lines + 1] = '      "screen_40x24": ' .. json_string_array(p.screen_40x24) .. ","
    lines[#lines + 1] = string.format('      "emu_elapsed_s": %.3f', p.emu_elapsed_s)
    lines[#lines + 1] = "    }" .. comma
  end
  lines[#lines + 1] = "  ],"
  lines[#lines + 1] = '  "final_screen_40x24": ' .. json_string_array(final_rows) .. ","
  lines[#lines + 1] = '  "totals": {'
  lines[#lines + 1] = '    "prompt_count": ' .. tostring(#prompts) .. ","
  lines[#lines + 1] = string.format('    "emu_total_s": %.3f', total_s)
  lines[#lines + 1] = "  }"
  lines[#lines + 1] = "}"
  local f = assert(io.open(out_path, "w"), "Cannot write BAUDTRAIL_RECEIPT_OUT: " .. tostring(out_path))
  f:write(table.concat(lines, "\n") .. "\n")
  f:close()
end

local script_path = os.getenv("BAUDTRAIL_SCRIPT")
local out_path = os.getenv("BAUDTRAIL_RECEIPT_OUT") or "build/mame-receipt.json"
local max_emu_s = tonumber(os.getenv("BAUDTRAIL_MAX_EMU_SECONDS") or "1800")

if not script_path or script_path == "" then
  print("[baudtrail] Set BAUDTRAIL_SCRIPT to a JSON file from compare_receipt.mjs --export-script")
  return
end

local script = load_script(script_path)
local cpu = manager.machine.devices[":maincpu"]
local mem = cpu.spaces["program"]
local kbd = manager.machine.natkeyboard

local state = "wait_dos"
local step_idx = 1
local stable_frames = 0
local last_sig = ""
local run_start_s = 0.0
local last_prompt_s = 0.0
local cooldown_frames = 0
local prompts = {}

emu.register_frame_done(function()
  local now_s = manager.machine.time:as_double()
  if now_s > max_emu_s then
    write_receipt(out_path, script, prompts, read_screen_40x24(mem), now_s - run_start_s)
    manager.machine:exit()
    return
  end

  if cooldown_frames > 0 then
    cooldown_frames = cooldown_frames - 1
    return
  end

  local rows = read_screen_40x24(mem)
  local sig = screen_text(rows)
  if sig == last_sig then
    stable_frames = stable_frames + 1
  else
    last_sig = sig
    stable_frames = 0
  end

  if state == "wait_dos" then
    if stable_frames >= 20 and sig:find("%]") then
      run_start_s = now_s
      last_prompt_s = now_s
      kbd:post_coded("RUN BAUDTRAIL,D2{ENTER}")
      state = "play"
      stable_frames = 0
      cooldown_frames = 30
    end
    return
  end

  if state == "play" then
    if step_idx > #script.inputs then
      if stable_frames >= 30 then
        write_receipt(out_path, script, prompts, rows, now_s - run_start_s)
        manager.machine:exit()
      end
      return
    end

    if stable_frames >= 18 and has_prompt(rows) then
      local reply = script.inputs[step_idx]
      prompts[#prompts + 1] = {
        prompt_hint = last_nonempty_hint(rows),
        reply = reply,
        screen_40x24 = rows,
        emu_elapsed_s = now_s - last_prompt_s
      }
      last_prompt_s = now_s
      step_idx = step_idx + 1
      kbd:post_coded(reply .. "{ENTER}")
      stable_frames = 0
      cooldown_frames = 12
    end
  end
end)
