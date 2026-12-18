// The system call behind one click (S33), Windows only. One short-lived PowerShell child:
// it gets ready, says so, and waits. Main checks everything once more and only then sends
// the one line that names the window and the spot. The child checks that this very window is
// under the spot, then clicks. No Electron here.
//
// No button can stay down: the move, the button down, the button up and the move back go to
// Windows in one SendInput call, which is never interleaved with the user's own input and
// cannot be cut short by this child being killed.
const CLICK_SCRIPT = `
$ProgressPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class Ai01Click {
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public MOUSEINPUT mi; }
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr p, int flags, StringBuilder s, ref int n);
  [DllImport("advapi32.dll")] static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr t);
  [DllImport("advapi32.dll")] static extern bool GetTokenInformation(IntPtr t, int cls, IntPtr buf, int n, out int need);
  [DllImport("advapi32.dll")] static extern IntPtr GetSidSubAuthorityCount(IntPtr sid);
  [DllImport("advapi32.dll")] static extern IntPtr GetSidSubAuthority(IntPtr sid, uint i);

  static bool Same(string exe, string[] wanted, string store) {
    foreach (var w in wanted) {
      if (w.Length == 0 || exe.Length == 0) continue;
      if (string.Equals(exe, w, StringComparison.OrdinalIgnoreCase)) return true;
      if (exe.StartsWith(store, StringComparison.OrdinalIgnoreCase) && string.Equals(Path.GetFileName(exe), Path.GetFileName(w), StringComparison.OrdinalIgnoreCase)) return true;
    }
    return false;
  }
  // the integrity level of a process; -1 when Windows won't say
  static int Level(IntPtr process) {
    IntPtr token; if (!OpenProcessToken(process, 8, out token)) return -1;
    IntPtr buf = IntPtr.Zero;
    try {
      int need; GetTokenInformation(token, 25, IntPtr.Zero, 0, out need);
      if (need <= 0) return -1;
      buf = Marshal.AllocHGlobal(need);
      if (!GetTokenInformation(token, 25, buf, need, out need)) return -1;
      IntPtr sid = Marshal.ReadIntPtr(buf);
      return Marshal.ReadInt32(GetSidSubAuthority(sid, (uint)(Marshal.ReadByte(GetSidSubAuthorityCount(sid)) - 1)));
    } finally { if (buf != IntPtr.Zero) Marshal.FreeHGlobal(buf); CloseHandle(token); }
  }
  // a mouse button, Shift, Ctrl, Alt or a Windows key
  static bool Held() {
    foreach (int k in new[] { 1, 2, 4, 5, 6, 0x10, 0x11, 0x12, 0x5B, 0x5C }) if ((GetAsyncKeyState(k) & 0x8000) != 0) return true;
    return false;
  }
  static INPUT Mouse(uint flags, int dx, int dy) { var i = new INPUT(); i.type = 0; i.mi.flags = flags; i.mi.dx = dx; i.mi.dy = dy; return i; }
  static INPUT Move(int x, int y) { // absolute, over all monitors: 65536ths of the whole desktop, rounded up
    long vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
    return Mouse(0xC001, (int)(((x - vx) * 65536 + vw - 1) / vw), (int)(((y - vy) * 65536 + vh - 1) / vh));
  }

  // line: the window, its left, top, width and height, the spot's x and y, Ai-01's process id
  public static string Run(string line, string[] wanted, string store) {
    var a = line.Split(' '); if (a.Length != 8) return "failed";
    IntPtr h = new IntPtr(long.Parse(a[0]));
    var n = new int[8]; for (int i = 1; i < 8; i++) n[i] = int.Parse(a[i]);
    var at = new POINT(); at.X = n[5]; at.Y = n[6];
    for (int i = 0; Held(); i++) { if (i == 20) return "busy"; Thread.Sleep(25); }

    uint pid; GetWindowThreadProcessId(h, out pid); if (pid == 0) return "moved";
    IntPtr p = OpenProcess(0x1000, false, pid); if (p == IntPtr.Zero) return "admin";
    try {
      var s = new StringBuilder(2048); int size = s.Capacity;
      if (!QueryFullProcessImageName(p, 0, s, ref size) || !Same(s.ToString(), wanted, store)) return "desk";
      int theirs = Level(p), mine = Level(GetCurrentProcess());
      if (theirs < 0 || mine < 0 || theirs > mine) return "admin"; // Windows would drop the click and not say so
    } finally { CloseHandle(p); }

    RECT r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) GetWindowRect(h, out r);
    if (IsIconic(h) || Math.Abs(r.L - n[1]) > 8 || Math.Abs(r.T - n[2]) > 8 || Math.Abs(r.R - n[1] - n[3]) > 8 || Math.Abs(r.B - n[2] - n[4]) > 8) return "moved";
    if (at.X < r.L || at.Y < r.T || at.X >= r.R || at.Y >= r.B) return "outside";
    IntPtr front = GetForegroundWindow(); uint frontPid; GetWindowThreadProcessId(front, out frontPid);
    if (front != h && frontPid != (uint)n[7]) return "moved"; // Ai-01's own text box may be in front
    if (GetAncestor(WindowFromPoint(at), 2) != h) return "moved"; // something else is on top there

    POINT was; if (!GetCursorPos(out was)) return "failed";
    bool swapped = GetSystemMetrics(23) != 0; // left-handed: the main button is the right one
    uint down = swapped ? 8u : 2u, up = swapped ? 16u : 4u;
    var batch = new[] { Move(at.X, at.Y), Mouse(down, 0, 0), Mouse(up, 0, 0), Move(was.X, was.Y) };
    uint sent = SendInput(4, batch, Marshal.SizeOf(typeof(INPUT)));
    if (sent == 2) SendInput(1, new[] { Mouse(up, 0, 0) }, Marshal.SizeOf(typeof(INPUT)));
    POINT now; bool known = GetCursorPos(out now);
    if (sent < 4 || (known && now.X == at.X && now.Y == at.Y)) { SetCursorPos(was.X, was.Y); known = GetCursorPos(out now); }
    bool back = known && Math.Abs(now.X - was.X) <= 1 && Math.Abs(now.Y - was.Y) <= 1;
    return sent >= 3 ? (back ? "clicked back" : "clicked away") : "failed";
  }
}
"@
[Console]::Out.WriteLine('#ready')
$line = [Console]::In.ReadLine()
if ($line) {
  [void][Ai01Click]::SetThreadDpiAwarenessContext([IntPtr](-4))
  [Console]::Out.WriteLine('#' + [Ai01Click]::Run($line, $env:AI01_CLICK.Split([char]10), (Join-Path $env:ProgramFiles 'WindowsApps') + '\\'))
}
`;

// What the child may answer. 'clicked': Windows took both the down and the up.
const WORDS = ['clicked', 'busy', 'desk', 'admin', 'moved', 'outside', 'failed'];

// paths: the app's program, under each name it has. last() runs when the child is ready, so
// right before the click: it gives { hwnd, bounds, at, pid } (physical pixels) to go on, or
// { why } to stop. Resolves to { word, back, why }: one of WORDS, whether the pointer was
// seen back where it was, and last()'s reason when it stopped. Never rejects.
function clickOnce({ spawn, paths, last, env = process.env, timeout = 10000 }) {
  return new Promise((resolve) => {
    const encoded = Buffer.from(CLICK_SCRIPT, 'utf16le').toString('base64');
    let child;
    try {
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
        { windowsHide: true, env: { ...env, AI01_CLICK: paths.join('\n') }, stdio: ['pipe', 'pipe', 'ignore'] });
    } catch { resolve({ word: 'failed' }); return; }
    let out = '', asked = false, over = false, timer = null;
    const done = (result) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      resolve(result);
    };
    timer = setTimeout(() => { done({ word: 'failed' }); child.kill(); }, timeout);
    child.stdin.on('error', () => {}); // it ended first: 'close' says so
    child.stdout.on('data', (d) => {
      out += d;
      if (asked || over || !/^#ready\r?\n/m.test(out)) return;
      asked = true;
      let go;
      try { go = last(); } catch { go = null; }
      const numbers = go && go.bounds && go.at && [go.hwnd, go.bounds.x, go.bounds.y, go.bounds.width, go.bounds.height, go.at.x, go.at.y, go.pid];
      if (!numbers || !numbers.every(Number.isSafeInteger)) {
        done({ word: 'failed', why: go && go.why });
        child.stdin.end(); // no line: it clicks nothing and ends
        return;
      }
      child.stdin.end(`${numbers.join(' ')}\n`);
    });
    child.on('error', () => done({ word: 'failed' }));
    child.on('close', () => {
      const m = /^#(?!ready)([a-z]+)(?: (back|away))?\s*$/m.exec(out);
      done(asked && m && WORDS.includes(m[1]) ? { word: m[1], back: m[2] === 'back' } : { word: 'failed' });
    });
  });
}

module.exports = { CLICK_SCRIPT, WORDS, clickOnce };
