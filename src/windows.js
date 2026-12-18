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
      pid = $procId; exe = $names[$procId][0]; app = $names[$procId][1]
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

module.exports = { WINDOW_SCRIPT, helperCommand, lineReader, createWindowWatch };
