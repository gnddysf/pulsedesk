# Asks Windows which top-level window would receive a click at the centre of the given window.
param([int64]$Handle)
$env:LIB = '' # A stale LIB path makes Add-Type fail.
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Native {
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(Point p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out Rect r);
  public static bool Hits(IntPtr h) {
    Rect r; GetWindowRect(h, out r);
    Point p; p.X = (r.L + r.R) / 2; p.Y = (r.T + r.B) / 2;
    return GetAncestor(WindowFromPoint(p), 2) == h;
  }
}
"@
if ([Native]::Hits([IntPtr]$Handle)) { 'overlay' } else { 'beneath' }
