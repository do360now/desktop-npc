// C2a: the read-only measuring script, checked as text (Q1 to Q5) and, on Windows
// only, by actually compiling and running its comparing function (Q6). Nothing here
// runs the script on Linux; there is no PowerShell or C# compiler on this machine.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { spawn } = require('node:child_process');

const SCRIPT = join(__dirname, '..', 'scripts', 'probe-click-target.ps1');
const script = readFileSync(SCRIPT, 'utf8');

// The names of the methods of one interface, in declaration order.
function methods(name) {
  const start = script.indexOf('interface ' + name);
  assert.ok(start >= 0, name);
  const body = script.slice(start, script.indexOf('}', start));
  const names = [];
  const re = /(?:int|void)\s+(\w+)\s*\(/g;
  let m;
  while ((m = re.exec(body))) names.push(m[1]);
  return names;
}

test('Q1 P1: only the seven system calls, only the four interface calls, no forbidden words', () => {
  const allowed = ['SetThreadDpiAwarenessContext', 'GetCursorPos', 'WindowFromPoint', 'GetAncestor',
    'GetForegroundWindow', 'DwmGetWindowAttribute', 'GetWindowRect'];
  const decls = [...script.matchAll(/static extern \w+ (\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(decls)].sort(), [...allowed].sort());
  for (const w of ['SendInput', 'mouse_event', 'keybd_event', 'SetCursorPos', 'SetPhysicalCursorPos',
    'SetForegroundWindow', 'SetFocus', 'ShowWindow', 'SetWindowPos', 'PostMessage', 'SendMessage',
    'Invoke', 'Start-Process', 'Process.Start', 'Out-File', 'Set-Content', 'Add-Content',
    'System.Net', 'CopyFromScreen']) assert.ok(!script.includes(w), w);
  assert.doesNotMatch(script, /\.m\d+\s*\(/);
  for (const call of ['CompareElements', 'ElementFromPoint', 'GetRuntimeId', 'GetCurrentPropertyValue']) {
    assert.ok(script.includes('.' + call + '('), call + ' is called, no other interface method');
  }
});

test('Q2 P2: only the five property ids as decimal literals, no forbidden words', () => {
  const nums = [...script.matchAll(/\b\d+\b/g)].map((m) => Number(m[0])).filter((n) => n >= 30000 && n <= 30200);
  assert.deepEqual([...new Set(nums)].sort(), [30001, 30002, 30003, 30019, 30024]);
  const hex = [...script.matchAll(/0x[0-9a-fA-F]+/g)].map((m) => parseInt(m[0].slice(2), 16)).filter((n) => n >= 30000 && n <= 30200);
  assert.deepEqual(hex, []);
  for (const w of ['GetWindowText', 'GetClassName', 'AutomationId', 'ValuePattern', 'System.Windows.Automation', '.Name']) {
    assert.ok(!script.includes(w), w);
  }
});

test('Q3 result: one C2A line with the fields in order, other output fixed', () => {
  assert.equal((script.match(/C2A label=/g) || []).length, 1);
  const body = (script.match(/C2A (label=[^"\r\n]+)/) || [])[1] || '';
  const names = [...body.matchAll(/([a-z]+)=/g)].map((m) => m[1]);
  assert.deepEqual(names, ['label', 'expect', 'framework', 'type', 'runtimeid', 'samples', 'same',
    'different', 'unknown', 'idsame', 'typesame', 'boundssame', 'windowsame', 'replaced', 'last',
    'firstms', 'maxms']);
  for (const s of ['The spot is a password box.', 'The spot is this helper itself.',
    'The spot is the window that was in front.', 'Nothing to measure.', 'You may move the mouse away now.']) {
    assert.ok(script.includes(s), s);
  }
  // Other output holds no variable except label, seconds, the expect word and the countdown.
  const writes = [...script.matchAll(/Out\.WriteLine\("([^"]*)"\)/g)].map((m) => m[1]);
  for (const w of writes) {
    if (w.startsWith('C2A ')) continue;
    for (const v of w.matchAll(/\$(\w+)/g)) {
      assert.ok(['Label', 'Seconds', 'Expect'].includes(v[1]), `output variable $${v[1]} in: ${w}`);
    }
  }
});

test('Q4 P3: label, expect and seconds limits, checked before the first screen read', () => {
  assert.match(script, /\[A-Za-z0-9-\]\{1,20\}/);
  assert.match(script, /\$Expect -ne 'same' -and \$Expect -ne 'changed'/);
  assert.match(script, /\[string\]\$Seconds\s*=\s*'30'/);
  assert.match(script, /\$Seconds -notmatch '\^\\d\+\$'/);
  assert.match(script, /\[int\]\$Seconds -lt 5 -or \[int\]\$Seconds -gt 60/);
  const place = script.indexOf('[Ai01Probe]::Place');
  for (const marker of ['{1,20}', "-ne 'changed'", '$Seconds -lt 5']) {
    assert.ok(script.indexOf(marker) < place, marker);
  }
});

test('Q5 P4/P7: coclass, both interface ids, slot order, full signatures, the DPI call', () => {
  for (const g of ['ff48dba4-60ef-4201-aa87-54103eef594e', '30cbe57d-d9d0-452a-ab13-7ac5ac4825ee',
    'd22108aa-8ac5-49a5-837b-37bbb3d7591e']) assert.ok(script.includes(g), g);
  const auto = methods('IAi01Automation');
  assert.equal(auto[0], 'CompareElements');
  assert.equal(auto[4], 'ElementFromPoint');
  const el = methods('IAi01Element');
  assert.equal(el[1], 'GetRuntimeId');
  assert.equal(el[7], 'GetCurrentPropertyValue');
  assert.ok(script.includes('int CompareElements(IAi01Element e1, IAi01Element e2, out int same)'));
  assert.ok(script.includes('int ElementFromPoint(Ai01Point p, out IAi01Element e)'));
  assert.ok(script.includes('int GetRuntimeId([MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_I4)] out int[] ids)'));
  assert.ok(script.includes('int GetCurrentPropertyValue(int id, [MarshalAs(UnmanagedType.Struct)] out object v)'));
  assert.ok(script.includes('SetThreadDpiAwarenessContext(new IntPtr(-4))'));
  assert.ok(script.includes('[Ai01Probe]::SetDpi() -eq [IntPtr]::Zero'));
  const dpi = script.indexOf('[Ai01Probe]::SetDpi');
  const place = script.indexOf('[Ai01Probe]::Place');
  assert.ok(dpi >= 0 && place >= 0 && dpi < place);
  // P7: every interface slot is [PreserveSig] int, the placeholders included.
  for (const name of ['IAi01Automation', 'IAi01Element']) {
    const start = script.indexOf('interface ' + name);
    const body = script.slice(start, script.indexOf('}', start));
    const slots = (body.match(/(?:int|void)\s+(\w+)\s*\(/g) || []).length;
    const ps = (body.match(/\[PreserveSig\]/g) || []).length;
    assert.equal(ps, slots, name + ': every slot [PreserveSig]');
    assert.ok(!body.includes('void '), name + ': no void slots');
  }
});

test('Q6 P5: the script compiles and its comparing function counts made-up samples', { skip: process.platform !== 'win32' }, async () => {
  const r = await new Promise((resolve) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-CheckOnly'],
      { windowsHide: true });
    let out = '', err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => resolve({ code, out, err }));
    child.on('error', (e) => resolve({ code: null, out, err: String(e) }));
  });
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /C2A check ok/);
});

test('Q9 P6: the whole body after param is in one try, its catch prints only the fixed sentence', () => {
  const tryIdx = script.indexOf('try {');
  const catchIdx = script.lastIndexOf('catch {');
  assert.ok(tryIdx >= 0 && catchIdx > tryIdx);
  const paramEnd = script.indexOf(')', script.indexOf('[switch]$CheckOnly')) + 1;
  assert.equal(script.slice(paramEnd, tryIdx).replace(/\s/g, ''), '', 'nothing between param and try');
  for (const marker of ['Add-Type -TypeDefinition', '[Ai01Probe]::CheckOnly()', "$ErrorActionPreference = 'Stop'"]) {
    assert.ok(script.indexOf(marker) > tryIdx && script.indexOf(marker) < catchIdx, marker + ' inside try');
  }
  const catchBody = script.slice(catchIdx);
  assert.equal((catchBody.match(/Out\.WriteLine/g) || []).length, 1, 'catch prints one line');
  assert.ok(catchBody.includes("'Nothing to measure.'"), 'catch prints the fixed sentence');
  assert.ok(catchBody.includes('exit 1'), 'catch exits 1');
  assert.ok(!catchBody.includes('C2A'), 'catch prints no C2A');
});
