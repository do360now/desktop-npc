// The window helper (S19): a long-running child that prints one JSON line whenever the
// foreground window changes (checked every second). Windows: PowerShell with a few user32
// calls, like the listening helper. macOS: a small Swift helper (mac/window.swift) that
// reports the app name only, as titles need Screen Recording permission there.
// createWindowWatch({ spawn, command, onWindow, onExit }) -> { start, stop, running }.
// onWindow gets WinCtx.parseLine's result. No Electron here.
const WinCtx = require('./core/winctx.js');

const WINDOW_SCRIPT = `
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class Ai01Win {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public int dwFlags; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);
  public static string Text(IntPtr h) { var s = new StringBuilder(512); GetWindowText(h, s, 512); return s.ToString(); }
  public static string Cls(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
}
"@
[void][Ai01Win]::SetThreadDpiAwarenessContext([IntPtr](-4))
$names = @{}
$last = ''
while ($true) {
  $h = [Ai01Win]::GetForegroundWindow()
  if ($h -eq [IntPtr]::Zero) { $line = '{"none":true}' }
  else {
    $procId = [uint32]0
    [void][Ai01Win]::GetWindowThreadProcessId($h, [ref]$procId)
    if (-not $names.ContainsKey($procId)) {
      $exe = ''; $desc = ''
      try { $p = Get-Process -Id $procId -ErrorAction Stop; $exe = $p.ProcessName; $desc = $p.Description } catch { }
      if ($names.Count -gt 200) { $names.Clear() }
      $names[$procId] = @($exe, $desc)
    }
    $r = New-Object Ai01Win+RECT
    [void][Ai01Win]::GetWindowRect($h, [ref]$r)
    # what is seen of it: GetWindowRect counts an invisible resize border (S30)
    $v = New-Object Ai01Win+RECT
    if ([Ai01Win]::DwmGetWindowAttribute($h, 9, [ref]$v, 16) -ne 0) { $v = $r }
    $mi = New-Object Ai01Win+MONITORINFO
    $mi.cbSize = [Runtime.InteropServices.Marshal]::SizeOf($mi)
    [void][Ai01Win]::GetMonitorInfo([Ai01Win]::MonitorFromWindow($h, 2), [ref]$mi)
    $m = $mi.rcMonitor
    $line = [ordered]@{
      hwnd = $h.ToInt64(); pid = $procId; exe = $names[$procId][0]; app = $names[$procId][1]
      title = [Ai01Win]::Text($h); cls = [Ai01Win]::Cls($h); min = [Ai01Win]::IsIconic($h)
      bounds = @($r.L, $r.T, ($r.R - $r.L), ($r.B - $r.T))
      frame = @($v.L, $v.T, ($v.R - $v.L), ($v.B - $v.T))
      monitor = @($m.L, $m.T, ($m.R - $m.L), ($m.B - $m.T))
    } | ConvertTo-Json -Compress
  }
  if ($line -ne $last) { [Console]::Out.WriteLine($line); $last = $line }
  Start-Sleep -Milliseconds 1000
}
`;

// The command that runs the helper on this platform, or null where there is none.
// macHelper: the path of the built Swift helper, or null when it isn't there.
function helperCommand(platform, macHelper) {
  if (platform === 'win32') {
    const encoded = Buffer.from(WINDOW_SCRIPT, 'utf16le').toString('base64');
    return { cmd: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], opts: { windowsHide: true } };
  }
  if (platform === 'darwin' && macHelper) return { cmd: macHelper, args: [], opts: {} };
  return null;
}

// Splits a stream into lines and hands each parsed one to onWindow.
function lineReader(onWindow) {
  let pending = '';
  return (chunk) => {
    pending += chunk;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop();
    if (pending.length > 64 * 1024) pending = ''; // never a helper line
    for (const line of lines) {
      const info = WinCtx.parseLine(line);
      if (info) onWindow(info);
    }
  };
}

function createWindowWatch({ spawn, command = null, onWindow, onExit = () => {} }) {
  let child = null;
  return {
    running: () => Boolean(child),
    setCommand(c) { command = c; }, // used by the next start()
    start() {
      if (child || !command) return Boolean(child);
      const c = spawn(command.cmd, command.args, command.opts);
      child = c;
      c.stdout.setEncoding('utf8');
      c.stdout.on('data', lineReader((info) => { if (child === c) onWindow(info); }));
      c.stderr.on('data', (d) => { const t = String(d); if (!t.startsWith('#< CLIXML')) console.error('[windows]', t.slice(0, 500)); });
      c.on('error', (e) => console.error('[windows]', e.message));
      c.on('exit', (code) => {
        if (child !== c) return; // stopped on purpose
        child = null;
        onExit(code);
      });
      return true;
    },
    stop() {
      if (!child) return;
      const c = child;
      child = null;
      c.kill();
    },
  };
}

// ---- bring a window forward (S37, Windows only) ----
// One short-lived child: finds the topmost window of a program, restores it if minimised and
// asks Windows to put it in front. No click, no key. The program's paths come in the
// environment, one per line, so they are never part of the script; one fixed word comes out.
// A Store program (under Program Files\WindowsApps) counts by its file name: Windows 11's
// C:\Windows\notepad.exe only starts the Store's Notepad.
const RAISE_SCRIPT = `
$ProgressPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.Collections.Generic; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class Ai01Raise {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint from, uint to, bool on);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int cmd);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr p, int flags, StringBuilder s, ref int n);
  static string PathOf(uint pid) {
    IntPtr p = OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return "";
    try { var s = new StringBuilder(2048); int n = s.Capacity; return QueryFullProcessImageName(p, 0, s, ref n) ? s.ToString() : ""; }
    finally { CloseHandle(p); }
  }
  static bool Same(string exe, string[] wanted, string store) {
    foreach (var w in wanted) {
      if (w.Length == 0 || exe.Length == 0) continue;
      if (string.Equals(exe, w, StringComparison.OrdinalIgnoreCase)) return true;
      if (exe.StartsWith(store, StringComparison.OrdinalIgnoreCase) && string.Equals(Path.GetFileName(exe), Path.GetFileName(w), StringComparison.OrdinalIgnoreCase)) return true;
    }
    return false;
  }
  // a window a person would see on the taskbar, not a tool window, an owned dialog, the
  // desktop, or one hidden on another virtual desktop
  static bool Real(IntPtr h) {
    if (!IsWindowVisible(h) || GetWindowTextLength(h) == 0 || GetWindow(h, 4) != IntPtr.Zero) return false;
    if ((GetWindowLong(h, -20) & 0x80) != 0) return false;
    int cloaked; if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return false;
    var c = new StringBuilder(64); GetClassName(h, c, 64);
    return c.ToString() != "Progman" && c.ToString() != "WorkerW";
  }
  public static string Run(string[] wanted, string store) {
    IntPtr found = IntPtr.Zero; var seen = new Dictionary<uint, bool>();
    EnumWindows((h, l) => { // topmost first: the one used last
      if (!Real(h)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      bool same; if (!seen.TryGetValue(pid, out same)) { same = Same(PathOf(pid), wanted, store); seen[pid] = same; }
      if (same) found = h;
      return !same;
    }, IntPtr.Zero);
    if (found == IntPtr.Zero) return "none";
    if (IsIconic(found)) ShowWindowAsync(found, 9);
    SetForegroundWindow(found);
    if (Seen(found, 6)) return "raised";
    Joined(found);
    return Seen(found, 20) ? "raised" : "blocked";
  }
  static bool Seen(IntPtr h, int tries) {
    for (int i = 0; i < tries; i++) {
      if (GetForegroundWindow() == h && !IsIconic(h)) return true;
      Thread.Sleep(50);
    }
    return false;
  }
  // Windows refuses a program the user did not just click or type in. The user did say yes,
  // so ask once more as part of the front window's input queue. Nothing is put in the queue.
  static void Joined(IntPtr h) {
    uint pid, me = GetCurrentThreadId(), front = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    if (front == 0 || front == me || !AttachThreadInput(me, front, true)) return;
    try { BringWindowToTop(h); SetForegroundWindow(h); }
    finally { AttachThreadInput(me, front, false); }
  }
}
"@
[Console]::Out.WriteLine('#' + [Ai01Raise]::Run($env:AI01_RAISE.Split([char]10), (Join-Path $env:ProgramFiles 'WindowsApps') + '\\'))
`;

// paths: the program's file, under each name it has. Gives 'raised' (seen in front
// afterwards), 'blocked' (there is a window, Windows kept it back), 'none' or 'error'.
function raiseWindow({ spawn, paths, env = process.env, timeout = 10000 }) {
  return new Promise((resolve) => {
    const encoded = Buffer.from(RAISE_SCRIPT, 'utf16le').toString('base64');
    let child;
    try {
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
        { windowsHide: true, env: { ...env, AI01_RAISE: paths.join('\n') }, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch { resolve('error'); return; }
    let out = '';
    let timer = null;
    const done = (word) => { clearTimeout(timer); resolve(word); };
    timer = setTimeout(() => { done('error'); child.kill(); }, timeout);
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', () => done('error'));
    child.on('close', () => done((/^#(raised|blocked|none)\s*$/m.exec(out) || [])[1] || 'error'));
  });
}

module.exports = { WINDOW_SCRIPT, RAISE_SCRIPT, raiseWindow, helperCommand, lineReader, createWindowWatch };
