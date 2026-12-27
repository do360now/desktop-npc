# C2a: the read-only measuring helper (docs/roadmap/sessions/C2-same-control.md).
# It holds the UI Automation element under one place and compares fresh ones with it.
# It never clicks, moves the pointer, types, sets focus, brings a window forward,
# takes a picture, uses the network, writes a file or starts a process. Only Add-Type
# may use its compiler and temporary files; the only system calls are the seven of P1.
#
# Windows PowerShell 5.1, so C# 5: no $"", ?., out var, nameof, expression bodies or
# tuples. Read every declaration twice before touching it.
param(
  [string]$Label = '',
  [string]$Expect = '',
  [string]$Seconds = '30',
  [switch]$CheckOnly
)
try {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'

  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Threading;

[StructLayout(LayoutKind.Sequential)] public struct Ai01Point { public int X, Y; }

// UI Automation, Windows' own interface: only the two calls used here; the others
// hold their place. CompareElements is the first method, ElementFromPoint the fifth.
[ComImport, Guid("30cbe57d-d9d0-452a-ab13-7ac5ac4825ee"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAi01Automation {
  [PreserveSig] int CompareElements(IAi01Element e1, IAi01Element e2, out int same);
  [PreserveSig] int m2(); [PreserveSig] int m3(); [PreserveSig] int m4();
  [PreserveSig] int ElementFromPoint(Ai01Point p, out IAi01Element e);
}
[ComImport, Guid("d22108aa-8ac5-49a5-837b-37bbb3d7591e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAi01Element {
  [PreserveSig] int m1();
  [PreserveSig] int GetRuntimeId([MarshalAs(UnmanagedType.SafeArray, SafeArraySubType = VarEnum.VT_I4)] out int[] ids);
  [PreserveSig] int m3(); [PreserveSig] int m4(); [PreserveSig] int m5(); [PreserveSig] int m6(); [PreserveSig] int m7();
  [PreserveSig] int GetCurrentPropertyValue(int id, [MarshalAs(UnmanagedType.Struct)] out object v);
}

public static class Ai01Probe {
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }

  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);

  static IAi01Automation uia;
  static Ai01Point at;
  static IAi01Element kept;
  static int[] keptId, keptWin;
  static int keptType, keptProc;
  static double[] keptBounds;
  static IntPtr keptRoot;

  public static int Same, Different, Unknown, IdSame, TypeSame, BoundsSame, WindowSame, Replaced;
  public static long FirstMs, MaxMs;
  public static string Last, Framework, IdWord;
  public static int TypeId;

  public static IntPtr SetDpi() { return SetThreadDpiAwarenessContext(new IntPtr(-4)); }
  public static IntPtr Foreground() { return GetForegroundWindow(); }

  public static int[] Place() {
    POINT p;
    if (!GetCursorPos(out p)) return null;
    return new[] { p.X, p.Y };
  }

  static void Ready() {
    try { uia = (IAi01Automation)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("ff48dba4-60ef-4201-aa87-54103eef594e"))); }
    catch { uia = null; }
  }

  static object Read(IAi01Element e, int id) { object v; return e.GetCurrentPropertyValue(id, out v) == 0 ? v : null; }

  static IntPtr Root(int x, int y) { var p = new POINT(); p.X = x; p.Y = y; return GetAncestor(WindowFromPoint(p), 2); }

  static int[] Wb(IntPtr h) {
    RECT r;
    if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) { if (!GetWindowRect(h, out r)) return null; }
    return new[] { r.L, r.T, r.R, r.B };
  }

  static string Allowed(string f) {
    if (f == "Win32" || f == "WinForm" || f == "WPF" || f == "XAML" || f == "Chrome" || f == "DirectUI" || f == "Qt" || f == "Gecko") return f;
    return "other";
  }

  // The element under the place. A pane (50033) in a Chrome frame is asked again for
  // up to 1500 ms, then whatever is there is taken.
  static IAi01Element Take(int x, int y) {
    if (uia == null) return null;
    var a = new Ai01Point(); a.X = x; a.Y = y;
    int since = Environment.TickCount;
    IAi01Element found = null;
    for (; ; ) {
      try {
        IAi01Element e;
        if (uia.ElementFromPoint(a, out e) != 0 || e == null) e = null;
        found = e;
        if (e != null) {
          object t = Read(e, 30003), f = Read(e, 30024);
          if (!((t is int) && (int)t == 50033 && "Chrome".Equals(f))) return e;
        }
      } catch { /* ask again */ }
      if (Environment.TickCount - since > 1500) return found;
      Thread.Sleep(50);
    }
  }

  public static int Acquire(int x, int y, int own, IntPtr front) {
    int t0 = Environment.TickCount;
    Ready();
    at.X = x; at.Y = y;
    try {
      kept = Take(x, y);
      if (kept == null) return 4;
      FirstMs = Environment.TickCount - t0;
      object b = Read(kept, 30001), p = Read(kept, 30002), t = Read(kept, 30003), s = Read(kept, 30019), f = Read(kept, 30024);
      int[] rid = null; int rh = kept.GetRuntimeId(out rid);
      keptBounds = (b is double[]) ? (double[])b : null;
      keptType = (t is int) ? (int)t : 0;
      keptProc = (p is int) ? (int)p : 0;
      keptId = (rh == 0 && rid != null) ? rid : null;
      TypeId = keptType;
      Framework = (f is string) ? Allowed((string)f) : "other";
      IdWord = keptId != null ? "yes" : "no";
      if (true.Equals(s)) return 1;
      if (keptProc != 0 && keptProc == own) return 2;
      keptRoot = Root(x, y);
      keptWin = Wb(keptRoot);
      if (keptRoot != IntPtr.Zero && keptRoot == front) return 3;
      return 0;
    } catch { return 4; }
  }

  public static int Run(int seconds) {
    if (kept == null) return 4;
    for (int i = 0; i < seconds; i++) {
      if (i > 0) Thread.Sleep(1000);
      int t0 = Environment.TickCount;
      bool known = false, sameV = false;
      int[] idC = null, wbC = null;
      int typeC = 0, procC = 0;
      double[] bC = null;
      IntPtr wC = IntPtr.Zero;
      try {
        IAi01Element e;
        int hr = uia.ElementFromPoint(at, out e);
        if (hr == 0 && e != null) {
          object b = Read(e, 30001), p = Read(e, 30002), t = Read(e, 30003);
          int[] rid = null; int rh = e.GetRuntimeId(out rid);
          idC = (rh == 0 && rid != null) ? rid : null;
          bC = (b is double[]) ? (double[])b : null;
          typeC = (t is int) ? (int)t : 0;
          procC = (p is int) ? (int)p : 0;
          int sr;
          int ch = uia.CompareElements(kept, e, out sr);
          if (ch == 0) { known = true; sameV = sr != 0; }
        }
      } catch { known = false; }
      try { wC = Root(at.X, at.Y); wbC = Wb(wC); } catch { wC = IntPtr.Zero; wbC = null; }
      Count(known, sameV, keptId, idC, keptType, typeC, keptProc, procC, keptBounds, bC, keptRoot, wC, keptWin, wbC);
      int dt = Environment.TickCount - t0;
      if (dt > MaxMs) MaxMs = dt;
    }
    return 0;
  }

  // Compare one sample with what was kept and count it. Everything arrives as a plain
  // value; a value that is missing on either side is passed as null (or 0) so it is
  // neither "same" nor a change. The timed loop and CheckOnly both call this.
  static void Count(bool known, bool sameV, int[] idK, int[] idC, int typeK, int typeC, int procK, int procC,
                    double[] bK, double[] bC, IntPtr wK, IntPtr wC, int[] wbK, int[] wbC) {
    if (!known) { Unknown++; Last = "unknown"; }
    else if (sameV) { Same++; Last = "same"; }
    else { Different++; Last = "different"; }
    if (idK != null && idC != null && SameId(idK, idC)) IdSame++;
    if (typeK != 0 && typeC != 0 && procK != 0 && procC != 0 && typeK == typeC && procK == procC) TypeSame++;
    if (bK != null && bC != null && Close(bK, bC, 2)) BoundsSame++;
    bool win = wK != IntPtr.Zero && wK == wC && wbK != null && wbC != null && CloseI(wbK, wbC, 8);
    if (win) WindowSame++;
    if ((!known || !sameV) && win) Replaced++;
  }

  static bool SameId(int[] a, int[] b) {
    if (a.Length != b.Length) return false;
    for (int i = 0; i < a.Length; i++) if (a[i] != b[i]) return false;
    return true;
  }

  static bool Close(double[] a, double[] b, int tol) {
    for (int i = 0; i < 4; i++) if (Math.Abs(a[i] - b[i]) > tol) return false;
    return true;
  }

  static bool CloseI(int[] a, int[] b, int tol) {
    for (int i = 0; i < 4; i++) if (Math.Abs(a[i] - b[i]) > tol) return false;
    return true;
  }

  static double[] B(double l, double t, double w, double h) { return new[] { l, t, w, h }; }
  static int[] W(int l, int t, int r, int b) { return new[] { l, t, r, b }; }
  static IntPtr H(int v) { return new IntPtr(v); }

  static void Reset() {
    Same = Different = Unknown = IdSame = TypeSame = BoundsSame = WindowSame = Replaced = 0;
    Last = ""; FirstMs = 0; MaxMs = 0; Framework = ""; IdWord = ""; TypeId = 0;
  }

  // Every made-up sample below goes through the same Count() the timed loop uses, and
  // must land exactly on the counts the test table expects.
  public static bool CheckOnly() {
    Reset();
    Count(true, true, new[]{1,2}, new[]{1,2}, 50000, 50000, 4242, 4242, B(10,10,100,40), B(10,10,100,40), H(7), H(7), W(0,0,800,600), W(0,0,800,600));
    if (!(Same == 1 && Different == 0 && Unknown == 0 && IdSame == 1 && TypeSame == 1 && BoundsSame == 1 && WindowSame == 1 && Replaced == 0 && Last == "same")) return false;
    Reset();
    Count(true, false, new[]{1,2}, new[]{9,8}, 50000, 50001, 4242, 4243, B(10,10,100,40), B(50,50,120,40), H(7), H(7), W(0,0,800,600), W(0,0,800,600));
    if (!(Different == 1 && WindowSame == 1 && Replaced == 1 && Same == 0)) return false;
    Reset();
    Count(true, false, new[]{1,2}, new[]{9,8}, 50000, 50001, 4242, 4243, B(10,10,100,40), B(50,50,120,40), H(7), H(7), W(0,0,800,600), W(9,0,800,600));
    if (!(Different == 1 && WindowSame == 0 && Replaced == 0)) return false;
    Reset();
    Count(false, false, null, null, 0, 0, 0, 0, null, null, H(7), H(7), W(0,0,800,600), W(0,0,800,600));
    if (!(Unknown == 1 && Same == 0 && Replaced == 1)) return false;
    Reset();
    Count(false, false, null, null, 0, 0, 0, 0, null, null, H(7), H(7), W(0,0,800,600), W(9,0,800,600));
    if (!(Unknown == 1 && Replaced == 0 && Same == 0)) return false;
    Reset();
    Count(true, true, null, null, 50000, 50000, 4242, 4242, B(10,10,100,40), B(10,10,100,40), H(7), H(7), W(0,0,800,600), W(0,0,800,600));
    if (!(Same == 1 && IdSame == 0)) return false;
    Reset();
    Count(true, true, new[]{1}, new[]{1}, 50000, 50000, 4242, 4242, B(10,10,100,40), B(12,10,100,40), H(7), H(7), W(0,0,800,600), W(0,0,800,600));
    if (BoundsSame != 1) return false;
    Reset();
    Count(true, true, new[]{1}, new[]{1}, 50000, 50000, 4242, 4242, B(10,10,100,40), B(13,10,100,40), H(7), H(7), W(0,0,800,600), W(0,0,800,600));
    if (BoundsSame != 0) return false;
    Reset();
    Count(true, true, new[]{1}, new[]{1}, 50000, 50000, 4242, 4242, B(10,10,100,40), B(10,10,100,40), H(7), H(7), W(0,0,800,600), W(8,0,800,600));
    if (WindowSame != 1) return false;
    Reset();
    Count(true, true, new[]{1}, new[]{1}, 50000, 50000, 4242, 4242, B(10,10,100,40), B(10,10,100,40), H(7), H(7), W(0,0,800,600), W(9,0,800,600));
    if (WindowSame != 0) return false;
    Reset();
    Count(true, true, new[]{1}, new[]{1}, 50000, 50000, 4242, 4242, null, null, H(7), H(7), W(0,0,800,600), W(0,0,800,600));
    if (!(Same == 1 && BoundsSame == 0)) return false;
    return true;
  }
}
'@

  if ($CheckOnly) {
    if ([Ai01Probe]::CheckOnly()) { [Console]::Out.WriteLine('C2A check ok'); exit 0 }
    [Console]::Out.WriteLine('C2A check failed'); exit 1
  }

  if ($Label -notmatch '^[A-Za-z0-9-]{1,20}$') { [Console]::Out.WriteLine('Nothing to measure.'); exit 1 }
  if ($Expect -ne 'same' -and $Expect -ne 'changed') { [Console]::Out.WriteLine('Nothing to measure.'); exit 1 }
  if ($Seconds -notmatch '^\d+$' -or [int]$Seconds -lt 5 -or [int]$Seconds -gt 60) { [Console]::Out.WriteLine('Nothing to measure.'); exit 1 }

  if ([Ai01Probe]::SetDpi() -eq [IntPtr]::Zero) { [Console]::Out.WriteLine('Nothing to measure.'); exit 1 }
  $front = [Ai01Probe]::Foreground()

  if ($Expect -eq 'changed') {
    [Console]::Out.WriteLine("Point at $Label and hold it there. About halfway, switch the tab or page under that place, once, and leave the window where it is. I will sample it for $Seconds seconds (expect changed).")
  } else {
    [Console]::Out.WriteLine("Point at $Label and hold it there, and touch nothing. I will sample it for $Seconds seconds (expect same).")
  }
  for ($i = 5; $i -ge 1; $i--) { [Console]::Out.WriteLine($i); Start-Sleep -Seconds 1 }
  $place = [Ai01Probe]::Place()
  if ($place -eq $null) { [Console]::Out.WriteLine('Nothing to measure.'); exit 1 }
  [Console]::Out.WriteLine('You may move the mouse away now.')

  $status = [Ai01Probe]::Acquire($place[0], $place[1], $PID, $front)
  if ($status -eq 1) { [Console]::Out.WriteLine('The spot is a password box.'); exit 1 }
  if ($status -eq 2) { [Console]::Out.WriteLine('The spot is this helper itself.'); exit 1 }
  if ($status -eq 3) { [Console]::Out.WriteLine('The spot is the window that was in front.'); exit 1 }
  if ($status -ne 0) { [Console]::Out.WriteLine('Nothing to measure.'); exit 1 }

  $status = [Ai01Probe]::Run([int]$Seconds)
  if ($status -ne 0) { [Console]::Out.WriteLine('Nothing to measure.'); exit 1 }

  [Console]::Out.WriteLine("C2A label=$Label expect=$Expect framework=$([Ai01Probe]::Framework) type=$([Ai01Probe]::TypeId) runtimeid=$([Ai01Probe]::IdWord) samples=$([Ai01Probe]::Same + [Ai01Probe]::Different + [Ai01Probe]::Unknown) same=$([Ai01Probe]::Same) different=$([Ai01Probe]::Different) unknown=$([Ai01Probe]::Unknown) idsame=$([Ai01Probe]::IdSame) typesame=$([Ai01Probe]::TypeSame) boundssame=$([Ai01Probe]::BoundsSame) windowsame=$([Ai01Probe]::WindowSame) replaced=$([Ai01Probe]::Replaced) last=$([Ai01Probe]::Last) firstms=$([Ai01Probe]::FirstMs) maxms=$([Ai01Probe]::MaxMs)")
  exit 0
}
catch {
  [Console]::Out.WriteLine('Nothing to measure.')
  exit 1
}
